#!/usr/bin/env python3
"""
MathQuest: Ekspedisi Kerajaan Angka — Classroom Server & SQLite Database
Run: python server.py [port]
Default port: 8911 (serves static files + REST API + Open World Sync)
"""

import hashlib
import json
import os
import random
import re
import sqlite3
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "mathquest.db")
VALID_TOPICS = {
    "all", "bilangan-bulat", "pecahan", "himpunan", "aljabar",
    "persamaan-linear", "pythagoras", "statistika", "peluang", "aritmetika"
}
TOPIC_BANK_KEYS = [t for t in VALID_TOPICS if t != "all"]
DEFAULT_TEACHER_CODE = "JADIGURUMU"
DEFAULT_ADMIN_CODE = "DEV2026"
PLAYER_TIMEOUT_SEC = 25

BAD_CHAT_WORDS = {
    "anjing", "anjir", "anjrit", "anjay", "asu", "babi", "bacot", "bajingan",
    "bangsat", "bego", "bejad", "bodoh", "blok", "brengsek", "cuk", "jancok", "jancuk", "dancok",
    "geblek", "goblok", "idiot", "jablay", "kampret", "keparat", "kontol", "kntl", "kunyuk", "lonte",
    "memek", "mmk", "monyet", "ngentot", "ngentd", "pantek", "peler", "perek",
    "sialan", "sundal", "tai", "tolol", "fk", "fuck", "shit", "bitch", "asshole", "bastard"
}


def filter_chat_text(raw_text: str):
    parts = re.split(r"(\s+)", str(raw_text or ""))
    flagged = False
    out = []
    for p in parts:
        if not p or p.isspace():
            out.append(p)
            continue
        low = p.lower().replace("0", "o").replace("1", "i").replace("3", "e").replace("4", "a").replace("@", "a").replace("5", "s").replace("$", "s").replace("7", "t")
        norm = re.sub(r"[^a-z]", "", low)
        collapsed = re.sub(r"(.)\1+", r"\1", norm)
        if norm and (norm in BAD_CHAT_WORDS or collapsed in BAD_CHAT_WORDS):
            flagged = True
            out.append((p[0] + "*" * min(6, len(p) - 1)) if len(p) > 1 else "***")
        else:
            out.append(p)
    return "".join(out), flagged


def clean_teacher_code(raw) -> str:
    return re.sub(r"[^A-Z0-9_-]", "", str(raw or "").strip().upper())[:24]


def get_config_code(conn, cfg_key: str, default_val: str) -> str:
    row = conn.execute("SELECT cfg_val FROM system_config WHERE cfg_key = ?", (cfg_key,)).fetchone()
    if row:
        val = clean_teacher_code(row["cfg_val"])
        if len(val) >= 4:
            return val
    now_ts = int(time.time())
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO system_config (cfg_key, cfg_val, updated_at) VALUES (?, ?, ?)",
            (cfg_key, default_val, now_ts),
        )
    return default_val


def set_config_code(conn, cfg_key: str, new_code: str) -> str:
    cleaned = clean_teacher_code(new_code)
    now_ts = int(time.time())
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO system_config (cfg_key, cfg_val, updated_at) VALUES (?, ?, ?)",
            (cfg_key, cleaned, now_ts),
        )
    return cleaned


def get_active_teacher_code(conn) -> str:
    return get_config_code(conn, "teacher_code", DEFAULT_TEACHER_CODE)


def get_active_admin_code(conn) -> str:
    return get_config_code(conn, "admin_code", DEFAULT_ADMIN_CODE)


def set_active_teacher_code(conn, new_code: str) -> str:
    return set_config_code(conn, "teacher_code", new_code)


def is_valid_admin(code, conn=None) -> bool:
    c = clean_teacher_code(code)
    if not c:
        return False
    if conn is not None:
        return c == get_active_admin_code(conn)
    tmp_conn = get_db()
    try:
        return c == get_active_admin_code(tmp_conn)
    finally:
        tmp_conn.close()

LOCK = threading.Lock()
WORLD_ROOMS = {}  # room_code -> {"players": {}, "chat": [], "quiz": {...}}
SNAKES_DUELS = {}  # duel_id -> online 1v1 Ular Tangga match state
ONLINE_HEARTBEAT = {}  # username_key -> unix_timestamp
SNAKES_SIZE = 100
SNAKES_LADDERS = {4: 25, 13: 46, 28: 55, 42: 63, 50: 69, 62: 81, 74: 92}
SNAKES_SNAKES = {27: 5, 40: 3, 54: 31, 66: 45, 76: 58, 89: 53, 97: 78}
SNAKES_TREASURES = {9, 19, 36, 60, 84}
SNAKES_DUELS_TILES = {15, 35, 57, 71, 86, 94}


def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    with conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username_key TEXT UNIQUE NOT NULL,
                display_name TEXT NOT NULL,
                pin_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'student',
                avatar TEXT NOT NULL DEFAULT 'penjelajah',
                class_code TEXT NOT NULL DEFAULT '',
                progress_json TEXT NOT NULL DEFAULT '{}',
                last_activity TEXT NOT NULL DEFAULT 'Lobby',
                updated_at INTEGER NOT NULL
            )
        """)
        try:
            conn.execute("ALTER TABLE users ADD COLUMN class_code TEXT NOT NULL DEFAULT ''")
        except sqlite3.OperationalError:
            pass
        conn.execute("""
            CREATE TABLE IF NOT EXISTS world_rooms (
                room_code TEXT PRIMARY KEY,
                host_name TEXT NOT NULL,
                max_capacity INTEGER NOT NULL DEFAULT 25,
                locked INTEGER NOT NULL DEFAULT 0,
                announcement TEXT NOT NULL DEFAULT 'Berkumpul di Plaza! Kuis Materi Akhir dimulai setelah semua siswa siap.',
                created_at INTEGER NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS custom_quizzes (
                quiz_code TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                topic TEXT NOT NULL DEFAULT 'all',
                author_key TEXT NOT NULL,
                author_name TEXT NOT NULL,
                author_role TEXT NOT NULL DEFAULT 'student',
                in_class_bank INTEGER NOT NULL DEFAULT 0,
                questions_json TEXT NOT NULL DEFAULT '[]',
                plays_json TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS global_chat (
                id TEXT PRIMARY KEY,
                username_key TEXT NOT NULL,
                display_name TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'student',
                avatar TEXT NOT NULL DEFAULT 'penjelajah',
                photo_url TEXT NOT NULL DEFAULT '',
                class_code TEXT NOT NULL DEFAULT '',
                text TEXT NOT NULL,
                flagged INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            )
        """)
        try:
            conn.execute("ALTER TABLE global_chat ADD COLUMN flagged INTEGER NOT NULL DEFAULT 0")
        except sqlite3.OperationalError:
            pass
        conn.execute("""
            CREATE TABLE IF NOT EXISTS system_notices (
                id TEXT PRIMARY KEY,
                category TEXT NOT NULL DEFAULT 'info',
                title TEXT NOT NULL,
                text TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1,
                created_at INTEGER NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS system_config (
                cfg_key TEXT PRIMARY KEY,
                cfg_val TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
        """)
    conn.close()


def hash_pin(pin: str) -> str:
    return hashlib.sha256(("mq_salt_" + str(pin)).encode("utf-8")).hexdigest()


def clean_room_code(raw) -> str:
    return re.sub(r"[^A-Z0-9-]", "", str(raw or "").strip().upper())[:12]


def gen_room_code(conn) -> str:
    for _ in range(25):
        code = f"KLS-{random.randint(100, 999)}"
        if not conn.execute("SELECT 1 FROM world_rooms WHERE room_code = ?", (code,)).fetchone():
            return code
    return f"KLS-{int(time.time()) % 10000}"


def gen_quiz_code(conn) -> str:
    for _ in range(25):
        code = f"KUZ-{random.randint(100, 999)}"
        if not conn.execute("SELECT 1 FROM custom_quizzes WHERE quiz_code = ?", (code,)).fetchone():
            return code
    return f"KUZ-{int(time.time()) % 10000}"


STALE_ROOM_AGE_SEC = 86400  # 24 jam


def parse_code_set(raw: str) -> set:
    return {c for c in (clean_room_code(part) for part in str(raw or "").split(",")) if c}


def normalize_class_entries(prog: dict, fallback_cc: str = "") -> list:
    raw_list = prog.get("classCodes") if isinstance(prog, dict) and isinstance(prog.get("classCodes"), list) else []
    seen = set()
    entries = []
    for item in raw_list:
        raw_c = item if isinstance(item, str) else (item.get("code") if isinstance(item, dict) else "")
        code = clean_room_code(raw_c)
        if not code or code in seen:
            continue
        seen.add(code)
        lbl_raw = item.get("label") if isinstance(item, dict) else ""
        label = str(lbl_raw or f"Kelas {len(entries) + 1}").strip()[:24] or f"Kelas {len(entries) + 1}"
        entries.append({"code": code, "label": label})
    fb = clean_room_code(fallback_cc)
    if fb and fb not in seen:
        entries.insert(0, {"code": fb, "label": "Kelas Utama"})
    return entries


def teacher_owned_codes(row) -> set:
    codes = set()
    cur = clean_room_code(row["class_code"] if "class_code" in row.keys() else "")
    if cur:
        codes.add(cur)
    try:
        prog = json.loads(row["progress_json"] or "{}")
    except Exception:
        prog = {}
    for e in normalize_class_entries(prog, cur):
        codes.add(e["code"])
    return codes


def find_teacher_by_class_code(conn, cc: str):
    target = clean_room_code(cc)
    if not target:
        return None
    rows = conn.execute("SELECT username_key, display_name, class_code, progress_json FROM users WHERE role = 'teacher'").fetchall()
    for r in rows:
        if target in teacher_owned_codes(r):
            return r
    return None


def gen_class_code(conn, name: str) -> str:
    prefix = re.sub(r"[^A-Z0-9]", "", str(name or "KLS").upper())[:4] or "KLS"
    for _ in range(25):
        code = f"{prefix}-{random.randint(10, 99)}"
        if not find_teacher_by_class_code(conn, code):
            return code
    return f"KLS-{int(time.time()) % 1000}"


def resolve_user_row(conn, name: str, target_role: str = "", account_key: str = ""):
    norm_role = "teacher" if target_role == "teacher" else ("student" if target_role == "student" else "")
    clean_acc = str(account_key or "").strip().lower()
    base_key = str(name or "").strip().lower()
    candidates = []
    seen = set()

    def push_cand(cand: str):
        if cand and cand not in seen:
            seen.add(cand)
            candidates.append(cand)

    push_cand(clean_acc)
    if base_key:
        if norm_role == "teacher":
            push_cand(f"guru__{base_key}")
            push_cand(base_key)
            push_cand(f"siswa__{base_key}")
        elif norm_role == "student":
            push_cand(f"siswa__{base_key}")
            push_cand(base_key)
            push_cand(f"guru__{base_key}")
        else:
            push_cand(base_key)
            push_cand(f"siswa__{base_key}")
            push_cand(f"guru__{base_key}")

    for cand in candidates:
        row = conn.execute("SELECT * FROM users WHERE username_key = ?", (cand,)).fetchone()
        if not row:
            continue
        doc_role = "teacher" if row["role"] == "teacher" else "student"
        if not norm_role or doc_role == norm_role:
            return row
    return None


def pick_new_user_key(conn, name: str, target_role: str):
    if resolve_user_row(conn, name, target_role):
        msg = (
            "Akun Guru dengan nama ini sudah terdaftar. Pilih Masuk Guru atau gunakan nama lain."
            if target_role == "teacher"
            else "Akun Siswa dengan nama ini sudah terdaftar. Pilih Masuk Siswa atau gunakan nama lain."
        )
        return "", msg
    base_key = str(name or "").strip().lower()
    prefs = (
        [f"guru__{base_key}", base_key, f"guru2__{base_key}"]
        if target_role == "teacher"
        else [base_key, f"siswa__{base_key}", f"siswa2__{base_key}"]
    )
    for cand in prefs:
        if not conn.execute("SELECT 1 FROM users WHERE username_key = ?", (cand,)).fetchone():
            return cand, ""
    prefix = "guru" if target_role == "teacher" else "siswa"
    return f"{prefix}_{int(time.time()) % 100000}_{base_key}", ""


def collect_room_online_markers():
    acc_keys = set()
    role_pairs = set()
    for rm in WORLD_ROOMS.values():
        prune_room(rm)
        for pk, p in rm["players"].items():
            p_role = "teacher" if p.get("role") == "teacher" else "student"
            if p.get("accountKey"):
                acc_keys.add(str(p.get("accountKey")).lower())
            role_pairs.add(f"{p_role}|{str(pk).lower()}")
    return acc_keys, role_pairs


def is_user_online_in_rooms(u_key: str, display_name: str, role: str, acc_keys: set, role_pairs: set) -> bool:
    uk = str(u_key or "").lower()
    r = "teacher" if role == "teacher" else "student"
    base_name = str(display_name or uk).strip().lower()
    return (uk in acc_keys) or (f"{r}|{uk}" in role_pairs) or (f"{r}|{base_name}" in role_pairs)


def quiz_row_to_dict(row) -> dict:
    try:
        qs = json.loads(row["questions_json"] or "[]")
    except Exception:
        qs = []
    try:
        plays = json.loads(row["plays_json"] or "[]")
    except Exception:
        plays = []
    return {
        "quizCode": row["quiz_code"],
        "title": row["title"],
        "topic": row["topic"],
        "authorKey": row["author_key"],
        "authorName": row["author_name"],
        "authorRole": row["author_role"],
        "inClassBank": bool(row["in_class_bank"]),
        "questions": qs if isinstance(qs, list) else [],
        "plays": plays if isinstance(plays, list) else [],
        "createdAt": int(row["created_at"]),
    }


def ensure_room(conn, room_code: str, host_name=None, create_if_missing=False):
    rc = clean_room_code(room_code)
    if not rc:
        return None
    row = conn.execute("SELECT * FROM world_rooms WHERE room_code = ?", (rc,)).fetchone()
    if not row:
        if not create_if_missing:
            return None
        ann = "Berkumpul di Plaza! Kuis Materi Akhir dimulai setelah semua siswa siap."
        with conn:
            conn.execute(
                "INSERT INTO world_rooms (room_code, host_name, max_capacity, locked, announcement, created_at) VALUES (?, ?, 25, 0, ?, ?)",
                (rc, str(host_name or "Guru"), ann, int(time.time())),
            )
        row = conn.execute("SELECT * FROM world_rooms WHERE room_code = ?", (rc,)).fetchone()
    if rc not in WORLD_ROOMS:
        WORLD_ROOMS[rc] = {
            "players": {},
            "chat": [],
            "duels": {},
            "quiz": {
                "status": "waiting",
                "topic": "all",
                "countdownEnd": 0.0,
                "startedAt": 0.0,
                "questions": [],
                "results": {},
            },
        }
    elif "duels" not in WORLD_ROOMS[rc]:
        WORLD_ROOMS[rc]["duels"] = {}
    return rc, WORLD_ROOMS[rc], row


def prune_room(room: dict):
    now = time.time()
    players = room["players"]
    stale = [k for k, v in players.items() if now - v.get("lastSeen", 0) > PLAYER_TIMEOUT_SEC]
    for k in stale:
        del players[k]


def world_snapshot(conn, room_code: str):
    bundle = ensure_room(conn, room_code, create_if_missing=False)
    if not bundle:
        return None
    rc, room, row = bundle
    prune_room(room)
    players = list(room["players"].values())
    student_count = sum(1 for p in players if p.get("role") != "teacher")
    now = time.time()
    qz = room["quiz"]
    quiz_view = {
        "status": qz["status"],
        "topic": qz["topic"],
        "countdownLeft": max(0.0, round(qz["countdownEnd"] - now, 2)) if qz["status"] == "active" else 0.0,
        "startedAt": qz["startedAt"],
        "questions": qz["questions"] if qz["status"] == "active" else [],
        "results": qz["results"],
    }
    return {
        "ok": True,
        "roomCode": rc,
        "hostName": row["host_name"],
        "players": players,
        "studentCount": student_count,
        "chat": room["chat"][-35:],
        "settings": {
            "maxCapacity": int(row["max_capacity"]),
            "locked": bool(row["locked"]),
            "announcement": row["announcement"],
        },
        "quiz": quiz_view,
    }


class MathQuestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def log_message(self, format, *args):
        # Keep console clean while logging API errors if any
        pass

    def end_headers(self):
        p = str(getattr(self, "path", ""))
        if getattr(self, "command", "") == "GET" and not p.startswith("/assets/") and not p.startswith("/api/"):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()

    def send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.endswith(".mp4"):
            rel = parsed.path.lstrip("/")
            full = os.path.abspath(os.path.join(BASE_DIR, rel))
            if not full.startswith(os.path.abspath(BASE_DIR)) or not os.path.isfile(full):
                return self.send_error(404)
            fsize = os.path.getsize(full)
            rng = self.headers.get("Range")
            start, end = 0, fsize - 1
            status = 200
            if rng and rng.startswith("bytes="):
                spec = rng[6:].split(",")[0].strip()
                parts = spec.split("-")
                try:
                    if parts[0]:
                        start = int(parts[0])
                        end = int(parts[1]) if len(parts) > 1 and parts[1] else fsize - 1
                    elif len(parts) > 1 and parts[1]:
                        suffix = int(parts[1])
                        start = max(0, fsize - suffix)
                    end = min(end, fsize - 1)
                    if start <= end < fsize:
                        status = 206
                except Exception:
                    start, end = 0, fsize - 1
            length = max(0, end - start + 1)
            self.send_response(status)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            if status == 206:
                self.send_header("Content-Range", f"bytes {start}-{end}/{fsize}")
            self.end_headers()
            try:
                with open(full, "rb") as f:
                    f.seek(start)
                    rem = length
                    while rem > 0:
                        chunk = f.read(min(65536, rem))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        rem -= len(chunk)
            except (BrokenPipeError, ConnectionResetError):
                pass
            return

        if parsed.path == "/api/health":
            return self.send_json(200, {"ok": True, "database": "sqlite3"})

        if parsed.path == "/api/leaderboard":
            qs = parse_qs(parsed.query)
            cc_set = parse_code_set((qs.get("classCode") or [""])[0])
            with LOCK:
                conn = get_db()
                rows = conn.execute(
                    "SELECT username_key, display_name, avatar, class_code, progress_json FROM users WHERE role = 'student'"
                ).fetchall()
                conn.close()
            board = []
            for r in rows:
                r_cc = clean_room_code(r["class_code"] if "class_code" in r.keys() else "")
                if cc_set and r_cc not in cc_set:
                    continue
                try:
                    prog = json.loads(r["progress_json"] or "{}")
                except Exception:
                    prog = {}
                stars = calc_stars(prog)
                cor = int(prog.get("totalCorrect", 0) or 0)
                streak = int(prog.get("bestStreak", 0) or 0)
                acc = calc_acc(prog)
                eq = prog.get("equipped") or {}
                score = stars * 100 + cor * 15 + streak * 10
                board.append({
                    "usernameKey": r["username_key"],
                    "name": r["display_name"],
                    "avatar": r["avatar"],
                    "photoUrl": str(prog.get("photoUrl", "") or ""),
                    "stars": stars,
                    "totalCorrect": cor,
                    "accuracy": acc,
                    "bestStreak": streak,
                    "coins": int(prog.get("coins", 0) or 0),
                    "equipped": eq if isinstance(eq, dict) else {},
                    "score": score,
                })
            board.sort(key=lambda x: (-x["score"], -x["stars"], -x["totalCorrect"]))
            return self.send_json(200, {"ok": True, "leaderboard": board[:50]})

        if parsed.path == "/api/snakes/state":
            qs = parse_qs(parsed.query)
            rc = clean_room_code((qs.get("room") or ["UMUM"])[0]) or "UMUM"
            who = str((qs.get("name") or [""])[0]).strip().lower()
            now = time.time()
            with LOCK:
                stale_ids = [did for did, d in SNAKES_DUELS.items() if now - float(d.get("updatedAt", 0)) > 1800]
                for did in stale_ids:
                    del SNAKES_DUELS[did]
                open_list = []
                my_duel = None
                for d in SNAKES_DUELS.values():
                    if d.get("roomCode") != rc:
                        continue
                    is_mine = who and (d["p1"]["key"] == who or (d["p2"] and d["p2"]["key"] == who))
                    if is_mine and (my_duel is None or d["updatedAt"] > my_duel["updatedAt"]):
                        my_duel = snakes_public_view(d, who)
                    if d["status"] == "waiting":
                        open_list.append({
                            "id": d["id"],
                            "roomCode": rc,
                            "p1Name": d["p1"]["name"],
                            "p1Key": d["p1"]["key"],
                            "p1Equipped": d["p1"].get("equipped", {}),
                        })
            return self.send_json(200, {"ok": True, "roomCode": rc, "openDuels": open_list, "myDuel": my_duel})

        if parsed.path == "/api/duel/state":
            qs = parse_qs(parsed.query)
            rc = clean_room_code((qs.get("room") or [""])[0])
            who = str((qs.get("name") or [""])[0]).strip().lower()
            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, create_if_missing=False)
                conn.close()
                if not bundle:
                    return self.send_json(404, {"ok": False, "error": f"Room '{rc}' tidak ditemukan."})
                rc, room, _ = bundle
                duels = room.setdefault("duels", {})
                now = time.time()
                stale_d = [did for did, d in duels.items() if now - d.get("updatedAt", 0) > 300]
                for did in stale_d:
                    del duels[did]
                open_list = []
                my_duel = None
                for d in duels.values():
                    is_mine = who and (d["p1"]["key"] == who or (d["p2"] and d["p2"]["key"] == who))
                    if is_mine and (my_duel is None or d["updatedAt"] > my_duel["updatedAt"]):
                        my_duel = duel_public_view(d, who)
                    if d["status"] == "waiting":
                        open_list.append({
                            "id": d["id"],
                            "p1Name": d["p1"]["name"],
                            "p1Key": d["p1"]["key"],
                            "p1Equipped": d["p1"].get("equipped", {}),
                        })
            return self.send_json(200, {"ok": True, "roomCode": rc, "openDuels": open_list, "myDuel": my_duel})

        if parsed.path == "/api/students":
            qs = parse_qs(parsed.query)
            cc_set = parse_code_set((qs.get("classCode") or [""])[0])
            with LOCK:
                conn = get_db()
                rows = conn.execute(
                    "SELECT username_key, display_name, role, avatar, class_code, progress_json, last_activity, updated_at "
                    "FROM users WHERE role = 'student' ORDER BY updated_at DESC"
                ).fetchall()
                online_acc, online_pairs = collect_room_online_markers()
                now_hb = time.time()
                students = []
                for r in rows:
                    r_cc = clean_room_code(r["class_code"] if "class_code" in r.keys() else "")
                    if cc_set and r_cc not in cc_set:
                        continue
                    try:
                        prog = json.loads(r["progress_json"] or "{}")
                    except Exception:
                        prog = {}
                    u_key = r["username_key"]
                    is_online = is_user_online_in_rooms(u_key, r["display_name"], r["role"], online_acc, online_pairs) or ((now_hb - ONLINE_HEARTBEAT.get(u_key, 0)) <= 90)
                    students.append({
                        "usernameKey": u_key,
                        "name": r["display_name"],
                        "avatar": r["avatar"],
                        "classCode": r_cc,
                        "progress": prog,
                        "lastActivity": r["last_activity"],
                        "updatedAt": r["updated_at"],
                        "lastSeenAt": int(ONLINE_HEARTBEAT.get(u_key, 0) or r["updated_at"] or 0),
                        "online": is_online,
                    })
                students.sort(key=lambda s: (0 if s["online"] else 1, -int(s["updatedAt"] or 0)))
                conn.close()
            return self.send_json(200, {"ok": True, "students": students})

        if parsed.path == "/api/world/rooms":
            qs = parse_qs(parsed.query)
            host = str((qs.get("host") or [""])[0]).strip().lower()
            now_ts = time.time()
            auto_cleaned = []
            with LOCK:
                conn = get_db()
                rows = conn.execute(
                    "SELECT room_code, host_name, max_capacity, locked, created_at FROM world_rooms ORDER BY created_at DESC LIMIT 30"
                ).fetchall()
                rooms_out = []
                for r in rows:
                    if host and r["host_name"].strip().lower() != host:
                        continue
                    rc = r["room_code"]
                    rm = WORLD_ROOMS.get(rc)
                    sc = 0
                    active_total = 0
                    last_active = float(r["created_at"] or 0)
                    if rm:
                        prune_room(rm)
                        active_total = len(rm["players"])
                        sc = sum(1 for p in rm["players"].values() if p.get("role") != "teacher")
                        p_times = [float(p.get("lastSeen", 0) or 0) for p in rm["players"].values()]
                        qz_ts = float((rm.get("quiz") or {}).get("startedAt", 0) or 0)
                        last_active = max([last_active, qz_ts] + p_times)
                    if active_total == 0 and last_active > 0 and (now_ts - last_active) > STALE_ROOM_AGE_SEC:
                        WORLD_ROOMS.pop(rc, None)
                        with conn:
                            conn.execute("DELETE FROM world_rooms WHERE room_code = ?", (rc,))
                        auto_cleaned.append(rc)
                        continue
                    rooms_out.append({
                        "roomCode": rc,
                        "hostName": r["host_name"],
                        "studentCount": sc,
                        "maxCapacity": int(r["max_capacity"]),
                        "locked": bool(r["locked"]),
                    })
                conn.close()
            return self.send_json(200, {"ok": True, "rooms": rooms_out[:20], "autoCleaned": auto_cleaned})

        if parsed.path == "/api/world/state":
            qs = parse_qs(parsed.query)
            who = str((qs.get("name") or [""])[0]).strip().lower()
            rc = clean_room_code((qs.get("room") or [""])[0])
            with LOCK:
                conn = get_db()
                snap = world_snapshot(conn, rc)
                if snap and who and who in WORLD_ROOMS[rc]["players"]:
                    WORLD_ROOMS[rc]["players"][who]["lastSeen"] = time.time()
                    snap = world_snapshot(conn, rc)
                conn.close()
            if not snap:
                return self.send_json(404, {"ok": False, "error": "Room tidak ditemukan."})
            return self.send_json(200, snap)

        if parsed.path == "/api/custom_quizzes":
            qs = parse_qs(parsed.query)
            code = clean_room_code((qs.get("code") or [""])[0])
            with LOCK:
                conn = get_db()
                if code:
                    row = conn.execute("SELECT * FROM custom_quizzes WHERE quiz_code = ?", (code,)).fetchone()
                    conn.close()
                    if not row:
                        return self.send_json(404, {"ok": False, "error": f"Kode tantangan '{code}' tidak ditemukan."})
                    return self.send_json(200, {"ok": True, "quiz": quiz_row_to_dict(row)})
                rows = conn.execute(
                    "SELECT * FROM custom_quizzes ORDER BY in_class_bank DESC, created_at DESC LIMIT 60"
                ).fetchall()
                conn.close()
            quizzes = [quiz_row_to_dict(r) for r in rows]
            class_bank = {k: [] for k in TOPIC_BANK_KEYS}
            for qz in quizzes:
                if qz["inClassBank"]:
                    for q in qz["questions"]:
                        tp = q.get("topic") or qz["topic"]
                        if tp == "all":
                            tp = "bilangan-bulat"
                        if tp in class_bank:
                            class_bank[tp].append(q)
            return self.send_json(200, {"ok": True, "quizzes": quizzes, "classBank": class_bank})

        if parsed.path == "/api/global_chat":
            with LOCK:
                conn = get_db()
                msgs = fetch_global_chat(conn)
                conn.close()
            return self.send_json(200, {"ok": True, "messages": msgs})

        if parsed.path == "/api/system_notices":
            with LOCK:
                conn = get_db()
                rows = conn.execute("SELECT * FROM system_notices WHERE active = 1 ORDER BY created_at DESC LIMIT 20").fetchall()
                notices = [{
                    "id": r["id"], "category": r["category"], "title": r["title"],
                    "text": r["text"], "active": bool(r["active"]), "createdAt": int(r["created_at"] or 0)
                } for r in rows]
                conn.close()
            return self.send_json(200, {"ok": True, "notices": notices})

        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        data = self.read_json()

        if parsed.path == "/api/auth":
            mode = data.get("mode", "login")
            name = str(data.get("name", "")).strip()
            pin = str(data.get("pin", "")).strip()
            role = "teacher" if data.get("role") == "teacher" else "student"
            teacher_code = clean_teacher_code(data.get("teacherCode", ""))
            req_cc = clean_room_code(data.get("classCode", ""))
            avatar = str(data.get("avatar", "penjelajah")).strip() or "penjelajah"

            if len(name) < 2:
                return self.send_json(400, {"ok": False, "error": "Nama minimal 2 karakter."})
            if len(pin) < 4:
                return self.send_json(400, {"ok": False, "error": "PIN / Password minimal 4 karakter."})

            now_ts = int(time.time())
            with LOCK:
                conn = get_db()
                if role == "teacher":
                    active_tc = get_active_teacher_code(conn)
                    if not teacher_code or teacher_code != active_tc:
                        conn.close()
                        return self.send_json(403, {"ok": False, "error": "Kode Akses Guru salah! Hubungi Developer/Admin untuk kode aktif terbaru."})

                if mode == "register":
                    user_key, alloc_err = pick_new_user_key(conn, name, role)
                    if alloc_err:
                        conn.close()
                        return self.send_json(409, {"ok": False, "error": alloc_err})
                    eff_cc = ""
                    if role == "teacher":
                        if req_cc:
                            if len(req_cc) < 3:
                                conn.close()
                                return self.send_json(400, {"ok": False, "error": "Kode Kelas minimal 3 karakter."})
                            if find_teacher_by_class_code(conn, req_cc):
                                conn.close()
                                return self.send_json(409, {"ok": False, "error": f"Kode Kelas '{req_cc}' sudah dipakai Guru lain."})
                            eff_cc = req_cc
                        else:
                            eff_cc = gen_class_code(conn, name)
                    else:
                        if req_cc:
                            if not find_teacher_by_class_code(conn, req_cc):
                                conn.close()
                                return self.send_json(404, {"ok": False, "error": f"Kode Kelas Guru '{req_cc}' tidak ditemukan! Kosongkan jika belajar mandiri."})
                            eff_cc = req_cc
                    class_entries = [{"code": eff_cc, "label": "Kelas Utama"}] if (role == "teacher" and eff_cc) else []
                    init_prog = {
                        "name": name, "avatar": avatar, "role": role, "classCode": eff_cc,
                        "classCodes": class_entries,
                        "coins": 0, "totalCorrect": 0, "totalAnswered": 0, "topicStats": {},
                        "labsVisited": [], "islandStars": {}, "inventory": [],
                        "badges": [], "currentStreak": 0, "bestStreak": 0, "blitzBest": 0,
                        "escapeCleared": [], "marketServed": 0, "marketBest": 0, "customCleared": []
                    }
                    with conn:
                        conn.execute(
                            "INSERT INTO users (username_key, display_name, pin_hash, role, avatar, class_code, progress_json, last_activity, updated_at) "
                            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                            (user_key, name, hash_pin(pin), role, avatar, eff_cc, json.dumps(init_prog), "Lobby", now_ts),
                        )
                    ONLINE_HEARTBEAT[user_key] = time.time()
                    conn.close()
                    return self.send_json(200, {
                        "ok": True,
                        "user": {"accountKey": user_key, "usernameKey": user_key, "name": name, "role": role, "avatar": avatar, "classCode": eff_cc, "classCodes": class_entries, "progress": init_prog}
                    })
                else:
                    row = resolve_user_row(conn, name, role)
                    if row is None:
                        conn.close()
                        err_msg = (
                            "Akun Guru belum terdaftar. Pilih 'Daftar Guru' terlebih dahulu."
                            if role == "teacher"
                            else "Akun Siswa belum terdaftar. Pilih 'Daftar Siswa' terlebih dahulu."
                        )
                        return self.send_json(404, {"ok": False, "error": err_msg})
                    if row["pin_hash"] != hash_pin(pin):
                        conn.close()
                        return self.send_json(401, {"ok": False, "error": "PIN / Password salah."})
                    user_key = row["username_key"]
                    eff_role = "teacher" if row["role"] == "teacher" else "student"
                    cur_cc = clean_room_code(row["class_code"] if "class_code" in row.keys() else "")
                    eff_cc = cur_cc
                    class_entries = []
                    try:
                        prog = json.loads(row["progress_json"] or "{}")
                    except Exception:
                        prog = {}
                    if eff_role == "teacher":
                        if not eff_cc:
                            eff_cc = req_cc if len(req_cc) >= 3 else gen_class_code(conn, row["display_name"])
                        class_entries = normalize_class_entries(prog, eff_cc)
                        if not eff_cc and class_entries:
                            eff_cc = class_entries[0]["code"]
                        prog["classCodes"] = class_entries
                    elif req_cc:
                        if not find_teacher_by_class_code(conn, req_cc):
                            conn.close()
                            return self.send_json(404, {"ok": False, "error": f"Kode Kelas Guru '{req_cc}' tidak ditemukan! Kosongkan untuk memakai kelas sebelumnya."})
                        eff_cc = req_cc
                    prog["name"] = row["display_name"]
                    prog["role"] = eff_role
                    prog["classCode"] = eff_cc
                    with conn:
                        conn.execute(
                            "UPDATE users SET role = ?, class_code = ?, progress_json = ?, updated_at = ? WHERE username_key = ?",
                            (eff_role, eff_cc, json.dumps(prog), now_ts, user_key),
                        )
                    ONLINE_HEARTBEAT[user_key] = time.time()
                    conn.close()
                    return self.send_json(200, {
                        "ok": True,
                        "user": {
                            "accountKey": user_key,
                            "usernameKey": user_key,
                            "name": row["display_name"],
                            "role": eff_role,
                            "avatar": row["avatar"],
                            "classCode": eff_cc,
                            "classCodes": class_entries,
                            "progress": prog,
                        },
                    })

        if parsed.path == "/api/progress":
            name = str(data.get("name", "")).strip()
            acc_key = str(data.get("accountKey", "")).strip().lower()
            if not name and not acc_key:
                return self.send_json(400, {"ok": False, "error": "Nama kosong."})
            room_key = name.lower()
            progress = data.get("progress")
            if not isinstance(progress, dict):
                progress = {}
            p_role = "teacher" if progress.get("role") == "teacher" else ("student" if progress.get("role") == "student" else "")
            activity = str(data.get("activity", "Lobby"))[:60]
            now_ts = int(time.time())
            with LOCK:
                conn = get_db()
                u_row = resolve_user_row(conn, name, p_role, acc_key)
                user_key = u_row["username_key"] if u_row else (acc_key or room_key)
                ONLINE_HEARTBEAT[user_key] = time.time()
                with conn:
                    conn.execute(
                        "UPDATE users SET progress_json = ?, avatar = ?, last_activity = ?, updated_at = ? WHERE username_key = ?",
                        (json.dumps(progress), str(progress.get("avatar", "penjelajah")), activity, now_ts, user_key),
                    )
                for rm in WORLD_ROOMS.values():
                    if room_key and room_key in rm["players"]:
                        rm["players"][room_key]["activity"] = activity
                        rm["players"][room_key]["stars"] = calc_stars(progress)
                        rm["players"][room_key]["coins"] = int(progress.get("coins", 0))
                        rm["players"][room_key]["accuracy"] = calc_acc(progress)
                        if isinstance(progress.get("equipped"), dict):
                            rm["players"][room_key]["equipped"] = progress["equipped"]
                        rm["players"][room_key]["lastSeen"] = time.time()
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/world/create_room":
            name = str(data.get("name", "")).strip()
            if data.get("role") != "teacher" or not name:
                return self.send_json(403, {"ok": False, "error": "Hanya Guru yang dapat membuat Room Open World."})
            req_code = clean_room_code(data.get("roomCode", ""))
            if req_code and len(req_code) < 3:
                return self.send_json(400, {"ok": False, "error": "Kode Room minimal 3 karakter (huruf/angka)."})
            progress = data.get("progress") or {}
            key = name.lower()
            with LOCK:
                conn = get_db()
                rc = req_code or gen_room_code(conn)
                rc, room, _ = ensure_room(conn, rc, host_name=name, create_if_missing=True)
                existing = room["players"].get(key, {})
                room["players"][key] = {
                    "usernameKey": key,
                    "name": name,
                    "role": "teacher",
                    "avatar": str(data.get("avatar", "penjelajah")),
                    "x": existing.get("x", 50),
                    "y": existing.get("y", 57),
                    "activity": "Membuka Room Kelas",
                    "stars": calc_stars(progress),
                    "coins": int(progress.get("coins", 0)),
                    "accuracy": calc_acc(progress),
                    "emote": existing.get("emote", ""),
                    "emoteAt": existing.get("emoteAt", 0),
                    "lastSeen": time.time(),
                }
                snap = world_snapshot(conn, rc)
                conn.close()
            return self.send_json(200, snap)

        if parsed.path == "/api/world/join":
            name = str(data.get("name", "")).strip()
            if not name:
                return self.send_json(400, {"ok": False, "error": "Nama kosong."})
            rc = clean_room_code(data.get("roomCode", ""))
            if not rc:
                return self.send_json(400, {"ok": False, "error": "Masukkan Kode Room Guru terlebih dahulu."})
            key = name.lower()
            role = "teacher" if data.get("role") == "teacher" else "student"
            progress = data.get("progress") or {}

            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, host_name=name, create_if_missing=(role == "teacher"))
                if not bundle:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": f"Room '{rc}' tidak ditemukan. Minta kode yang benar dari Gurumu!"})
                rc, room, row = bundle
                prune_room(room)
                players = room["players"]
                student_count = sum(1 for k, p in players.items() if p.get("role") != "teacher" and k != key)

                if role != "teacher":
                    if row["locked"]:
                        conn.close()
                        return self.send_json(403, {"ok": False, "error": f"Room {rc} sedang dikunci sementara oleh Guru."})
                    if student_count >= int(row["max_capacity"]):
                        conn.close()
                        return self.send_json(403, {"ok": False, "error": f"Room {rc} penuh! Batas kelas saat ini: {row['max_capacity']} siswa."})

                existing = players.get(key, {})
                players[key] = {
                    "usernameKey": key,
                    "name": name,
                    "role": role,
                    "avatar": str(data.get("avatar", "penjelajah")),
                    "equipped": progress.get("equipped") if isinstance(progress.get("equipped"), dict) else existing.get("equipped", {}),
                    "x": existing.get("x", 50 if role == "teacher" else 26 + (hash(key) % 48)),
                    "y": existing.get("y", 57 if role == "teacher" else 63 + (hash(key) % 18)),
                    "activity": str(data.get("activity", "Menunggu di Plaza")),
                    "stars": calc_stars(progress),
                    "coins": int(progress.get("coins", 0)),
                    "accuracy": calc_acc(progress),
                    "emote": existing.get("emote", ""),
                    "emoteAt": existing.get("emoteAt", 0),
                    "lastSeen": time.time(),
                }
                snap = world_snapshot(conn, rc)
                conn.close()
            return self.send_json(200, snap)

        if parsed.path == "/api/world/move":
            name = str(data.get("name", "")).strip()
            rc = clean_room_code(data.get("roomCode", ""))
            key = name.lower()
            with LOCK:
                conn = get_db()
                room = WORLD_ROOMS.get(rc)
                if room and key in room["players"]:
                    p = room["players"][key]
                    if "x" in data:
                        p["x"] = max(8, min(92, float(data["x"])))
                    if "y" in data:
                        p["y"] = max(16, min(88, float(data["y"])))
                    if "activity" in data:
                        p["activity"] = str(data["activity"])[:50]
                    if data.get("emote"):
                        p["emote"] = str(data["emote"])[:6]
                        p["emoteAt"] = time.time()
                    if isinstance(data.get("equipped"), dict):
                        p["equipped"] = data["equipped"]
                    p["lastSeen"] = time.time()
                snap = world_snapshot(conn, rc)
                conn.close()
            if not snap:
                return self.send_json(404, {"ok": False, "error": "Room tidak ditemukan."})
            return self.send_json(200, snap)

        if parsed.path == "/api/world/chat":
            name = str(data.get("name", "")).strip()
            rc = clean_room_code(data.get("roomCode", ""))
            role = "teacher" if data.get("role") == "teacher" else "student"
            raw_text = str(data.get("text", "")).strip()[:120]
            if not name or not raw_text or not rc:
                return self.send_json(400, {"ok": False, "error": "Pesan atau kode room kosong."})
            clean_text, is_flagged = filter_chat_text(raw_text)
            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, create_if_missing=False)
                if not bundle:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Room tidak ditemukan."})
                rc, room, _ = bundle
                room["chat"].append({
                    "id": int(time.time() * 1000),
                    "sender": name,
                    "role": role,
                    "text": clean_text,
                    "flagged": is_flagged,
                    "time": time.strftime("%H:%M"),
                })
                if len(room["chat"]) > 50:
                    del room["chat"][:-50]
                snap = world_snapshot(conn, rc)
                conn.close()
            return self.send_json(200, snap)

        if parsed.path == "/api/world/delete_chat":
            rc = clean_room_code(data.get("roomCode", ""))
            msg_id = str(data.get("msgId", "")).strip()
            req_role = str(data.get("requesterRole", "")).strip()
            admin_ok = is_valid_admin(data.get("adminCode", ""))
            if req_role != "teacher" and not admin_ok:
                return self.send_json(403, {"ok": False, "error": "Khusus Guru atau Developer."})
            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, create_if_missing=False)
                if not bundle:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Room tidak ditemukan."})
                _, room, _ = bundle
                room["chat"] = [c for c in room.get("chat", []) if str(c.get("id", "")) != msg_id]
                snap = world_snapshot(conn, rc)
                conn.close()
            return self.send_json(200, snap)

        if parsed.path == "/api/world/leave":
            key = str(data.get("name", "")).strip().lower()
            rc = clean_room_code(data.get("roomCode", ""))
            with LOCK:
                if rc and rc in WORLD_ROOMS:
                    WORLD_ROOMS[rc]["players"].pop(key, None)
                else:
                    for rm in WORLD_ROOMS.values():
                        rm["players"].pop(key, None)
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/world/admin":
            if data.get("role") != "teacher":
                return self.send_json(403, {"ok": False, "error": "Khusus Guru."})
            rc = clean_room_code(data.get("roomCode", ""))
            action = data.get("action")
            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, create_if_missing=False)
                if not bundle:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Room tidak ditemukan."})
                rc, room, _ = bundle
                qz = room["quiz"]
                with conn:
                    if action == "announce":
                        msg = str(data.get("value", "")).strip()[:160]
                        conn.execute("UPDATE world_rooms SET announcement = ? WHERE room_code = ?", (msg, rc))
                    elif action == "lock":
                        locked = 1 if data.get("value") else 0
                        conn.execute("UPDATE world_rooms SET locked = ? WHERE room_code = ?", (locked, rc))
                    elif action == "capacity":
                        cap = max(2, min(50, int(data.get("value", 25))))
                        conn.execute("UPDATE world_rooms SET max_capacity = ? WHERE room_code = ?", (cap, rc))
                    elif action == "kick":
                        target_key = str(data.get("value", "")).strip().lower()
                        room["players"].pop(target_key, None)
                    elif action == "start_quiz":
                        val = data.get("value") if isinstance(data.get("value"), dict) else {}
                        questions = val.get("questions") if isinstance(val.get("questions"), list) else []
                        if not questions:
                            conn.close()
                            return self.send_json(400, {"ok": False, "error": "Daftar soal kuis kosong."})
                        countdown_sec = max(0.0, min(10.0, float(val.get("countdownSec", 3))))
                        qz["status"] = "active"
                        qz["topic"] = str(val.get("topic", "all"))
                        qz["startedAt"] = time.time()
                        qz["countdownEnd"] = qz["startedAt"] + countdown_sec
                        qz["questions"] = questions[:20]
                        qz["results"] = {}
                        room["chat"].append({
                            "id": int(time.time() * 1000),
                            "sender": str(data.get("name", "Guru")),
                            "role": "teacher",
                            "text": "Kuis Materi Akhir dimulai! Semangat semuanya!",
                            "time": time.strftime("%H:%M"),
                        })
                    elif action == "reset_quiz":
                        qz["status"] = "waiting"
                        qz["countdownEnd"] = 0.0
                        qz["startedAt"] = 0.0
                        qz["questions"] = []
                        qz["results"] = {}
                        for p in room["players"].values():
                            p["activity"] = "Menunggu di Plaza"
                snap = world_snapshot(conn, rc)
                conn.close()
            return self.send_json(200, snap)

        if parsed.path == "/api/world/quiz_progress":
            name = str(data.get("name", "")).strip()
            rc = clean_room_code(data.get("roomCode", ""))
            key = name.lower()
            if not key or not rc:
                return self.send_json(400, {"ok": False, "error": "Nama dan kode room diperlukan."})
            role = "teacher" if data.get("role") == "teacher" else "student"
            answered = max(0, int(data.get("answered", 0) or 0))
            correct = max(0, int(data.get("correct", 0) or 0))
            total = max(1, int(data.get("total", 8) or 8))
            score = max(0, int(data.get("score", 0) or 0))
            finished = bool(data.get("finished", False))
            avatar = str(data.get("avatar", "explorer"))
            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, create_if_missing=False)
                if not bundle:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Room tidak ditemukan."})
                rc, room, _ = bundle
                room["quiz"]["results"][key] = {
                    "name": name,
                    "role": role,
                    "avatar": avatar,
                    "answered": answered,
                    "correct": correct,
                    "total": total,
                    "score": score,
                    "finished": finished,
                    "updatedAt": time.time(),
                }
                if key in room["players"]:
                    room["players"][key]["activity"] = "Selesai Kuis!" if finished else f"Soal {min(answered + 1, total)}/{total}"
                    room["players"][key]["lastSeen"] = time.time()
                snap = world_snapshot(conn, rc)
                conn.close()
            return self.send_json(200, snap)

        if parsed.path == "/api/duel/challenge":
            rc = clean_room_code(data.get("roomCode", ""))
            name = str(data.get("name", "")).strip()
            questions = data.get("questions") if isinstance(data.get("questions"), list) else []
            if not rc or not name or not questions:
                return self.send_json(400, {"ok": False, "error": "Kode Room, nama, & soal duel diperlukan."})
            key = name.lower()
            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, create_if_missing=False)
                conn.close()
                if not bundle:
                    return self.send_json(404, {"ok": False, "error": f"Room '{rc}' tidak ditemukan."})
                rc, room, _ = bundle
                duels = room.setdefault("duels", {})
                # Replace any previous waiting duel created by same user
                for did in [k for k, v in duels.items() if v["p1"]["key"] == key and v["status"] == "waiting"]:
                    del duels[did]
                did = f"d{int(time.time() * 1000) % 10000000}"
                duel = {
                    "id": did,
                    "roomCode": rc,
                    "status": "waiting",
                    "p1": {"key": key, "name": name, "avatar": str(data.get("avatar", "penjelajah")), "equipped": data.get("equipped") or {}},
                    "p2": None,
                    "p1HP": 30,
                    "p2HP": 30,
                    "round": 1,
                    "maxRounds": 5,
                    "questions": questions[:8],
                    "submissions": {},
                    "lastClash": None,
                    "winner": "",
                    "updatedAt": time.time(),
                }
                duels[did] = duel
                view = duel_public_view(duel, key)
            return self.send_json(200, {"ok": True, "duel": view})

        if parsed.path == "/api/duel/accept":
            rc = clean_room_code(data.get("roomCode", ""))
            did = str(data.get("duelId", "")).strip()
            name = str(data.get("name", "")).strip()
            key = name.lower()
            with LOCK:
                conn = get_db()
                bundle = ensure_room(conn, rc, create_if_missing=False)
                conn.close()
                if not bundle:
                    return self.send_json(404, {"ok": False, "error": "Room tidak ditemukan."})
                _, room, _ = bundle
                duel = room.get("duels", {}).get(did)
                if not duel or duel["status"] != "waiting":
                    return self.send_json(404, {"ok": False, "error": "Tantangan sudah diambil atau dibatalkan."})
                if duel["p1"]["key"] == key:
                    return self.send_json(400, {"ok": False, "error": "Tidak bisa menantang diri sendiri."})
                duel["p2"] = {"key": key, "name": name, "avatar": str(data.get("avatar", "penjelajah")), "equipped": data.get("equipped") or {}}
                duel["status"] = "active"
                duel["round"] = 1
                duel["submissions"] = {}
                duel["updatedAt"] = time.time()
                view = duel_public_view(duel, key)
            return self.send_json(200, {"ok": True, "duel": view})

        if parsed.path == "/api/duel/submit":
            rc = clean_room_code(data.get("roomCode", ""))
            did = str(data.get("duelId", "")).strip()
            name = str(data.get("name", "")).strip()
            key = name.lower()
            rnd = int(data.get("round", 0) or 0)
            move_id = str(data.get("moveId", "lurus"))
            ans_idx = int(data.get("answerIdx", -1))
            with LOCK:
                room = WORLD_ROOMS.get(rc)
                duel = room.get("duels", {}).get(did) if room else None
                if not duel or duel["status"] != "active":
                    return self.send_json(404, {"ok": False, "error": "Sesi duel tidak aktif."})
                if rnd != duel["round"]:
                    return self.send_json(200, {"ok": True, "duel": duel_public_view(duel, key)})
                slot = "p1" if duel["p1"]["key"] == key else ("p2" if duel["p2"] and duel["p2"]["key"] == key else "")
                if not slot:
                    return self.send_json(403, {"ok": False, "error": "Bukan peserta duel ini."})
                q_idx = min(rnd - 1, len(duel["questions"]) - 1)
                q = duel["questions"][q_idx]
                duel["submissions"][slot] = {"move": move_id, "ok": (ans_idx == int(q.get("correct", -1)))}
                duel["updatedAt"] = time.time()

                if "p1" in duel["submissions"] and "p2" in duel["submissions"]:
                    s1, s2 = duel["submissions"]["p1"], duel["submissions"]["p2"]
                    beats = {"lurus": "tackle", "tackle": "silang", "silang": "lurus"}
                    m1, m2 = s1["move"], s2["move"]
                    d1 = (10 if beats.get(m1) == m2 else (6 if m1 == m2 else 4)) if s1["ok"] else 0
                    d2 = (10 if beats.get(m2) == m1 else (6 if m2 == m1 else 4)) if s2["ok"] else 0
                    duel["p2HP"] = max(0, duel["p2HP"] - d1)
                    duel["p1HP"] = max(0, duel["p1HP"] - d2)
                    duel["lastClash"] = {
                        "round": rnd, "p1Move": m1, "p2Move": m2,
                        "p1Ok": s1["ok"], "p2Ok": s2["ok"], "p1Dmg": d1, "p2Dmg": d2,
                    }
                    duel["submissions"] = {}
                    duel["round"] += 1
                    if duel["p1HP"] <= 0 or duel["p2HP"] <= 0 or duel["round"] > duel["maxRounds"]:
                        duel["status"] = "done"
                        if duel["p1HP"] > duel["p2HP"]:
                            duel["winner"] = duel["p1"]["key"]
                        elif duel["p2HP"] > duel["p1HP"]:
                            duel["winner"] = duel["p2"]["key"]
                        else:
                            duel["winner"] = "draw"
                view = duel_public_view(duel, key)
            return self.send_json(200, {"ok": True, "duel": view})

        if parsed.path == "/api/duel/cancel":
            rc = clean_room_code(data.get("roomCode", ""))
            did = str(data.get("duelId", "")).strip()
            room = WORLD_ROOMS.get(rc)
            if room and did in room.get("duels", {}):
                del room["duels"][did]
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/snakes/challenge":
            rc = clean_room_code(data.get("roomCode", "UMUM")) or "UMUM"
            name = str(data.get("name", "")).strip()
            key = name.lower()
            if not key:
                return self.send_json(400, {"ok": False, "error": "Nama pemain kosong."})
            questions = data.get("questions") if isinstance(data.get("questions"), list) else []
            with LOCK:
                old_ids = [did for did, d in SNAKES_DUELS.items() if d.get("roomCode") == rc and d.get("status") == "waiting" and d["p1"]["key"] == key]
                for oid in old_ids:
                    del SNAKES_DUELS[oid]
                did = f"sd{int(time.time() * 1000) % 10000000}"
                duel = {
                    "id": did,
                    "roomCode": rc,
                    "status": "waiting",
                    "p1": {"key": key, "name": name, "avatar": str(data.get("avatar", "penjelajah")), "equipped": data.get("equipped") or {}},
                    "p2": None,
                    "p1Pos": 1,
                    "p2Pos": 1,
                    "turn": "p1",
                    "dice": 1,
                    "rollSeq": 0,
                    "lastMover": "",
                    "lastFrom": 1,
                    "lastLand": 1,
                    "lastTreasure": None,
                    "log": f"⏳ Menunggu lawan bergabung di meja Ular Tangga ({rc})…",
                    "pendingEvent": None,
                    "clashSeq": 0,
                    "lastClash": None,
                    "questions": questions[:40],
                    "qCursor": 0,
                    "winner": "",
                    "updatedAt": time.time(),
                }
                SNAKES_DUELS[did] = duel
                view = snakes_public_view(duel, key)
            return self.send_json(200, {"ok": True, "duel": view})

        if parsed.path == "/api/snakes/accept":
            did = str(data.get("duelId", "")).strip()
            name = str(data.get("name", "")).strip()
            key = name.lower()
            with LOCK:
                d = SNAKES_DUELS.get(did)
                if not d or d["status"] != "waiting":
                    return self.send_json(404, {"ok": False, "error": "Meja sudah penuh atau dibatalkan."})
                if d["p1"]["key"] == key:
                    return self.send_json(400, {"ok": False, "error": "Tidak bisa melawan diri sendiri."})
                d["p2"] = {"key": key, "name": name, "avatar": str(data.get("avatar", "penjelajah")), "equipped": data.get("equipped") or {}}
                d["status"] = "active"
                d["turn"] = "p1"
                d["log"] = f"⚔️ Duel Ular Tangga dimulai! Giliran {d['p1']['name']} melempar dadu 3D."
                d["updatedAt"] = time.time()
                view = snakes_public_view(d, key)
            return self.send_json(200, {"ok": True, "duel": view})

        if parsed.path == "/api/snakes/roll":
            did = str(data.get("duelId", "")).strip()
            name = str(data.get("name", "")).strip()
            key = name.lower()
            with LOCK:
                d = SNAKES_DUELS.get(did)
                if not d or d["status"] != "active":
                    return self.send_json(404, {"ok": False, "error": "Pertandingan tidak aktif."})
                slot = "p1" if d["p1"]["key"] == key else ("p2" if d["p2"] and d["p2"]["key"] == key else "")
                if not slot:
                    return self.send_json(403, {"ok": False, "error": "Bukan peserta pertandingan ini."})
                if d.get("pendingEvent"):
                    return self.send_json(400, {"ok": False, "error": "Selesaikan tantangan yang sedang berjalan dulu."})
                if d["turn"] != slot:
                    return self.send_json(200, {"ok": True, "duel": snakes_public_view(d, key)})

                roll = random.randint(1, 6)
                pos_field = "p1Pos" if slot == "p1" else "p2Pos"
                opp_slot = "p2" if slot == "p1" else "p1"
                opp_pos = int(d["p2Pos"] if slot == "p1" else d["p1Pos"])
                start_pos = int(d[pos_field])
                land = min(SNAKES_SIZE, start_pos + roll)
                actor_name = d[slot]["name"]
                opp_name = (d[opp_slot] or {}).get("name", "Lawan")

                d["dice"] = roll
                d["rollSeq"] = int(d.get("rollSeq", 0)) + 1
                d["lastMover"] = slot
                d["lastFrom"] = start_pos
                d["lastLand"] = land
                d[pos_field] = land
                d["updatedAt"] = time.time()

                def next_q():
                    qs = d.get("questions") or []
                    if not qs:
                        return None
                    idx = int(d.get("qCursor", 0)) % len(qs)
                    d["qCursor"] = idx + 1
                    return qs[idx]

                if land >= SNAKES_SIZE:
                    d["status"] = "done"
                    d["winner"] = d[slot]["key"]
                    d["log"] = f"🎉 {actor_name} melempar {roll}, mencapai Petak 100 dan MENANG 1v1!"
                elif land in SNAKES_LADDERS:
                    to = SNAKES_LADDERS[land]
                    d["pendingEvent"] = {"type": "ladder", "slot": slot, "from": land, "to": to, "q": next_q()}
                    d["log"] = f"🪜 {actor_name} melempar {roll} ke kaki Tangga Petak {land}! Menjawab soal untuk naik ke Petak {to}…"
                elif land in SNAKES_SNAKES:
                    to = SNAKES_SNAKES[land]
                    d["pendingEvent"] = {"type": "snake", "slot": slot, "from": land, "to": to, "q": next_q()}
                    d["log"] = f"🐍 {actor_name} terkena Ular di Petak {land}! Menjawab untuk bertahan dari Petak {to}…"
                elif (land == opp_pos and land > 1) or (land in SNAKES_DUELS_TILES):
                    is_col = (land == opp_pos and land > 1)
                    d["pendingEvent"] = {
                        "type": "clash", "tile": land, "clashCollision": is_col,
                        "initiatorSlot": slot, "q": next_q(), "submissions": {}
                    }
                    d["log"] = (
                        f"⚔️ TABRAKAN DI PETAK {land}! {actor_name} vs {opp_name} berduel sekarang!"
                        if is_col else
                        f"⚔️ {actor_name} memicu Petak Duel {land}! {actor_name} vs {opp_name} adu jurus bersamaan!"
                    )
                else:
                    d["turn"] = opp_slot
                    if land in SNAKES_TREASURES:
                        d["lastTreasure"] = {"seq": d["rollSeq"], "slot": slot}
                        d["log"] = f"🪙 {actor_name} melempar {roll} → Petak {land} & dapat Peti Harta (+25 Koin)! Giliran {opp_name}."
                    else:
                        d["log"] = f"🎲 {actor_name} melempar dadu {roll} → Petak {land}. Giliran {opp_name}!"
                view = snakes_public_view(d, key)
            return self.send_json(200, {"ok": True, "duel": view})

        if parsed.path == "/api/snakes/answer":
            did = str(data.get("duelId", "")).strip()
            name = str(data.get("name", "")).strip()
            key = name.lower()
            ans_idx = int(data.get("answerIdx", -1))
            move_id = str(data.get("moveId", "lurus"))
            with LOCK:
                d = SNAKES_DUELS.get(did)
                if not d or d["status"] != "active":
                    return self.send_json(404, {"ok": False, "error": "Pertandingan tidak aktif."})
                pe = d.get("pendingEvent")
                if not pe:
                    return self.send_json(200, {"ok": True, "duel": snakes_public_view(d, key)})
                slot = "p1" if d["p1"]["key"] == key else ("p2" if d["p2"] and d["p2"]["key"] == key else "")
                if not slot:
                    return self.send_json(403, {"ok": False, "error": "Bukan peserta pertandingan ini."})

                opp_slot = "p2" if slot == "p1" else "p1"
                actor_name = d[slot]["name"]
                opp_name = (d[opp_slot] or {}).get("name", "Lawan")
                q = pe.get("q") or {}
                is_ok = (ans_idx == int(q.get("correct", -1)))
                d["updatedAt"] = time.time()

                if pe["type"] in ("ladder", "snake"):
                    if pe["slot"] != slot:
                        return self.send_json(200, {"ok": True, "duel": snakes_public_view(d, key)})
                    pos_field = "p1Pos" if slot == "p1" else "p2Pos"
                    if pe["type"] == "ladder":
                        if is_ok:
                            d[pos_field] = pe["to"]
                            d["log"] = f"✅ {actor_name} menjawab benar & memanjat tangga ke Petak {pe['to']}! Giliran {opp_name}."
                        else:
                            d["log"] = f"❌ {actor_name} salah menjawab di kaki Tangga Petak {pe['from']}. Giliran {opp_name}."
                    else:
                        if is_ok:
                            d["log"] = f"✅ {actor_name} menangkis Ular & bertahan di Petak {pe['from']}! Giliran {opp_name}."
                        else:
                            d[pos_field] = pe["to"]
                            d["log"] = f"❌ {actor_name} tergelincir ular ke Petak {pe['to']}! Giliran {opp_name}."
                    d["pendingEvent"] = None
                    if int(d[pos_field]) >= SNAKES_SIZE:
                        d["status"] = "done"
                        d["winner"] = d[slot]["key"]
                        d["log"] = f"🎉 {actor_name} mencapai Petak 100 dan MENANG 1v1!"
                    else:
                        d["turn"] = opp_slot
                elif pe["type"] == "clash":
                    subs = pe.setdefault("submissions", {})
                    subs[slot] = {"move": move_id, "ok": is_ok}
                    if "p1" in subs and "p2" in subs:
                        s1, s2 = subs["p1"], subs["p2"]
                        beats = {"lurus": "tackle", "tackle": "silang", "silang": "lurus"}
                        m1, m2 = s1["move"], s2["move"]
                        p1_dmg = (10 if beats.get(m1) == m2 else (6 if m1 == m2 else 4)) if s1["ok"] else 0
                        p2_dmg = (10 if beats.get(m2) == m1 else (6 if m2 == m1 else 4)) if s2["ok"] else 0
                        winner_slot = "draw"
                        note = f"🤝 Duel Petak {pe['tile']} imbang ({d['p1']['name']} vs {d['p2']['name']})! Posisi tetap."
                        if p1_dmg > p2_dmg:
                            winner_slot = "p1"
                            d["p1Pos"] = min(99, int(d["p1Pos"]) + 3)
                            d["p2Pos"] = max(1, int(d["p2Pos"]) - 3)
                            note = f"⚔️ {d['p1']['name']} MENANG Duel Petak {pe['tile']}! Maju +3 ({d['p1Pos']}) & dorong {d['p2']['name']} -3 ({d['p2Pos']})!"
                        elif p2_dmg > p1_dmg:
                            winner_slot = "p2"
                            d["p2Pos"] = min(99, int(d["p2Pos"]) + 3)
                            d["p1Pos"] = max(1, int(d["p1Pos"]) - 3)
                            note = f"⚔️ {d['p2']['name']} MENANG Duel Petak {pe['tile']}! Maju +3 ({d['p2Pos']}) & dorong {d['p1']['name']} -3 ({d['p1Pos']})!"
                        d["clashSeq"] = int(d.get("clashSeq", 0)) + 1
                        d["lastClash"] = {
                            "seq": d["clashSeq"], "tile": pe["tile"],
                            "p1Move": m1, "p2Move": m2, "p1Ok": s1["ok"], "p2Ok": s2["ok"],
                            "p1Dmg": p1_dmg, "p2Dmg": p2_dmg, "winnerSlot": winner_slot, "note": note
                        }
                        d["pendingEvent"] = None
                        d["turn"] = "p2" if pe.get("initiatorSlot") == "p1" else "p1"
                        d["log"] = note
                view = snakes_public_view(d, key)
            return self.send_json(200, {"ok": True, "duel": view})

        if parsed.path == "/api/snakes/cancel":
            did = str(data.get("duelId", "")).strip()
            with LOCK:
                SNAKES_DUELS.pop(did, None)
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/global_chat/send":
            name = str(data.get("name", "")).strip()[:30]
            raw_text = str(data.get("text", "")).strip()[:180]
            if not name or not raw_text:
                return self.send_json(400, {"ok": False, "error": "Nama atau isi pesan kosong."})
            clean_text, is_flagged = filter_chat_text(raw_text)
            acc_key = str(data.get("accountKey", "")).strip().lower()
            role = "teacher" if data.get("role") == "teacher" else "student"
            avatar = str(data.get("avatar", "penjelajah")).strip()[:30] or "penjelajah"
            photo_url = str(data.get("photoUrl", "")).strip()[:40000]
            mid = f"gc{int(time.time() * 1000)}_{random.randint(100, 999)}"
            now_ms = int(time.time() * 1000)
            with LOCK:
                conn = get_db()
                u_row = resolve_user_row(conn, name, role, acc_key)
                key = u_row["username_key"] if u_row else (acc_key or name.lower())
                if u_row:
                    role = u_row["role"] or role
                    name = u_row["display_name"] or name
                    if not photo_url:
                        try:
                            photo_url = str(json.loads(u_row["progress_json"] or "{}").get("photoUrl", "") or "")[:40000]
                        except Exception:
                            pass
                with conn:
                    conn.execute(
                        "INSERT INTO global_chat (id, username_key, display_name, role, avatar, photo_url, class_code, text, flagged, created_at) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        (mid, key, name, role, avatar, photo_url, "", clean_text, 1 if is_flagged else 0, now_ms),
                    )
                    conn.execute(
                        "DELETE FROM global_chat WHERE id NOT IN (SELECT id FROM global_chat ORDER BY created_at DESC LIMIT 100)"
                    )
                msgs = fetch_global_chat(conn)
                conn.close()
            return self.send_json(200, {"ok": True, "messages": msgs, "flagged": is_flagged})

        if parsed.path == "/api/global_chat/delete":
            msg_id = str(data.get("msgId", "")).strip()
            req_name = str(data.get("requesterName", "")).strip()
            req_acc = str(data.get("requesterKey", "")).strip().lower()
            req_key = req_acc or req_name.lower()
            req_role = str(data.get("requesterRole", "")).strip()
            admin_ok = is_valid_admin(data.get("adminCode", ""))
            if not msg_id or (not req_key and not admin_ok):
                return self.send_json(400, {"ok": False, "error": "Data tidak lengkap."})
            with LOCK:
                conn = get_db()
                u_row = resolve_user_row(conn, req_name, "teacher" if req_role == "teacher" else "", req_acc) if req_key else None
                is_teacher = (u_row and u_row["role"] == "teacher") or (req_role == "teacher" and not u_row)
                if not is_teacher and not admin_ok:
                    conn.close()
                    return self.send_json(403, {"ok": False, "error": "Hanya Guru atau Developer yang dapat menghapus pesan global."})
                with conn:
                    conn.execute("DELETE FROM global_chat WHERE id = ?", (msg_id,))
                msgs = fetch_global_chat(conn)
                conn.close()
            return self.send_json(200, {"ok": True, "messages": msgs})

        if parsed.path == "/api/custom_quizzes/create":
            title = str(data.get("title", "")).strip()[:80]
            topic = str(data.get("topic", "all")).strip()
            if topic not in VALID_TOPICS:
                topic = "all"
            author_name = str(data.get("authorName", "")).strip()[:30]
            author_acc = str(data.get("authorKey", "")).strip().lower()
            author_base = author_name.lower()
            req_role_hint = str(data.get("authorRole", "")).strip()
            req_code = clean_room_code(data.get("quizCode", ""))
            want_bank = bool(data.get("inClassBank", False))
            raw_qs = data.get("questions") if isinstance(data.get("questions"), list) else []

            if len(title) < 3:
                return self.send_json(400, {"ok": False, "error": "Judul tantangan minimal 3 karakter."})
            if not author_base and not author_acc:
                return self.send_json(400, {"ok": False, "error": "Nama pembuat kosong."})
            if req_code and len(req_code) < 3:
                return self.send_json(400, {"ok": False, "error": "Kode tantangan minimal 3 karakter."})

            clean_qs = []
            for q in raw_qs[:15]:
                if not isinstance(q, dict):
                    continue
                qtext = str(q.get("text", "")).strip()[:300]
                opts = q.get("options") if isinstance(q.get("options"), list) else []
                opts = [str(o).strip()[:120] for o in opts[:4]]
                try:
                    corr = int(q.get("correct", 0))
                except Exception:
                    corr = 0
                expl = str(q.get("explanation", "")).strip()[:240]
                qtop = str(q.get("topic", topic)).strip()
                if qtop not in VALID_TOPICS:
                    qtop = topic
                if qtext and len(opts) == 4 and all(opts) and 0 <= corr <= 3:
                    clean_qs.append({
                        "text": qtext,
                        "options": opts,
                        "correct": corr,
                        "explanation": expl or f"Jawaban tepat adalah {opts[corr]}.",
                        "topic": qtop,
                    })

            if not clean_qs:
                return self.send_json(400, {"ok": False, "error": "Minimal 1 soal lengkap (pertanyaan + 4 pilihan jawaban)."})

            with LOCK:
                conn = get_db()
                u_row = resolve_user_row(conn, author_name, req_role_hint, author_acc)
                author_key = u_row["username_key"] if u_row else (author_acc or author_base)
                actual_role = u_row["role"] if u_row else ("teacher" if req_role_hint == "teacher" else "student")
                disp_name = u_row["display_name"] if u_row else author_name
                in_bank = 1 if (actual_role == "teacher" and want_bank) else 0

                if req_code and conn.execute("SELECT 1 FROM custom_quizzes WHERE quiz_code = ?", (req_code,)).fetchone():
                    conn.close()
                    return self.send_json(409, {"ok": False, "error": f"Kode '{req_code}' sudah terpakai. Kosongkan kode untuk buat otomatis!"})

                qc = req_code or gen_quiz_code(conn)
                now_ts = int(time.time())
                with conn:
                    conn.execute(
                        "INSERT INTO custom_quizzes (quiz_code, title, topic, author_key, author_name, author_role, in_class_bank, questions_json, plays_json, created_at) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)",
                        (qc, title, topic, author_key, disp_name, actual_role, in_bank, json.dumps(clean_qs, ensure_ascii=False), now_ts),
                    )
                row = conn.execute("SELECT * FROM custom_quizzes WHERE quiz_code = ?", (qc,)).fetchone()
                conn.close()
            return self.send_json(200, {"ok": True, "quiz": quiz_row_to_dict(row)})

        if parsed.path == "/api/custom_quizzes/play":
            qc = clean_room_code(data.get("quizCode", ""))
            name = str(data.get("name", "")).strip()[:30]
            if not qc or not name:
                return self.send_json(400, {"ok": False, "error": "Kode kuis dan nama diperlukan."})
            score = max(0, int(data.get("score", 0) or 0))
            total = max(1, int(data.get("total", 1) or 1))
            with LOCK:
                conn = get_db()
                row = conn.execute("SELECT * FROM custom_quizzes WHERE quiz_code = ?", (qc,)).fetchone()
                if not row:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Kuis tidak ditemukan."})
                try:
                    plays = json.loads(row["plays_json"] or "[]")
                except Exception:
                    plays = []
                if not isinstance(plays, list):
                    plays = []
                key = name.lower()
                plays = [p for p in plays if str(p.get("key", "")).lower() != key]
                plays.insert(0, {
                    "key": key,
                    "name": name,
                    "score": score,
                    "total": total,
                    "playedAt": int(time.time()),
                })
                plays = plays[:50]
                with conn:
                    conn.execute("UPDATE custom_quizzes SET plays_json = ? WHERE quiz_code = ?", (json.dumps(plays, ensure_ascii=False), qc))
                updated = conn.execute("SELECT * FROM custom_quizzes WHERE quiz_code = ?", (qc,)).fetchone()
                conn.close()
            return self.send_json(200, {"ok": True, "quiz": quiz_row_to_dict(updated)})

        if parsed.path == "/api/custom_quizzes/delete":
            qc = clean_room_code(data.get("quizCode", ""))
            req_raw_name = str(data.get("name", "")).strip()
            req_base = req_raw_name.lower()
            req_acc = str(data.get("accountKey", "")).strip().lower()
            req_role_hint = str(data.get("role", "")).strip()
            if not qc or (not req_base and not req_acc):
                return self.send_json(400, {"ok": False, "error": "Data penghapusan tidak lengkap."})
            with LOCK:
                conn = get_db()
                row = conn.execute("SELECT author_key FROM custom_quizzes WHERE quiz_code = ?", (qc,)).fetchone()
                if not row:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Kuis tidak ditemukan."})
                u_row = resolve_user_row(conn, req_raw_name, req_role_hint, req_acc)
                req_key = u_row["username_key"] if u_row else (req_acc or req_base)
                is_teacher = (u_row and u_row["role"] == "teacher") or req_role_hint == "teacher"
                if row["author_key"] not in (req_key, req_base) and not is_teacher:
                    conn.close()
                    return self.send_json(403, {"ok": False, "error": "Hanya pembuat atau Guru yang dapat menghapus tantangan ini."})
                with conn:
                    conn.execute("DELETE FROM custom_quizzes WHERE quiz_code = ?", (qc,))
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/user/join_class":
            name = str(data.get("name", "")).strip()
            acc_key = str(data.get("accountKey", "")).strip().lower()
            cc = clean_room_code(data.get("classCode", ""))
            if not acc_key and not name:
                return self.send_json(400, {"ok": False, "error": "Nama akun tidak ditemukan."})
            with LOCK:
                conn = get_db()
                row = resolve_user_row(conn, name, "student", acc_key) or resolve_user_row(conn, name, "", acc_key)
                if not row:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Akun tidak ditemukan."})
                user_key = row["username_key"]
                if cc:
                    if not find_teacher_by_class_code(conn, cc):
                        conn.close()
                        return self.send_json(404, {"ok": False, "error": f"Kode Kelas Guru '{cc}' tidak ditemukan."})
                try:
                    prog = json.loads(row["progress_json"] or "{}")
                except Exception:
                    prog = {}
                prog["classCode"] = cc
                with conn:
                    conn.execute("UPDATE users SET class_code = ?, progress_json = ? WHERE username_key = ?", (cc, json.dumps(prog), user_key))
                conn.close()
            return self.send_json(200, {"ok": True, "classCode": cc})

        if parsed.path == "/api/teacher/classes":
            name = str(data.get("name", "")).strip()
            acc_key = str(data.get("accountKey", "")).strip().lower()
            action = str(data.get("action", "")).strip()
            cc = clean_room_code(data.get("classCode", ""))
            lbl = str(data.get("label", "")).strip()[:24]
            if not acc_key and not name:
                return self.send_json(400, {"ok": False, "error": "Nama akun guru tidak ditemukan."})
            with LOCK:
                conn = get_db()
                row = resolve_user_row(conn, name, "teacher", acc_key)
                if not row or row["role"] != "teacher":
                    conn.close()
                    return self.send_json(403, {"ok": False, "error": "Khusus akun Guru."})
                user_key = row["username_key"]
                try:
                    prog = json.loads(row["progress_json"] or "{}")
                except Exception:
                    prog = {}
                cur_cc = clean_room_code(row["class_code"] if "class_code" in row.keys() else "")
                entries = normalize_class_entries(prog, cur_cc)
                active_cc = cur_cc or (entries[0]["code"] if entries else "")

                if action == "add":
                    if len(entries) >= 15:
                        conn.close()
                        return self.send_json(400, {"ok": False, "error": "Maksimal 15 kelas per akun Guru."})
                    new_code = cc
                    if new_code:
                        if len(new_code) < 3:
                            conn.close()
                            return self.send_json(400, {"ok": False, "error": "Kode Kelas minimal 3 karakter."})
                        if any(e["code"] == new_code for e in entries) or find_teacher_by_class_code(conn, new_code):
                            conn.close()
                            return self.send_json(409, {"ok": False, "error": f"Kode Kelas '{new_code}' sudah terpakai."})
                    else:
                        new_code = gen_class_code(conn, lbl or row["display_name"] or name)
                    entries.append({"code": new_code, "label": lbl or f"Kelas {len(entries) + 1}"})
                    active_cc = new_code
                elif action == "select":
                    if not any(e["code"] == cc for e in entries):
                        conn.close()
                        return self.send_json(404, {"ok": False, "error": "Kode Kelas tidak dimiliki akun ini."})
                    active_cc = cc
                elif action == "rename":
                    if len(lbl) < 2:
                        conn.close()
                        return self.send_json(400, {"ok": False, "error": "Nama kelas minimal 2 karakter."})
                    entries = [{"code": e["code"], "label": lbl if e["code"] == cc else e["label"]} for e in entries]
                elif action == "delete":
                    if len(entries) <= 1:
                        conn.close()
                        return self.send_json(400, {"ok": False, "error": "Minimal harus ada 1 kelas aktif."})
                    entries = [e for e in entries if e["code"] != cc]
                    if active_cc == cc:
                        active_cc = entries[0]["code"] if entries else ""
                else:
                    conn.close()
                    return self.send_json(400, {"ok": False, "error": "Aksi kelas tidak dikenal."})

                prog["classCode"] = active_cc
                prog["classCodes"] = entries
                with conn:
                    conn.execute(
                        "UPDATE users SET class_code = ?, progress_json = ? WHERE username_key = ?",
                        (active_cc, json.dumps(prog), user_key),
                    )
                conn.close()
            return self.send_json(200, {"ok": True, "classCode": active_cc, "classCodes": entries})

        if parsed.path == "/api/user/delete":
            target_key = str(data.get("targetKey", "")).strip().lower()
            req_name = str(data.get("requesterName", "")).strip()
            req_acc = str(data.get("requesterKey", "")).strip().lower()
            req_key = req_acc or req_name.lower()
            req_role = str(data.get("requesterRole", "student")).strip().lower()
            req_pin = str(data.get("requesterPin", "")).strip()
            req_cc = clean_room_code(data.get("requesterClassCode", ""))
            if not target_key or not req_key:
                return self.send_json(400, {"ok": False, "error": "Data akun tidak lengkap."})
            with LOCK:
                conn = get_db()
                req_resolved = resolve_user_row(conn, req_name, req_role, req_acc)
                t_row = conn.execute("SELECT * FROM users WHERE username_key = ?", (target_key,)).fetchone()
                if not t_row and target_key == req_key and req_resolved:
                    t_row = req_resolved
                    target_key = t_row["username_key"]
                if not t_row:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Akun tidak ditemukan."})
                if target_key == req_key or (req_resolved and req_resolved["username_key"] == target_key):
                    if t_row["pin_hash"] != hash_pin(req_pin):
                        conn.close()
                        return self.send_json(403, {"ok": False, "error": "PIN / Password konfirmasi salah."})
                elif req_role == "teacher":
                    u_row = resolve_user_row(conn, req_name, "teacher", req_acc)
                    if not u_row or u_row["role"] != "teacher":
                        conn.close()
                        return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
                    if t_row["role"] != "student":
                        conn.close()
                        return self.send_json(403, {"ok": False, "error": "Guru hanya dapat menghapus akun siswa."})
                    allowed = teacher_owned_codes(u_row)
                    if req_cc:
                        allowed.add(req_cc)
                    t_cc = clean_room_code(t_row["class_code"] or "")
                    if allowed and t_cc not in allowed:
                        conn.close()
                        return self.send_json(403, {"ok": False, "error": "Siswa bukan anggota kelas Anda."})
                else:
                    conn.close()
                    return self.send_json(403, {"ok": False, "error": "Tidak diizinkan menghapus akun lain."})
                t_role = "teacher" if t_row["role"] == "teacher" else "student"
                t_base = str(t_row["display_name"] or target_key).strip().lower()
                with conn:
                    conn.execute("DELETE FROM users WHERE username_key = ?", (target_key,))
                ONLINE_HEARTBEAT.pop(target_key, None)
                for rm in WORLD_ROOMS.values():
                    rm["players"].pop(target_key, None)
                    p = rm["players"].get(t_base)
                    if p and (("teacher" if p.get("role") == "teacher" else "student") == t_role):
                        rm["players"].pop(t_base, None)
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/presence":
            name = str(data.get("name", "")).strip()
            acc_key = str(data.get("accountKey", "")).strip().lower()
            p_role = str(data.get("role", "")).strip().lower()
            if not acc_key and not name:
                return self.send_json(400, {"ok": False, "error": "Nama kosong."})
            online = bool(data.get("online", True))
            activity = str(data.get("activity", "")).strip()[:60]
            with LOCK:
                conn = get_db()
                u_row = resolve_user_row(conn, name, p_role if p_role in ("teacher", "student") else "", acc_key)
                key = u_row["username_key"] if u_row else acc_key
                if key:
                    if online:
                        ONLINE_HEARTBEAT[key] = time.time()
                        if activity and u_row:
                            with conn:
                                conn.execute(
                                    "UPDATE users SET last_activity = ?, updated_at = ? WHERE username_key = ?",
                                    (activity, int(time.time()), key),
                                )
                    else:
                        ONLINE_HEARTBEAT.pop(key, None)
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/world/delete_room":
            req_name = str(data.get("name", "")).strip()
            req_key = req_name.lower()
            if data.get("role") != "teacher" or not req_key:
                return self.send_json(403, {"ok": False, "error": "Khusus Guru."})
            clean_empty = bool(data.get("cleanEmpty", False))
            rc = clean_room_code(data.get("roomCode", ""))
            deleted = []
            with LOCK:
                conn = get_db()
                if clean_empty:
                    rows = conn.execute("SELECT room_code, host_name FROM world_rooms").fetchall()
                    for r in rows:
                        if r["host_name"].strip().lower() != req_key:
                            continue
                        code = r["room_code"]
                        rm = WORLD_ROOMS.get(code)
                        if rm:
                            prune_room(rm)
                            sc = sum(1 for p in rm["players"].values() if p.get("role") != "teacher")
                            if sc > 0:
                                continue
                        WORLD_ROOMS.pop(code, None)
                        with conn:
                            conn.execute("DELETE FROM world_rooms WHERE room_code = ?", (code,))
                        deleted.append(code)
                elif rc:
                    WORLD_ROOMS.pop(rc, None)
                    with conn:
                        conn.execute("DELETE FROM world_rooms WHERE room_code = ?", (rc,))
                    deleted.append(rc)
                conn.close()
            return self.send_json(200, {"ok": True, "deleted": deleted})

        if parsed.path == "/api/admin/verify":
            if is_valid_admin(data.get("adminCode", "")):
                return self.send_json(200, {"ok": True})
            return self.send_json(403, {"ok": False, "error": "Kode Developer salah."})

        if parsed.path == "/api/admin/overview":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            with LOCK:
                conn = get_db()
                u_rows = conn.execute("SELECT * FROM users ORDER BY updated_at DESC").fetchall()
                online_acc, online_pairs = collect_room_online_markers()
                now_hb = time.time()
                users_out = []
                for r in u_rows:
                    try:
                        prog = json.loads(r["progress_json"] or "{}")
                    except Exception:
                        prog = {}
                    uk = r["username_key"]
                    is_online = is_user_online_in_rooms(uk, r["display_name"], r["role"], online_acc, online_pairs) or ((now_hb - ONLINE_HEARTBEAT.get(uk, 0)) <= 90)
                    users_out.append({
                        "usernameKey": uk,
                        "name": r["display_name"],
                        "role": r["role"],
                        "avatar": r["avatar"],
                        "classCode": clean_room_code(r["class_code"] if "class_code" in r.keys() else ""),
                        "progress": prog,
                        "lastActivity": r["last_activity"] or "-",
                        "updatedAt": int(r["updated_at"] or 0),
                        "lastSeenAt": int(ONLINE_HEARTBEAT.get(uk, r["updated_at"] or 0)),
                        "online": is_online,
                    })
                rm_rows = conn.execute("SELECT * FROM world_rooms ORDER BY created_at DESC").fetchall()
                rooms_out = []
                for rr in rm_rows:
                    rc = rr["room_code"]
                    rm = WORLD_ROOMS.get(rc)
                    sc = sum(1 for p in rm["players"].values() if p.get("role") != "teacher") if rm else 0
                    rooms_out.append({
                        "roomCode": rc, "hostName": rr["host_name"], "studentCount": sc,
                        "maxCapacity": int(rr["max_capacity"]), "locked": bool(rr["locked"]),
                        "createdAt": int(rr["created_at"] or 0)
                    })
                q_rows = conn.execute("SELECT * FROM custom_quizzes ORDER BY created_at DESC LIMIT 60").fetchall()
                quizzes_out = [quiz_row_to_dict(qr) for qr in q_rows]
                n_rows = conn.execute("SELECT * FROM system_notices ORDER BY created_at DESC").fetchall()
                notices_out = [{
                    "id": nr["id"], "category": nr["category"], "title": nr["title"],
                    "text": nr["text"], "active": bool(nr["active"]), "createdAt": int(nr["created_at"] or 0)
                } for nr in n_rows]
                snakes_out = [{
                    "id": did, "roomCode": d.get("roomCode", ""), "status": d.get("status", ""),
                    "p1Name": (d.get("p1") or {}).get("name", ""), "p2Name": (d.get("p2") or {}).get("name", ""),
                    "updatedAt": int(d.get("updatedAt", 0) or 0)
                } for did, d in SNAKES_DUELS.items()]
                chat_out = fetch_global_chat(conn)
                active_tc = get_active_teacher_code(conn)
                active_ac = get_active_admin_code(conn)
                conn.close()
            return self.send_json(200, {
                "ok": True, "users": users_out, "rooms": rooms_out, "quizzes": quizzes_out,
                "notices": notices_out, "snakesDuels": snakes_out, "globalChat": chat_out,
                "teacherCode": active_tc, "adminCode": active_ac,
            })

        if parsed.path == "/api/admin/delete_user":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            target_key = str(data.get("targetKey", "")).strip().lower()
            if not target_key:
                return self.send_json(400, {"ok": False, "error": "Target kosong."})
            with LOCK:
                conn = get_db()
                t_row = conn.execute("SELECT role, display_name FROM users WHERE username_key = ?", (target_key,)).fetchone()
                with conn:
                    conn.execute("DELETE FROM users WHERE username_key = ?", (target_key,))
                ONLINE_HEARTBEAT.pop(target_key, None)
                t_role = "teacher" if (t_row and t_row["role"] == "teacher") else "student"
                t_base = str((t_row and t_row["display_name"]) or target_key).strip().lower()
                for rm in WORLD_ROOMS.values():
                    rm["players"].pop(target_key, None)
                    p = rm["players"].get(t_base)
                    if p and (("teacher" if p.get("role") == "teacher" else "student") == t_role):
                        rm["players"].pop(t_base, None)
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/admin/update_user":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            target_key = str(data.get("targetKey", "")).strip().lower()
            with LOCK:
                conn = get_db()
                row = conn.execute("SELECT * FROM users WHERE username_key = ?", (target_key,)).fetchone()
                if not row:
                    conn.close()
                    return self.send_json(404, {"ok": False, "error": "Akun tidak ditemukan."})
                try:
                    prog = json.loads(row["progress_json"] or "{}")
                except Exception:
                    prog = {}
                new_role = row["role"]
                if data.get("role") in ("student", "teacher"):
                    new_role = data["role"]
                    prog["role"] = new_role
                new_cc = clean_room_code(row["class_code"] or "")
                if "classCode" in data:
                    new_cc = clean_room_code(data.get("classCode", ""))
                    prog["classCode"] = new_cc
                coins_delta = int(data.get("coinsDelta", 0) or 0)
                if coins_delta:
                    prog["coins"] = max(0, int(prog.get("coins", 0) or 0) + coins_delta)
                with conn:
                    conn.execute(
                        "UPDATE users SET role = ?, class_code = ?, progress_json = ? WHERE username_key = ?",
                        (new_role, new_cc, json.dumps(prog), target_key),
                    )
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/admin/notice_save":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            nid = str(data.get("id", "")).strip() or f"nt{int(time.time() * 1000)}"
            cat = str(data.get("category", "info")).strip()
            if cat not in ("update", "ban", "info", "maint"):
                cat = "info"
            title = str(data.get("title", "")).strip()[:80]
            text = str(data.get("text", "")).strip()[:300]
            active = 1 if data.get("active", True) else 0
            if not nid or (not title and not text):
                return self.send_json(400, {"ok": False, "error": "Judul atau isi pengumuman kosong."})
            with LOCK:
                conn = get_db()
                ex = conn.execute("SELECT id FROM system_notices WHERE id = ?", (nid,)).fetchone()
                with conn:
                    if ex:
                        conn.execute(
                            "UPDATE system_notices SET category = ?, title = ?, text = ?, active = ? WHERE id = ?",
                            (cat, title, text, active, nid),
                        )
                    else:
                        conn.execute(
                            "INSERT INTO system_notices (id, category, title, text, active, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                            (nid, cat, title, text, active, int(time.time())),
                        )
                conn.close()
            return self.send_json(200, {"ok": True, "id": nid})

        if parsed.path == "/api/admin/notice_delete":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            nid = str(data.get("noticeId", "")).strip()
            with LOCK:
                conn = get_db()
                with conn:
                    conn.execute("DELETE FROM system_notices WHERE id = ?", (nid,))
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/admin/clear_global_chat":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            with LOCK:
                conn = get_db()
                with conn:
                    conn.execute("DELETE FROM global_chat")
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/admin/delete_room":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            rc = clean_room_code(data.get("roomCode", ""))
            with LOCK:
                WORLD_ROOMS.pop(rc, None)
                conn = get_db()
                with conn:
                    conn.execute("DELETE FROM world_rooms WHERE room_code = ?", (rc,))
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/admin/delete_quiz":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            qc = clean_room_code(data.get("quizCode", ""))
            with LOCK:
                conn = get_db()
                with conn:
                    conn.execute("DELETE FROM custom_quizzes WHERE quiz_code = ?", (qc,))
                conn.close()
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/admin/delete_snakes":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            did = str(data.get("duelId", "")).strip()
            with LOCK:
                SNAKES_DUELS.pop(did, None)
            return self.send_json(200, {"ok": True})

        if parsed.path == "/api/admin/set_teacher_code":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            next_tc = clean_teacher_code(data.get("teacherCode", ""))
            if len(next_tc) < 4:
                return self.send_json(400, {"ok": False, "error": "Kode Guru minimal 4 karakter (huruf/angka)."})
            with LOCK:
                conn = get_db()
                saved_tc = set_active_teacher_code(conn, next_tc)
                conn.close()
            return self.send_json(200, {"ok": True, "teacherCode": saved_tc})

        if parsed.path == "/api/admin/set_admin_code":
            if not is_valid_admin(data.get("adminCode", "")):
                return self.send_json(403, {"ok": False, "error": "Akses ditolak."})
            next_ac = clean_teacher_code(data.get("newAdminCode", ""))
            if len(next_ac) < 4:
                return self.send_json(400, {"ok": False, "error": "Kode Developer minimal 4 karakter (huruf/angka)."})
            with LOCK:
                conn = get_db()
                saved_ac = set_config_code(conn, "admin_code", next_ac)
                conn.close()
            return self.send_json(200, {"ok": True, "adminCode": saved_ac})

        return self.send_json(404, {"ok": False, "error": "Endpoint tidak ditemukan."})


def duel_public_view(duel: dict, viewer_key: str) -> dict:
    q_idx = min(max(0, duel["round"] - 1), max(0, len(duel["questions"]) - 1))
    my_slot = "p1" if duel["p1"]["key"] == viewer_key else ("p2" if duel["p2"] and duel["p2"]["key"] == viewer_key else "")
    return {
        "id": duel["id"],
        "roomCode": duel["roomCode"],
        "status": duel["status"],
        "p1": duel["p1"],
        "p2": duel["p2"],
        "p1HP": duel["p1HP"],
        "p2HP": duel["p2HP"],
        "round": duel["round"],
        "maxRounds": duel["maxRounds"],
        "question": duel["questions"][q_idx] if duel["questions"] and duel["status"] == "active" else None,
        "mySubmitted": bool(my_slot and my_slot in duel.get("submissions", {})),
        "lastClash": duel["lastClash"],
        "winner": duel["winner"],
        "updatedAt": duel["updatedAt"],
    }


def snakes_public_view(duel: dict, viewer_key: str) -> dict:
    my_slot = "p1" if duel["p1"]["key"] == viewer_key else ("p2" if duel["p2"] and duel["p2"]["key"] == viewer_key else "")
    pe = duel.get("pendingEvent")
    clash_sub = bool(pe and pe.get("type") == "clash" and my_slot and my_slot in pe.get("submissions", {}))
    return {
        "id": duel["id"],
        "roomCode": duel["roomCode"],
        "status": duel["status"],
        "p1": duel["p1"],
        "p2": duel["p2"],
        "p1Pos": int(duel.get("p1Pos", 1)),
        "p2Pos": int(duel.get("p2Pos", 1)),
        "turn": duel.get("turn", "p1"),
        "dice": int(duel.get("dice", 1)),
        "rollSeq": int(duel.get("rollSeq", 0)),
        "lastMover": duel.get("lastMover", ""),
        "lastFrom": int(duel.get("lastFrom", 1)),
        "lastLand": int(duel.get("lastLand", 1)),
        "lastTreasure": duel.get("lastTreasure"),
        "log": duel.get("log", ""),
        "pendingEvent": {
            "type": pe.get("type"),
            "slot": pe.get("slot", ""),
            "initiatorSlot": pe.get("initiatorSlot", ""),
            "from": pe.get("from") or pe.get("tile") or 1,
            "to": pe.get("to") or 1,
            "tile": pe.get("tile") or pe.get("from") or 1,
            "clashCollision": bool(pe.get("clashCollision")),
            "q": pe.get("q"),
            "mySubmitted": clash_sub,
        } if pe else None,
        "clashSeq": int(duel.get("clashSeq", 0)),
        "lastClash": duel.get("lastClash"),
        "winner": duel.get("winner", ""),
        "updatedAt": duel["updatedAt"],
    }


def calc_stars(progress: dict) -> int:
    stars_map = progress.get("islandStars") or {}
    total = 0
    if isinstance(stars_map, dict):
        for v in stars_map.values():
            if isinstance(v, dict):
                total += sum(int(x) for x in v.values())
    return total


def calc_acc(progress: dict) -> int:
    ans = int(progress.get("totalAnswered", 0) or 0)
    cor = int(progress.get("totalCorrect", 0) or 0)
    return round((cor / ans) * 100) if ans > 0 else 0


def compute_global_rank_map(conn) -> dict:
    rows = conn.execute("SELECT username_key, progress_json FROM users WHERE role = 'student'").fetchall()
    scored = []
    for r in rows:
        try:
            prog = json.loads(r["progress_json"] or "{}")
        except Exception:
            prog = {}
        stars = calc_stars(prog)
        cor = int(prog.get("totalCorrect", 0) or 0)
        streak = int(prog.get("bestStreak", 0) or 0)
        scored.append((r["username_key"], stars * 100 + cor * 15 + streak * 10, stars, cor))
    scored.sort(key=lambda x: (-x[1], -x[2], -x[3]))
    return {item[0]: idx + 1 for idx, item in enumerate(scored)}


def fetch_global_chat(conn) -> list:
    rank_map = compute_global_rank_map(conn)
    photo_rows = conn.execute("SELECT username_key, progress_json FROM users").fetchall()
    photo_map = {}
    for pr in photo_rows:
        try:
            photo_map[pr["username_key"]] = str(json.loads(pr["progress_json"] or "{}").get("photoUrl", "") or "")
        except Exception:
            pass
    rows = conn.execute("SELECT * FROM global_chat ORDER BY created_at DESC LIMIT 60").fetchall()
    rows.reverse()
    out = []
    for r in rows:
        uk = r["username_key"]
        ts_sec = float(r["created_at"] or 0) / 1000.0
        time_str = time.strftime("%H:%M", time.localtime(ts_sec)) if ts_sec > 0 else ""
        out.append({
            "id": r["id"],
            "key": uk,
            "name": r["display_name"],
            "role": r["role"],
            "avatar": r["avatar"],
            "photoUrl": photo_map.get(uk) or r["photo_url"] or "",
            "rank": 0 if r["role"] == "teacher" else int(rank_map.get(uk, 0)),
            "text": r["text"],
            "flagged": bool(r["flagged"] if "flagged" in r.keys() else 0),
            "time": time_str,
            "createdAt": int(r["created_at"] or 0),
        })
    return out


if __name__ == "__main__":
    init_db()
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8911
    server = ThreadingHTTPServer(("0.0.0.0", port), MathQuestHandler)
    print(f"MathQuest Server + SQLite Database aktif di http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer dihentikan.")
