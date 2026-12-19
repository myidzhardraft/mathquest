// ═══════════════════════════════════════════════════════════════════
// MathQuest: Unified Backend Sync Layer (Firebase Firestore + Server Fallback)
// Menggunakan Firebase Firestore bila firebase-config.js terisi, atau API lokal server.py
// ═══════════════════════════════════════════════════════════════════

(function () {
  const DEFAULT_TEACHER_CODE = 'JADIGURUMU';
  const DEFAULT_ADMIN_CODE = 'DEV2026';
  const PLAYER_TIMEOUT_SEC = 25;
  const cleanTeacherCode = raw => String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  const filterChatMsg = raw => (typeof window.filterProfanityChat === 'function'
    ? window.filterProfanityChat(raw)
    : { text: String(raw || ''), flagged: false });

  let fbDb = null;
  let fbReady = false;
  let fbError = '';

  function getActiveConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem('mq_firebase_cfg') || 'null');
      if (saved && saved.apiKey && saved.projectId) return saved;
    } catch {}
    const cfg = window.FIREBASE_CONFIG || {};
    if (cfg.apiKey && cfg.projectId) return cfg;
    return null;
  }

  function initFirebaseIfConfigured() {
    const cfg = getActiveConfig();
    if (!cfg) return false;
    if (typeof window.firebase === 'undefined' || !window.firebase.firestore) {
      fbError = 'SDK Firebase belum termuat.';
      return false;
    }
    try {
      const app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.apps[0]
        : window.firebase.initializeApp(cfg);
      fbDb = app.firestore();
      fbReady = true;
      fbError = '';
      return true;
    } catch (e) {
      fbError = e?.message || 'Gagal menginisialisasi Firebase.';
      fbReady = false;
      return false;
    }
  }
  initFirebaseIfConfigured();

  // Pure JS SHA-256 so PIN hashing works on HTTP LAN & HTTPS Netlify alike
  function sha256(str) {
    const utf8 = unescape(encodeURIComponent(str));
    const words = [];
    for (let i = 0; i < utf8.length; i++) {
      words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
    }
    words[utf8.length >> 2] |= 0x80 << (24 - (utf8.length % 4) * 8);
    words[(((utf8.length + 8) >> 6) << 4) + 15] = utf8.length * 8;

    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const W = new Array(64);

    for (let i = 0; i < words.length; i += 16) {
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        if (t < 16) W[t] = words[i + t] | 0;
        else {
          const s0 = rotr(7, W[t - 15]) ^ rotr(18, W[t - 15]) ^ (W[t - 15] >>> 3);
          const s1 = rotr(17, W[t - 2]) ^ rotr(19, W[t - 2]) ^ (W[t - 2] >>> 10);
          W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
        }
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  const hashPin = pin => sha256('mq_salt_' + String(pin));
  const cleanCode = raw => String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  const nowSec = () => Date.now() / 1000;

  const parseCodeSet = raw => {
    const arr = Array.isArray(raw) ? raw : String(raw || '').split(',');
    return new Set(arr.map(cleanCode).filter(Boolean));
  };

  function normalizeClassEntries(prog, fallbackCc = '') {
    const rawList = (prog && Array.isArray(prog.classCodes)) ? prog.classCodes : [];
    const seen = new Set();
    const entries = [];
    rawList.forEach(item => {
      const code = cleanCode(typeof item === 'string' ? item : item && item.code);
      if (!code || seen.has(code)) return;
      seen.add(code);
      const label = String((item && item.label) || `Kelas ${entries.length + 1}`).trim().slice(0, 24) || `Kelas ${entries.length + 1}`;
      entries.push({ code, label });
    });
    const fb = cleanCode(fallbackCc);
    if (fb && !seen.has(fb)) entries.unshift({ code: fb, label: 'Kelas Utama' });
    return entries;
  }

  async function findTeacherByClassCode(cc) {
    const target = cleanCode(cc);
    if (!target || !fbDb) return null;
    let found = null;
    try {
      const s1 = await fbDb.collection('mq_users').where('ownedClassCodes', 'array-contains', target).get();
      s1.forEach(doc => {
        const d = doc.data();
        if (d && d.role === 'teacher') found = d;
      });
    } catch {}
    if (found) return found;
    const snap = await fbDb.collection('mq_users').where('classCode', '==', target).get();
    snap.forEach(doc => {
      const d = doc.data();
      if (d && d.role === 'teacher') found = d;
    });
    return found;
  }

  async function genTeacherClassCode(name) {
    const prefix = String(name || 'KLS').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'KLS';
    for (let i = 0; i < 20; i++) {
      const candidate = `${prefix}-${Math.floor(10 + Math.random() * 90)}`;
      if (!(await findTeacherByClassCode(candidate))) return candidate;
    }
    return `KLS-${Date.now() % 1000}`;
  }
  const calcStars = p => Object.values((p && p.islandStars) || {}).reduce((s, o) => s + Object.values(o || {}).reduce((a, b) => a + Number(b || 0), 0), 0);
  const calcAcc = p => {
    const ans = Number((p && p.totalAnswered) || 0);
    const cor = Number((p && p.totalCorrect) || 0);
    return ans > 0 ? Math.round((cor / ans) * 100) : 0;
  };

  async function apiJson(url, opts) {
    const res = await fetch(url, opts);
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) throw new Error('NON_JSON_HOST');
    const data = await res.json();
    return { status: res.status, ok: res.ok && !!data.ok, data };
  }

  function prunePlayersMap(playersObj) {
    const t = nowSec();
    const out = {};
    Object.entries(playersObj || {}).forEach(([k, v]) => {
      if (v && t - Number(v.lastSeen || 0) <= PLAYER_TIMEOUT_SEC) out[k] = v;
    });
    return out;
  }

  function buildWorldSnapshot(rc, docData) {
    const playersMap = prunePlayersMap(docData.players);
    const players = Object.values(playersMap);
    const studentCount = players.filter(p => p.role !== 'teacher').length;
    const qz = docData.quiz || { status: 'waiting', topic: 'all', countdownEnd: 0, startedAt: 0, questions: [], results: {} };
    const t = nowSec();
    return {
      ok: true,
      roomCode: rc,
      hostName: docData.hostName || 'Guru',
      players,
      studentCount,
      chat: (docData.chat || []).slice(-35),
      settings: docData.settings || { maxCapacity: 25, locked: false, announcement: 'Berkumpul di Plaza! Kuis Materi Akhir dimulai setelah semua siswa siap.' },
      quiz: {
        status: qz.status || 'waiting',
        topic: qz.topic || 'all',
        countdownLeft: qz.status === 'active' ? Math.max(0, Math.round((Number(qz.countdownEnd || 0) - t) * 100) / 100) : 0,
        startedAt: Number(qz.startedAt || 0),
        questions: qz.status === 'active' ? (qz.questions || []) : [],
        results: qz.results || {}
      }
    };
  }

  function duelPublicView(duel, viewerKey) {
    const qs = duel.questions || [];
    const qIdx = Math.min(Math.max(0, Number(duel.round || 1) - 1), Math.max(0, qs.length - 1));
    const mySlot = duel.p1?.key === viewerKey ? 'p1' : (duel.p2?.key === viewerKey ? 'p2' : '');
    return {
      id: duel.id,
      roomCode: duel.roomCode,
      status: duel.status,
      p1: duel.p1,
      p2: duel.p2 || null,
      p1HP: duel.p1HP,
      p2HP: duel.p2HP,
      round: duel.round,
      maxRounds: duel.maxRounds,
      question: qs.length && duel.status === 'active' ? qs[qIdx] : null,
      mySubmitted: !!(mySlot && duel.submissions && duel.submissions[mySlot]),
      lastClash: duel.lastClash || null,
      winner: duel.winner || '',
      updatedAt: duel.updatedAt
    };
  }

  const SNAKES_BOARD_CFG = {
    size: 100,
    ladders: { 4: 25, 13: 46, 28: 55, 42: 63, 50: 69, 62: 81, 74: 92 },
    snakes: { 27: 5, 40: 3, 54: 31, 66: 45, 76: 58, 89: 53, 97: 78 },
    treasures: new Set([9, 19, 36, 60, 84]),
    duels: new Set([15, 35, 57, 71, 86, 94])
  };

  function snakesNextQuestion(duel) {
    const qs = Array.isArray(duel.questions) ? duel.questions : [];
    if (!qs.length) return null;
    const idx = Number(duel.qCursor || 0) % qs.length;
    duel.qCursor = idx + 1;
    return qs[idx];
  }

  function snakesPublicView(duel, viewerKey) {
    const mySlot = duel.p1?.key === viewerKey ? 'p1' : (duel.p2?.key === viewerKey ? 'p2' : '');
    const pe = duel.pendingEvent || null;
    const isClash = pe && pe.type === 'clash';
    const clashSub = isClash ? Boolean(mySlot && pe.submissions && pe.submissions[mySlot]) : false;
    return {
      id: duel.id,
      roomCode: duel.roomCode,
      status: duel.status,
      p1: duel.p1,
      p2: duel.p2 || null,
      p1Pos: Number(duel.p1Pos || 1),
      p2Pos: Number(duel.p2Pos || 1),
      turn: duel.turn || 'p1',
      dice: Number(duel.dice || 1),
      rollSeq: Number(duel.rollSeq || 0),
      lastMover: duel.lastMover || '',
      lastFrom: Number(duel.lastFrom || 1),
      lastLand: Number(duel.lastLand || 1),
      lastTreasure: duel.lastTreasure || null,
      log: duel.log || '',
      pendingEvent: pe ? {
        type: pe.type,
        slot: pe.slot || '',
        initiatorSlot: pe.initiatorSlot || '',
        from: pe.from || pe.tile || 1,
        to: pe.to || 1,
        tile: pe.tile || pe.from || 1,
        clashCollision: !!pe.clashCollision,
        q: pe.q || null,
        mySubmitted: clashSub
      } : null,
      clashSeq: Number(duel.clashSeq || 0),
      lastClash: duel.lastClash || null,
      winner: duel.winner || '',
      updatedAt: duel.updatedAt
    };
  }

  async function getAuthConfigCodes() {
    let tc = cleanTeacherCode(localStorage.getItem('mq_teacher_code') || '') || DEFAULT_TEACHER_CODE;
    let ac = cleanTeacherCode(localStorage.getItem('mq_admin_code') || '') || DEFAULT_ADMIN_CODE;
    if (!fbReady) return { teacherCode: tc, adminCode: ac };
    try {
      const ref = fbDb.collection('mq_system_config').doc('auth');
      const snap = await ref.get();
      if (snap.exists) {
        const data = snap.data() || {};
        const storedTc = cleanTeacherCode(data.teacherCode || '');
        const storedAc = cleanTeacherCode(data.adminCode || '');
        const patch = {};
        if (storedTc.length >= 4) tc = storedTc;
        else { tc = DEFAULT_TEACHER_CODE; patch.teacherCode = tc; }
        if (storedAc.length >= 4) ac = storedAc;
        else { ac = DEFAULT_ADMIN_CODE; patch.adminCode = ac; }
        if (Object.keys(patch).length) {
          patch.updatedAt = Math.floor(Date.now() / 1000);
          await ref.set(patch, { merge: true }).catch(() => {});
        }
      } else {
        tc = DEFAULT_TEACHER_CODE;
        ac = DEFAULT_ADMIN_CODE;
        await ref.set({
          teacherCode: tc,
          adminCode: ac,
          updatedAt: Math.floor(Date.now() / 1000)
        }, { merge: true }).catch(() => {});
      }
      try {
        localStorage.setItem('mq_teacher_code', tc);
        localStorage.setItem('mq_admin_code', ac);
      } catch {}
    } catch {}
    return { teacherCode: tc, adminCode: ac };
  }

  async function getActiveTeacherCode() {
    return (await getAuthConfigCodes()).teacherCode;
  }

  async function verifyAdminCode(code) {
    const c = cleanTeacherCode(code);
    if (!c) return false;
    const { adminCode } = await getAuthConfigCodes();
    return c === adminCode;
  }

  async function resolveUserDocForRole(name, targetRole = '', accountKey = '') {
    if (!fbDb) return null;
    const normRole = targetRole === 'teacher' ? 'teacher' : (targetRole === 'student' ? 'student' : '');
    const cleanAcc = String(accountKey || '').trim().toLowerCase();
    const baseKey = String(name || '').trim().toLowerCase();
    const candidates = [];
    const seen = new Set();
    const pushCand = k => {
      if (k && !seen.has(k)) {
        seen.add(k);
        candidates.push(k);
      }
    };
    pushCand(cleanAcc);
    if (baseKey) {
      if (normRole === 'teacher') {
        pushCand(`guru__${baseKey}`);
        pushCand(baseKey);
        pushCand(`siswa__${baseKey}`);
      } else if (normRole === 'student') {
        pushCand(`siswa__${baseKey}`);
        pushCand(baseKey);
        pushCand(`guru__${baseKey}`);
      } else {
        pushCand(baseKey);
        pushCand(`siswa__${baseKey}`);
        pushCand(`guru__${baseKey}`);
      }
    }
    for (const cand of candidates) {
      const ref = fbDb.collection('mq_users').doc(cand);
      const snap = await ref.get();
      if (!snap.exists) continue;
      const data = snap.data() || {};
      const docRole = data.role === 'teacher' ? 'teacher' : 'student';
      if (!normRole || docRole === normRole) {
        return { ref, snap, data, key: cand };
      }
    }
    return null;
  }

  async function pickNewUserKeyForRole(name, targetRole) {
    const existing = await resolveUserDocForRole(name, targetRole);
    if (existing) {
      return {
        error: targetRole === 'teacher'
          ? 'Akun Guru dengan nama ini sudah terdaftar. Pilih Masuk Guru atau gunakan nama lain.'
          : 'Akun Siswa dengan nama ini sudah terdaftar. Pilih Masuk Siswa atau gunakan nama lain.'
      };
    }
    const baseKey = String(name || '').trim().toLowerCase();
    const prefs = targetRole === 'teacher'
      ? [`guru__${baseKey}`, baseKey, `guru2__${baseKey}`]
      : [baseKey, `siswa__${baseKey}`, `siswa2__${baseKey}`];
    for (const cand of prefs) {
      const ref = fbDb.collection('mq_users').doc(cand);
      const snap = await ref.get();
      if (!snap.exists) return { key: cand, ref };
    }
    const fallbackKey = `${targetRole === 'teacher' ? 'guru' : 'siswa'}_${Date.now().toString(36)}_${baseKey}`;
    return { key: fallbackKey, ref: fbDb.collection('mq_users').doc(fallbackKey) };
  }

  function addRoomOnlineMarkers(players, accountSet, rolePairSet) {
    const active = prunePlayersMap(players);
    Object.entries(active).forEach(([k, p]) => {
      const r = p && p.role === 'teacher' ? 'teacher' : 'student';
      if (p && p.accountKey) accountSet.add(String(p.accountKey).toLowerCase());
      rolePairSet.add(`${r}|${String(k).toLowerCase()}`);
    });
  }

  function isUserOnlineInRooms(docId, docData, accountSet, rolePairSet) {
    const uk = String(docId || '').toLowerCase();
    const r = (docData && docData.role === 'teacher') ? 'teacher' : 'student';
    const baseName = String((docData && docData.displayName) || uk).trim().toLowerCase();
    return accountSet.has(uk) || rolePairSet.has(`${r}|${uk}`) || rolePairSet.has(`${r}|${baseName}`);
  }

  window.mqApi = {
    isFirebaseReady: () => fbReady,
    getFirebaseError: () => fbError,
    reinitFirebase: () => initFirebaseIfConfigured(),

    async auth({ mode, name, pin, role, teacherCode, classCode, avatar }) {
      const cleanName = String(name || '').trim();
      const cleanPin = String(pin || '').trim();
      const targetRole = role === 'teacher' ? 'teacher' : 'student';
      const tCode = cleanTeacherCode(teacherCode);
      const reqCc = cleanCode(classCode);

      if (cleanName.length < 2) return { ok: false, error: 'Nama minimal 2 karakter.' };
      if (cleanPin.length < 4) return { ok: false, error: 'PIN / Password minimal 4 karakter.' };

      if (!fbReady) {
        const res = await apiJson('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode, name: cleanName, pin: cleanPin, role: targetRole, teacherCode: tCode, classCode: reqCc, avatar })
        });
        return res.data;
      }

      if (targetRole === 'teacher') {
        const activeTc = await getActiveTeacherCode();
        if (!tCode || tCode !== activeTc) {
          return { ok: false, error: 'Kode Akses Guru salah! Hubungi Developer/Admin untuk kode aktif terbaru.' };
        }
      }

      const ts = Math.floor(Date.now() / 1000);
      const pHash = hashPin(cleanPin);

      if (mode === 'register') {
        const alloc = await pickNewUserKeyForRole(cleanName, targetRole);
        if (alloc.error) return { ok: false, error: alloc.error };
        const key = alloc.key;
        const ref = alloc.ref;
        let effCc = '';
        if (targetRole === 'teacher') {
          if (reqCc) {
            if (reqCc.length < 3) return { ok: false, error: 'Kode Kelas minimal 3 karakter.' };
            if (await findTeacherByClassCode(reqCc)) return { ok: false, error: `Kode Kelas '${reqCc}' sudah dipakai Guru lain.` };
            effCc = reqCc;
          } else {
            effCc = await genTeacherClassCode(cleanName);
          }
        } else if (reqCc) {
          if (!(await findTeacherByClassCode(reqCc))) {
            return { ok: false, error: `Kode Kelas Guru '${reqCc}' tidak ditemukan! Kosongkan jika belajar mandiri.` };
          }
          effCc = reqCc;
        }
        const initProg = {
          name: cleanName, avatar: avatar || 'penjelajah', role: targetRole, classCode: effCc,
          classCodes: targetRole === 'teacher' && effCc ? [{ code: effCc, label: 'Kelas Utama' }] : [],
          coins: 0, totalCorrect: 0, totalAnswered: 0, topicStats: {}, modesPlayed: {},
          labsVisited: [], islandStars: {}, inventory: [],
          equipped: { hat: '', cape: '', pet: '', border: '' },
          badges: [], currentStreak: 0, bestStreak: 0, blitzBest: 0,
          escapeCleared: [], marketServed: 0, marketBest: 0, customCleared: []
        };
        const docPayload = {
          usernameKey: key, displayName: cleanName, pinHash: pHash,
          role: targetRole, avatar: avatar || 'penjelajah', classCode: effCc,
          progress: initProg, lastActivity: 'Lobby', updatedAt: ts,
          isOnline: true, lastSeenAt: ts
        };
        if (targetRole === 'teacher' && effCc) docPayload.ownedClassCodes = [effCc];
        await ref.set(docPayload);
        return { ok: true, user: { accountKey: key, usernameKey: key, name: cleanName, role: targetRole, avatar: avatar || 'penjelajah', classCode: effCc, classCodes: initProg.classCodes, progress: initProg } };
      }

      const found = await resolveUserDocForRole(cleanName, targetRole);
      if (!found) {
        return {
          ok: false,
          error: targetRole === 'teacher'
            ? "Akun Guru belum terdaftar. Pilih 'Daftar Guru' terlebih dahulu."
            : "Akun Siswa belum terdaftar. Pilih 'Daftar Siswa' terlebih dahulu."
        };
      }
      const key = found.key;
      const ref = found.ref;
      const u = found.data;
      if (u.pinHash !== pHash) return { ok: false, error: 'PIN / Password salah.' };
      const resolvedRole = u.role === 'teacher' ? 'teacher' : 'student';
      let effCc = cleanCode(u.classCode || (u.progress && u.progress.classCode) || '');
      let classEntries = [];
      if (resolvedRole === 'teacher') {
        if (!effCc) effCc = reqCc.length >= 3 ? reqCc : await genTeacherClassCode(u.displayName || cleanName);
        classEntries = normalizeClassEntries(u.progress || {}, effCc);
        if (!effCc && classEntries.length) effCc = classEntries[0].code;
      } else if (reqCc) {
        if (!(await findTeacherByClassCode(reqCc))) {
          return { ok: false, error: `Kode Kelas Guru '${reqCc}' tidak ditemukan! Kosongkan untuk memakai kelas sebelumnya.` };
        }
        effCc = reqCc;
      }
      const prog = Object.assign({}, u.progress || {}, { name: u.displayName || cleanName, role: resolvedRole, classCode: effCc });
      if (resolvedRole === 'teacher') prog.classCodes = classEntries;
      const loginUpd = { role: resolvedRole, classCode: effCc, progress: prog, isOnline: true, lastSeenAt: ts, updatedAt: ts };
      if (resolvedRole === 'teacher') loginUpd.ownedClassCodes = classEntries.map(e => e.code);
      await ref.update(loginUpd).catch(() => {});
      return { ok: true, user: { accountKey: key, usernameKey: key, name: u.displayName || cleanName, role: resolvedRole, avatar: u.avatar || 'penjelajah', classCode: effCc, classCodes: classEntries, progress: prog } };
    },

    async pingPresence({ name, accountKey = '', role = '', activity, online = true }) {
      const cleanName = String(name || '').trim();
      const cleanAcc = String(accountKey || '').trim().toLowerCase();
      if (!cleanName && !cleanAcc) return { ok: false };
      if (!fbReady) {
        return (await apiJson('/api/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: cleanName, accountKey: cleanAcc, role, activity, online })
        })).data;
      }
      let key = cleanAcc;
      if (!key) {
        const found = await resolveUserDocForRole(cleanName, role);
        if (!found) return { ok: false };
        key = found.key;
      }
      const ts = Math.floor(Date.now() / 1000);
      const upd = { isOnline: !!online, lastSeenAt: online ? ts : 0 };
      if (online && activity) {
        upd.lastActivity = String(activity).slice(0, 60);
        upd.updatedAt = ts;
      }
      await fbDb.collection('mq_users').doc(key).set(upd, { merge: true }).catch(() => {});
      return { ok: true };
    },

    async saveProgress({ name, accountKey = '', progress, activity, roomCode }) {
      const cleanName = String(name || '').trim();
      const cleanAcc = String(accountKey || '').trim().toLowerCase();
      if (!cleanName && !cleanAcc) return { ok: false };
      if (!fbReady) {
        return (await apiJson('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: cleanName, accountKey: cleanAcc, progress, activity })
        })).data;
      }
      const pRole = (progress && progress.role) === 'teacher'
        ? 'teacher'
        : ((progress && progress.role) === 'student' ? 'student' : '');
      let key = cleanAcc;
      if (!key) {
        const found = await resolveUserDocForRole(cleanName, pRole);
        key = found ? found.key : cleanName.toLowerCase();
      }
      const ts = Math.floor(Date.now() / 1000);
      const saveCc = cleanCode(progress && progress.classCode);
      const upd = {
        progress: progress || {},
        avatar: (progress && progress.avatar) || 'penjelajah',
        lastActivity: String(activity || 'Lobby').slice(0, 60),
        updatedAt: ts,
        isOnline: true,
        lastSeenAt: ts
      };
      if (saveCc) upd.classCode = saveCc;
      if (progress && progress.role === 'teacher' && Array.isArray(progress.classCodes)) {
        upd.ownedClassCodes = normalizeClassEntries(progress, saveCc).map(e => e.code);
      }
      await fbDb.collection('mq_users').doc(key).set(upd, { merge: true });

      const rc = cleanCode(roomCode);
      const roomPlayerKey = cleanName.toLowerCase();
      if (rc && roomPlayerKey) {
        const rmRef = fbDb.collection('mq_rooms').doc(rc);
        await rmRef.update({
          [`players.${roomPlayerKey}.activity`]: String(activity || 'Lobby').slice(0, 60),
          [`players.${roomPlayerKey}.stars`]: calcStars(progress),
          [`players.${roomPlayerKey}.coins`]: Number((progress && progress.coins) || 0),
          [`players.${roomPlayerKey}.accuracy`]: calcAcc(progress),
          [`players.${roomPlayerKey}.equipped`]: (progress && progress.equipped) || {},
          [`players.${roomPlayerKey}.lastSeen`]: nowSec()
        }).catch(() => {});
      }
      return { ok: true };
    },

    async getLeaderboard(classCode = '') {
      const ccSet = parseCodeSet(classCode);
      const ccParam = [...ccSet].join(',');
      if (!fbReady) {
        const q = ccParam ? `?classCode=${encodeURIComponent(ccParam)}` : '';
        return (await apiJson(`/api/leaderboard${q}`)).data;
      }
      const qs = await fbDb.collection('mq_users').where('role', '==', 'student').get();
      const board = [];
      qs.forEach(doc => {
        const d = doc.data();
        const dCc = cleanCode(d.classCode || (d.progress && d.progress.classCode) || '');
        if (ccSet.size && !ccSet.has(dCc)) return;
        const p = d.progress || {};
        const stars = calcStars(p);
        const cor = Number(p.totalCorrect || 0);
        const streak = Number(p.bestStreak || 0);
        board.push({
          usernameKey: doc.id,
          name: d.displayName || doc.id,
          avatar: d.avatar || 'penjelajah',
          photoUrl: String(p.photoUrl || ''),
          stars, totalCorrect: cor, accuracy: calcAcc(p), bestStreak: streak,
          coins: Number(p.coins || 0),
          equipped: typeof p.equipped === 'object' ? p.equipped : {},
          score: stars * 100 + cor * 15 + streak * 10
        });
      });
      board.sort((a, b) => (b.score - a.score) || (b.stars - a.stars) || (b.totalCorrect - a.totalCorrect));
      return { ok: true, leaderboard: board.slice(0, 50) };
    },

    async getStudents(classCode = '') {
      const ccSet = parseCodeSet(classCode);
      const ccParam = [...ccSet].join(',');
      if (!fbReady) {
        const q = ccParam ? `?classCode=${encodeURIComponent(ccParam)}` : '';
        return (await apiJson(`/api/students${q}`)).data;
      }
      const [uSnap, rSnap] = await Promise.all([
        fbDb.collection('mq_users').where('role', '==', 'student').get(),
        fbDb.collection('mq_rooms').get()
      ]);
      const onlineAccountKeys = new Set();
      const onlineRoleNameKeys = new Set();
      rSnap.forEach(doc => addRoomOnlineMarkers((doc.data() || {}).players, onlineAccountKeys, onlineRoleNameKeys));
      const nowTs = Math.floor(Date.now() / 1000);
      const students = [];
      uSnap.forEach(doc => {
        const d = doc.data();
        const uKey = doc.id;
        const dCc = cleanCode(d.classCode || (d.progress && d.progress.classCode) || '');
        if (ccSet.size && !ccSet.has(dCc)) return;
        const lastPing = Number(d.lastSeenAt || 0);
        const isOnline = isUserOnlineInRooms(uKey, d, onlineAccountKeys, onlineRoleNameKeys) ||
          (d.isOnline === true && lastPing > 0 && (nowTs - lastPing) <= 90);
        students.push({
          usernameKey: uKey,
          name: d.displayName || doc.id,
          avatar: d.avatar || 'penjelajah',
          classCode: dCc,
          progress: d.progress || {},
          lastActivity: d.lastActivity || 'Lobby',
          updatedAt: Number(d.updatedAt || 0),
          lastSeenAt: lastPing || Number(d.updatedAt || 0),
          online: isOnline
        });
      });
      students.sort((a, b) => (Number(b.online) - Number(a.online)) || (b.updatedAt - a.updatedAt));
      return { ok: true, students };
    },

    async worldRooms(hostName) {
      if (!fbReady) return (await apiJson(`/api/world/rooms?host=${encodeURIComponent(hostName || '')}`)).data;
      const hostKey = String(hostName || '').trim().toLowerCase();
      const snap = await fbDb.collection('mq_rooms').get();
      const rooms = [];
      const autoCleaned = [];
      const jobs = [];
      const now = nowSec();
      const STALE_ROOM_AGE_SEC = 86400; // 24 jam
      snap.forEach(doc => {
        const d = doc.data();
        if (hostKey && String(d.hostName || '').trim().toLowerCase() !== hostKey) return;
        const active = prunePlayersMap(d.players);
        const activeCount = Object.keys(active).length;
        const sc = Object.values(active).filter(p => p.role !== 'teacher').length;
        const playerTimes = Object.values(d.players || {}).map(p => Number((p && p.lastSeen) || 0));
        const lastActive = Math.max(Number(d.createdAt || 0), Number(d.quiz?.startedAt || 0), ...playerTimes);
        if (activeCount === 0 && lastActive > 0 && (now - lastActive) > STALE_ROOM_AGE_SEC) {
          autoCleaned.push(doc.id);
          jobs.push(doc.ref.delete().catch(() => {}));
          jobs.push(
            fbDb.collection('mq_duels').where('roomCode', '==', doc.id).get()
              .then(ds => Promise.all(ds.docs.map(dd => dd.ref.delete().catch(() => {}))))
              .catch(() => {})
          );
          return;
        }
        rooms.push({
          roomCode: doc.id,
          hostName: d.hostName || 'Guru',
          studentCount: sc,
          maxCapacity: Number(d.settings?.maxCapacity || 25),
          locked: !!d.settings?.locked,
          createdAt: Number(d.createdAt || 0)
        });
      });
      if (jobs.length) await Promise.all(jobs);
      rooms.sort((a, b) => b.createdAt - a.createdAt);
      return { ok: true, rooms: rooms.slice(0, 20), autoCleaned };
    },

    async worldCreateRoom({ roomCode, name, role, avatar, progress }) {
      if (!fbReady) {
        return (await apiJson('/api/world/create_room', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode, name, role, avatar, progress })
        })).data;
      }
      if (role !== 'teacher' || !name) return { ok: false, error: 'Hanya Guru yang dapat membuat Room Open World.' };
      let rc = cleanCode(roomCode);
      if (rc && rc.length < 3) return { ok: false, error: 'Kode Room minimal 3 karakter.' };
      if (!rc) rc = `KLS-${Math.floor(100 + Math.random() * 900)}`;

      const ref = fbDb.collection('mq_rooms').doc(rc);
      const snap = await ref.get();
      const base = snap.exists ? snap.data() : {
        hostName: name,
        settings: { maxCapacity: 25, locked: false, announcement: 'Berkumpul di Plaza! Kuis Materi Akhir dimulai setelah semua siswa siap.' },
        players: {}, chat: [],
        quiz: { status: 'waiting', topic: 'all', countdownEnd: 0, startedAt: 0, questions: [], results: {} },
        createdAt: Math.floor(Date.now() / 1000)
      };
      const key = name.toLowerCase();
      const activePlayers = prunePlayersMap(base.players);
      const existing = activePlayers[key] || {};
      activePlayers[key] = {
        usernameKey: key, name, role: 'teacher', avatar: avatar || 'penjelajah',
        equipped: (progress && progress.equipped) || existing.equipped || {},
        x: existing.x ?? 50, y: existing.y ?? 57,
        activity: 'Membuka Room Kelas',
        stars: calcStars(progress), coins: Number((progress && progress.coins) || 0), accuracy: calcAcc(progress),
        emote: existing.emote || '', emoteAt: existing.emoteAt || 0, lastSeen: nowSec()
      };
      base.players = activePlayers;
      await ref.set(base);
      return buildWorldSnapshot(rc, base);
    },

    async worldJoin({ roomCode, name, role, avatar, activity, progress }) {
      if (!fbReady) {
        return (await apiJson('/api/world/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode, name, role, avatar, activity, progress })
        })).data;
      }
      const rc = cleanCode(roomCode);
      if (!rc) return { ok: false, error: 'Masukkan Kode Room Guru terlebih dahulu.' };
      const ref = fbDb.collection('mq_rooms').doc(rc);
      const snap = await ref.get();
      if (!snap.exists) {
        if (role === 'teacher') return this.worldCreateRoom({ roomCode: rc, name, role, avatar, progress });
        return { ok: false, error: `Room '${rc}' tidak ditemukan. Minta kode yang benar dari Gurumu!` };
      }
      const docData = snap.data();
      const key = name.toLowerCase();
      const players = prunePlayersMap(docData.players);
      const otherStudents = Object.entries(players).filter(([k, p]) => p.role !== 'teacher' && k !== key).length;
      const settings = docData.settings || { maxCapacity: 25, locked: false };
      if (role !== 'teacher') {
        if (settings.locked) return { ok: false, error: `Room ${rc} sedang dikunci sementara oleh Guru.` };
        if (otherStudents >= Number(settings.maxCapacity || 25)) return { ok: false, error: `Room ${rc} penuh!` };
      }
      const ex = players[key] || {};
      players[key] = {
        usernameKey: key, name, role, avatar: avatar || 'penjelajah',
        equipped: (progress && progress.equipped) || ex.equipped || {},
        x: ex.x ?? (role === 'teacher' ? 50 : 28 + Math.random() * 44),
        y: ex.y ?? (role === 'teacher' ? 57 : 63 + Math.random() * 18),
        activity: activity || 'Menunggu di Plaza',
        stars: calcStars(progress), coins: Number((progress && progress.coins) || 0), accuracy: calcAcc(progress),
        emote: ex.emote || '', emoteAt: ex.emoteAt || 0, lastSeen: nowSec()
      };
      docData.players = players;
      await ref.update({ players });
      return buildWorldSnapshot(rc, docData);
    },

    async worldState(roomCode, name) {
      if (!fbReady) {
        return (await apiJson(`/api/world/state?room=${encodeURIComponent(roomCode)}&name=${encodeURIComponent(name)}`)).data;
      }
      const rc = cleanCode(roomCode);
      const ref = fbDb.collection('mq_rooms').doc(rc);
      const snap = await ref.get();
      if (!snap.exists) return { ok: false, error: 'Room tidak ditemukan.' };
      const docData = snap.data();
      const key = String(name || '').trim().toLowerCase();
      if (key && docData.players && docData.players[key]) {
        docData.players[key].lastSeen = nowSec();
        await ref.update({ [`players.${key}.lastSeen`]: docData.players[key].lastSeen }).catch(() => {});
      }
      return buildWorldSnapshot(rc, docData);
    },

    async worldMove(payload) {
      if (!fbReady) {
        return (await apiJson('/api/world/move', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const rc = cleanCode(payload.roomCode);
      const key = String(payload.name || '').trim().toLowerCase();
      if (!rc || !key) return { ok: false };
      const ref = fbDb.collection('mq_rooms').doc(rc);
      const patch = { [`players.${key}.lastSeen`]: nowSec() };
      if (payload.x !== undefined) patch[`players.${key}.x`] = Math.max(8, Math.min(92, Number(payload.x)));
      if (payload.y !== undefined) patch[`players.${key}.y`] = Math.max(16, Math.min(88, Number(payload.y)));
      if (payload.activity) patch[`players.${key}.activity`] = String(payload.activity).slice(0, 50);
      if (payload.emote) {
        patch[`players.${key}.emote`] = String(payload.emote).slice(0, 6);
        patch[`players.${key}.emoteAt`] = nowSec();
      }
      if (payload.equipped) patch[`players.${key}.equipped`] = payload.equipped;
      await ref.update(patch).catch(() => {});
      return this.worldState(rc, payload.name);
    },

    async worldChat(payload) {
      if (!fbReady) {
        return (await apiJson('/api/world/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const rc = cleanCode(payload.roomCode);
      const ref = fbDb.collection('mq_rooms').doc(rc);
      const filtered = filterChatMsg(String(payload.text || '').trim().slice(0, 120));
      const entry = {
        id: Date.now(), sender: payload.name, role: payload.role === 'teacher' ? 'teacher' : 'student',
        text: filtered.text, flagged: !!filtered.flagged,
        time: new Date().toTimeString().slice(0, 5)
      };
      let outSnap = null;
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists) return;
        const d = doc.data();
        const chat = [...(d.chat || []), entry].slice(-50);
        tx.update(ref, { chat });
        d.chat = chat;
        outSnap = buildWorldSnapshot(rc, d);
      });
      if (outSnap) outSnap.flagged = !!filtered.flagged;
      return outSnap || { ok: false, error: 'Room tidak ditemukan.' };
    },

    async worldDeleteChat({ roomCode, msgId, requesterName, requesterRole, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/world/delete_chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode, msgId, requesterName, requesterRole, adminCode })
        })).data;
      }
      if (requesterRole !== 'teacher' && !(await verifyAdminCode(adminCode))) {
        return { ok: false, error: 'Khusus Guru atau Developer.' };
      }
      const rc = cleanCode(roomCode);
      const ref = fbDb.collection('mq_rooms').doc(rc);
      let outSnap = null;
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists) return;
        const d = doc.data();
        const chat = (d.chat || []).filter(c => String(c.id || '') !== String(msgId));
        tx.update(ref, { chat });
        d.chat = chat;
        outSnap = buildWorldSnapshot(rc, d);
      });
      return outSnap || { ok: false, error: 'Room tidak ditemukan.' };
    },

    async worldLeave(payload) {
      if (!fbReady) {
        return (await apiJson('/api/world/leave', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const rc = cleanCode(payload.roomCode);
      const key = String(payload.name || '').trim().toLowerCase();
      if (rc && key) {
        await fbDb.collection('mq_rooms').doc(rc).update({
          [`players.${key}`]: window.firebase.firestore.FieldValue.delete()
        }).catch(() => {});
      }
      return { ok: true };
    },

    async worldAdmin(payload) {
      if (!fbReady) {
        return (await apiJson('/api/world/admin', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      if (payload.role !== 'teacher') return { ok: false, error: 'Khusus Guru.' };
      const rc = cleanCode(payload.roomCode);
      const ref = fbDb.collection('mq_rooms').doc(rc);
      let outSnap = null;
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists) return;
        const d = doc.data();
        const settings = Object.assign({}, d.settings || {});
        const qz = Object.assign({}, d.quiz || {});
        let chat = [...(d.chat || [])];
        let players = Object.assign({}, d.players || {});
        if (payload.action === 'announce') settings.announcement = String(payload.value || '').slice(0, 160);
        else if (payload.action === 'lock') settings.locked = !!payload.value;
        else if (payload.action === 'capacity') settings.maxCapacity = Math.max(2, Math.min(50, Number(payload.value || 25)));
        else if (payload.action === 'kick') delete players[String(payload.value || '').trim().toLowerCase()];
        else if (payload.action === 'start_quiz') {
          const val = payload.value || {};
          const now = nowSec();
          qz.status = 'active';
          qz.topic = val.topic || 'all';
          qz.startedAt = now;
          qz.countdownEnd = now + Math.max(0, Math.min(10, Number(val.countdownSec || 3)));
          qz.questions = (val.questions || []).slice(0, 20);
          qz.results = {};
          chat = [...chat, { id: Date.now(), sender: payload.name || 'Guru', role: 'teacher', text: 'Kuis Materi Akhir dimulai! Semangat semuanya!', time: new Date().toTimeString().slice(0, 5) }].slice(-50);
        } else if (payload.action === 'reset_quiz') {
          qz.status = 'waiting'; qz.countdownEnd = 0; qz.startedAt = 0; qz.questions = []; qz.results = {};
          Object.values(players).forEach(p => { p.activity = 'Menunggu di Plaza'; });
        }
        tx.update(ref, { settings, quiz: qz, chat, players });
        outSnap = buildWorldSnapshot(rc, Object.assign({}, d, { settings, quiz: qz, chat, players }));
      });
      return outSnap || { ok: false, error: 'Room tidak ditemukan.' };
    },

    async worldQuizProgress(payload) {
      if (!fbReady) {
        return (await apiJson('/api/world/quiz_progress', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const rc = cleanCode(payload.roomCode);
      const key = String(payload.name || '').trim().toLowerCase();
      const ref = fbDb.collection('mq_rooms').doc(rc);
      const entry = {
        name: payload.name, role: payload.role === 'teacher' ? 'teacher' : 'student',
        avatar: payload.avatar || 'penjelajah',
        answered: Number(payload.answered || 0), correct: Number(payload.correct || 0),
        total: Number(payload.total || 8), score: Number(payload.score || 0),
        finished: !!payload.finished, updatedAt: nowSec()
      };
      const patch = {
        [`quiz.results.${key}`]: entry,
        [`players.${key}.activity`]: entry.finished ? 'Selesai Kuis!' : `Soal ${Math.min(entry.answered + 1, entry.total)}/${entry.total}`,
        [`players.${key}.lastSeen`]: nowSec()
      };
      await ref.update(patch).catch(() => {});
      return this.worldState(rc, payload.name);
    },

    async duelState(roomCode, name) {
      if (!fbReady) {
        return (await apiJson(`/api/duel/state?room=${encodeURIComponent(roomCode)}&name=${encodeURIComponent(name)}`)).data;
      }
      const rc = cleanCode(roomCode);
      const who = String(name || '').trim().toLowerCase();
      const rmSnap = await fbDb.collection('mq_rooms').doc(rc).get();
      if (!rmSnap.exists) return { ok: false, error: `Room '${rc}' tidak ditemukan.` };
      const qSnap = await fbDb.collection('mq_duels').where('roomCode', '==', rc).get();
      const t = nowSec();
      const openDuels = [];
      let myDuel = null;
      qSnap.forEach(doc => {
        const d = doc.data();
        if (t - Number(d.updatedAt || 0) > 300) return;
        const isMine = who && (d.p1?.key === who || d.p2?.key === who);
        if (isMine && (!myDuel || Number(d.updatedAt) > Number(myDuel.updatedAt))) {
          myDuel = duelPublicView(d, who);
        }
        if (d.status === 'waiting') {
          openDuels.push({ id: d.id, p1Name: d.p1.name, p1Key: d.p1.key, p1Equipped: d.p1.equipped || {} });
        }
      });
      return { ok: true, roomCode: rc, openDuels, myDuel };
    },

    async duelChallenge(payload) {
      if (!fbReady) {
        return (await apiJson('/api/duel/challenge', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const rc = cleanCode(payload.roomCode);
      const rmSnap = await fbDb.collection('mq_rooms').doc(rc).get();
      if (!rmSnap.exists) return { ok: false, error: `Room '${rc}' tidak ditemukan.` };
      const key = String(payload.name || '').trim().toLowerCase();
      const did = `d${Date.now() % 10000000}`;
      const duel = {
        id: did, roomCode: rc, status: 'waiting',
        p1: { key, name: payload.name, avatar: payload.avatar || 'penjelajah', equipped: payload.equipped || {} },
        p2: null, p1HP: 30, p2HP: 30, round: 1, maxRounds: 5,
        questions: (payload.questions || []).slice(0, 8),
        submissions: {}, lastClash: null, winner: '', updatedAt: nowSec()
      };
      await fbDb.collection('mq_duels').doc(did).set(duel);
      return { ok: true, duel: duelPublicView(duel, key) };
    },

    async duelAccept(payload) {
      if (!fbReady) {
        return (await apiJson('/api/duel/accept', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const did = String(payload.duelId || '').trim();
      const key = String(payload.name || '').trim().toLowerCase();
      const ref = fbDb.collection('mq_duels').doc(did);
      let resView = null, errMsg = '';
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists || doc.data().status !== 'waiting') { errMsg = 'Tantangan sudah diambil atau dibatalkan.'; return; }
        const d = doc.data();
        if (d.p1.key === key) { errMsg = 'Tidak bisa menantang diri sendiri.'; return; }
        d.p2 = { key, name: payload.name, avatar: payload.avatar || 'penjelajah', equipped: payload.equipped || {} };
        d.status = 'active'; d.round = 1; d.submissions = {}; d.updatedAt = nowSec();
        tx.set(ref, d);
        resView = duelPublicView(d, key);
      });
      if (errMsg) return { ok: false, error: errMsg };
      return { ok: true, duel: resView };
    },

    async duelSubmit(payload) {
      if (!fbReady) {
        return (await apiJson('/api/duel/submit', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const did = String(payload.duelId || '').trim();
      const key = String(payload.name || '').trim().toLowerCase();
      const rnd = Number(payload.round || 0);
      const ref = fbDb.collection('mq_duels').doc(did);
      let resView = null, errMsg = '';
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists || doc.data().status !== 'active') { errMsg = 'Sesi duel tidak aktif.'; return; }
        const duel = doc.data();
        if (rnd !== duel.round) { resView = duelPublicView(duel, key); return; }
        const slot = duel.p1?.key === key ? 'p1' : (duel.p2?.key === key ? 'p2' : '');
        if (!slot) { errMsg = 'Bukan peserta duel ini.'; return; }
        const qIdx = Math.min(rnd - 1, duel.questions.length - 1);
        const q = duel.questions[qIdx];
        duel.submissions = duel.submissions || {};
        duel.submissions[slot] = { move: payload.moveId || 'lurus', ok: Number(payload.answerIdx) === Number(q.correct) };
        duel.updatedAt = nowSec();
        if (duel.submissions.p1 && duel.submissions.p2) {
          const s1 = duel.submissions.p1, s2 = duel.submissions.p2;
          const beats = { lurus: 'tackle', tackle: 'silang', silang: 'lurus' };
          const d1 = s1.ok ? (beats[s1.move] === s2.move ? 10 : (s1.move === s2.move ? 6 : 4)) : 0;
          const d2 = s2.ok ? (beats[s2.move] === s1.move ? 10 : (s2.move === s1.move ? 6 : 4)) : 0;
          duel.p2HP = Math.max(0, duel.p2HP - d1);
          duel.p1HP = Math.max(0, duel.p1HP - d2);
          duel.lastClash = { round: rnd, p1Move: s1.move, p2Move: s2.move, p1Ok: s1.ok, p2Ok: s2.ok, p1Dmg: d1, p2Dmg: d2 };
          duel.submissions = {};
          duel.round += 1;
          if (duel.p1HP <= 0 || duel.p2HP <= 0 || duel.round > duel.maxRounds) {
            duel.status = 'done';
            duel.winner = duel.p1HP > duel.p2HP ? duel.p1.key : (duel.p2HP > duel.p1HP ? duel.p2.key : 'draw');
          }
        }
        tx.set(ref, duel);
        resView = duelPublicView(duel, key);
      });
      if (errMsg) return { ok: false, error: errMsg };
      return { ok: true, duel: resView };
    },

    async duelCancel({ roomCode, duelId }) {
      if (!fbReady) {
        return (await apiJson('/api/duel/cancel', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roomCode, duelId })
        })).data;
      }
      if (duelId) await fbDb.collection('mq_duels').doc(String(duelId)).delete().catch(() => {});
      return { ok: true };
    },

    async snakesState(roomCode, name) {
      const rc = cleanCode(roomCode || 'UMUM') || 'UMUM';
      if (!fbReady) {
        return (await apiJson(`/api/snakes/state?room=${encodeURIComponent(rc)}&name=${encodeURIComponent(name)}`)).data;
      }
      const who = String(name || '').trim().toLowerCase();
      const qSnap = await fbDb.collection('mq_snakes_duels').where('roomCode', '==', rc).get();
      const t = nowSec();
      const openDuels = [];
      let myDuel = null;
      const cleanJobs = [];
      qSnap.forEach(doc => {
        const d = doc.data();
        if (t - Number(d.updatedAt || 0) > 1800) {
          cleanJobs.push(doc.ref.delete().catch(() => {}));
          return;
        }
        const isMine = who && (d.p1?.key === who || d.p2?.key === who);
        if (isMine && (!myDuel || Number(d.updatedAt) > Number(myDuel.updatedAt))) {
          myDuel = snakesPublicView(d, who);
        }
        if (d.status === 'waiting') {
          openDuels.push({ id: d.id, roomCode: rc, p1Name: d.p1.name, p1Key: d.p1.key, p1Equipped: d.p1.equipped || {} });
        }
      });
      if (cleanJobs.length) Promise.all(cleanJobs).catch(() => {});
      return { ok: true, roomCode: rc, openDuels, myDuel };
    },

    async snakesChallenge(payload) {
      const rc = cleanCode(payload.roomCode || 'UMUM') || 'UMUM';
      if (!fbReady) {
        return (await apiJson('/api/snakes/challenge', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({}, payload, { roomCode: rc }))
        })).data;
      }
      const key = String(payload.name || '').trim().toLowerCase();
      const prevSnap = await fbDb.collection('mq_snakes_duels').where('roomCode', '==', rc).get();
      const delJobs = [];
      prevSnap.forEach(doc => {
        const d = doc.data();
        if (d.status === 'waiting' && d.p1?.key === key) delJobs.push(doc.ref.delete().catch(() => {}));
      });
      if (delJobs.length) await Promise.all(delJobs);

      const did = `sd${Date.now() % 10000000}`;
      const duel = {
        id: did, roomCode: rc, status: 'waiting',
        p1: { key, name: payload.name, avatar: payload.avatar || 'penjelajah', equipped: payload.equipped || {} },
        p2: null, p1Pos: 1, p2Pos: 1, turn: 'p1',
        dice: 1, rollSeq: 0, lastMover: '', lastFrom: 1, lastLand: 1, lastTreasure: null,
        log: `⏳ Menunggu lawan bergabung di meja Ular Tangga (${rc})…`,
        pendingEvent: null, clashSeq: 0, lastClash: null,
        questions: (payload.questions || []).slice(0, 40), qCursor: 0,
        winner: '', updatedAt: nowSec()
      };
      await fbDb.collection('mq_snakes_duels').doc(did).set(duel);
      return { ok: true, duel: snakesPublicView(duel, key) };
    },

    async snakesAccept(payload) {
      if (!fbReady) {
        return (await apiJson('/api/snakes/accept', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const did = String(payload.duelId || '').trim();
      const key = String(payload.name || '').trim().toLowerCase();
      const ref = fbDb.collection('mq_snakes_duels').doc(did);
      let resView = null, errMsg = '';
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists || doc.data().status !== 'waiting') { errMsg = 'Meja sudah penuh atau dibatalkan.'; return; }
        const d = doc.data();
        if (d.p1.key === key) { errMsg = 'Tidak bisa melawan diri sendiri.'; return; }
        d.p2 = { key, name: payload.name, avatar: payload.avatar || 'penjelajah', equipped: payload.equipped || {} };
        d.status = 'active';
        d.turn = 'p1';
        d.log = `⚔️ Duel Ular Tangga dimulai! Giliran ${d.p1.name} melempar dadu 3D.`;
        d.updatedAt = nowSec();
        tx.set(ref, d);
        resView = snakesPublicView(d, key);
      });
      if (errMsg) return { ok: false, error: errMsg };
      return { ok: true, duel: resView };
    },

    async snakesRoll(payload) {
      if (!fbReady) {
        return (await apiJson('/api/snakes/roll', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const did = String(payload.duelId || '').trim();
      const key = String(payload.name || '').trim().toLowerCase();
      const ref = fbDb.collection('mq_snakes_duels').doc(did);
      let resView = null, errMsg = '';
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists || doc.data().status !== 'active') { errMsg = 'Pertandingan tidak aktif.'; return; }
        const d = doc.data();
        const slot = d.p1?.key === key ? 'p1' : (d.p2?.key === key ? 'p2' : '');
        if (!slot) { errMsg = 'Bukan peserta pertandingan ini.'; return; }
        if (d.pendingEvent) { errMsg = 'Selesaikan tantangan yang sedang berjalan dulu.'; return; }
        if (d.turn !== slot) { resView = snakesPublicView(d, key); return; }

        const roll = Math.floor(Math.random() * 6) + 1;
        const posField = slot === 'p1' ? 'p1Pos' : 'p2Pos';
        const oppSlot = slot === 'p1' ? 'p2' : 'p1';
        const oppPos = Number(slot === 'p1' ? d.p2Pos : d.p1Pos) || 1;
        const startPos = Number(d[posField] || 1);
        const land = Math.min(SNAKES_BOARD_CFG.size, startPos + roll);
        const actorName = d[slot].name;
        const oppName = d[oppSlot]?.name || 'Lawan';

        d.dice = roll;
        d.rollSeq = Number(d.rollSeq || 0) + 1;
        d.lastMover = slot;
        d.lastFrom = startPos;
        d.lastLand = land;
        d[posField] = land;
        d.updatedAt = nowSec();

        if (land >= SNAKES_BOARD_CFG.size) {
          d.status = 'done';
          d.winner = d[slot].key;
          d.log = `🎉 ${actorName} melempar ${roll}, mencapai Petak 100 dan MENANG 1v1!`;
        } else if (SNAKES_BOARD_CFG.ladders[land]) {
          const to = SNAKES_BOARD_CFG.ladders[land];
          d.pendingEvent = { type: 'ladder', slot, from: land, to, q: snakesNextQuestion(d) };
          d.log = `🪜 ${actorName} melempar ${roll} ke kaki Tangga Petak ${land}! Menjawab soal untuk naik ke Petak ${to}…`;
        } else if (SNAKES_BOARD_CFG.snakes[land]) {
          const to = SNAKES_BOARD_CFG.snakes[land];
          d.pendingEvent = { type: 'snake', slot, from: land, to, q: snakesNextQuestion(d) };
          d.log = `🐍 ${actorName} terkena Ular di Petak ${land}! Menjawab untuk bertahan dari Petak ${to}…`;
        } else if ((land === oppPos && land > 1) || SNAKES_BOARD_CFG.duels.has(land)) {
          const isCol = (land === oppPos && land > 1);
          d.pendingEvent = {
            type: 'clash', tile: land, clashCollision: isCol, initiatorSlot: slot,
            q: snakesNextQuestion(d), submissions: {}
          };
          d.log = isCol
            ? `⚔️ TABRAKAN DI PETAK ${land}! ${actorName} vs ${oppName} berduel sekarang!`
            : `⚔️ ${actorName} memicu Petak Duel ${land}! ${actorName} vs ${oppName} adu jurus bersamaan!`;
        } else {
          d.turn = oppSlot;
          if (SNAKES_BOARD_CFG.treasures.has(land)) {
            d.lastTreasure = { seq: d.rollSeq, slot };
            d.log = `🪙 ${actorName} melempar ${roll} → Petak ${land} & dapat Peti Harta (+25 Koin)! Giliran ${oppName}.`;
          } else {
            d.log = `🎲 ${actorName} melempar dadu ${roll} → Petak ${land}. Giliran ${oppName}!`;
          }
        }
        tx.set(ref, d);
        resView = snakesPublicView(d, key);
      });
      if (errMsg) return { ok: false, error: errMsg };
      return { ok: true, duel: resView };
    },

    async snakesAnswer(payload) {
      if (!fbReady) {
        return (await apiJson('/api/snakes/answer', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const did = String(payload.duelId || '').trim();
      const key = String(payload.name || '').trim().toLowerCase();
      const ansIdx = Number(payload.answerIdx ?? -1);
      const moveId = String(payload.moveId || 'lurus');
      const ref = fbDb.collection('mq_snakes_duels').doc(did);
      let resView = null, errMsg = '';
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists || doc.data().status !== 'active') { errMsg = 'Pertandingan tidak aktif.'; return; }
        const d = doc.data();
        const pe = d.pendingEvent;
        if (!pe) { resView = snakesPublicView(d, key); return; }
        const slot = d.p1?.key === key ? 'p1' : (d.p2?.key === key ? 'p2' : '');
        if (!slot) { errMsg = 'Bukan peserta pertandingan ini.'; return; }

        const oppSlot = slot === 'p1' ? 'p2' : 'p1';
        const actorName = d[slot].name;
        const oppName = d[oppSlot]?.name || 'Lawan';
        const q = pe.q || { correct: 0 };
        const isOk = ansIdx === Number(q.correct);
        d.updatedAt = nowSec();

        if (pe.type === 'ladder' || pe.type === 'snake') {
          if (pe.slot !== slot) { resView = snakesPublicView(d, key); return; }
          const posField = slot === 'p1' ? 'p1Pos' : 'p2Pos';
          if (pe.type === 'ladder') {
            if (isOk) {
              d[posField] = pe.to;
              d.log = `✅ ${actorName} menjawab benar & memanjat tangga ke Petak ${pe.to}! Giliran ${oppName}.`;
            } else {
              d.log = `❌ ${actorName} salah menjawab di kaki Tangga Petak ${pe.from}. Giliran ${oppName}.`;
            }
          } else {
            if (isOk) {
              d.log = `✅ ${actorName} menangkis Ular & bertahan di Petak ${pe.from}! Giliran ${oppName}.`;
            } else {
              d[posField] = pe.to;
              d.log = `❌ ${actorName} tergelincir ular ke Petak ${pe.to}! Giliran ${oppName}.`;
            }
          }
          d.pendingEvent = null;
          if (Number(d[posField]) >= SNAKES_BOARD_CFG.size) {
            d.status = 'done';
            d.winner = d[slot].key;
            d.log = `🎉 ${actorName} mencapai Petak 100 dan MENANG 1v1!`;
          } else {
            d.turn = oppSlot;
          }
        } else if (pe.type === 'clash') {
          pe.submissions = pe.submissions || {};
          pe.submissions[slot] = { move: moveId, ok: isOk };
          if (pe.submissions.p1 && pe.submissions.p2) {
            const s1 = pe.submissions.p1, s2 = pe.submissions.p2;
            const beats = { lurus: 'tackle', tackle: 'silang', silang: 'lurus' };
            const p1Dmg = s1.ok ? (beats[s1.move] === s2.move ? 10 : (s1.move === s2.move ? 6 : 4)) : 0;
            const p2Dmg = s2.ok ? (beats[s2.move] === s1.move ? 10 : (s2.move === s1.move ? 6 : 4)) : 0;
            let winnerSlot = 'draw';
            let note = `🤝 Duel Petak ${pe.tile} imbang (${d.p1.name} vs ${d.p2.name})! Posisi tetap.`;
            if (p1Dmg > p2Dmg) {
              winnerSlot = 'p1';
              d.p1Pos = Math.min(99, Number(d.p1Pos || 1) + 3);
              d.p2Pos = Math.max(1, Number(d.p2Pos || 1) - 3);
              note = `⚔️ ${d.p1.name} MENANG Duel Petak ${pe.tile}! Maju +3 (${d.p1Pos}) & dorong ${d.p2.name} -3 (${d.p2Pos})!`;
            } else if (p2Dmg > p1Dmg) {
              winnerSlot = 'p2';
              d.p2Pos = Math.min(99, Number(d.p2Pos || 1) + 3);
              d.p1Pos = Math.max(1, Number(d.p1Pos || 1) - 3);
              note = `⚔️ ${d.p2.name} MENANG Duel Petak ${pe.tile}! Maju +3 (${d.p2Pos}) & dorong ${d.p1.name} -3 (${d.p1Pos})!`;
            }
            d.clashSeq = Number(d.clashSeq || 0) + 1;
            d.lastClash = {
              seq: d.clashSeq, tile: pe.tile,
              p1Move: s1.move, p2Move: s2.move, p1Ok: s1.ok, p2Ok: s2.ok,
              p1Dmg, p2Dmg, winnerSlot, note
            };
            d.pendingEvent = null;
            d.turn = pe.initiatorSlot === 'p1' ? 'p2' : 'p1';
            d.log = note;
          }
        }
        tx.set(ref, d);
        resView = snakesPublicView(d, key);
      });
      if (errMsg) return { ok: false, error: errMsg };
      return { ok: true, duel: resView };
    },

    async snakesCancel({ duelId }) {
      if (!fbReady) {
        return (await apiJson('/api/snakes/cancel', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ duelId })
        })).data;
      }
      if (duelId) await fbDb.collection('mq_snakes_duels').doc(String(duelId)).delete().catch(() => {});
      return { ok: true };
    },

    async getCustomQuizzes(code = '') {
      const qc = cleanCode(code);
      if (!fbReady) {
        const url = qc ? `/api/custom_quizzes?code=${encodeURIComponent(qc)}` : '/api/custom_quizzes';
        return (await apiJson(url)).data;
      }
      if (qc) {
        const doc = await fbDb.collection('mq_quizzes').doc(qc).get();
        if (!doc.exists) return { ok: false, error: `Kode tantangan '${qc}' tidak ditemukan.` };
        return { ok: true, quiz: doc.data() };
      }
      const snap = await fbDb.collection('mq_quizzes').get();
      const quizzes = [];
      snap.forEach(doc => quizzes.push(doc.data()));
      quizzes.sort((a, b) => (Number(!!b.inClassBank) - Number(!!a.inClassBank)) || (Number(b.createdAt || 0) - Number(a.createdAt || 0)));
      const classBank = {
        'bilangan-bulat': [], pecahan: [], himpunan: [], aljabar: [],
        'persamaan-linear': [], pythagoras: [], statistika: [], peluang: [], aritmetika: []
      };
      quizzes.forEach(qz => {
        if (!qz.inClassBank) return;
        (qz.questions || []).forEach(q => {
          const tp = classBank[q.topic] ? q.topic : (classBank[qz.topic] ? qz.topic : 'bilangan-bulat');
          classBank[tp].push(q);
        });
      });
      return { ok: true, quizzes: quizzes.slice(0, 60), classBank };
    },

    async createCustomQuiz(payload) {
      if (!fbReady) {
        return (await apiJson('/api/custom_quizzes/create', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const title = String(payload.title || '').trim().slice(0, 80);
      if (title.length < 3) return { ok: false, error: 'Judul tantangan minimal 3 karakter.' };
      const reqCode = cleanCode(payload.quizCode);
      if (reqCode && reqCode.length < 3) return { ok: false, error: 'Kode tantangan minimal 3 karakter.' };
      const authorName = String(payload.authorName || '').trim();
      const authorBase = authorName.toLowerCase();
      if (!authorBase) return { ok: false, error: 'Nama pembuat kosong.' };

      const resolvedAuthor = await resolveUserDocForRole(authorName, payload.authorRole || '', payload.authorKey || '');
      const authorKey = resolvedAuthor ? resolvedAuthor.key : (String(payload.authorKey || '').trim().toLowerCase() || authorBase);
      const uData = resolvedAuthor ? resolvedAuthor.data : null;
      const actualRole = uData ? uData.role : (payload.authorRole === 'teacher' ? 'teacher' : 'student');
      const qc = reqCode || `KUZ-${Math.floor(100 + Math.random() * 900)}`;
      const ref = fbDb.collection('mq_quizzes').doc(qc);
      if (reqCode && (await ref.get()).exists) {
        return { ok: false, error: `Kode '${reqCode}' sudah terpakai.` };
      }
      const quizObj = {
        quizCode: qc,
        title,
        topic: payload.topic || 'all',
        authorKey,
        authorName: (uData && uData.displayName) || authorName,
        authorRole: actualRole,
        classCode: cleanCode(payload.classCode || (uData && uData.classCode) || ''),
        inClassBank: actualRole === 'teacher' && !!payload.inClassBank,
        questions: (payload.questions || []).slice(0, 15),
        plays: [],
        createdAt: Math.floor(Date.now() / 1000)
      };
      await ref.set(quizObj);
      return { ok: true, quiz: quizObj };
    },

    async playCustomQuiz({ quizCode, name, score, total }) {
      if (!fbReady) {
        return (await apiJson('/api/custom_quizzes/play', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quizCode, name, score, total })
        })).data;
      }
      const qc = cleanCode(quizCode);
      const ref = fbDb.collection('mq_quizzes').doc(qc);
      let updated = null;
      await fbDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        if (!doc.exists) return;
        const d = doc.data();
        const key = String(name || '').trim().toLowerCase();
        const plays = (d.plays || []).filter(p => String(p.key || '').toLowerCase() !== key);
        plays.unshift({ key, name, score: Number(score || 0), total: Number(total || 1), playedAt: Math.floor(Date.now() / 1000) });
        d.plays = plays.slice(0, 50);
        tx.update(ref, { plays: d.plays });
        updated = d;
      });
      return updated ? { ok: true, quiz: updated } : { ok: false, error: 'Kuis tidak ditemukan.' };
    },

    async deleteCustomQuiz({ quizCode, name, role, accountKey = '' }) {
      if (!fbReady) {
        return (await apiJson('/api/custom_quizzes/delete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quizCode, name, role, accountKey })
        })).data;
      }
      const qc = cleanCode(quizCode);
      const ref = fbDb.collection('mq_quizzes').doc(qc);
      const doc = await ref.get();
      if (!doc.exists) return { ok: false, error: 'Kuis tidak ditemukan.' };
      const reqBase = String(name || '').trim().toLowerCase();
      const resolvedReq = await resolveUserDocForRole(name, role || '', accountKey);
      const reqKey = resolvedReq ? resolvedReq.key : (String(accountKey || '').trim().toLowerCase() || reqBase);
      const isTeacher = (resolvedReq && resolvedReq.data.role === 'teacher') || role === 'teacher';
      const qAuthor = String(doc.data().authorKey || '').toLowerCase();
      if (qAuthor !== reqKey && qAuthor !== reqBase && !isTeacher) {
        return { ok: false, error: 'Hanya pembuat atau Guru yang dapat menghapus tantangan ini.' };
      }
      await ref.delete();
      return { ok: true };
    },

    async joinClass({ name, accountKey = '', classCode }) {
      const cc = cleanCode(classCode);
      const cleanAcc = String(accountKey || '').trim().toLowerCase();
      const baseKey = String(name || '').trim().toLowerCase();
      if (!cleanAcc && !baseKey) return { ok: false, error: 'Nama akun tidak ditemukan.' };
      if (!fbReady) {
        return (await apiJson('/api/user/join_class', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, accountKey: cleanAcc, classCode: cc })
        })).data;
      }
      if (cc && !(await findTeacherByClassCode(cc))) {
        return { ok: false, error: `Kode Kelas Guru '${cc}' tidak ditemukan.` };
      }
      const found = await resolveUserDocForRole(name, 'student', cleanAcc) || await resolveUserDocForRole(name, '', cleanAcc);
      if (!found) return { ok: false, error: 'Akun tidak ditemukan.' };
      const u = found.data;
      const prog = Object.assign({}, u.progress || {}, { classCode: cc });
      await found.ref.update({ classCode: cc, progress: prog });
      return { ok: true, classCode: cc };
    },

    async teacherManageClass({ action, name, accountKey = '', classCode, label, direction = '', sortMode = '', orderedCodes = null }) {
      const cleanAcc = String(accountKey || '').trim().toLowerCase();
      const baseKey = String(name || '').trim().toLowerCase();
      const cc = cleanCode(classCode);
      const lbl = String(label || '').trim().slice(0, 24);
      if (!cleanAcc && !baseKey) return { ok: false, error: 'Nama akun guru tidak ditemukan.' };
      if (!fbReady) {
        return (await apiJson('/api/teacher/classes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, name, accountKey: cleanAcc, classCode: cc, label: lbl, direction, sortMode, orderedCodes })
        })).data;
      }
      const found = await resolveUserDocForRole(name, 'teacher', cleanAcc);
      if (!found) return { ok: false, error: 'Khusus akun Guru.' };
      const u = found.data;
      let entries = normalizeClassEntries(u.progress || {}, u.classCode);
      let activeCc = cleanCode(u.classCode || (entries[0] && entries[0].code) || '');

      if (action === 'add') {
        if (entries.length >= 15) return { ok: false, error: 'Maksimal 15 kelas per akun Guru.' };
        let newCode = cc;
        if (newCode) {
          if (newCode.length < 3) return { ok: false, error: 'Kode Kelas minimal 3 karakter.' };
          if (entries.some(e => e.code === newCode) || (await findTeacherByClassCode(newCode))) {
            return { ok: false, error: `Kode Kelas '${newCode}' sudah terpakai.` };
          }
        } else {
          newCode = await genTeacherClassCode(lbl || u.displayName || name);
        }
        entries.push({ code: newCode, label: lbl || `Kelas ${entries.length + 1}` });
        activeCc = newCode;
      } else if (action === 'select') {
        if (!entries.some(e => e.code === cc)) return { ok: false, error: 'Kode Kelas tidak dimiliki akun ini.' };
        activeCc = cc;
      } else if (action === 'rename') {
        if (!entries.some(e => e.code === cc)) return { ok: false, error: 'Kode Kelas tidak ditemukan.' };
        if (lbl.length < 2) return { ok: false, error: 'Nama kelas minimal 2 karakter.' };
        entries = entries.map(e => (e.code === cc ? { code: e.code, label: lbl } : e));
      } else if (action === 'move') {
        const idx = entries.findIndex(e => e.code === cc);
        if (idx < 0) return { ok: false, error: 'Kode Kelas tidak ditemukan.' };
        const swapIdx = direction === 'up' ? idx - 1 : (direction === 'down' ? idx + 1 : -1);
        if (swapIdx >= 0 && swapIdx < entries.length) {
          const tmp = entries[idx];
          entries[idx] = entries[swapIdx];
          entries[swapIdx] = tmp;
        }
      } else if (action === 'sort') {
        const nat = (a, b) => {
          const pa = String(a || '').split(/(\d+)/), pb = String(b || '').split(/(\d+)/);
          for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
            const x = pa[i] || '', y = pb[i] || '';
            if (x === y) continue;
            if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
              const d = Number(x) - Number(y);
              if (d) return d;
            } else {
              const c = x.localeCompare(y, 'id', { sensitivity: 'base' });
              if (c) return c;
            }
          }
          return 0;
        };
        entries = [...entries].sort((a, b) => {
          if (sortMode === 'za') return nat(b.label, a.label) || nat(b.code, a.code);
          if (sortMode === 'code') return nat(a.code, b.code) || nat(a.label, b.label);
          return nat(a.label, b.label) || nat(a.code, b.code);
        });
      } else if (action === 'reorder' && Array.isArray(orderedCodes)) {
        const byCode = new Map(entries.map(e => [e.code, e]));
        const nextList = [];
        orderedCodes.forEach(rawC => {
          const k = cleanCode(rawC);
          if (byCode.has(k)) {
            nextList.push(byCode.get(k));
            byCode.delete(k);
          }
        });
        byCode.forEach(v => nextList.push(v));
        entries = nextList;
      } else if (action === 'delete') {
        if (entries.length <= 1) return { ok: false, error: 'Minimal harus ada 1 kelas aktif.' };
        entries = entries.filter(e => e.code !== cc);
        if (activeCc === cc) activeCc = entries[0]?.code || '';
      } else {
        return { ok: false, error: 'Aksi kelas tidak dikenal.' };
      }

      const ownedClassCodes = entries.map(e => e.code);
      const prog = Object.assign({}, u.progress || {}, { classCode: activeCc, classCodes: entries });
      await found.ref.update({ classCode: activeCc, ownedClassCodes, progress: prog });
      return { ok: true, classCode: activeCc, classCodes: entries };
    },

    async deleteUser({ targetKey, requesterName, requesterRole, requesterKey = '', requesterPin, requesterClassCode }) {
      const tKey = String(targetKey || '').trim().toLowerCase();
      const rKey = String(requesterKey || requesterName || '').trim().toLowerCase();
      if (!tKey || !rKey) return { ok: false, error: 'Data akun tidak lengkap.' };
      if (!fbReady) {
        return (await apiJson('/api/user/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetKey: tKey, requesterName, requesterRole, requesterKey: rKey, requesterPin, requesterClassCode })
        })).data;
      }
      const reqResolved = await resolveUserDocForRole(requesterName, requesterRole || '', requesterKey);
      let tRef = fbDb.collection('mq_users').doc(tKey);
      let tDoc = await tRef.get();
      if (!tDoc.exists && tKey === rKey && reqResolved) {
        tRef = reqResolved.ref;
        tDoc = reqResolved.snap;
      }
      if (!tDoc.exists) return { ok: false, error: 'Akun tidak ditemukan.' };
      const tData = tDoc.data();

      if (tDoc.id === rKey || (reqResolved && reqResolved.key === tDoc.id)) {
        if (tData.pinHash !== hashPin(requesterPin)) {
          return { ok: false, error: 'PIN / Password konfirmasi salah.' };
        }
      } else if (requesterRole === 'teacher') {
        const teacherFound = await resolveUserDocForRole(requesterName, 'teacher', requesterKey);
        if (!teacherFound) return { ok: false, error: 'Akses ditolak.' };
        if (tData.role !== 'student') return { ok: false, error: 'Guru hanya dapat menghapus akun siswa.' };
        const ud = teacherFound.data;
        const allowedCodes = new Set([
          cleanCode(ud.classCode),
          cleanCode(requesterClassCode),
          ...(Array.isArray(ud.ownedClassCodes) ? ud.ownedClassCodes.map(cleanCode) : []),
          ...normalizeClassEntries(ud.progress || {}, ud.classCode).map(e => e.code)
        ].filter(Boolean));
        const studentCc = cleanCode(tData.classCode || (tData.progress && tData.progress.classCode) || '');
        if (allowedCodes.size && !allowedCodes.has(studentCc)) return { ok: false, error: 'Siswa bukan anggota kelas Anda.' };
      } else {
        return { ok: false, error: 'Tidak diizinkan menghapus akun lain.' };
      }
      await tRef.delete();
      return { ok: true };
    },

    async worldDeleteRoom({ roomCode, name, role, cleanEmpty = false }) {
      const reqKey = String(name || '').trim().toLowerCase();
      if (role !== 'teacher' || !reqKey) return { ok: false, error: 'Khusus Guru.' };
      if (!fbReady) {
        return (await apiJson('/api/world/delete_room', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode, name, role, cleanEmpty })
        })).data;
      }
      const deleted = [];
      if (cleanEmpty) {
        const snap = await fbDb.collection('mq_rooms').get();
        const jobs = [];
        snap.forEach(doc => {
          const d = doc.data();
          if (String(d.hostName || '').trim().toLowerCase() !== reqKey) return;
          const active = prunePlayersMap(d.players);
          const sc = Object.values(active).filter(p => p.role !== 'teacher').length;
          if (sc === 0) {
            deleted.push(doc.id);
            jobs.push(doc.ref.delete());
          }
        });
        await Promise.all(jobs);
      } else {
        const rc = cleanCode(roomCode);
        if (rc) {
          await fbDb.collection('mq_rooms').doc(rc).delete();
          const dSnap = await fbDb.collection('mq_duels').where('roomCode', '==', rc).get().catch(() => null);
          if (dSnap) {
            const dJobs = [];
            dSnap.forEach(d => dJobs.push(d.ref.delete().catch(() => {})));
            await Promise.all(dJobs);
          }
          deleted.push(rc);
        }
      }
      return { ok: true, deleted };
    },

    async globalChatList() {
      if (!fbReady) return (await apiJson('/api/global_chat')).data;
      const [cSnap, uSnap] = await Promise.all([
        fbDb.collection('mq_global_chat').orderBy('createdAt', 'desc').limit(60).get(),
        fbDb.collection('mq_users').get()
      ]);
      const scored = [];
      const photoMap = {};
      const borderMap = {};
      uSnap.forEach(doc => {
        const d = doc.data() || {};
        const key = String(doc.id).toLowerCase();
        const p = d.progress || {};
        const eq = (p && typeof p.equipped === 'object') ? p.equipped : {};
        if (p.photoUrl) photoMap[key] = String(p.photoUrl);
        borderMap[key] = String(eq.border || '');
        if (d.role === 'student') {
          const stars = calcStars(p);
          const cor = Number(p.totalCorrect || 0);
          const streak = Number(p.bestStreak || 0);
          scored.push({ key, score: stars * 100 + cor * 15 + streak * 10, stars, cor });
        }
      });
      scored.sort((a, b) => (b.score - a.score) || (b.stars - a.stars) || (b.cor - a.cor));
      const rankMap = {};
      scored.forEach((s, i) => { rankMap[s.key] = i + 1; });

      const msgs = [];
      cSnap.forEach(doc => {
        const d = doc.data() || {};
        const uk = String(d.accountKey || d.key || '').toLowerCase();
        const msgRole = d.role === 'developer' ? 'developer' : (d.role === 'teacher' ? 'teacher' : 'student');
        const resolvedBorder = Object.prototype.hasOwnProperty.call(borderMap, uk) ? borderMap[uk] : String(d.border || '');
        msgs.push({
          id: d.id || doc.id,
          key: uk,
          name: d.name || 'Penjelajah',
          role: msgRole,
          avatar: d.avatar || 'penjelajah',
          photoUrl: photoMap[uk] || d.photoUrl || '',
          border: msgRole === 'developer' ? '' : resolvedBorder,
          rank: msgRole === 'student' ? (rankMap[uk] || Number(d.rank || 0)) : 0,
          text: d.text || '',
          flagged: !!d.flagged,
          time: d.time || '',
          createdAt: Number(d.createdAt || 0)
        });
      });
      msgs.sort((a, b) => a.createdAt - b.createdAt);
      return { ok: true, messages: msgs };
    },

    async globalChatSend(payload) {
      if (!fbReady) {
        return (await apiJson('/api/global_chat/send', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).data;
      }
      const name = String(payload.name || '').trim().slice(0, 30);
      const rawText = String(payload.text || '').trim().slice(0, 180);
      if (!name || !rawText) return { ok: false, error: 'Pesan tidak boleh kosong.' };
      const filtered = filterChatMsg(rawText);
      const wantDev = payload.role === 'developer' && (await verifyAdminCode(payload.adminCode));
      const chatRole = wantDev ? 'developer' : (payload.role === 'teacher' ? 'teacher' : 'student');
      const cleanAcc = String(payload.accountKey || '').trim().toLowerCase();
      const key = wantDev ? '__developer__' : (cleanAcc || name.toLowerCase());
      const mid = `gc${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
      const docData = {
        id: mid,
        key,
        accountKey: key,
        name: wantDev ? (name || 'Developer') : name,
        role: chatRole,
        avatar: String(payload.avatar || 'penjelajah'),
        photoUrl: String(payload.photoUrl || '').slice(0, 40000),
        border: chatRole === 'developer' ? '' : String(payload.border || '').slice(0, 40),
        rank: chatRole === 'student' ? Number(payload.rank || 0) : 0,
        text: filtered.text,
        flagged: Boolean(payload.flagged || filtered.flagged),
        time: new Date().toTimeString().slice(0, 5),
        createdAt: Date.now()
      };
      await fbDb.collection('mq_global_chat').doc(mid).set(docData);
      fbDb.collection('mq_global_chat').orderBy('createdAt', 'desc').get().then(s => {
        if (s.size > 90) s.docs.slice(90).forEach(d => d.ref.delete().catch(() => {}));
      }).catch(() => {});
      const listRes = await this.globalChatList();
      listRes.flagged = !!filtered.flagged;
      return listRes;
    },

    async globalChatDelete({ msgId, requesterName, requesterRole, requesterKey = '', adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/global_chat/delete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ msgId, requesterName, requesterRole, requesterKey, adminCode })
        })).data;
      }
      const rKey = String(requesterKey || requesterName || '').trim().toLowerCase();
      const adminOk = await verifyAdminCode(adminCode);
      if (!msgId || (!rKey && !adminOk) || (requesterRole !== 'teacher' && !adminOk)) {
        return { ok: false, error: 'Hanya Guru atau Developer yang dapat menghapus chat.' };
      }
      if (!adminOk) {
        const foundReq = await resolveUserDocForRole(requesterName, 'teacher', requesterKey);
        if (!foundReq || foundReq.data.role !== 'teacher') {
          return { ok: false, error: 'Akses ditolak. Khusus akun Guru.' };
        }
      }
      await fbDb.collection('mq_global_chat').doc(String(msgId)).delete();
      return this.globalChatList();
    },

    async systemNoticesList() {
      if (!fbReady) return (await apiJson('/api/system_notices')).data;
      const snap = await fbDb.collection('mq_system_notices').get();
      const notices = [];
      snap.forEach(doc => {
        const d = doc.data() || {};
        if (d.active !== false) {
          notices.push({
            id: d.id || doc.id, category: d.category || 'info',
            title: d.title || '', text: d.text || '', active: true,
            createdAt: Number(d.createdAt || 0)
          });
        }
      });
      notices.sort((a, b) => b.createdAt - a.createdAt);
      return { ok: true, notices };
    },

    async adminVerify(adminCode) {
      if (!fbReady) {
        return (await apiJson('/api/admin/verify', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adminCode })
        })).data;
      }
      return (await verifyAdminCode(adminCode)) ? { ok: true } : { ok: false, error: 'Kode Developer salah.' };
    },

    async adminGetOverview(adminCode) {
      if (!fbReady) {
        return (await apiJson('/api/admin/overview', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      const [uSnap, rSnap, qSnap, nSnap, sSnap, chatRes, authCfg] = await Promise.all([
        fbDb.collection('mq_users').get(),
        fbDb.collection('mq_rooms').get(),
        fbDb.collection('mq_quizzes').get(),
        fbDb.collection('mq_system_notices').get(),
        fbDb.collection('mq_snakes_duels').get(),
        this.globalChatList(),
        getAuthConfigCodes()
      ]);
      const now = Math.floor(Date.now() / 1000);
      const onlineAccountKeys = new Set();
      const onlineRoleNameKeys = new Set();
      const rooms = [];
      rSnap.forEach(doc => {
        const d = doc.data() || {};
        const active = prunePlayersMap(d.players);
        addRoomOnlineMarkers(d.players, onlineAccountKeys, onlineRoleNameKeys);
        rooms.push({
          roomCode: doc.id, hostName: d.hostName || 'Guru',
          studentCount: Object.values(active).filter(p => p.role !== 'teacher').length,
          maxCapacity: Number(d.settings?.maxCapacity || 25),
          locked: !!d.settings?.locked, createdAt: Number(d.createdAt || 0)
        });
      });
      const users = [];
      uSnap.forEach(doc => {
        const d = doc.data() || {};
        const uk = doc.id;
        const lastSeenAt = Number(d.lastSeenAt || 0);
        const hbOnline = d.isOnline !== false && lastSeenAt > 0 && (now - lastSeenAt) <= 90;
        users.push({
          usernameKey: uk, name: d.displayName || uk,
          role: d.role || 'student', avatar: d.avatar || 'penjelajah',
          classCode: cleanCode(d.classCode || (d.progress && d.progress.classCode) || ''),
          progress: d.progress || {}, lastActivity: d.lastActivity || '-',
          updatedAt: Number(d.updatedAt || 0), lastSeenAt: lastSeenAt || Number(d.updatedAt || 0),
          online: isUserOnlineInRooms(uk, d, onlineAccountKeys, onlineRoleNameKeys) || hbOnline
        });
      });
      users.sort((a, b) => (a.role === b.role ? b.updatedAt - a.updatedAt : (a.role === 'teacher' ? -1 : 1)));
      const quizzes = [];
      qSnap.forEach(doc => quizzes.push(doc.data()));
      quizzes.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      const notices = [];
      nSnap.forEach(doc => {
        const d = doc.data() || {};
        notices.push({
          id: d.id || doc.id, category: d.category || 'info',
          title: d.title || '', text: d.text || '', active: d.active !== false,
          createdAt: Number(d.createdAt || 0)
        });
      });
      notices.sort((a, b) => b.createdAt - a.createdAt);
      const snakesDuels = [];
      sSnap.forEach(doc => {
        const d = doc.data() || {};
        snakesDuels.push({
          id: d.id || doc.id, roomCode: d.roomCode || '', status: d.status || '',
          p1Name: d.p1?.name || '', p2Name: d.p2?.name || '', updatedAt: Number(d.updatedAt || 0)
        });
      });
      return {
        ok: true, users, rooms, quizzes, notices, snakesDuels,
        globalChat: chatRes.messages || [],
        teacherCode: authCfg.teacherCode,
        adminCode: authCfg.adminCode
      };
    },

    async adminDeleteUser({ targetKey, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/admin/delete_user', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetKey, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      if (targetKey) await fbDb.collection('mq_users').doc(String(targetKey).toLowerCase()).delete();
      return { ok: true };
    },

    async adminUpdateUser({ targetKey, coinsDelta, coinsSet, classCode, role, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/admin/update_user', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetKey, coinsDelta, coinsSet, classCode, role, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak. Kode Developer tidak valid.' };
      const rawKey = String(targetKey || '').trim();
      let ref = fbDb.collection('mq_users').doc(rawKey);
      let doc = await ref.get();
      if (!doc.exists && rawKey !== rawKey.toLowerCase()) {
        ref = fbDb.collection('mq_users').doc(rawKey.toLowerCase());
        doc = await ref.get();
      }
      if (!doc.exists) return { ok: false, error: 'Akun tidak ditemukan di database.' };
      const d = doc.data() || {};
      const prog = Object.assign({}, d.progress || {});
      const upd = { updatedAt: Math.floor(Date.now() / 1000) };
      if (role === 'student' || role === 'teacher') {
        upd.role = role;
        prog.role = role;
      }
      if (classCode !== undefined) {
        const cc = cleanCode(classCode);
        upd.classCode = cc;
        prog.classCode = cc;
      }
      const hasExact = coinsSet !== undefined && coinsSet !== null && coinsSet !== '' && Number.isFinite(Number(coinsSet));
      if (hasExact) {
        prog.coins = Math.max(0, Math.floor(Number(coinsSet)));
      } else if (Number(coinsDelta)) {
        prog.coins = Math.max(0, Math.floor(Number(prog.coins || 0) + Number(coinsDelta)));
      }
      upd.progress = prog;
      await ref.update(upd);
      return {
        ok: true,
        coins: Number(prog.coins || 0),
        classCode: cleanCode(prog.classCode || upd.classCode || d.classCode || ''),
        role: upd.role || d.role || prog.role || 'student'
      };
    },

    async adminSaveNotice({ id, category, title, text, active = true, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/admin/notice_save', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, category, title, text, active, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      const nid = String(id || '').trim() || `nt${Date.now()}`;
      const cat = ['update', 'ban', 'info', 'maint'].includes(category) ? category : 'info';
      const docData = {
        id: nid, category: cat, title: String(title || '').trim().slice(0, 80),
        text: String(text || '').trim().slice(0, 300), active: !!active,
        createdAt: Math.floor(Date.now() / 1000)
      };
      await fbDb.collection('mq_system_notices').doc(nid).set(docData, { merge: true });
      return { ok: true, id: nid };
    },

    async adminDeleteNotice({ noticeId, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/admin/notice_delete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ noticeId, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      if (noticeId) await fbDb.collection('mq_system_notices').doc(String(noticeId)).delete();
      return { ok: true };
    },

    async adminClearGlobalChat(adminCode) {
      if (!fbReady) {
        return (await apiJson('/api/admin/clear_global_chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      const snap = await fbDb.collection('mq_global_chat').get();
      await Promise.all(snap.docs.map(d => d.ref.delete().catch(() => {})));
      return { ok: true };
    },

    async adminDeleteQuiz({ quizCode, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/admin/delete_quiz', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quizCode, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      const qc = cleanCode(quizCode);
      if (qc) await fbDb.collection('mq_quizzes').doc(qc).delete();
      return { ok: true };
    },

    async adminDeleteRoom({ roomCode, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/admin/delete_room', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roomCode, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      const rc = cleanCode(roomCode);
      if (rc) await fbDb.collection('mq_rooms').doc(rc).delete();
      return { ok: true };
    },

    async adminDeleteSnakes({ duelId, adminCode }) {
      if (!fbReady) {
        return (await apiJson('/api/admin/delete_snakes', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ duelId, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      if (duelId) await fbDb.collection('mq_snakes_duels').doc(String(duelId)).delete();
      return { ok: true };
    },

    async adminSetTeacherCode({ teacherCode, adminCode }) {
      const nextCode = cleanTeacherCode(teacherCode);
      if (nextCode.length < 4) {
        return { ok: false, error: 'Kode Guru minimal 4 karakter (huruf/angka).' };
      }
      if (!fbReady) {
        return (await apiJson('/api/admin/set_teacher_code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ teacherCode: nextCode, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      await fbDb.collection('mq_system_config').doc('auth').set({
        teacherCode: nextCode,
        updatedAt: Math.floor(Date.now() / 1000)
      }, { merge: true });
      try { localStorage.setItem('mq_teacher_code', nextCode); } catch {}
      return { ok: true, teacherCode: nextCode };
    },

    async adminSetAdminCode({ newAdminCode, adminCode }) {
      const nextCode = cleanTeacherCode(newAdminCode);
      if (nextCode.length < 4) {
        return { ok: false, error: 'Kode Developer minimal 4 karakter (huruf/angka).' };
      }
      if (!fbReady) {
        return (await apiJson('/api/admin/set_admin_code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newAdminCode: nextCode, adminCode })
        })).data;
      }
      if (!(await verifyAdminCode(adminCode))) return { ok: false, error: 'Akses ditolak.' };
      await fbDb.collection('mq_system_config').doc('auth').set({
        adminCode: nextCode,
        updatedAt: Math.floor(Date.now() / 1000)
      }, { merge: true });
      try { localStorage.setItem('mq_admin_code', nextCode); } catch {}
      return { ok: true, adminCode: nextCode };
    }
  };
})();
