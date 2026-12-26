// ═══════════════════════════════════════════════════════════════════
// MathQuest: Ekspedisi Kerajaan Angka
// Core State, SQLite Sync, Streamlined HUD, Lobby, Labs, Misi, Shop, Guru
// ═══════════════════════════════════════════════════════════════════

// ── Audio Manager (SFX + Explorer Seamless Buffer Backsound) ────
class AudioManager {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.activeSource = null;
    this.activeBus = null;
    this.activeTheme = '';
    this.bufferCache = {};
    this.playToken = 0;
    this.theme = 'adventure';
    this.bgmPaused = false;
    this.hiddenPaused = typeof document !== 'undefined' ? !!document.hidden : false;
    // Selalu aktif (tidak di-mute) setiap kali halaman di-refresh
    this.muted = false;
    this._justUnlockedAt = 0;
    this._autoResumeTried = false;
    try { localStorage.removeItem('mq_muted'); } catch {}
    this.unlockBound = false;
    this._syncDomState();
  }
  isIntroBlocking() {
    const el = typeof document !== 'undefined' ? document.getElementById('intro3d') : null;
    return Boolean(el && !el.hidden);
  }
  _syncDomState() {
    if (typeof document === 'undefined' || !document.body) return;
    let st = 'suspended';
    if (this.muted) st = 'muted';
    else if (this.ctx && this.ctx.state === 'running' && this.activeSource) st = 'playing';
    else if (this.ctx && this.ctx.state === 'running') st = 'ready';
    document.body.dataset.audio = st;
  }
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(3, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.008, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.master = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.master.gain.value = 0.88;
      this.bgmGain.gain.value = this.muted ? 0 : 0.40;
      this.sfxGain.gain.value = this.muted ? 0 : 0.65;
      this.bgmGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.ctx.onstatechange = () => {
        if (this.ctx && this.ctx.state === 'running') {
          this._justUnlockedAt = Date.now();
          if (!this.activeSource && !this.muted && !this.bgmPaused && !this.hiddenPaused && !this.isIntroBlocking()) {
            this._startTargetTheme();
          }
        }
        this._syncDomState();
      };
      this._syncDomState();
    }
  }
  bindGestureUnlock() {
    if (this.unlockBound) return;
    this.unlockBound = true;
    const evs = ['pointerdown', 'click', 'touchend', 'keydown'];
    const onGesture = () => {
      this.unlock(true);
      if (this.ctx && this.ctx.state === 'running' && this.activeSource) {
        evs.forEach(ev => window.removeEventListener(ev, onGesture, true));
        this.unlockBound = false;
      }
    };
    evs.forEach(ev => window.addEventListener(ev, onGesture, { capture: true, passive: true }));
  }
  _canAttemptResume(fromGesture = false) {
    if (fromGesture) return true;
    const ua = typeof navigator !== 'undefined' ? navigator.userActivation : null;
    if (ua && (ua.isActive || ua.hasBeenActive)) return true;
    if (!this._autoResumeTried) {
      this._autoResumeTried = true;
      return true;
    }
    return false;
  }
  _ensureRunningThen(onReady, fromGesture = false) {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'running') {
      if (onReady) onReady();
      this._syncDomState();
      return;
    }
    if (this.ctx.state === 'suspended' && this._canAttemptResume(fromGesture)) {
      this.ctx.resume().then(() => {
        if (this.ctx && this.ctx.state === 'running') {
          this._justUnlockedAt = this._justUnlockedAt || Date.now();
          if (onReady) onReady();
          else this._startTargetTheme();
        }
        this._syncDomState();
      }).catch(() => { this._syncDomState(); });
    } else {
      this._syncDomState();
    }
  }
  unlock(fromGesture = false) {
    this.bindGestureUnlock();
    this._ensureRunningThen(() => this._startTargetTheme(), fromGesture);
  }
  tryStartBgm(theme) {
    this.bgmPaused = false;
    if (theme) this.setBgmTheme(theme);
    this.bindGestureUnlock();
    this._ensureRunningThen(() => this._startTargetTheme(), false);
  }
  setBgmTheme(theme) {
    const allowed = ['adventure', 'lab', 'battle', 'game'];
    const next = allowed.includes(theme) ? theme : (theme === 'quiz' ? 'battle' : 'adventure');
    if (this.theme === next && this.activeSource && !this.bgmPaused && !this.hiddenPaused && !this.muted) return;
    this.theme = next;
    if (!this.bgmPaused && !this.hiddenPaused && !this.muted && !this.isIntroBlocking()) {
      this._ensureRunningThen(() => this._startTargetTheme(), false);
    }
  }
  stopBgm(fadeSec = 0.08) {
    this.playToken++;
    if (!this.ctx) {
      this.activeSource = null;
      this.activeBus = null;
      this.activeTheme = '';
      this._syncDomState();
      return;
    }
    const oldSrc = this.activeSource;
    const oldBus = this.activeBus;
    this.activeSource = null;
    this.activeBus = null;
    this.activeTheme = '';
    this._syncDomState();
    if (oldSrc || oldBus) {
      const now = this.ctx.currentTime;
      if (oldBus) {
        try {
          oldBus.gain.cancelScheduledValues(now);
          oldBus.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.value || 1), now);
          oldBus.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        } catch {}
      }
      if (oldSrc) {
        try { oldSrc.stop(now + fadeSec + 0.02); } catch {}
      }
      setTimeout(() => {
        try { oldSrc?.disconnect(); } catch {}
        try { oldBus?.disconnect(); } catch {}
      }, Math.ceil((fadeSec + 0.06) * 1000));
    }
  }
  _startTargetTheme() {
    if (!this.ctx || this.ctx.state !== 'running') { this._syncDomState(); return; }
    if (this.muted || this.bgmPaused || this.hiddenPaused || this.isIntroBlocking()) { this._syncDomState(); return; }
    const target = this.theme || 'adventure';
    if (this.activeSource && this.activeTheme === target) { this._syncDomState(); return; }

    this.stopBgm(0.08);
    const token = ++this.playToken;

    let buf = this.bufferCache[target];
    if (!buf && window.ExplorerAudioEngine) {
      buf = window.ExplorerAudioEngine.buildAudioBuffer(this.ctx, target);
      this.bufferCache[target] = buf;
    }
    if (!buf) return;
    if (token !== this.playToken || !this.ctx || this.ctx.state !== 'running') return;
    if (this.muted || this.bgmPaused || this.hiddenPaused || this.isIntroBlocking()) return;

    const bus = this.ctx.createGain();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const now = this.ctx.currentTime;
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(1.0, now + 0.14);

    src.connect(bus);
    bus.connect(this.bgmGain);
    src.onended = () => {
      if (this.activeSource === src) {
        this.activeSource = null;
        this.activeBus = null;
        this.activeTheme = '';
        this._syncDomState();
      }
    };
    this.activeSource = src;
    this.activeBus = bus;
    this.activeTheme = target;
    src.start(now + 0.01);
    this._syncDomState();
  }
  pauseBgm() {
    this.bgmPaused = true;
    this.stopBgm(0.08);
  }
  resumeBgm() {
    this.bgmPaused = false;
    if (!this.muted && !this.hiddenPaused && !this.isIntroBlocking()) {
      this._ensureRunningThen(() => this._startTargetTheme(), true);
    }
  }
  handleVisibilityChange(hidden) {
    this.hiddenPaused = !!hidden;
    if (this.hiddenPaused) {
      this.stopBgm(0.05);
    } else if (!this.bgmPaused && !this.muted && !this.isIntroBlocking()) {
      this._ensureRunningThen(() => this._startTargetTheme(), false);
    }
  }
  toggleMute() {
    this.muted = !this.muted;
    const vid = typeof document !== 'undefined' ? document.getElementById('introVideo') : null;
    if (vid) vid.muted = this.muted;
    if (this.ctx && this.bgmGain && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(this.muted ? 0 : 0.40, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.65, now, 0.04);
    }
    if (this.muted) this.stopBgm(0.06);
    else if (!this.bgmPaused && !this.hiddenPaused && !this.isIntroBlocking()) {
      this._ensureRunningThen(() => this._startTargetTheme(), true);
    }
    this._syncDomState();
    return this.muted;
  }
  play(type) {
    if (this.muted) return;
    this._ensureRunningThen(() => {
      this._emitSfx(type);
      this._startTargetTheme();
    }, true);
  }
  _emitSfx(type) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx;
    const now = c.currentTime;
    const dest = this.sfxGain || c.destination;

    const tone = (freq, dur, wave = 'sine', vol = 0.12) => {
      const o = c.createOscillator();
      const gi = c.createGain();
      o.type = wave;
      o.frequency.value = freq;
      gi.gain.setValueAtTime(vol, now);
      gi.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(gi);
      gi.connect(dest);
      o.start(now);
      o.stop(now + dur + 0.02);
    };

    if (type === 'click') tone(640, 0.09, 'sine', 0.11);
    else if (type === 'coin') tone(1240, 0.14, 'sine', 0.12);
    else if (type === 'hop') {
      const o = c.createOscillator();
      const gi = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(340, now);
      o.frequency.exponentialRampToValueAtTime(660, now + 0.09);
      gi.gain.setValueAtTime(0.11, now);
      gi.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      o.connect(gi);
      gi.connect(dest);
      o.start(now);
      o.stop(now + 0.13);
    } else if (type === 'slash' || type === 'clash' || type === 'shield') {
      const f1 = type === 'shield' ? 280 : 760;
      const f2 = type === 'shield' ? 140 : 180;
      const o = c.createOscillator();
      const gi = c.createGain();
      o.type = type === 'shield' ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(f1, now);
      o.frequency.exponentialRampToValueAtTime(f2, now + 0.18);
      gi.gain.setValueAtTime(0.14, now);
      gi.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      o.connect(gi);
      gi.connect(dest);
      o.start(now);
      o.stop(now + 0.24);
    }
    else if (type === 'wrong') tone(200, 0.24, 'triangle', 0.15);
    else if (type === 'correct') {
      [523, 659, 784].forEach((f, i) => {
        const o = c.createOscillator();
        const gi = c.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        gi.gain.setValueAtTime(0.12, now + i * 0.07);
        gi.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.2);
        o.connect(gi);
        gi.connect(dest);
        o.start(now + i * 0.07);
        o.stop(now + i * 0.07 + 0.22);
      });
    } else if (type === 'victory' || type === 'win' || type === 'chest') {
      [523, 659, 784, 1047].forEach((f, i) => {
        const o = c.createOscillator();
        const gi = c.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        gi.gain.setValueAtTime(0.13, now + i * 0.1);
        gi.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.3);
        o.connect(gi);
        gi.connect(dest);
        o.start(now + i * 0.1);
        o.stop(now + i * 0.1 + 0.34);
      });
    }
  }
}

// ── Game State + Database Sync ────────────────────────────────────
class ExpeditionState {
  constructor() {
    this.dbAvailable = false;
    this.load();
  }
  defaults() {
    return {
      name: '',
      accountKey: '',
      role: 'student',
      classCode: '',
      classCodes: [],
      avatar: 'penjelajah',
      photoUrl: '',
      coins: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      topicStats: {},
      modesPlayed: {},
      labsVisited: [],
      islandStars: {},
      inventory: [],
      equipped: { hat: '', cape: '', pet: '', border: '' },
      badges: [],
      currentStreak: 0,
      bestStreak: 0,
      blitzBest: 0,
      escapeCleared: [],
      marketServed: 0,
      marketBest: 0,
      customCleared: []
    };
  }
  getClassEntries() {
    const raw = Array.isArray(this.classCodes) ? this.classCodes : [];
    const seen = new Set();
    const out = [];
    raw.forEach(item => {
      const code = String((typeof item === 'string' ? item : item && item.code) || '').trim().toUpperCase();
      if (!code || seen.has(code)) return;
      seen.add(code);
      const label = String((item && item.label) || `Kelas ${out.length + 1}`).trim() || `Kelas ${out.length + 1}`;
      out.push({ code, label });
    });
    const cur = String(this.classCode || '').trim().toUpperCase();
    if (cur && !seen.has(cur)) out.unshift({ code: cur, label: 'Kelas Utama' });
    return out;
  }
  getOwnedCodes() { return this.getClassEntries().map(e => e.code); }
  recordTopicAnswer(topicId, isOk) {
    if (!islands.some(i => i.id === topicId)) return;
    if (!this.topicStats || typeof this.topicStats !== 'object') this.topicStats = {};
    const cur = this.topicStats[topicId] || { answered: 0, correct: 0 };
    cur.answered = Number(cur.answered || 0) + 1;
    if (isOk) cur.correct = Number(cur.correct || 0) + 1;
    this.topicStats[topicId] = cur;
  }
  recordModePlay(modeKey, delta = 1) {
    if (!modeKey) return;
    if (!this.modesPlayed || typeof this.modesPlayed !== 'object') this.modesPlayed = {};
    this.modesPlayed[modeKey] = Number(this.modesPlayed[modeKey] || 0) + delta;
  }
  load() {
    // Always start fresh at Login on page load/refresh (never auto-resume old session)
    const def = this.defaults();
    Object.keys(def).forEach(k => { this[k] = def[k]; });
    try {
      localStorage.removeItem('mathquest_session_v3');
      localStorage.removeItem('mq_ow_room');
    } catch {}
  }
  applyProgress(prog) {
    const def = this.defaults();
    Object.keys(def).forEach(k => {
      if (prog && prog[k] !== undefined) this[k] = prog[k];
    });
    this.equipped = Object.assign(
      { hat: '', cape: '', pet: '', border: '' },
      (this.equipped && typeof this.equipped === 'object') ? this.equipped : {}
    );
    this.saveLocalOnly();
  }
  snapshot() {
    const out = {};
    Object.keys(this.defaults()).forEach(k => { out[k] = this[k]; });
    return out;
  }
  saveLocalOnly() {
    const snap = this.snapshot();
    if (this.name) {
      try {
        const users = JSON.parse(localStorage.getItem('mq_offline_users') || '{}');
        const key = this.accountKey || this.name.toLowerCase();
        if (users[key]) {
          users[key].progress = snap;
          users[key].updatedAt = Math.floor(Date.now() / 1000);
          localStorage.setItem('mq_offline_users', JSON.stringify(users));
        }
      } catch {}
    }
  }
  save(activityLabel) {
    this.saveLocalOnly();
    if (!this.name || this.accountKey === '__dev_sandbox__' || this.role === 'developer') return;
    const label = activityLabel || pageLabel(currentPage);
    const rc = typeof worldState !== 'undefined' ? worldState.roomCode : '';
    mqApi.saveProgress({ name: this.name, accountKey: this.accountKey || '', progress: this.snapshot(), activity: label, roomCode: rc }).catch(() => {});
  }
  addCoins(n) { this.coins += n; this.save(); }
  markLabVisited(id) {
    if (!this.labsVisited.includes(id)) {
      this.labsVisited.push(id);
      if (this.labsVisited.length >= 4) this.unlockBadge('lab-explorer');
      this.save('Lab Alat Peraga');
    }
  }
  getStageStars(islId, stage) { return (this.islandStars[islId] || {})[stage] || 0; }
  setStageStars(islId, stage, stars) {
    if (!this.islandStars[islId]) this.islandStars[islId] = {};
    if (stars > (this.islandStars[islId][stage] || 0)) this.islandStars[islId][stage] = stars;
    this.save(`Misi ${islId}`);
  }
  getCompletedStages(islId) {
    return this.islandStars[islId] ? Object.keys(this.islandStars[islId]).length : 0;
  }
  getTotalStars() {
    return Object.values(this.islandStars).reduce(
      (sum, obj) => sum + Object.values(obj).reduce((a, b) => a + b, 0), 0
    );
  }
  hasItem(id) { return this.inventory.includes(id); }
  buyItem(id) {
    const item = shopItems.find(x => x.id === id);
    if (!item) return;
    if (item.forRole && item.forRole !== this.role) return;
    if (!this.inventory.includes(id)) {
      this.inventory.push(id);
      if (item.slot) {
        this.equipped = this.equipped || {};
        this.equipped[item.slot] = id;
      }
      if (this.inventory.length >= 3) this.unlockBadge('collector');
      this.save('Toko Perlengkapan');
    }
  }
  isEquipped(slot, id) { return (this.equipped || {})[slot] === id; }
  toggleEquip(slot, id) {
    const item = shopItems.find(x => x.id === id);
    if (item && item.forRole && item.forRole !== this.role) return;
    this.equipped = this.equipped || {};
    this.equipped[slot] = this.equipped[slot] === id ? '' : id;
    this.save('Kustomisasi Karakter');
  }
  getBorderId() {
    const bid = (this.equipped || {}).border || '';
    const valid = typeof resolveBorderItem === 'function' ? resolveBorderItem(bid, this.role) : null;
    return valid ? valid.id : '';
  }
  getPetIcon() {
    const pid = (this.equipped || {}).pet;
    if (!pid) return '';
    return (shopItems.find(x => x.id === pid) || {}).icon || '';
  }
  hasBadge(id) { return this.badges.includes(id); }
  unlockBadge(id) {
    if (!this.badges.includes(id)) { this.badges.push(id); this.save(); }
  }
  markEscapeCleared(caseId) {
    this.escapeCleared = Array.isArray(this.escapeCleared) ? this.escapeCleared : [];
    if (!this.escapeCleared.includes(caseId)) this.escapeCleared.push(caseId);
    this.unlockBadge('detective-vault');
    this.save('Escape Room Detektif');
  }
  recordMarketShift(served, profit) {
    this.marketServed = (this.marketServed || 0) + served;
    if (profit > (this.marketBest || 0)) this.marketBest = profit;
    if (served >= 5) this.unlockBadge('master-merchant');
    this.save('Simulasi Pasar Pulau');
  }
  markCustomCleared(code) {
    this.customCleared = Array.isArray(this.customCleared) ? this.customCleared : [];
    const isNew = !this.customCleared.includes(code);
    if (isNew) this.customCleared.push(code);
    this.save('Pembuat Tantangan');
    return isNew;
  }
  get rank() {
    const ranks = GAME_DATA.ranks || [];
    let cur = ranks[0];
    for (const r of ranks) if (this.totalCorrect >= r.minCorrect) cur = r;
    return cur;
  }
  get avatarIcon() {
    if (this.role === 'teacher') return '👑';
    return (GAME_DATA.avatars.find(a => a.id === this.avatar) || GAME_DATA.avatars[0]).icon;
  }
  clearSession() {
    const def = this.defaults();
    Object.keys(def).forEach(k => { this[k] = def[k]; });
    localStorage.removeItem('mathquest_session_v3');
  }
}

// ── Globals & Helpers ─────────────────────────────────────────────
const $ = sel => document.querySelector(sel);
const app = () => $('#app');
const rand = arr => arr[Math.floor(Math.random() * arr.length)];
const shuffle = a => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fracHtml = (n, d) => `<span class="frac"><b>${esc(n)}</b><i>${esc(d)}</i></span>`;
const formatMathHTML = s => esc(s).replace(/\b(\d+)\/(\d+)\b/g, (_, a, b) => fracHtml(a, b));

const LABELS = ['A', 'B', 'C', 'D'];
const { islands, curatedQuestions, expeditionTips, shopItems, badges: badgeDefs, avatars } = GAME_DATA;

const audio = new AudioManager();
const state = new ExpeditionState();

let currentPage = 'login';
let pageParams = {};
let selectedIslandId = islands[0].id;
let activeLabId = islands[0].id;
let hubRegion = 1;

// Auth form UI state
const authUI = { mode: 'login', role: 'student', name: '', pin: '', teacherCode: '', classCode: '', error: '' };

const labState = {
  numA: -3, numOp: '+', numB: 7,
  mulA: -4, mulOp: 'mul', mulB: 3,
  fracNumA: 1, fracDenA: 2, fracNumB: 2, fracDenB: 4,
  vennOp: 'inter',
  vennMap: { 1: 'A', 2: 'A', 3: 'AB', 4: 'AB', 5: 'B', 6: 'B', 7: 'S', 8: 'S', 9: 'A', 10: 'B' },
  algA: 2, algB: 4, algX: 3, scaleX: 2, scaleTarget: 7, scaleOffset: 3,
  algDistK: 3, algDistM: 2,
  plsvA: 2, plsvB: 3, plsvC: 1, plsvD: 7, plsvX: 4, ptlsvSign: -2,
  pythA: 3, pythB: 4, pythSideA: 5, pythSideB: 6, pythSideC: 9,
  statRaw: [10, 6, 12, 6, 9],
  statFreq: [2, 3, 4, 2, 1],
  pelEvent: 'genap', pelTrialN: 60, pelRolls: 0, pelHits: 0, pelCounts: [0, 0, 0, 0, 0, 0],
  ariMapCm: 4, ariScale: 5, ariBuy: 80, ariSell: 100, ariDisc: 0,
  ariPropMode: 'senilai', ariQty: 4, ariWorkers: 5,
  interactions: {
    'bilangan-bulat': 0, pecahan: 0, himpunan: 0, aljabar: 0,
    'persamaan-linear': 0, pythagoras: 0, statistika: 0, peluang: 0, aritmetika: 0
  },
  concluded: {
    'bilangan-bulat': false, pecahan: false, himpunan: false, aljabar: false,
    'persamaan-linear': false, pythagoras: false, statistika: false, peluang: false, aritmetika: false
  }
};

let playState = {};
let blitzTimer = null;
let teacherStudentsCache = [];

function pageLabel(page) {
  const map = {
    lobby: 'Lobby Utama',
    hub: 'Peta Pulau',
    lab: 'Lab Alat Peraga',
    play: 'Misi / Tantangan',
    results: 'Hasil Misi',
    snakes: 'Ular Tangga',
    duel: 'Arena Duel',
    town: 'Open World Kuis',
    shop: 'Toko & Kostum',
    rapor: 'Rapor',
    leaderboard: 'Papan Peringkat',
    teacher: 'Ruang Guru',
    escape: 'Escape Room Detektif',
    market: 'Simulasi Pasar Pulau',
    builder: 'Pembuat Tantangan',
    globalchat: 'Chat Global',
    admin: 'Panel Developer & Admin'
  };
  return map[page] || 'Lobby Utama';
}

// ── System Notices (Update, Larangan & Pengumuman Developer) ─────
let systemNoticesCache = [];
async function refreshSystemNotices(rerender = false) {
  try {
    const d = await mqApi.systemNoticesList?.();
    if (d && d.ok) {
      systemNoticesCache = d.notices || [];
      if (rerender && ['login', 'lobby', 'globalchat'].includes(currentPage)) render();
    }
  } catch {}
}

function renderSystemNoticesBanner() {
  const active = (systemNoticesCache || []).filter(n => n && n.active !== false);
  if (!active.length) return '';
  const meta = {
    ban: { icon: '⛔', lbl: 'LARANGAN' },
    update: { icon: '🆕', lbl: 'UPDATE' },
    maint: { icon: '🛠️', lbl: 'INFO SISTEM' },
    info: { icon: '📢', lbl: 'PENGUMUMAN' }
  };
  return `
    <div class="sys-notice-strip">
      ${active.slice(0, 3).map(n => {
        const m = meta[n.category] || meta.info;
        return `
        <div class="sys-notice-item ${esc(n.category || 'info')}">
            <span><b>${m.icon} [${m.lbl}]${n.title ? ` ${esc(n.title)}` : ''}:</b> ${esc(n.text)}</span>
          </div>`;
      }).join('')}
    </div>`;
}

// ── Animated Login Hero Canvases (Karakter Hadap Depan Tanpa Bingkai) ──
let loginHeroAnim = { rafId: null, hopLeftAt: 0, hopRightAt: 0, cache: {} };
function getLoginHeroSprite(src) {
  if (!loginHeroAnim.cache[src]) {
    const im = new Image();
    im.src = src;
    loginHeroAnim.cache[src] = im;
  }
  return loginHeroAnim.cache[src];
}
getLoginHeroSprite('assets/hero-front.png');
getLoginHeroSprite('assets/companion-front.png');

function stopLoginHeroCanvas() {
  if (loginHeroAnim.rafId) { cancelAnimationFrame(loginHeroAnim.rafId); loginHeroAnim.rafId = null; }
}

function triggerLoginHeroHop(side = 'left') {
  if (side === 'right') loginHeroAnim.hopRightAt = performance.now();
  else loginHeroAnim.hopLeftAt = performance.now();
  audio.play('hop');
}

function drawLoginCharacterCanvas(cv, opts, now) {
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, t = now / 1000;
  ctx.clearRect(0, 0, W, H);

  // Subtle floating ocean sparks directly over backdrop
  for (let i = 0; i < 6; i++) {
    const sx = 24 + ((i * 39 + t * (10 + i * 2) * opts.dir) % (W - 48) + (W - 48)) % (W - 48);
    const sy = 56 + (i * 37) % (H - 110) + Math.sin(t * 2.0 + i + opts.phase) * 7;
    ctx.fillStyle = i % 2 ? 'rgba(253, 224, 71, 0.72)' : 'rgba(186, 230, 253, 0.72)';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.1 + Math.sin(t * 2.8 + i) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  const floorY = H - 16;
  const hopElapsed = opts.hopAt ? (now - opts.hopAt) / 1000 : 9;
  const hopY = hopElapsed < 0.5 ? -Math.sin((hopElapsed / 0.5) * Math.PI) * 24 : 0;
  const bob = Math.sin(t * 2.3 + opts.phase) * 4 + hopY;
  const tilt = Math.sin(t * 1.5 + opts.phase) * 0.022 + (hopElapsed < 0.5 ? Math.sin(hopElapsed * 14) * 0.055 * opts.dir : 0);

  // Soft translucent ground shadow over water/beach backdrop
  ctx.fillStyle = 'rgba(4, 18, 30, 0.34)';
  ctx.beginPath();
  ctx.ellipse(W / 2, floorY, 52 - Math.abs(hopY) * 0.35, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const sprite = getLoginHeroSprite(opts.src);
  if (sprite.complete && sprite.naturalWidth > 0) {
    const figH = H - 62;
    const figW = (sprite.naturalWidth / sprite.naturalHeight) * figH;
    const breath = 1 + Math.sin(t * 2.6 + opts.phase) * 0.014;
    ctx.save();
    ctx.translate(W / 2, floorY + bob);
    ctx.rotate(tilt);
    ctx.scale(breath, 2 - breath);
    ctx.drawImage(sprite, -figW / 2, -figH, figW, figH);
    ctx.restore();
  }

  // Greeting speech bubble only briefly on click or subtle alternating wave
  const waveSlot = Math.floor((t + opts.phase) / 4.2) % 3;
  if (hopElapsed < 1.5 || waveSlot === 0) {
    const msg = hopElapsed < 1.5 ? opts.hopText : opts.idleText;
    ctx.save();
    ctx.font = '700 12px Fredoka, sans-serif';
    const bw = Math.min(W - 12, ctx.measureText(msg).width + 20);
    ctx.fillStyle = 'rgba(255, 253, 247, 0.94)';
    ctx.strokeStyle = '#d99b38';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect((W - bw) / 2, 8, bw, 24, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#543211';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, W / 2, 20);
    ctx.restore();
  }
}

function syncLoginHeroCanvas() {
  const leftCv = $('#loginHeroLeft');
  const rightCv = $('#loginHeroRight');
  if (!leftCv && !rightCv) return;
  stopLoginHeroCanvas();
  const loop = now => {
    const cL = $('#loginHeroLeft');
    const cR = $('#loginHeroRight');
    if ((!cL && !cR) || currentPage !== 'login') { loginHeroAnim.rafId = null; return; }
    drawLoginCharacterCanvas(cL, {
      src: 'assets/hero-front.png',
      phase: 0,
      dir: 1,
      hopAt: loginHeroAnim.hopLeftAt,
      idleText: '🧭 Ayo Bertualang!',
      hopText: '⚔️ Siap Beraksi!'
    }, now);
    drawLoginCharacterCanvas(cR, {
      src: 'assets/companion-front.png',
      phase: 1.7,
      dir: -1,
      hopAt: loginHeroAnim.hopRightAt,
      idleText: '🗺️ Halo Penjelajah!',
      hopText: '✨ Peta Harta Siap!'
    }, now);
    loginHeroAnim.rafId = requestAnimationFrame(loop);
  };
  loginHeroAnim.rafId = requestAnimationFrame(loop);
}

function portraitSrcOf(photoUrl) {
  const s = String(photoUrl || '');
  return s.startsWith('data:image/') ? s : 'assets/explorer-hero.jpg';
}

let mqAvSeq = 0;

function mlGrad(id, stops, vertical = false) {
  const attrs = vertical ? 'x1="0%" y1="0%" x2="0%" y2="100%"' : 'x1="0%" y1="0%" x2="100%" y2="100%"';
  return `<linearGradient id="${id}" ${attrs}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
}

function mlRadialHaloPath(count, rOuter, rInner, rHole = 41, offsetDeg = -90) {
  const pts = [];
  const total = count * 2;
  for (let i = 0; i < total; i++) {
    const a = ((i * 360 / total) + offsetDeg) * Math.PI / 180;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push(`${i ? 'L' : 'M'}${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  const xL = (50 - rHole).toFixed(1);
  const xR = (50 + rHole).toFixed(1);
  return `${pts.join(' ')} Z M${xR},50 A${rHole},${rHole} 0 1,0 ${xL},50 A${rHole},${rHole} 0 1,0 ${xR},50 Z`;
}

function mlPetalsRing(angles, len, wid, rBase, fill, stroke, sw = 1.2) {
  return angles.map(deg => `
    <g transform="rotate(${deg} 50 50)">
      <path d="M50,${(50 - rBase - len).toFixed(1)} C${(50 + wid).toFixed(1)},${(50 - rBase - len * 0.45).toFixed(1)} ${(50 + wid * 0.72).toFixed(1)},${(50 - rBase).toFixed(1)} 50,${(50 - rBase + 2).toFixed(1)} C${(50 - wid * 0.72).toFixed(1)},${(50 - rBase).toFixed(1)} ${(50 - wid).toFixed(1)},${(50 - rBase - len * 0.45).toFixed(1)} 50,${(50 - rBase - len).toFixed(1)} Z"
        fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
    </g>`).join('');
}

function mlBlossom(cx, cy, r, petalFill, centerFill, stroke) {
  const petals = [0, 72, 144, 216, 288].map(a =>
    `<ellipse cx="0" cy="${(-r * 0.68).toFixed(1)}" rx="${(r * 0.42).toFixed(1)}" ry="${(r * 0.62).toFixed(1)}" fill="${petalFill}" stroke="${stroke}" stroke-width="0.95" transform="rotate(${a})"/>`
  ).join('');
  return `<g transform="translate(${cx} ${cy})">${petals}<circle cx="0" cy="0" r="${(r * 0.34).toFixed(1)}" fill="${centerFill}" stroke="${stroke}" stroke-width="0.85"/></g>`;
}

function mlGem(cx, cy, rx, ry, fill, stroke = '#fff') {
  return `<polygon points="${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="1.15"/><line x1="${cx - rx * 0.45}" y1="${cy}" x2="${cx}" y2="${cy - ry * 0.55}" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>`;
}

function mlWingPair(fill, stroke) {
  const oneWing = `<path d="M9,38 C-4,26 -15,15 -18,3 C-7,11 3,17 11,22 C-5,22 -14,26 -16,32 C-4,31 4,32 10,36 C-3,38 -11,43 -12,50 C-2,47 5,45 10,48 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.25" stroke-linejoin="round"/>`;
  return `${oneWing}<g transform="translate(100 0) scale(-1 1)">${oneWing}</g>`;
}

function mlCrownTop(fill, stroke, gemFill) {
  return `
    <path d="M31,7 L25,-12 L39,-3 L50,-19 L61,-3 L75,-12 L69,7 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.45" stroke-linejoin="round"/>
    ${mlGem(50, -5, 4.2, 5.4, gemFill, '#fffbeb')}
    <circle cx="25" cy="-12" r="2.3" fill="#fffbeb" stroke="${stroke}" stroke-width="0.9"/>
    <circle cx="75" cy="-12" r="2.3" fill="#fffbeb" stroke="${stroke}" stroke-width="0.9"/>`;
}

function renderMlBorderSvg(borderKey) {
  const uid = `mqb${++mqAvSeq}`;
  const gA = `${uid}a`;
  const gB = `${uid}b`;
  const gC = `${uid}c`;
  let defs = '';
  let back = '';
  let ringFill = `url(#${gA})`;
  let ringStroke = '#78350f';
  let innerStroke = 'rgba(255,255,255,0.82)';
  let front = '';

  if (borderKey === 'mq-border-ocean') {
    defs = mlGrad(gA, [['0%', '#38bdf8'], ['50%', '#0284c7'], ['100%', '#0e7490']])
      + mlGrad(gB, [['0%', '#e0f2fe'], ['60%', '#06b6d4'], ['100%', '#1d4ed8']]);
    ringStroke = '#082f49';
    back = `
      <path d="${mlRadialHaloPath(8, 56, 46.5, 41, 22.5)}" fill="url(#${gB})" fill-rule="evenodd" stroke="#0c4a6e" stroke-width="1.2"/>
      <path d="M9,62 C-4,56 -9,43 2,34 C-1,44 3,52 10,55 Z" fill="#38bdf8" stroke="#0c4a6e" stroke-width="1.1"/>
      <path d="M91,62 C104,56 109,43 98,34 C101,44 97,52 90,55 Z" fill="#38bdf8" stroke="#0c4a6e" stroke-width="1.1"/>`;
    front = `
      <path d="M40,6 L40,-7 L44,-4 L50,-16 L56,-4 L60,-7 L60,6 Z" fill="url(#${gB})" stroke="#082f49" stroke-width="1.2" stroke-linejoin="round"/>
      ${mlGem(50, -3, 3.6, 4.8, '#bae6fd', '#0c4a6e')}
      <circle cx="50" cy="94" r="3.6" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.2"/>
      <circle cx="8" cy="50" r="2.6" fill="#7dd3fc" stroke="#0c4a6e" stroke-width="1"/>
      <circle cx="92" cy="50" r="2.6" fill="#7dd3fc" stroke="#0c4a6e" stroke-width="1"/>`;
  } else if (borderKey === 'mq-border-emerald') {
    defs = mlGrad(gA, [['0%', '#34d399'], ['50%', '#059669'], ['100%', '#064e3b']])
      + mlGrad(gB, [['0%', '#fef08a'], ['65%', '#22c55e'], ['100%', '#14532d']]);
    ringStroke = '#052e16';
    back = mlPetalsRing([0, 60, 120, 180, 240, 300], 11, 6.5, 45.5, `url(#${gB})`, '#064e3b', 1.2)
      + mlPetalsRing([30, 90, 150, 210, 270, 330], 8.5, 4.8, 46, '#fde047', '#065f46', 1.05);
    front = `
      ${mlBlossom(16, 22, 7.5, '#bbf7d0', '#fbbf24', '#065f46')}
      ${mlBlossom(84, 22, 7.5, '#bbf7d0', '#fbbf24', '#065f46')}
      ${mlGem(50, 4, 4.8, 6.2, '#34d399', '#fef08a')}
      <path d="M36,92 Q50,101 64,92 Q50,95 36,92 Z" fill="#facc15" stroke="#065f46" stroke-width="1.1"/>`;
  } else if (borderKey === 'mq-border-sakura') {
    defs = mlGrad(gA, [['0%', '#fbcfe8'], ['50%', '#f472b6'], ['100%', '#be185d']])
      + mlGrad(gB, [['0%', '#fff1f2'], ['55%', '#f9a8d4'], ['100%', '#db2777']]);
    ringStroke = '#831843';
    back = mlPetalsRing([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], 9.2, 6.4, 45.5, `url(#${gB})`, '#9d174d', 1.1);
    front = `
      ${mlBlossom(15, 20, 10.2, '#fbcfe8', '#fde047', '#9d174d')}
      ${mlBlossom(85, 21, 9.2, '#fbcfe8', '#fde047', '#9d174d')}
      ${mlBlossom(82, 82, 9.6, '#fbcfe8', '#fde047', '#9d174d')}
      ${mlGem(50, 5, 4.2, 5.4, '#f43f5e', '#fff1f2')}
      <circle cx="18" cy="81" r="2.6" fill="#fef08a" stroke="#9d174d" stroke-width="1"/>`;
  } else if (borderKey === 'mq-border-flame') {
    defs = mlGrad(gA, [['0%', '#fde047'], ['48%', '#f97316'], ['100%', '#991b1b']])
      + mlGrad(gB, [['0%', '#fef08a'], ['45%', '#ef4444'], ['100%', '#450a0a']]);
    ringStroke = '#450a0a';
    back = `
      <path d="${mlRadialHaloPath(16, 59.5, 47.2, 41, 0)}" fill="url(#${gB})" fill-rule="evenodd" stroke="#450a0a" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M7,64 C-9,52 -15,34 -8,14 C-4,28 2,36 9,41 Z" fill="url(#${gB})" stroke="#450a0a" stroke-width="1.2"/>
      <path d="M93,64 C109,52 115,34 108,14 C104,28 98,36 91,41 Z" fill="url(#${gB})" stroke="#450a0a" stroke-width="1.2"/>`;
    front = `
      <path d="M37,8 L50,-14 L63,8 Z" fill="url(#${gA})" stroke="#450a0a" stroke-width="1.3"/>
      ${mlGem(50, 1, 4.5, 6.2, '#ef4444', '#fef08a')}
      <polygon points="44,91 56,91 50,104" fill="#fbbf24" stroke="#450a0a" stroke-width="1.2"/>`;
  } else if (borderKey === 'mq-border-cosmos') {
    defs = mlGrad(gA, [['0%', '#38bdf8'], ['50%', '#8b5cf6'], ['100%', '#ec4899']])
      + mlGrad(gB, [['0%', '#e0f2fe'], ['45%', '#a855f7'], ['100%', '#312e81']]);
    ringStroke = '#1e1b4b';
    back = `
      ${mlWingPair(`url(#${gB})`, '#1e1b4b')}
      <path d="${mlRadialHaloPath(8, 57, 46.5, 41, 22.5)}" fill="url(#${gA})" fill-rule="evenodd" stroke="#312e81" stroke-width="1.2"/>`;
    front = `
      <path d="M34,8 L43,-4 L50,-16 L57,-4 L66,8 Z" fill="url(#${gB})" stroke="#1e1b4b" stroke-width="1.3" stroke-linejoin="round"/>
      ${mlGem(50, -1, 4.2, 5.8, '#38bdf8', '#fdf4ff')}
      <circle cx="20" cy="14" r="2.2" fill="#e0f2fe"/><circle cx="80" cy="14" r="2.2" fill="#e0f2fe"/>
      ${mlGem(50, 95, 4.4, 4.4, '#c084fc', '#fff')}`;
  } else if (borderKey === 'mq-border-guru-royal') {
    defs = mlGrad(gA, [['0%', '#fef08a'], ['45%', '#f59e0b'], ['100%', '#991b1b']])
      + mlGrad(gB, [['0%', '#fde047'], ['65%', '#d97706'], ['100%', '#78350f']]);
    ringStroke = '#450a0a';
    back = `<path d="${mlRadialHaloPath(12, 55, 47, 41, 15)}" fill="url(#${gB})" fill-rule="evenodd" stroke="#450a0a" stroke-width="1.2"/>`;
    front = `
      ${mlCrownTop(`url(#${gB})`, '#450a0a', '#ef4444')}
      <path d="M33,91 L50,100 L67,91 L61,89 Q50,93 39,89 Z" fill="url(#${gB})" stroke="#450a0a" stroke-width="1.15"/>`;
  } else if (borderKey === 'mq-border-guru-sage') {
    defs = mlGrad(gA, [['0%', '#fde68a'], ['50%', '#2563eb'], ['100%', '#1e3a8a']])
      + mlGrad(gB, [['0%', '#fef08a'], ['55%', '#d97706'], ['100%', '#1e3a8a']]);
    ringStroke = '#172554';
    back = `
      <path d="${mlRadialHaloPath(12, 56, 47.2, 41, 0)}" fill="url(#${gB})" fill-rule="evenodd" stroke="#172554" stroke-width="1.15"/>
      ${mlPetalsRing([72, 108, 252, 288], 12, 6.2, 46, '#93c5fd', '#1e3a8a', 1.1)}`;
    front = `
      ${mlBlossom(50, 2, 7.2, '#60a5fa', '#fde047', '#172554')}
      ${mlGem(50, 95, 4.2, 5.2, '#3b82f6', '#fef08a')}`;
  } else if (borderKey === 'mq-border-guru-sovereign') {
    defs = mlGrad(gA, [['0%', '#fef08a'], ['35%', '#f59e0b'], ['70%', '#10b981'], ['100%', '#dc2626']])
      + mlGrad(gB, [['0%', '#fffbeb'], ['50%', '#f59e0b'], ['100%', '#78350f']])
      + mlGrad(gC, [['0%', '#6ee7b7'], ['55%', '#059669'], ['100%', '#451a03']]);
    ringStroke = '#451a03';
    back = `
      <path d="${mlRadialHaloPath(16, 61.5, 47.5, 41, 11.25)}" fill="url(#${gB})" fill-rule="evenodd" stroke="#451a03" stroke-width="1.15"/>
      ${mlWingPair(`url(#${gC})`, '#451a03')}`;
    front = `
      ${mlCrownTop(`url(#${gB})`, '#451a03', '#10b981')}
      ${mlGem(50, 95, 4.5, 5.5, '#ef4444', '#fef08a')}`;
  } else if (borderKey === 'mq-border-developer-special') {
    defs = mlGrad(gA, [['0%', '#22d3ee'], ['50%', '#4f46e5'], ['100%', '#fbbf24']])
      + mlGrad(gB, [['0%', '#a5f3fc'], ['50%', '#6366f1'], ['100%', '#1e1b4b']])
      + mlGrad(gC, [['0%', '#fef08a'], ['55%', '#f59e0b'], ['100%', '#78350f']]);
    ringStroke = '#1e1b4b';
    innerStroke = '#a5f3fc';
    back = `
      ${mlWingPair(`url(#${gB})`, '#1e1b4b')}
      <path d="${mlRadialHaloPath(12, 57.5, 47.2, 41, 0)}" fill="url(#${gC})" fill-rule="evenodd" stroke="#1e1b4b" stroke-width="1.2"/>`;
    front = `
      ${mlCrownTop(`url(#${gC})`, '#1e1b4b', '#22d3ee')}
      <circle cx="20" cy="14" r="2.3" fill="#22d3ee" stroke="#1e1b4b" stroke-width="0.9"/>
      <circle cx="80" cy="14" r="2.3" fill="#22d3ee" stroke="#1e1b4b" stroke-width="0.9"/>
      <path d="M35,91 L50,101 L65,91 L59,89 Q50,94 41,89 Z" fill="url(#${gC})" stroke="#1e1b4b" stroke-width="1.15"/>
      ${mlGem(50, 95, 4.2, 5.2, '#38bdf8', '#fef08a')}`;
  } else if (borderKey === 'mq-border-default-guru') {
    defs = mlGrad(gA, [['0%', '#fbbf24'], ['50%', '#dc2626'], ['100%', '#7f1d1d']])
      + mlGrad(gB, [['0%', '#fef08a'], ['100%', '#b45309']]);
    ringStroke = '#450a0a';
    back = mlPetalsRing([0, 90, 180, 270], 7.5, 4.2, 46, `url(#${gB})`, '#7f1d1d', 1.1);
    front = `${mlGem(50, 5, 4, 5, '#ef4444', '#fef08a')}`;
  } else {
    defs = mlGrad(gA, [['0%', '#fde68a'], ['55%', '#d97706'], ['100%', '#78350f']]);
    ringStroke = '#4d2c0f';
    back = `<path d="${mlRadialHaloPath(4, 55, 46.5, 41, 0)}" fill="#fbbf24" fill-rule="evenodd" stroke="#4d2c0f" stroke-width="1.1"/>`;
    front = `
      <circle cx="17" cy="17" r="2.2" fill="#fef08a" stroke="#78350f" stroke-width="0.9"/>
      <circle cx="83" cy="17" r="2.2" fill="#fef08a" stroke="#78350f" stroke-width="0.9"/>
      <circle cx="17" cy="83" r="2.2" fill="#fef08a" stroke="#78350f" stroke-width="0.9"/>
      <circle cx="83" cy="83" r="2.2" fill="#fef08a" stroke="#78350f" stroke-width="0.9"/>`;
  }

  return `
    <svg class="mq-avatar-ml-svg" viewBox="-22 -22 144 144" aria-hidden="true">
      <defs>${defs}</defs>
      ${back}
      <circle cx="50" cy="50" r="44.8" fill="none" stroke="${ringFill}" stroke-width="7.6"/>
      <circle cx="50" cy="50" r="48.5" fill="none" stroke="${ringStroke}" stroke-width="1.4"/>
      <circle cx="50" cy="50" r="41" fill="none" stroke="${innerStroke}" stroke-width="1.3"/>
      ${front}
    </svg>`;
}

function resolveBorderItem(borderId, role = 'student') {
  if (!borderId || role === 'developer') return null;
  const item = shopItems.find(x => x.id === borderId && x.slot === 'border');
  if (!item) return null;
  const safeRole = role === 'teacher' ? 'teacher' : 'student';
  if (item.forRole && item.forRole !== safeRole) return null;
  return item;
}

function renderAvatarWithBorder({ photoUrl = '', name = 'Penjelajah', role = 'student', borderId = '', size = 76, extraHtml = '', cls = '', allowDevBorder = false } = {}) {
  const safeRole = role === 'developer' ? 'developer' : (role === 'teacher' ? 'teacher' : 'student');
  const bItem = resolveBorderItem(borderId, safeRole);
  const useDevSpecial = safeRole === 'developer' && allowDevBorder;
  const ringCls = safeRole === 'developer'
    ? (useDevSpecial ? 'mq-border-developer-special' : 'mq-border-developer')
    : (bItem
      ? bItem.borderClass
      : (safeRole === 'teacher' ? 'mq-border-default-guru' : 'mq-border-default-student'));
  const isMl = safeRole !== 'developer' || useDevSpecial;
  const frameTitle = useDevSpecial
    ? 'Bingkai Eksklusif Developer'
    : (bItem ? bItem.name : (safeRole === 'teacher' ? 'Akun Guru' : (safeRole === 'developer' ? 'Developer' : 'Penjelajah')));
  const padPx = isMl ? 0 : 2.5;
  return `
    <div class="mq-avatar-frame ${isMl ? 'has-ml ' : ''}${ringCls} ${cls}" style="--av-size:${size}px;padding:${padPx}px" title="${esc(frameTitle)}">
      <img class="mq-avatar-img" src="${portraitSrcOf(photoUrl)}" alt="${esc(name)}">
      ${isMl ? renderMlBorderSvg(ringCls) : ''}
      ${extraHtml}
    </div>`;
}

function explorerImg(cls = 'portrait-card', srcOverride = '') {
  const src = srcOverride ? portraitSrcOf(srcOverride) : portraitSrcOf(state.photoUrl);
  return `<img class="${cls}" src="${src}" alt="Penjelajah Ekspedisi">`;
}

function triggerProfilePhotoUpload() {
  audio.play('click');
  const inp = $('#profilePhotoInput');
  if (inp) {
    inp.value = '';
    inp.click();
  }
}

function handleProfilePhotoFile(input) {
  const file = input && input.files && input.files[0];
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const sz = 128;
      const cv = document.createElement('canvas');
      cv.width = sz;
      cv.height = sz;
      const ctx = cv.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, sz, sz);
      state.photoUrl = cv.toDataURL('image/jpeg', 0.78);
      state.save('Upload Foto Profil');
      audio.play('coin');
      render();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function clearProfilePhoto() {
  state.photoUrl = '';
  state.save('Reset Foto Profil');
  audio.play('click');
  render();
}
function guardianImg(islandId, cls = 'portrait-medallion') {
  const isl = islands.find(x => x.id === islandId) || islands[0];
  return `<img class="${cls}" src="${isl.portrait}" alt="${isl.guardianName}">`;
}

// ── FX & Navigation ───────────────────────────────────────────────
function createParticles() {
  const c = $('#particles');
  if (!c || c.childElementCount > 0) return;
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('div');
    s.className = 'sea-spark';
    const sz = 4 + Math.random() * 5;
    s.style.width = `${sz}px`;
    s.style.height = `${sz}px`;
    s.style.left = `${Math.random() * 100}%`;
    s.style.top = `${52 + Math.random() * 44}%`;
    s.style.animationDuration = `${4 + Math.random() * 4}s`;
    s.style.animationDelay = `${Math.random() * 4}s`;
    c.appendChild(s);
  }
}

function createConfetti(count = 28) {
  const fx = $('#fx-layer') || document.body;
  const cols = ['#ffca3a', '#0d9488', '#e14d43', '#16a34a', '#3b82f6'];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'confetti-piece';
    el.style.left = `${Math.random() * 100}%`;
    el.style.background = cols[Math.floor(Math.random() * cols.length)];
    el.style.width = `${7 + Math.random() * 6}px`;
    el.style.height = `${8 + Math.random() * 8}px`;
    el.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    el.style.animationDuration = `${1.4 + Math.random() * 1.6}s`;
    fx.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }
}

function clearTimers() {
  if (blitzTimer) { clearInterval(blitzTimer); blitzTimer = null; }
  if (typeof globalChatPollIv !== 'undefined' && globalChatPollIv) { clearInterval(globalChatPollIv); globalChatPollIv = null; }
  if (typeof stopLoginHeroCanvas === 'function') stopLoginHeroCanvas();
  if (typeof stopWorldSync === 'function') stopWorldSync();
  if (typeof stopDuelPolling === 'function') stopDuelPolling();
  if (typeof stopSnakesTimers === 'function') stopSnakesTimers();
  if (typeof stopEscapeTimers === 'function') stopEscapeTimers();
  if (typeof stopMarketTimers === 'function') stopMarketTimers();
}

let lastPresenceSentMs = 0;
let presenceIv = null;

function sendPresenceHeartbeat(force = false, explicitActivity = '') {
  if (!state.name || state.accountKey === '__dev_sandbox__' || state.role === 'developer') return;
  const now = Date.now();
  if (!force && now - lastPresenceSentMs < 15000) return;
  lastPresenceSentMs = now;
  const act = explicitActivity || pageLabel(currentPage);
  mqApi.pingPresence?.({ name: state.name, accountKey: state.accountKey || '', role: state.role || '', activity: act, online: true }).catch(() => {});
}

function startPresenceLoop() {
  if (presenceIv) clearInterval(presenceIv);
  presenceIv = setInterval(() => {
    if (state.name && !document.hidden) sendPresenceHeartbeat(false);
  }, 25000);
}

function formatLastSeen(tsSec) {
  const n = Number(tsSec || 0);
  if (!n) return '-';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - n);
  if (diff < 60) return 'Baru saja';
  if (diff < 3600) return `${Math.floor(diff / 60)} mnt lalu`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
  return new Date(n * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

let navHistory = [];

function goBack() {
  while (navHistory.length) {
    const prev = navHistory.pop();
    if (prev && prev.page && prev.page !== currentPage) {
      return navigate(prev.page, prev.params || {}, { skipHistory: true });
    }
  }
  return navigate('lobby', {}, { skipHistory: true });
}

function bgmMoodForPage(page) {
  if (['play', 'duel', 'escape'].includes(page)) return 'battle';
  if (['snakes', 'market', 'town'].includes(page)) return 'game';
  if (['lab', 'teacher', 'builder', 'rapor'].includes(page)) return 'lab';
  return 'adventure';
}

function navigate(page, params = {}, opts = {}) {
  const prevPage = currentPage;
  const prevParams = pageParams || {};
  clearTimers();
  document.activeElement?.blur?.();
  if (page === 'login' || page === 'lobby') {
    navHistory = [];
  } else if (!opts.skipHistory && prevPage && prevPage !== 'login' && (prevPage !== page || JSON.stringify(prevParams) !== JSON.stringify(params))) {
    navHistory.push({ page: prevPage, params: prevParams });
    if (navHistory.length > 15) navHistory.shift();
  }
  currentPage = page;
  pageParams = params;
  document.body.dataset.page = page;
  document.body.dataset.scene = page === 'lab' ? 'lab' : (['play', 'duel', 'escape'].includes(page) ? 'arena' : 'ocean');
  audio.setBgmTheme(bgmMoodForPage(page));
  if (params.islandId) {
    selectedIslandId = params.islandId;
    activeLabId = params.islandId;
  }
  if (state.name && page !== 'login') {
    if (prevPage !== page && ['snakes', 'duel', 'town', 'escape', 'market', 'builder'].includes(page)) {
      state.recordModePlay(page);
    }
    state.save(pageLabel(page));
    sendPresenceHeartbeat(true, pageLabel(page));
  }
  const host = app();
  if (host) {
    host.classList.remove('page-enter');
    void host.offsetWidth;
    host.classList.add('page-enter');
  }
  render();
  if (page === 'builder' && typeof refreshClassBank === 'function' && !builderLoading) {
    refreshClassBank().then(() => {
      if (currentPage === 'builder' && !builderPlaySession) renderQuizBuilder();
    });
  }
  window.scrollTo(0, 0);
}

function toggleSound() {
  const justActivated = audio._justUnlockedAt && (Date.now() - audio._justUnlockedAt) < 450;
  if (!audio.muted && (!audio.ctx || audio.ctx.state !== 'running' || justActivated)) {
    audio._justUnlockedAt = 0;
    audio.unlock(true);
    audio.tryStartBgm(bgmMoodForPage(currentPage));
    audio.play('click');
    return render();
  }
  audio.toggleMute();
  audio.play('click');
  render();
}

function openHelpModal() {
  audio.play('click');
  if ($('#help-modal')) return;
  const m = document.createElement('div');
  m.id = 'help-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `
    <div class="panel modal-card" role="dialog" aria-modal="true">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2 style="font-family:var(--f-display);color:#543211;font-size:1.5rem">Panduan MathQuest</h2>
        <button class="gbtn gbtn-red gbtn-round" onclick="closeHelpModal()">×</button>
      </div>
      <ol style="padding-left:20px;display:grid;gap:7px;font-size:0.93rem">
        <li><strong>Video Kisah Petualangan Koboi 3D:</strong> Bisa diputar kapan saja lewat tombol di bawah jika ingin menonton cerita pengantar petualangan!</li>
        <li><strong>Kode Kelas Guru &amp; Database Online:</strong> Masukkan <strong>Kode Kelas Guru</strong> (contoh: <code>VII-3</code>) agar progresmu tampil langsung di Ruang Guru. Kamu bisa keluar lewat <strong>🚪 Keluar</strong> atau hapus akun lewat menu <strong>📓 Rapor</strong>.</li>
        <li><strong>Open World &amp; Kuis Materi Akhir:</strong> Ruang tunggu interaktif bergaya game! Gerakkan karaktermu bebas sambil menunggu seluruh kelas masuk sebelum Guru memulai Kuis Materi Akhir secara serentak.</li>
        <li><strong>Mode Belajar &amp; Bermain Lengkap:</strong> Peta Misi Pulau, 9 Lab Alat Peraga, Ular Tangga 100 Petak + Dadu 3D + Duel, Arena Duel <em>Shadow Fight</em>, Detektif Escape Room, Simulasi Pasar Pulau, &amp; Pembuat Kuis Kustom.</li>
      </ol>
      <button class="gbtn gbtn-green gbtn-full" onclick="closeHelpModal();playOpening3D(null,true)">
        🎬 Putar Video Kisah Petualangan 3D
      </button>
      <button class="gbtn gbtn-gold gbtn-full" onclick="closeHelpModal()">Siap Berpetualang!</button>
    </div>`;
  m.addEventListener('click', e => { if (e.target === m) closeHelpModal(); });
  document.body.appendChild(m);
}
function closeHelpModal() { $('#help-modal')?.remove(); }

let adminSession = { verified: false, code: '', err: '' };

function openCreditModal() {
  audio.play('click');
  $('#credit-modal')?.remove();
  const m = document.createElement('div');
  m.id = 'credit-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `
    <div class="panel modal-card" role="dialog" aria-modal="true" style="max-width:480px;text-align:center">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2 style="font-family:var(--f-display);color:#543211;font-size:1.48rem">ℹ️ Info Pembuat &amp; Developer</h2>
        <button class="gbtn gbtn-red gbtn-round" onclick="closeCreditModal()">×</button>
      </div>
      <div style="padding:14px;border-radius:12px;background:#fffdf7;border:2.5px solid #c9a66b;display:grid;gap:8px;justify-items:center">
        <img class="portrait-medallion" src="assets/creator-photo.jpg" alt="Mayzam Idzhar Hanafi" onerror="this.src='assets/explorer-hero.jpg'">
        <div style="font-family:var(--f-display);font-size:1.35rem;color:#543211">Mayzam Idzhar Hanafi</div>
        <div style="display:grid;gap:5px;font-size:0.93rem;color:var(--ink-soft)">
          <div>📧 Email: <a href="mailto:myidzharnotes@gmail.com" style="color:#0f5f7d;font-weight:700">myidzharnotes@gmail.com</a></div>
          <div>📷 Instagram: <a href="https://instagram.com/myhanafie" target="_blank" rel="noopener noreferrer" style="color:#0f5f7d;font-weight:700">@myhanafie</a></div>
          <div style="font-weight:700;color:#94622b;margin-top:2px">@ 2026</div>
        </div>
      </div>

      <div style="padding:12px;border-radius:12px;background:#fff8eb;border:2px solid #d4b483;display:grid;gap:8px;text-align:left">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <b style="color:#7c2d12;font-size:0.96rem">🛠️ Portal Developer &amp; Admin</b>
          <span style="font-size:0.74rem;font-weight:700;color:${adminSession.verified ? '#15803d' : '#64748b'}">
            ${adminSession.verified ? '🟢 Akses Aktif' : '🔒 Terkunci'}
          </span>
        </div>
        ${adminSession.verified ? `
          <p style="font-size:0.84rem;color:var(--ink-soft)">Mode Developer aktif. Anda dapat mengelola akun Guru/Siswa, menerbitkan Update/Larangan, moderasi Chat/Room, dan mengakses semua fitur.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="gbtn gbtn-green gbtn-sm" style="flex:1" onclick="closeCreditModal();openAdminDashboard()">🚀 Buka Dashboard Developer</button>
            <button class="gbtn gbtn-red gbtn-sm" onclick="lockAdminSession()">🔒 Kunci</button>
          </div>
        ` : `
          <p style="font-size:0.82rem;color:var(--ink-soft)">Khusus Pengembang / Administrator utama untuk kontrol penuh sistem &amp; pengumuman.</p>
          <form style="display:flex;gap:6px" onsubmit="event.preventDefault();verifyAdminFromModal()">
            <input class="input-journal" id="adminSecretInput" type="password" autocomplete="new-password"
              placeholder="Masukkan Kode Developer…" style="padding:7px 10px;font-size:0.9rem;text-align:left">
            <button class="gbtn gbtn-red gbtn-sm" type="submit">🔓 Masuk</button>
          </form>
          ${adminSession.err ? `<div style="color:#b91c1c;font-weight:700;font-size:0.8rem">${esc(adminSession.err)}</div>` : ''}
        `}
      </div>
      <button class="gbtn gbtn-gold gbtn-full" onclick="closeCreditModal()">Tutup</button>
    </div>`;
  m.addEventListener('click', e => { if (e.target === m) closeCreditModal(); });
  document.body.appendChild(m);
}
function closeCreditModal() { $('#credit-modal')?.remove(); }

async function verifyAdminFromModal() {
  const code = ($('#adminSecretInput')?.value || '').trim();
  if (!code) {
    adminSession.err = 'Masukkan Kode Developer dulu.';
    return openCreditModal();
  }
  try {
    const res = await mqApi.adminVerify(code);
    if (res && res.ok) {
      adminSession = { verified: true, code: code.toUpperCase(), err: '' };
      audio.play('victory');
      closeCreditModal();
      openAdminDashboard();
    } else {
      adminSession.err = (res && res.error) || 'Kode Developer salah.';
      audio.play('wrong');
      openCreditModal();
    }
  } catch {
    adminSession.err = 'Gagal memverifikasi kode.';
    openCreditModal();
  }
}

function lockAdminSession() {
  adminSession = { verified: false, code: '', err: '' };
  globalChatSendAs = 'auto';
  const wasDevSandbox = state.accountKey === '__dev_sandbox__' || state.role === 'developer';
  if (wasDevSandbox) {
    state.clearSession();
    resetAuthForms();
  }
  audio.play('click');
  if (wasDevSandbox) navigate('login');
  else if (currentPage === 'admin') navigate(state.name ? 'lobby' : 'login');
  else openCreditModal();
}

// Streamlined Navigation Bar: Back History + Improved Lobby Icon + Aligned Height Icons!
function navBar() {
  const isLobby = currentPage === 'lobby';
  const prevEntry = navHistory.length ? navHistory[navHistory.length - 1] : null;
  const showSeparateBack = !isLobby && prevEntry && prevEntry.page !== 'lobby';
  const roleTag = state.role === 'developer'
    ? '🛠️ ' + esc(state.name) + ' · Developer'
    : (state.role === 'teacher'
      ? `${state.avatarIcon} ${esc(state.name)} · Guru`
      : `${state.avatarIcon} ${esc(state.name)} · ⭐ ${state.getTotalStars()}`);
  return `
    <header class="nav-shell">
      <div class="nav-left">
        ${showSeparateBack ? `<button class="gbtn gbtn-wood gbtn-sm" onclick="audio.play('click');goBack()" title="Kembali ke halaman sebelumnya">◀ Kembali</button>` : ''}
        ${!isLobby ? `<button class="gbtn gbtn-wood gbtn-sm" onclick="audio.play('click');navigate('lobby')" title="Kembali ke Lobby">🏠 Lobby</button>` : ''}
        <span class="hud-plate">${roleTag}</span>
        ${state.role === 'teacher' && currentPage !== 'teacher'
          ? `<button class="gbtn gbtn-red gbtn-sm" onclick="audio.play('click');openTeacherDashboard()">👑 Ruang Guru</button>` : ''}
        ${adminSession.verified && currentPage !== 'admin'
          ? `<button class="gbtn gbtn-gold gbtn-sm" onclick="audio.play('click');openAdminDashboard()">🛠️ Developer</button>` : ''}
      </div>

      <div class="nav-right">
        <span class="hud-plate tnum">🪙 ${state.coins}</span>
        <button class="gbtn gbtn-gold gbtn-icon" onclick="openCreditModal()" title="Info &amp; Developer" aria-label="Info &amp; Developer">ℹ️</button>
        <button class="gbtn gbtn-gold gbtn-icon" onclick="openHelpModal()" title="Panduan" aria-label="Panduan">❓</button>
        <button class="gbtn gbtn-gold gbtn-icon" onclick="toggleSound()" title="Suara &amp; Musik (M)" aria-label="Suara &amp; Musik">${audio.muted ? '🔇' : '🔊'}</button>
        ${state.name ? `<button class="gbtn gbtn-red gbtn-sm" onclick="doLogout()" title="Keluar dari akun">🚪 Keluar</button>` : ''}
      </div>
    </header>`;
}

// ── Router ────────────────────────────────────────────────────────
function render() {
  switch (currentPage) {
    case 'login': renderLogin(); break;
    case 'lobby': renderLobby(); break;
    case 'hub': renderHub(); break;
    case 'lab': renderLab(); break;
    case 'play': renderPlay(); break;
    case 'results': renderResults(); break;
    case 'snakes': renderSnakesLadders(); break;
    case 'duel': renderDuel(); break;
    case 'town': renderTown(); break;
    case 'shop': renderShop(); break;
    case 'rapor': renderRapor(); break;
    case 'leaderboard': renderLeaderboard(); break;
    case 'teacher': renderTeacherDashboard(); break;
    case 'escape': renderEscapeRoom(); break;
    case 'market': renderMarketSim(); break;
    case 'builder': renderQuizBuilder(); break;
    case 'globalchat': renderGlobalChatPage(); break;
    case 'admin': renderAdminDashboard(); break;
    default: renderLogin();
  }
}

// ── PAGE: Login & Register (Siswa Utama + Guru di Pojok Atas) ────
const teacherAuthUI = { mode: 'login', name: '', pin: '', teacherCode: '', classCode: '', error: '' };

function renderLogin() {
  const tip = rand(expeditionTips);
  const isReg = authUI.mode === 'register';

  app().innerHTML = `
    <div class="wrap">
      <div class="login-stage">
        <div class="login-top-bar">
          <button class="gbtn gbtn-red gbtn-sm" id="teacherPortalBtn" onclick="openTeacherAuthModal()">👑 Akun Guru</button>
          <button class="gbtn gbtn-gold gbtn-icon" id="creditInfoBtn" onclick="openCreditModal()" title="Info Pembuat" aria-label="Info Pembuat">ℹ️</button>
          <button class="gbtn gbtn-gold gbtn-icon" onclick="openHelpModal()" title="Panduan" aria-label="Panduan">❓</button>
          <button class="gbtn gbtn-gold gbtn-icon" onclick="toggleSound()" title="Suara &amp; Musik" aria-label="Suara &amp; Musik">${audio.muted ? '🔇' : '🔊'}</button>
        </div>

        <div style="text-align:center">
          <h1 class="gh" style="font-size:clamp(2.1rem,5.4vw,3.4rem)">MathQuest: Kerajaan Angka</h1>
          <p class="heading-sub" style="color:#eef9fc;font-weight:600;font-size:0.98rem;text-shadow:0 2px 4px rgba(0,0,0,0.4)">
            Petualangan Matematika · 9 Lab Interaktif · Ular Tangga · Arena Duel · Open World Kuis
          </p>
        </div>

        <div class="login-grid">
          <div class="explorer-showcase login-char-col left">
            <canvas id="loginHeroLeft" class="login-hero-cv" width="240" height="350" onclick="triggerLoginHeroHop('left')" title="Klik karakter untuk menyapa!"></canvas>
          </div>

          <div class="login-form-col">
            ${renderSystemNoticesBanner()}
            <form class="panel" style="display:grid;gap:10px" autocomplete="off" onsubmit="event.preventDefault();submitAuth()">
            <div class="auth-tabs">
              <button type="button" class="gbtn gbtn-sm ${!isReg ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setAuthField('mode','login')">🎒 Masuk Siswa</button>
              <button type="button" class="gbtn gbtn-sm ${isReg ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setAuthField('mode','register')">✨ Daftar Siswa</button>
            </div>

            <div>
              <label for="name-input" style="display:block;font-weight:700;font-size:0.86rem;margin-bottom:3px;color:#5f4e3c">Nama Siswa</label>
              <input class="input-journal" id="name-input" type="text" maxlength="20"
                placeholder="Contoh: May Hanafi" value="${esc(authUI.name)}" autocomplete="off"
                oninput="authUI.name=this.value">
            </div>

            <div>
              <label for="pin-input" style="display:block;font-weight:700;font-size:0.86rem;margin-bottom:3px;color:#5f4e3c">PIN / Password (min. 4 karakter)</label>
              <input class="input-journal" id="pin-input" type="password" maxlength="24"
                placeholder="Minimal 4 karakter" value="${esc(authUI.pin)}" autocomplete="new-password"
                oninput="authUI.pin=this.value">
            </div>

            <div>
              <label for="class-code-input" style="display:block;font-weight:700;font-size:0.84rem;margin-bottom:3px;color:#0f5f7d">
                🏫 Kode Kelas Guru <span style="font-weight:500;color:#64748b">(opsional, wajib agar terbaca Guru kelasmu)</span>
              </label>
              <input class="input-journal" id="class-code-input" type="text" maxlength="12"
                placeholder="Contoh: VII-3 (kosongkan jika mandiri)" value="${esc(authUI.classCode)}" autocomplete="off"
                style="text-transform:uppercase;letter-spacing:0.06em"
                oninput="authUI.classCode=this.value.toUpperCase()">
            </div>

            ${isReg ? `
              <div>
                <span style="display:block;font-weight:700;font-size:0.85rem;margin-bottom:4px;color:#5f4e3c">Pilih Peran</span>
                <div class="avatar-picker">
                  ${avatars.map(a => `
                    <button type="button" class="avatar-opt ${state.avatar === a.id ? 'selected' : ''}" onclick="pickAvatar('${a.id}')">
                      <span>${a.icon}</span>${a.label}
                    </button>`).join('')}
                </div>
              </div>` : ''}

            <div class="auth-err">${esc(authUI.error)}</div>

            <button class="gbtn gbtn-gold gbtn-lg gbtn-full" type="submit">
              ${isReg ? '🧭 Daftar & Mulai!' : '⛵ Masuk Sekarang'}
            </button>
          </form>
          </div>

          <div class="explorer-showcase login-char-col right">
            <canvas id="loginHeroRight" class="login-hero-cv" width="240" height="350" onclick="triggerLoginHeroHop('right')" title="Klik navigator untuk menyapa!"></canvas>
          </div>
        </div>

        <div class="panel tight" style="max-width:640px;width:100%;text-align:center;font-size:0.88rem;color:#5f4e3c">
          💡 ${tip}
        </div>
      </div>
    </div>`;
  syncLoginHeroCanvas();
}

function setAuthField(field, val) {
  authUI[field] = val;
  authUI.error = '';
  audio.play('click');
  renderLogin();
}

function pickAvatar(id) {
  state.avatar = id;
  audio.play('click');
  renderLogin();
}

function openTeacherAuthModal() {
  audio.play('click');
  teacherAuthUI.error = '';
  if ($('#teacher-auth-modal')) return renderTeacherAuthModal();
  const m = document.createElement('div');
  m.id = 'teacher-auth-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `<div class="panel modal-card" style="max-width:440px" id="teacherAuthBox"></div>`;
  m.addEventListener('click', e => { if (e.target === m) closeTeacherAuthModal(); });
  document.body.appendChild(m);
  renderTeacherAuthModal();
}

function closeTeacherAuthModal() {
  $('#teacher-auth-modal')?.remove();
}

function setTeacherAuthField(field, val) {
  teacherAuthUI[field] = val;
  teacherAuthUI.error = '';
  audio.play('click');
  renderTeacherAuthModal();
}

function renderTeacherAuthModal() {
  const box = $('#teacherAuthBox');
  if (!box) return;
  const isReg = teacherAuthUI.mode === 'register';
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <h2 style="font-family:var(--f-display);color:#b91c1c;font-size:1.48rem">👑 Portal Akun Guru</h2>
      <button class="gbtn gbtn-red gbtn-round" style="width:38px;height:38px" onclick="closeTeacherAuthModal()">×</button>
    </div>
    <div class="auth-tabs">
      <button type="button" class="gbtn gbtn-sm ${!isReg ? 'gbtn-red' : 'gbtn-wood'}" onclick="setTeacherAuthField('mode','login')">Masuk Guru</button>
      <button type="button" class="gbtn gbtn-sm ${isReg ? 'gbtn-red' : 'gbtn-wood'}" onclick="setTeacherAuthField('mode','register')">Daftar Guru</button>
    </div>
    <form style="display:grid;gap:9px" autocomplete="off" onsubmit="event.preventDefault();submitTeacherAuth()">
      <div>
        <label for="tname-input" style="display:block;font-weight:700;font-size:0.86rem;margin-bottom:3px;color:#5f4e3c">Nama Guru</label>
        <input class="input-journal" id="tname-input" type="text" maxlength="20"
          placeholder="Contoh: Pak Idzhar / Ibu Fara" value="${esc(teacherAuthUI.name)}" autocomplete="off"
          oninput="teacherAuthUI.name=this.value">
      </div>
      <div>
        <label for="tpin-input" style="display:block;font-weight:700;font-size:0.86rem;margin-bottom:3px;color:#5f4e3c">PIN / Password (min. 4 karakter)</label>
        <input class="input-journal" id="tpin-input" type="password" maxlength="24"
          placeholder="Minimal 4 karakter" value="${esc(teacherAuthUI.pin)}" autocomplete="new-password"
          oninput="teacherAuthUI.pin=this.value">
      </div>
      <div>
        <label for="tcode-input" style="display:block;font-weight:700;font-size:0.86rem;margin-bottom:3px;color:#b91c1c">Kode Akses Guru</label>
        <input class="input-journal" id="tcode-input" type="text" maxlength="24"
          placeholder="Masukkan Kode Akses Guru" value="${esc(teacherAuthUI.teacherCode)}" autocomplete="off"
          style="text-transform:uppercase;letter-spacing:0.06em"
          oninput="teacherAuthUI.teacherCode=this.value.toUpperCase()">
      </div>
      ${isReg ? `
        <div>
          <label for="tclass-input" style="display:block;font-weight:700;font-size:0.84rem;margin-bottom:3px;color:#0f5f7d">
            🏫 Buat Kode Kelas Khusus Anda <span style="font-weight:500;color:#64748b">(opsional, kosongkan = otomatis)</span>
          </label>
          <input class="input-journal" id="tclass-input" type="text" maxlength="12"
            placeholder="Contoh: VII-3 (kosongkan = acak)" value="${esc(teacherAuthUI.classCode)}" autocomplete="off"
            style="text-transform:uppercase;letter-spacing:0.06em"
            oninput="teacherAuthUI.classCode=this.value.toUpperCase()">
        </div>` : ''}
      <div class="auth-err">${esc(teacherAuthUI.error)}</div>
      <button class="gbtn gbtn-red gbtn-lg gbtn-full" type="submit">
        ${isReg ? '👑 Daftar & Masuk Ruang Guru' : '👑 Masuk Ruang Guru'}
      </button>
    </form>`;
}

async function performAuth(role, mode, name, pin, teacherCode, classCode, onErr) {
  if (name.length < 2) return onErr('Nama minimal 2 karakter.');
  if (pin.length < 4) return onErr('PIN / Password minimal 4 karakter.');
  const ccClean = String(classCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  audio.play('click');

  try {
    const data = await mqApi.auth({ mode, name, pin, role, teacherCode, classCode: ccClean, avatar: state.avatar });
    if (!data || !data.ok) return onErr((data && data.error) || 'Gagal masuk. Periksa data kembali.');
    state.applyProgress(data.user.progress);
    state.accountKey = data.user.accountKey || data.user.usernameKey || '';
    state.name = data.user.name;
    state.role = data.user.role;
    state.classCode = data.user.classCode || (data.user.progress && data.user.progress.classCode) || '';
    if (Array.isArray(data.user.classCodes)) state.classCodes = data.user.classCodes;
    else if (state.role === 'teacher' && state.classCode) state.classCodes = state.getClassEntries();
    state.avatar = data.user.avatar || state.avatar;
    state.saveLocalOnly();
  } catch {
    const fallbackTc = String(localStorage.getItem('mq_teacher_code') || 'JADIGURUMU').trim().toUpperCase();
    if (role === 'teacher' && teacherCode.trim().toUpperCase() !== fallbackTc) {
      return onErr('Kode Akses Guru salah! Hubungi Developer/Admin untuk kode aktif terbaru.');
    }
    const users = JSON.parse(localStorage.getItem('mq_offline_users') || '{}');
    const baseKey = name.toLowerCase();
    const targetRole = role === 'teacher' ? 'teacher' : 'student';
    const roleCands = targetRole === 'teacher'
      ? [`guru__${baseKey}`, baseKey, `siswa__${baseKey}`]
      : [`siswa__${baseKey}`, baseKey, `guru__${baseKey}`];
    const matchedKey = roleCands.find(k => {
      const rec = users[k];
      if (!rec) return false;
      const recRole = (rec.progress && rec.progress.role) === 'teacher' ? 'teacher' : 'student';
      return recRole === targetRole;
    });
    if (mode === 'register') {
      if (matchedKey) {
        return onErr(targetRole === 'teacher'
          ? 'Akun Guru dengan nama ini sudah terdaftar di browser ini. Pilih Masuk Guru.'
          : 'Akun Siswa dengan nama ini sudah terdaftar di browser ini. Pilih tab Masuk.');
      }
      const prefKeys = targetRole === 'teacher'
        ? [`guru__${baseKey}`, baseKey, `guru2__${baseKey}`]
        : [baseKey, `siswa__${baseKey}`, `siswa2__${baseKey}`];
      const storeKey = prefKeys.find(k => !users[k]) || `${targetRole}_${Date.now()}_${baseKey}`;
      const fresh = state.defaults();
      fresh.accountKey = storeKey;
      fresh.name = name;
      fresh.role = targetRole;
      fresh.classCode = ccClean || (targetRole === 'teacher' ? `KLS-${Math.floor(100 + Math.random() * 900)}` : '');
      fresh.classCodes = (targetRole === 'teacher' && fresh.classCode) ? [{ code: fresh.classCode, label: 'Kelas Utama' }] : [];
      fresh.avatar = state.avatar;
      users[storeKey] = { pin, progress: fresh, updatedAt: Math.floor(Date.now() / 1000) };
      localStorage.setItem('mq_offline_users', JSON.stringify(users));
      state.applyProgress(fresh);
      state.accountKey = storeKey;
    } else {
      const rec = matchedKey ? users[matchedKey] : null;
      if (!rec) {
        return onErr(targetRole === 'teacher'
          ? "Akun Guru belum terdaftar di browser ini. Pilih 'Daftar Guru' terlebih dahulu."
          : "Akun Siswa belum terdaftar di browser ini. Pilih 'Daftar' dulu.");
      }
      if (rec.pin !== pin) return onErr('PIN / Password salah.');
      state.applyProgress(rec.progress);
      state.accountKey = matchedKey;
      state.role = (rec.progress && rec.progress.role) === 'teacher' ? 'teacher' : 'student';
      if (ccClean) state.classCode = ccClean;
      else if (state.role === 'teacher' && !state.classCode) state.classCode = `KLS-${Math.floor(100 + Math.random() * 900)}`;
      if (state.role === 'teacher' && state.classCode) state.classCodes = state.getClassEntries();
      state.saveLocalOnly();
    }
  }
  return true;
}

function resetAuthForms() {
  Object.assign(authUI, { mode: 'login', role: 'student', name: '', pin: '', teacherCode: '', classCode: '', error: '' });
  Object.assign(teacherAuthUI, { mode: 'login', name: '', pin: '', teacherCode: '', classCode: '', error: '' });
}

async function submitAuth() {
  const name = (authUI.name || $('#name-input')?.value || '').trim();
  const pin = (authUI.pin || $('#pin-input')?.value || '').trim();
  const cc = (authUI.classCode || $('#class-code-input')?.value || '').trim();
  authUI.name = name;
  authUI.pin = pin;
  authUI.classCode = cc;
  const ok = await performAuth('student', authUI.mode, name, pin, '', cc, msg => {
    authUI.error = msg;
    renderLogin();
    return false;
  });
  if (!ok) return;
  resetAuthForms();
  if (new Date().getHours() >= 21) state.unlockBadge('night-navigator');
  sendPresenceHeartbeat(true, 'Lobby');
  navigate('lobby');
}

async function submitTeacherAuth() {
  const name = (teacherAuthUI.name || $('#tname-input')?.value || '').trim();
  const pin = (teacherAuthUI.pin || $('#tpin-input')?.value || '').trim();
  const teacherCode = (teacherAuthUI.teacherCode || $('#tcode-input')?.value || '').trim();
  const cc = (teacherAuthUI.classCode || $('#tclass-input')?.value || '').trim();
  teacherAuthUI.name = name;
  teacherAuthUI.pin = pin;
  teacherAuthUI.teacherCode = teacherCode;
  teacherAuthUI.classCode = cc;
  const ok = await performAuth('teacher', teacherAuthUI.mode, name, pin, teacherCode, cc, msg => {
    teacherAuthUI.error = msg;
    renderTeacherAuthModal();
    return false;
  });
  if (!ok) return;
  resetAuthForms();
  closeTeacherAuthModal();
  sendPresenceHeartbeat(true, 'Lobby Guru');
  navigate('lobby');
}

function doLogout(skipPresence = false) {
  const leavingName = state.name;
  const rc = (typeof worldState !== 'undefined' && worldState.joined) ? worldState.roomCode : '';
  if (leavingName && rc) {
    mqApi.worldLeave({ name: leavingName, roomCode: rc }).catch(() => {});
  }
  if (!skipPresence && leavingName && state.accountKey !== '__dev_sandbox__' && state.role !== 'developer') {
    mqApi.pingPresence?.({ name: leavingName, accountKey: state.accountKey || '', role: state.role || '', activity: 'Offline', online: false }).catch(() => {});
  }
  if (typeof broadcastWorldLeave === 'function') broadcastWorldLeave();
  if (typeof worldState !== 'undefined') { worldState.joined = false; worldState.roomCode = ''; }
  if (typeof stopSnakesTimers === 'function') stopSnakesTimers();
  if (typeof snakesPvp !== 'undefined') {
    if (snakesPvp.myDuel?.id) mqApi.snakesCancel?.({ duelId: snakesPvp.myDuel.id }).catch(() => {});
    Object.assign(snakesPvp, { roomCode: '', openDuels: [], myDuel: null, lastRollSeq: 0, lastClashSeq: 0, lastTreasureSeq: 0, rewardedId: '', clashReplay: null, error: '' });
  }
  if (typeof pvpState !== 'undefined') { pvpState.myDuel = null; pvpState.openDuels = []; pvpState.roomCode = ''; }
  adminSession = { verified: false, code: '', err: '' };
  globalChatSendAs = 'auto';
  state.clearSession();
  resetAuthForms();
  audio.play('click');
  navigate('login');
}

// ── PAGE: Main Lobby (Clean, No Duplicate Top Buttons!) ───────────
function renderLobby() {
  const cards = [
    {
      title: 'Peta Misi Pulau',
      desc: 'Jelajahi 9 pulau di 2 wilayah samudra, kalahkan penjaga, dan raih bintang + koin!',
      img: 'assets/map-archipelago.jpg',
      btn: '🗺️ Buka Peta',
      cls: 'gbtn-gold',
      action: "navigate('hub')"
    },
    {
      title: 'Lab Alat Peraga',
      desc: '9 Alat Peraga: Garis Bilangan, Pecahan, Venn, Aljabar, Neraca PLSV, Pythagoras, Grafik, Dadu & Skala.',
      img: 'assets/bg-lab.jpg',
      btn: '🔬 Masuk Lab',
      cls: '',
      action: "navigate('lab')"
    },
    {
      title: 'Ular Tangga',
      desc: 'Permainan papan 30 petak lawan Bot! Jawab soal di tangga & ular.',
      img: 'assets/guardian-pecahan.jpg',
      btn: '🎲 Main Papan',
      cls: 'gbtn-green',
      action: "navigate('snakes')"
    },
    {
      title: 'Arena Duel',
      desc: 'Tantang Bot Guru atau Duel Cepat 1v1 teman sekelas dalam 1 Room!',
      img: 'assets/bg-arena.jpg',
      btn: '⚔️ Masuk Arena',
      cls: 'gbtn-red',
      action: "navigate('duel')"
    },
    {
      title: 'Open World & Kuis Akhir',
      desc: 'Ruang tunggu kelas interaktif (karakter bisa jalan) sebelum Guru memulai Kuis Materi Akhir!',
      img: 'assets/openworld-plaza.jpg',
      btn: '🌍 Masuk Ruang Tunggu',
      cls: 'gbtn-gold',
      action: "navigate('town')"
    },
    {
      title: 'Toko, Kostum & Pet',
      desc: 'Beli topi, jubah, pet pendamping (tampil di Plaza & Duel!) serta cek Rapor.',
      img: 'assets/guardian-aljabar.jpg',
      btn: '🎒 Toko & 📓 Rapor',
      cls: 'gbtn-wood',
      action: "navigate('shop')",
      extraBtn: true
    },
    {
      title: 'Detektif Escape Room',
      desc: 'Pecahkan 4 teka-teki misteri cerita untuk membuka kombinasi brankas rahasia!',
      img: 'assets/mode-escape.jpg',
      btn: '🔐 Buka Brankas',
      cls: 'gbtn-gold',
      action: "navigate('escape')"
    },
    {
      title: 'Pasar Pedagang Pulau',
      desc: 'Simulasi kasir pelabuhan: hitung takaran pecahan, diskon persen & kembalian pas!',
      img: 'assets/mode-market.jpg',
      btn: '⚖️ Buka Kios',
      cls: 'gbtn-green',
      action: "navigate('market')"
    },
    {
      title: 'Pembuat Kuis Kustom',
      desc: 'Buat tantangan kodemu sendiri, mainkan kuis teman, & kelola Bank Soal Guru!',
      img: 'assets/mode-builder.jpg',
      btn: '📝 Buat & Main',
      cls: '',
      action: "openBuilderPage()"
    }
  ];

  const petIcon = state.getPetIcon();
  const isDev = state.role === 'developer';
  const isTeacher = state.role === 'teacher';
  const entries = isTeacher ? state.getClassEntries() : [];
  const activeEntry = isTeacher ? (entries.find(e => e.code === state.classCode) || entries[0]) : null;
  const classLbl = activeEntry ? activeEntry.label : 'Kelas Utama';

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <input type="file" id="profilePhotoInput" accept="image/*" hidden onchange="handleProfilePhotoFile(this)">
      ${renderSystemNoticesBanner()}

      <div class="panel tight" style="display:grid;gap:10px;margin-bottom:12px">
        <div class="guru-split-bar">
          <div style="display:flex;align-items:center;gap:12px;min-width:0">
            <div class="avatar-upload-box" onclick="triggerProfilePhotoUpload()" title="Klik untuk unggah foto profil">
              ${renderAvatarWithBorder({
                photoUrl: state.photoUrl,
                name: state.name,
                role: state.role,
                borderId: state.getBorderId(),
                size: 76,
                cls: 'mq-avatar-lobby',
                extraHtml: '<span class="avatar-cam-tag">📷</span>'
              })}
            </div>
            <div style="min-width:0">
              <h1 style="font-family:var(--f-display);font-size:clamp(1.4rem,3.2vw,1.9rem);line-height:1.15;color:#543211;margin:0">
                Selamat Datang, ${esc(state.name)}! ${petIcon ? `<span title="Pet Aktif">${petIcon}</span>` : ''}
              </h1>
              <div style="font-size:0.88rem;color:var(--ink-soft);font-weight:600;margin-top:3px">
                ${isDev
                  ? '🛠️ Mode Sandbox Developer · <b>Akses Uji Seluruh Fitur</b>'
                  : (isTeacher
                    ? `👑 Mode Pengajar · <b>${entries.length} Kelas Aktif</b>`
                    : `Rank: <b>${state.rank.name}</b> · Lab: <b>${state.labsVisited.length}/${islands.length}</b> · ⭐ <b>${state.getTotalStars()}</b> · Kelas: <b>${esc(state.classCode || 'Mandiri')}</b>`)}
              </div>
            </div>
          </div>

          <div class="guru-toolbar-group">
            ${isDev ? `
              <button class="gbtn gbtn-gold gbtn-sm" onclick="audio.play('click');openAdminDashboard()">🛠️ Pusat Kontrol Developer</button>
            ` : (isTeacher ? `
              <span class="class-code-pill tnum">🏫 ${esc(classLbl)}: <b>${esc(state.classCode || '-')}</b></span>
              <button class="gbtn gbtn-gold gbtn-sm" onclick="copyTeacherClassCode(this)">📋 Salin</button>
              <button class="gbtn gbtn-wood gbtn-sm" onclick="openManageClassesModal()">🏫 Kelas (${entries.length})</button>
            ` : `
              <button class="gbtn gbtn-sm" onclick="openJoinClassModal()">🏫 ${state.classCode ? 'Ganti Kelas' : 'Gabung Kelas'}</button>
            `)}
          </div>
        </div>

        <div class="guru-split-bar" style="background:#fff8eb;padding:8px 10px;border-radius:10px;border:1.5px solid #dec394">
          <div class="guru-toolbar-group">
            <button class="gbtn gbtn-gold gbtn-sm" onclick="audio.play('click');navigate('leaderboard')">🏆 Papan Peringkat</button>
            <button class="gbtn gbtn-wood gbtn-sm" onclick="audio.play('click');navigate('rapor')">📓 Rapor &amp; Lencana</button>
            <button class="gbtn gbtn-blue gbtn-sm" onclick="openGlobalChat()">💬 Chat Global</button>
            ${isTeacher ? `
              <button class="gbtn gbtn-red gbtn-sm" onclick="openTeacherDashboard()">👑 Database Siswa</button>
              <button class="gbtn gbtn-green gbtn-sm" onclick="openBuilderPage('create')">📝 Tambah Bank Soal</button>
            ` : ''}
          </div>
          <div class="guru-toolbar-group">
            <button class="gbtn gbtn-wood gbtn-sm" onclick="triggerProfilePhotoUpload()">📷 ${state.photoUrl ? 'Ganti Foto' : 'Upload Foto'}</button>
            ${state.photoUrl ? `<button class="gbtn gbtn-red gbtn-sm" onclick="clearProfilePhoto()">🖼️ Reset</button>` : ''}
          </div>
        </div>
      </div>

      <div class="lobby-grid">
        ${cards.map(c => `
          <div class="panel mode-card">
            <img class="mode-art" src="${c.img}" alt="${c.title}">
            <h3>${c.title}</h3>
            <p>${c.desc}</p>
            ${c.extraBtn
              ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                   <button class="gbtn gbtn-wood gbtn-sm" onclick="audio.play('click');navigate('shop')">🎒 Toko</button>
                   <button class="gbtn gbtn-gold gbtn-sm" onclick="audio.play('click');navigate('rapor')">📓 Rapor</button>
                 </div>`
              : `<button class="gbtn ${c.cls} gbtn-full" onclick="audio.play('click');${c.action}">${c.btn}</button>`}
          </div>`).join('')}
      </div>
    </div>`;
}

let teacherConfirmDeleteKey = '';
let teacherDashboardScope = 'active'; // 'active' | 'all'
let classConfirmDeleteCode = '';
let classRenameCode = '';
let classMutationQueue = Promise.resolve();
let classMutationSeq = 0;

function naturalCmp(a, b) {
  const pa = String(a || '').split(/(\d+)/);
  const pb = String(b || '').split(/(\d+)/);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || '', y = pb[i] || '';
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
      const diff = Number(x) - Number(y);
      if (diff) return diff;
    } else {
      const cmp = x.localeCompare(y, 'id', { sensitivity: 'base' });
      if (cmp) return cmp;
    }
  }
  return 0;
}

function runTeacherClassMutation(apiOpts, { fallbackUpdater, saveNote = 'Kelola Kelas Guru', sound = 'click', errFallback = 'Gagal memperbarui kelas.', resetScope = false, refetchStudents = false, optimistic = false } = {}) {
  const mySeq = ++classMutationSeq;
  const prevCode = state.classCode;
  const prevCodes = state.getClassEntries();
  if (optimistic && fallbackUpdater) {
    const opt = fallbackUpdater(prevCodes);
    if (opt && opt.error) {
      if ($('#classesBox')) renderManageClassesContent(opt.error);
      return Promise.resolve(false);
    }
    if (!opt || !opt.entries || !opt.entries.length) return Promise.resolve(false);
    state.classCode = opt.activeCode || state.classCode;
    state.classCodes = opt.entries;
    audio.play(sound);
    if ($('#classesBox')) renderManageClassesContent();
    if (currentPage === 'teacher') renderTeacherDashboard(true);
    else render();
  }
  const job = classMutationQueue.then(async () => {
    try {
      const res = await mqApi.teacherManageClass({ name: state.name, accountKey: state.accountKey || '', ...apiOpts });
      if (!res || !res.ok) {
        if (optimistic && mySeq === classMutationSeq) {
          state.classCode = prevCode;
          state.classCodes = prevCodes;
          if ($('#classesBox')) renderManageClassesContent((res && res.error) || errFallback);
          if (currentPage === 'teacher') renderTeacherDashboard(true);
        } else if ($('#classesBox')) {
          renderManageClassesContent((res && res.error) || errFallback);
        }
        return false;
      }
      if (mySeq === classMutationSeq) {
        state.classCode = res.classCode;
        state.classCodes = res.classCodes;
      }
    } catch {
      if (!optimistic) {
        const out = fallbackUpdater ? fallbackUpdater(state.getClassEntries()) : { entries: state.getClassEntries(), activeCode: state.classCode };
        if (out && out.error) {
          if ($('#classesBox')) renderManageClassesContent(out.error);
          return false;
        }
        if (!out || !out.entries || !out.entries.length) return false;
        if (mySeq === classMutationSeq) {
          state.classCodes = out.entries;
          state.classCode = out.activeCode || state.classCode;
        }
      }
    }
    if (mySeq !== classMutationSeq) return true;
    if (resetScope) teacherDashboardScope = 'active';
    state.save(saveNote);
    if (!optimistic) {
      audio.play(sound);
      if ($('#classesBox')) renderManageClassesContent();
      if (currentPage === 'teacher') {
        if (refetchStudents) openTeacherDashboard();
        else renderTeacherDashboard(true);
      } else render();
    }
    return true;
  });
  classMutationQueue = job.catch(() => {});
  return job;
}

async function sortTeacherClasses(sortMode = 'az') {
  classConfirmDeleteCode = '';
  classRenameCode = '';
  await runTeacherClassMutation(
    { action: 'sort', sortMode },
    {
      optimistic: true,
      saveNote: 'Urutkan Kelas Guru',
      sound: 'coin',
      errFallback: 'Gagal mengurutkan daftar kelas.',
      fallbackUpdater: (entries) => {
        const sorted = [...entries];
        if (sortMode === 'za') sorted.sort((a, b) => naturalCmp(b.label, a.label) || naturalCmp(b.code, a.code));
        else if (sortMode === 'code') sorted.sort((a, b) => naturalCmp(a.code, b.code) || naturalCmp(a.label, b.label));
        else sorted.sort((a, b) => naturalCmp(a.label, b.label) || naturalCmp(a.code, b.code));
        return { entries: sorted, activeCode: state.classCode };
      }
    }
  );
}

async function moveTeacherClass(code, direction) {
  classConfirmDeleteCode = '';
  classRenameCode = '';
  await runTeacherClassMutation(
    { action: 'move', classCode: code, direction },
    {
      optimistic: true,
      saveNote: 'Ubah Urutan Kelas',
      sound: 'click',
      errFallback: 'Gagal menggeser posisi kelas.',
      fallbackUpdater: (entries) => {
        const arr = [...entries];
        const idx = arr.findIndex(e => e.code === code);
        if (idx < 0) return { error: 'Kelas tidak ditemukan.' };
        const tgt = direction === 'up' ? idx - 1 : idx + 1;
        if (tgt >= 0 && tgt < arr.length) [arr[idx], arr[tgt]] = [arr[tgt], arr[idx]];
        return { entries: arr, activeCode: state.classCode };
      }
    }
  );
}

function startRenameTeacherClass(code) {
  classConfirmDeleteCode = '';
  classRenameCode = classRenameCode === code ? '' : code;
  audio.play('click');
  renderManageClassesContent();
  setTimeout(() => $('#renameClassInput')?.focus(), 20);
}

async function saveRenameTeacherClass(code) {
  const label = ($('#renameClassInput')?.value || '').trim().slice(0, 24);
  if (label.length < 2) {
    renderManageClassesContent('Nama kelas minimal 2 karakter.');
    return;
  }
  classRenameCode = '';
  await runTeacherClassMutation(
    { action: 'rename', classCode: code, label },
    {
      optimistic: true,
      saveNote: 'Ubah Nama Kelas',
      sound: 'coin',
      errFallback: 'Gagal mengubah nama kelas.',
      fallbackUpdater: (entries) => ({
        entries: entries.map(e => e.code === code ? { ...e, label } : e),
        activeCode: state.classCode
      })
    }
  );
}

function masteryColor(pct) {
  if (pct === null || pct === undefined) return '#94a3b8';
  if (pct >= 75) return '#16a34a';
  if (pct >= 50) return '#d97706';
  return '#dc2626';
}

function analyzeTopicsForProgress(prog) {
  const stats = (prog && prog.topicStats) || {};
  const starsMap = (prog && prog.islandStars) || {};
  const visited = (prog && Array.isArray(prog.labsVisited)) ? prog.labsVisited : [];
  const list = islands.map(isl => {
    const st = stats[isl.id] || {};
    const answered = Number(st.answered || 0);
    const correct = Number(st.correct || 0);
    const stars = Object.values(starsMap[isl.id] || {}).reduce((a, b) => a + Number(b || 0), 0);
    const acc = answered > 0 ? Math.round((correct / answered) * 100) : null;
    const starPct = stars > 0 ? Math.min(100, Math.round((stars / 15) * 100)) : null;
    const masteryPct = acc !== null ? acc : starPct;
    return {
      id: isl.id, title: isl.title, icon: isl.icon,
      answered, correct, stars, visited: visited.includes(isl.id), acc, masteryPct
    };
  });
  const attempted = list.filter(x => x.masteryPct !== null);
  const strongest = attempted.length
    ? [...attempted].sort((a, b) => (b.masteryPct - a.masteryPct) || (b.answered - a.answered) || (b.stars - a.stars))[0]
    : null;
  const lowTopic = attempted.length
    ? [...attempted].sort((a, b) => (a.masteryPct - b.masteryPct) || (b.answered - a.answered))[0]
    : null;
  const unattempted = list.filter(x => x.masteryPct === null);
  const weakest = (lowTopic && lowTopic.masteryPct < 75)
    ? lowTopic
    : (unattempted[0] || (lowTopic && attempted.length > 1 && lowTopic.id !== strongest?.id ? lowTopic : null));
  return { list, attempted, strongest, weakest, unattempted };
}

function computeClassTopicAnalytics(students) {
  const list = islands.map(isl => {
    let answered = 0;
    let correct = 0;
    let starsSum = 0;
    let activeCount = 0;
    students.forEach(s => {
      const p = s.progress || {};
      const st = (p.topicStats && p.topicStats[isl.id]) || {};
      const a = Number(st.answered || 0);
      const c = Number(st.correct || 0);
      const stars = Object.values((p.islandStars && p.islandStars[isl.id]) || {}).reduce((x, y) => x + Number(y || 0), 0);
      answered += a;
      correct += c;
      starsSum += stars;
      if (a > 0 || stars > 0) activeCount++;
    });
    const acc = answered > 0 ? Math.round((correct / answered) * 100) : null;
    const starEst = (students.length > 0 && starsSum > 0)
      ? Math.min(100, Math.round((starsSum / (students.length * 15)) * 100))
      : null;
    const masteryPct = acc !== null ? acc : starEst;
    return { id: isl.id, title: isl.title, icon: isl.icon, answered, correct, starsSum, activeCount, acc, masteryPct };
  });
  const attempted = list.filter(x => x.masteryPct !== null);
  const strongest = attempted.length
    ? [...attempted].sort((a, b) => (b.masteryPct - a.masteryPct) || (b.answered - a.answered))[0]
    : null;
  const weakest = attempted.length
    ? [...attempted].sort((a, b) => (a.masteryPct - b.masteryPct) || (b.answered - a.answered))[0]
    : null;
  return { list, attempted, strongest, weakest };
}

function renderTopicCardsHtml(list, allowPracticeBtn = false) {
  return `
    <div class="topic-analytics-grid">
      ${list.map(t => {
        const pct = t.masteryPct;
        const barColor = masteryColor(pct);
        const detail = t.answered > 0
          ? `${t.correct}/${t.answered} benar · ⭐ ${t.stars ?? t.starsSum ?? 0}`
          : ((t.stars || t.starsSum) > 0 ? `⭐ ${t.stars ?? t.starsSum} bintang` : 'Belum ada latihan');
        return `
          <div class="topic-stat-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <b style="font-size:0.86rem;color:#543211">${t.icon} ${esc(t.title)}</b>
              <b class="tnum" style="font-size:0.86rem;color:${barColor}">${pct !== null ? `${pct}%` : '—'}</b>
            </div>
            <div class="topic-meter"><i style="width:${pct ?? 0}%;background:${barColor}"></i></div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:0.76rem;color:var(--ink-soft)">
              <span>${detail}</span>
              ${allowPracticeBtn && (pct === null || pct < 75)
                ? `<button class="gbtn gbtn-sm gbtn-gold" style="--h:26px;--cap:8px;font-size:0.7rem" onclick="openIsland('${t.id}')">🔬 Latih</button>`
                : ''}
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

// ── PAGE: Teacher Dashboard (Database Rekap & Multi-Kelas) ─────────
async function openTeacherDashboard() {
  teacherConfirmDeleteKey = '';
  navigate('teacher');
  const owned = state.getOwnedCodes();
  const filterCode = (teacherDashboardScope === 'all' && owned.length > 1)
    ? owned.join(',')
    : (state.classCode || '');

  // Silent auto-cleanup for Open World rooms older than 24 hours
  mqApi.worldRooms(state.name).catch(() => {});

  try {
    const data = await mqApi.getStudents(filterCode);
    if (data && data.ok) {
      teacherStudentsCache = data.students || [];
      if (currentPage === 'teacher') renderTeacherDashboard(true);
    }
  } catch {
    const users = JSON.parse(localStorage.getItem('mq_offline_users') || '{}');
    const allowedSet = new Set(
      (teacherDashboardScope === 'all' && owned.length > 1 ? owned : [String(state.classCode || '').toUpperCase()]).filter(Boolean)
    );
    teacherStudentsCache = Object.entries(users)
      .filter(([, u]) => {
        if ((u.progress?.role || 'student') !== 'student') return false;
        if (!allowedSet.size) return true;
        return allowedSet.has(String(u.progress?.classCode || '').toUpperCase());
      })
      .map(([k, u]) => ({
        usernameKey: k,
        name: u.progress?.name || k,
        classCode: u.progress?.classCode || '',
        progress: u.progress || {},
        lastActivity: 'Lokal Browser',
        online: false
      }));
    if (currentPage === 'teacher') renderTeacherDashboard(true);
  }
}

async function selectTeacherClass(code) {
  const cc = String(code || '').trim().toUpperCase();
  if (!cc) return;
  teacherDashboardScope = 'active';
  state.classCode = cc;
  state.saveLocalOnly();
  try {
    const res = await mqApi.teacherManageClass({ action: 'select', name: state.name, accountKey: state.accountKey || '', classCode: cc });
    if (res && res.ok && Array.isArray(res.classCodes)) {
      state.classCodes = res.classCodes;
      state.saveLocalOnly();
    }
  } catch {}
  audio.play('click');
  if (currentPage === 'teacher') openTeacherDashboard();
  else render();
}

function setTeacherDashboardScope(sc) {
  teacherDashboardScope = sc === 'all' ? 'all' : 'active';
  audio.play('click');
  openTeacherDashboard();
}

function openManageClassesModal() {
  audio.play('click');
  classConfirmDeleteCode = '';
  classRenameCode = '';
  if ($('#classes-modal')) return;
  const m = document.createElement('div');
  m.id = 'classes-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `<div class="panel modal-card" style="max-width:620px;display:grid;gap:12px" id="classesBox"></div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  renderManageClassesContent();
}

function renderManageClassesContent(errMsg = '') {
  const box = $('#classesBox');
  if (!box) return;
  const entries = state.getClassEntries();
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <h2 style="font-family:var(--f-display);color:#543211;font-size:1.38rem">🏫 Kelola &amp; Urutkan Kelas</h2>
      <button class="gbtn gbtn-red gbtn-round" style="width:36px;height:36px" onclick="$('#classes-modal')?.remove()">×</button>
    </div>
    <p style="font-size:0.84rem;color:var(--ink-soft);margin-top:-4px">
      Buat kelas berbeda tiap rombel, ubah nama kelas, atau atur urutan daftar kelas (<b>VII-1</b>, <b>VII-2</b>, dst.) agar rapi di Ruang Guru.
    </p>
    ${entries.length > 1 ? `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:#fff8eb;border:1.5px solid #dec394;border-radius:10px">
        <b style="font-size:0.82rem;color:#543211">🔀 Urutkan Otomatis:</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="gbtn gbtn-gold gbtn-sm" style="--h:30px;--cap:10px;font-size:0.74rem" onclick="sortTeacherClasses('az')">🔤 Nama A→Z</button>
          <button class="gbtn gbtn-wood gbtn-sm" style="--h:30px;--cap:10px;font-size:0.74rem" onclick="sortTeacherClasses('za')">🔠 Nama Z→A</button>
          <button class="gbtn gbtn-blue gbtn-sm" style="--h:30px;--cap:10px;font-size:0.74rem" onclick="sortTeacherClasses('code')">🏷️ Urut Kode</button>
        </div>
      </div>` : ''}
    <div style="display:grid;gap:8px;max-height:260px;overflow-y:auto">
      ${entries.map((e, idx) => {
        const isAct = e.code === state.classCode;
        const isDel = classConfirmDeleteCode === e.code;
        const isRen = classRenameCode === e.code;
        const isFirst = idx === 0;
        const isLast = idx === entries.length - 1;
        return `
          <div class="ow-live-row" style="gap:8px;flex-wrap:wrap;${isAct ? 'border-color:#0ea5e9;background:#f0f9ff' : ''}">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 180px">
              <span class="tnum" style="font-size:0.76rem;font-weight:800;color:#784414;background:#f6ead2;border:1px solid #d4b17a;border-radius:8px;padding:2px 7px;flex:none">#${idx + 1}</span>
              ${isRen ? `
                <form style="display:flex;gap:6px;align-items:center;flex:1;min-width:0" onsubmit="event.preventDefault();saveRenameTeacherClass('${esc(e.code)}')">
                  <input class="input-journal" id="renameClassInput" value="${esc(e.label)}" maxlength="24" style="font-size:0.84rem;padding:4px 8px;text-align:left;min-width:0;flex:1">
                  <button class="gbtn gbtn-green gbtn-sm" style="--h:30px;--cap:9px;font-size:0.74rem" type="submit" title="Simpan nama kelas">💾</button>
                  <button class="gbtn gbtn-wood gbtn-sm" style="--h:30px;--cap:9px;font-size:0.74rem" type="button" onclick="classRenameCode='';renderManageClassesContent()">✕</button>
                </form>` : `
                <div style="min-width:0">
                  <b style="color:#0f3f59;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.label)}</b>
                  <div class="tnum" style="font-size:0.78rem;color:#b91c1c;font-weight:800">${esc(e.code)} ${isAct ? '· ✅ Aktif' : ''}</div>
                </div>`}
            </div>
            ${!isRen ? `
              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">
                ${entries.length > 1 ? `
                  <button class="gbtn gbtn-wood gbtn-sm" style="--h:30px;--cap:9px;font-size:0.74rem;${isFirst ? 'opacity:0.42' : ''}" ${isFirst ? 'disabled' : ''} onclick="moveTeacherClass('${esc(e.code)}','up')" title="Geser ke atas">⬆️</button>
                  <button class="gbtn gbtn-wood gbtn-sm" style="--h:30px;--cap:9px;font-size:0.74rem;${isLast ? 'opacity:0.42' : ''}" ${isLast ? 'disabled' : ''} onclick="moveTeacherClass('${esc(e.code)}','down')" title="Geser ke bawah">⬇️</button>` : ''}
                <button class="gbtn gbtn-gold gbtn-sm" style="--h:30px;--cap:9px;font-size:0.74rem" onclick="navigator.clipboard?.writeText('${esc(e.code)}').catch(()=>{});this.textContent='✅';audio.play('coin')" title="Salin kode kelas">📋</button>
                <button class="gbtn gbtn-blue gbtn-sm" style="--h:30px;--cap:9px;font-size:0.74rem" onclick="startRenameTeacherClass('${esc(e.code)}')" title="Ubah nama kelas">✏️</button>
                ${!isAct ? `<button class="gbtn gbtn-green gbtn-sm" style="--h:30px;--cap:10px;font-size:0.74rem" onclick="selectTeacherClass('${esc(e.code)}');$('#classes-modal')?.remove()">Pilih</button>` : ''}
                ${entries.length > 1
                  ? (isDel
                      ? `<button class="gbtn gbtn-red gbtn-sm" style="--h:30px;--cap:10px;font-size:0.74rem" onclick="deleteTeacherClass('${esc(e.code)}',true)">⚠️ Yakin</button>
                         <button class="gbtn gbtn-wood gbtn-sm" style="--h:30px;--cap:10px;font-size:0.74rem" onclick="classConfirmDeleteCode='';renderManageClassesContent()">Batal</button>`
                      : `<button class="gbtn gbtn-red gbtn-sm" style="--h:30px;--cap:9px;font-size:0.74rem" onclick="deleteTeacherClass('${esc(e.code)}')" title="Hapus kelas">🗑️</button>`)
                  : ''}
              </div>` : ''}
          </div>`;
      }).join('')}
    </div>
    <form style="border-top:2px solid #dec394;padding-top:10px;display:grid;gap:8px" onsubmit="event.preventDefault();submitTeacherClassAdd()">
      <b style="color:#543211;font-size:0.9rem">➕ Buat Kelas Baru</b>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:8px">
        <input class="input-journal" id="newClassLabelInput" maxlength="24" placeholder="Nama Kelas (Contoh: Kelas VII-3)" style="font-size:0.9rem;text-align:left">
        <input class="input-journal" id="newClassCodeInput" maxlength="12" placeholder="Kode (opsional, misal: VII-3)" style="font-size:0.9rem;text-transform:uppercase;text-align:left">
      </div>
      ${errMsg ? `<div style="color:#b91c1c;font-weight:700;font-size:0.84rem">${esc(errMsg)}</div>` : ''}
      <button class="gbtn gbtn-green gbtn-full" type="submit">🏫 Tambah &amp; Aktifkan Kelas Baru</button>
    </form>`;
}

async function submitTeacherClassAdd() {
  const label = ($('#newClassLabelInput')?.value || '').trim();
  const classCode = ($('#newClassCodeInput')?.value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  if (label.length < 2) {
    renderManageClassesContent('Masukkan Nama Kelas (minimal 2 karakter), misal: Kelas 7B.');
    return;
  }
  classConfirmDeleteCode = '';
  classRenameCode = '';
  await runTeacherClassMutation(
    { action: 'add', classCode, label },
    {
      saveNote: 'Tambah Kelas Guru',
      sound: 'victory',
      errFallback: 'Gagal membuat kelas baru.',
      resetScope: true,
      refetchStudents: true,
      fallbackUpdater: (entries) => {
        const newCode = classCode || `KLS-${Math.floor(100 + Math.random() * 900)}`;
        if (entries.some(e => e.code === newCode)) return { error: `Kode '${newCode}' sudah ada di daftar kelas Anda.` };
        return { entries: [...entries, { code: newCode, label }], activeCode: newCode };
      }
    }
  );
}

async function deleteTeacherClass(code, confirmed = false) {
  if (!confirmed && classConfirmDeleteCode !== code) {
    classConfirmDeleteCode = code;
    renderManageClassesContent();
    return;
  }
  classConfirmDeleteCode = '';
  classRenameCode = '';
  await runTeacherClassMutation(
    { action: 'delete', classCode: code },
    {
      saveNote: 'Hapus Kelas Guru',
      sound: 'click',
      errFallback: 'Gagal menghapus kelas.',
      refetchStudents: true,
      fallbackUpdater: (entries) => {
        const filtered = entries.filter(e => e.code !== code);
        if (!filtered.length) return { error: 'Minimal 1 kelas harus tersisa.' };
        return { entries: filtered, activeCode: state.classCode === code ? filtered[0].code : state.classCode };
      }
    }
  );
}

function openStudentDetailModal(usernameKey) {
  const s = teacherStudentsCache.find(x => x.usernameKey === usernameKey);
  if (!s) return;
  audio.play('click');
  $('#student-detail-modal')?.remove();
  const p = s.progress || {};
  const an = analyzeTopicsForProgress(p);
  const ans = Number(p.totalAnswered || 0);
  const cor = Number(p.totalCorrect || 0);
  const acc = ans > 0 ? Math.round((cor / ans) * 100) : 0;
  const stars = Object.values(p.islandStars || {}).reduce((a, o) => a + Object.values(o || {}).reduce((x, y) => x + Number(y || 0), 0), 0);
  const labsVisited = Array.isArray(p.labsVisited) ? p.labsVisited : [];
  const starMap = p.islandStars || {};
  const stagesDone = Object.values(starMap).reduce((sum, o) => sum + Object.keys(o || {}).length, 0);
  const totalStages = islands.length * 5;
  const mp = (p.modesPlayed && typeof p.modesPlayed === 'object') ? p.modesPlayed : {};
  const escCleared = Array.isArray(p.escapeCleared) ? p.escapeCleared : [];
  const customCleared = Array.isArray(p.customCleared) ? p.customCleared : [];
  const inv = Array.isArray(p.inventory) ? p.inventory : [];
  const unlockedBadges = badgeDefs.filter(b => (p.badges || []).includes(b.id));
  const rankName = getRankNameForCorrect(cor);
  const caseList = typeof ESCAPE_CASES !== 'undefined'
    ? ESCAPE_CASES
    : [
        { id: 'case-compass', title: 'Brankas Kompas Emas' },
        { id: 'case-clock', title: 'Brankas Menara Waktu' },
        { id: 'case-alchemy', title: 'Brankas Gudang Alkimia' }
      ];

  const menuChecks = [
    {
      icon: '🗺️', name: 'Peta Misi Pulau',
      done: stagesDone > 0,
      info: `${stagesDone}/${totalStages} Stage (${an.list.filter(t => t.stars > 0).length}/9 Pulau)`
    },
    {
      icon: '🔬', name: 'Lab Alat Peraga (9 Materi)',
      done: labsVisited.length === islands.length,
      partial: labsVisited.length > 0 && labsVisited.length < islands.length,
      info: `${labsVisited.length}/${islands.length} Lab dipelajari`
    },
    {
      icon: '⚡', name: 'Mode Blitz',
      done: Number(p.blitzBest || 0) > 0 || Number(mp.blitz || 0) > 0,
      info: `Rekor terbaik: ${p.blitzBest || 0} soal`
    },
    {
      icon: '🎲', name: 'Ular Tangga 100',
      done: Number(mp.snakes || 0) > 0 || Number(mp.snakesWins || 0) > 0,
      info: `${mp.snakes || 0}× main · ${mp.snakesWins || 0}× menang`
    },
    {
      icon: '⚔️', name: 'Arena Duel',
      done: Number(mp.duel || 0) > 0 || Number(mp.duelWins || 0) > 0,
      info: `${mp.duel || 0}× masuk · ${mp.duelWins || 0}× menang`
    },
    {
      icon: '🌍', name: 'Open World Kuis',
      done: Number(mp.owQuiz || 0) > 0 || Number(mp.town || 0) > 0,
      info: `${mp.town || 0}× masuk Plaza · ${mp.owQuiz || 0}× selesai Kuis`
    },
    {
      icon: '🔐', name: 'Detektif Escape Room',
      done: escCleared.length === caseList.length,
      partial: escCleared.length > 0 && escCleared.length < caseList.length,
      info: `${escCleared.length}/${caseList.length} Brankas (${caseList.map(c => `${escCleared.includes(c.id) ? '✅' : '⬜'} ${c.title.replace('Brankas ', '')}`).join(', ')})`
    },
    {
      icon: '⚖️', name: 'Simulasi Pasar Pulau',
      done: Number(p.marketServed || 0) > 0 || Number(mp.market || 0) > 0,
      info: `${p.marketServed || 0} pelanggan · Laba terbaik 🪙 ${p.marketBest || 0}`
    },
    {
      icon: '📝', name: 'Tantangan Kuis Kustom',
      done: customCleared.length > 0 || Number(mp.builder || 0) > 0,
      info: customCleared.length ? `${customCleared.length} kode kuis selesai` : `${mp.builder || 0}× buka menu kustom`
    },
    {
      icon: '🎒', name: 'Toko & Perlengkapan',
      done: inv.length > 0,
      info: `${inv.length}/${shopItems.length} item dimiliki`
    }
  ];

  const m = document.createElement('div');
  m.id = 'student-detail-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `
    <div class="panel modal-card" style="max-width:820px;display:grid;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div style="display:flex;align-items:center;gap:12px">
          <img class="portrait-medallion" style="width:58px;height:58px" src="${portraitSrcOf(p.photoUrl)}" alt="${esc(s.name)}">
          <div>
            <h2 style="font-family:var(--f-display);color:#543211;font-size:1.42rem">🔍 Detail Lengkap Siswa: ${esc(s.name)}</h2>
            <div style="font-size:0.86rem;color:var(--ink-soft);font-weight:600;margin-top:4px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <span>${s.online ? '<b style="color:#15803d">🟢 Online sekarang</b>' : `⚪ Offline (${esc(formatLastSeen(s.lastSeenAt || s.updatedAt))})`}</span>
              <span>· Kelas: <b>${esc(s.classCode || '-')}</b></span>
              <span>· Pangkat: <b>${esc(rankName)}</b></span>
              <span>· Aktivitas: <b>${esc(s.lastActivity || '-')}</b></span>
            </div>
          </div>
        </div>
        <button class="gbtn gbtn-red gbtn-round" style="width:36px;height:36px" onclick="$('#student-detail-modal')?.remove()">×</button>
      </div>

      <div class="stat-tiles" style="grid-template-columns:repeat(auto-fit,minmax(115px,1fr))">
        <div class="stat-tile"><b class="tnum">⭐ ${stars}/${islands.length * 15}</b><span>Total Bintang</span></div>
        <div class="stat-tile"><b class="tnum">${acc}%</b><span>Akurasi (${cor}/${ans})</span></div>
        <div class="stat-tile"><b class="tnum">${labsVisited.length}/${islands.length}</b><span>Lab Dipelajari</span></div>
        <div class="stat-tile"><b class="tnum">${stagesDone}/${totalStages}</b><span>Stage Misi Lulus</span></div>
        <div class="stat-tile"><b class="tnum">🔥 ${p.bestStreak || 0}x</b><span>Kombo Terbaik</span></div>
        <div class="stat-tile"><b class="tnum">🪙 ${p.coins || 0}</b><span>Koin</span></div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <span class="badge-pill">💪 Terkuat: ${an.strongest ? `${an.strongest.icon} ${esc(an.strongest.title)} (${an.strongest.masteryPct}%)` : 'Belum ada data'}</span>
        <span class="badge-pill warn">⚠️ Perlu Penguatan: ${an.weakest ? `${an.weakest.icon} ${esc(an.weakest.title)}${an.weakest.masteryPct !== null ? ` (${an.weakest.masteryPct}%)` : ''}` : 'Semua baik'}</span>
      </div>

      <div style="display:grid;gap:6px">
        <b style="color:#543211;font-size:0.95rem">📚 Progres Materi &amp; Misi 9 Pulau (Stage 1–5):</b>
        <div class="teacher-table-wrap">
          <table class="teacher-table" style="font-size:0.82rem">
            <thead>
              <tr>
                <th>Materi / Pulau</th>
                <th>Lab Peraga</th>
                <th>Misi Stage 1–5</th>
                <th>Latihan &amp; Akurasi</th>
              </tr>
            </thead>
            <tbody>
              ${an.list.map(t => {
                const stObj = starMap[t.id] || {};
                const stageChips = [1, 2, 3, 4, 5].map(st => {
                  const stStars = Number(stObj[st] || 0);
                  return `<span class="tnum" style="display:inline-block;padding:1px 5px;border-radius:5px;font-size:0.72rem;font-weight:700;border:1px solid ${stStars ? '#16a34a' : '#cbd5e1'};background:${stStars ? '#dcfce7' : '#f8fafc'};color:${stStars ? '#166534' : '#64748b'}">S${st}${stStars ? `★${stStars}` : ''}</span>`;
                }).join(' ');
                return `
                  <tr>
                    <td><b>${t.icon} ${esc(t.title)}</b></td>
                    <td>${t.visited ? '<span style="color:#15803d;font-weight:700">✅ Sudah</span>' : '<span style="color:#94a3b8">⬜ Belum</span>'}</td>
                    <td><div style="display:flex;gap:3px;flex-wrap:wrap;align-items:center">${stageChips} <b class="tnum" style="margin-left:4px">(${t.stars}/15⭐)</b></div></td>
                    <td class="tnum">${t.answered > 0 ? `<b style="color:${masteryColor(t.acc)}">${t.acc}%</b> (${t.correct}/${t.answered})` : '<span style="color:#94a3b8">Belum ada</span>'}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div style="display:grid;gap:6px">
        <b style="color:#543211;font-size:0.95rem">🎮 Checklist Semua Menu &amp; Mode Permainan:</b>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px">
          ${menuChecks.map(mc => `
            <div style="padding:8px 10px;border-radius:10px;background:#fffdf7;border:2px solid ${mc.done ? '#86efac' : (mc.partial ? '#fcd34d' : '#e2d5bc')};display:grid;gap:3px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <b style="font-size:0.84rem;color:#543211">${mc.icon} ${esc(mc.name)}</b>
                <span style="font-size:0.75rem;font-weight:800;color:${mc.done ? '#15803d' : (mc.partial ? '#b45309' : '#64748b')}">${mc.done ? '✅ Selesai' : (mc.partial ? '🔄 Sebagian' : '⬜ Belum')}</span>
              </div>
              <div style="font-size:0.76rem;color:var(--ink-soft)">${mc.info}</div>
            </div>`).join('')}
        </div>
      </div>

      <div style="padding:9px 11px;border-radius:10px;background:#fffdf7;border:2px solid #dec394;font-size:0.84rem">
        <b>🏅 Lencana Diraih (${unlockedBadges.length}/${badgeDefs.length}):</b>
        ${unlockedBadges.length ? unlockedBadges.map(b => `${b.icon} ${esc(b.name)}`).join(' · ') : '<span style="color:var(--ink-soft)">Belum ada lencana terbuka.</span>'}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
        <button class="gbtn gbtn-gold gbtn-sm" onclick="$('#student-detail-modal')?.remove();openPrintSheetModal('cert','${esc(s.usernameKey)}')">🏅 Cetak Sertifikat / Rapor PDF</button>
        <button class="gbtn gbtn-wood gbtn-sm" onclick="$('#student-detail-modal')?.remove()">Tutup</button>
      </div>
    </div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
}

function copyTeacherClassCode(btn) {
  if (!state.classCode) return;
  navigator.clipboard?.writeText(state.classCode).catch(() => {});
  audio.play('coin');
  const target = btn || document.getElementById('teacherCopyBtn');
  if (target) {
    target.textContent = '✅ Tersalin!';
    setTimeout(() => { if (document.body.contains(target)) target.textContent = '📋 Salin'; }, 1600);
  }
}

async function teacherDeleteStudent(usernameKey, confirmed = false) {
  if (state.role !== 'teacher' || !usernameKey) return;
  if (!confirmed && teacherConfirmDeleteKey !== usernameKey) {
    teacherConfirmDeleteKey = usernameKey;
    return renderTeacherDashboard(true);
  }
  teacherConfirmDeleteKey = '';
  try {
    await mqApi.deleteUser({
      targetKey: usernameKey,
      requesterName: state.name,
      requesterKey: state.accountKey || '',
      requesterRole: 'teacher',
      requesterClassCode: state.classCode || ''
    });
  } catch {}
  try {
    const users = JSON.parse(localStorage.getItem('mq_offline_users') || '{}');
    delete users[usernameKey];
    localStorage.setItem('mq_offline_users', JSON.stringify(users));
  } catch {}
  audio.play('click');
  openTeacherDashboard();
}

function renderTeacherDashboard(loaded = false) {
  const entries = state.getClassEntries();
  const activeEntry = entries.find(e => e.code === state.classCode) || entries[0];
  const isAllScope = teacherDashboardScope === 'all' && entries.length > 1;
  const classAnalytics = computeClassTopicAnalytics(teacherStudentsCache);

  const rows = teacherStudentsCache.map(s => {
    const p = s.progress || {};
    const stars = Object.values(p.islandStars || {}).reduce((a, o) => a + Object.values(o || {}).reduce((x, y) => x + y, 0), 0);
    const ans = Number(p.totalAnswered || 0);
    const cor = Number(p.totalCorrect || 0);
    const acc = ans > 0 ? Math.round((cor / ans) * 100) : 0;
    const isConfirming = teacherConfirmDeleteKey === s.usernameKey;
    return `
      <tr>
        <td>
          <b>${esc(s.name)}</b>
          ${s.classCode ? `<div style="font-size:0.74rem;color:#0f5f7d;font-weight:700">${esc(s.classCode)}</div>` : ''}
        </td>
        <td>${s.online ? '<span style="color:#15803d;font-weight:700">🟢 Online</span>' : `<span style="color:#64748b">⚪ Offline</span><div style="font-size:0.72rem;color:#94a3b8">${esc(formatLastSeen(s.lastSeenAt || s.updatedAt))}</div>`}</td>
        <td class="tnum">⭐ ${stars}</td>
        <td class="tnum">${acc}% (${cor}/${ans})</td>
        <td class="tnum">🔥 ${p.bestStreak || 0}x</td>
        <td class="tnum">🪙 ${p.coins || 0}</td>
        <td>${esc(s.lastActivity || '-')}</td>
        <td>
          ${isConfirming
            ? `<div style="display:flex;gap:4px;flex-wrap:wrap">
                 <button class="gbtn gbtn-red gbtn-sm" style="--h:26px;--cap:8px;font-size:0.72rem" onclick="teacherDeleteStudent('${esc(s.usernameKey)}',true)">⚠️ Yakin</button>
                 <button class="gbtn gbtn-wood gbtn-sm" style="--h:26px;--cap:8px;font-size:0.72rem" onclick="teacherConfirmDeleteKey='';renderTeacherDashboard(true)">Batal</button>
               </div>`
            : `<div style="display:flex;gap:5px;flex-wrap:wrap">
                 <button class="gbtn gbtn-blue gbtn-sm" style="--h:28px;--cap:8px;font-size:0.75rem" onclick="openStudentDetailModal('${esc(s.usernameKey)}')">🔍 Detail Lengkap</button>
                 <button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:8px;font-size:0.75rem" onclick="teacherDeleteStudent('${esc(s.usernameKey)}')">🗑️</button>
               </div>`}
        </td>
      </tr>`;
  }).join('');

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div style="display:grid;gap:14px">
        <div class="panel" style="display:grid;gap:12px">
          <div class="guru-split-bar">
            <h1 class="gh wood" style="font-size:clamp(1.4rem,3.2vw,1.82rem);margin:0">👑 Ruang Guru — Database Progres Siswa</h1>
            <div class="guru-toolbar-group">
              <span class="class-code-pill tnum">🏫 ${isAllScope ? 'Semua Kelas' : esc(activeEntry ? activeEntry.label : 'Kelas')}: <b>${isAllScope ? `${entries.length} Kelas` : esc(state.classCode || '-')}</b></span>
              ${!isAllScope ? `<button class="gbtn gbtn-gold gbtn-sm" id="teacherCopyBtn" style="--h:34px;--cap:11px;font-size:0.78rem" onclick="copyTeacherClassCode(this)">📋 Salin</button>` : ''}
              <span class="badge-pill tnum">👥 Siswa tercatat: <b>${teacherStudentsCache.length}</b></span>
            </div>
          </div>

          <div class="guru-classes-box">
            <div class="guru-split-bar" style="gap:8px">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <b style="color:#543211;font-size:0.9rem">🏫 Daftar Kelas Anda (${entries.length})</b>
                <span style="font-size:0.75rem;color:var(--ink-soft)">Pilih kelas untuk memantau progres siswanya</span>
              </div>
              <div class="guru-toolbar-group" style="gap:6px">
                ${entries.length > 1 ? `<button class="gbtn gbtn-gold gbtn-sm" style="--h:32px;--cap:10px;font-size:0.76rem" onclick="sortTeacherClasses('az')" title="Urutkan kelas otomatis A sampai Z">🔤 Urutkan A-Z</button>` : ''}
                <button class="gbtn gbtn-green gbtn-sm" style="--h:32px;--cap:10px;font-size:0.76rem" onclick="openManageClassesModal()">⚙️ Kelola / Urut / Tambah</button>
              </div>
            </div>
            <div class="guru-classes-grid">
              ${entries.map(e => `
                <button class="class-tab-pill ${!isAllScope && state.classCode === e.code ? 'active' : ''}" onclick="selectTeacherClass('${esc(e.code)}')" title="${esc(e.label)} (${esc(e.code)})">
                  <span class="class-tab-lbl">🏫 ${esc(e.label)}</span><span class="tnum" style="opacity:0.88;flex:none">· ${esc(e.code)}</span>
                </button>`).join('')}
              ${entries.length > 1 ? `
                <button class="class-tab-pill ${isAllScope ? 'active' : ''}" onclick="setTeacherDashboardScope('all')" title="Tampilkan gabungan semua kelas">
                  <span class="class-tab-lbl">📚 Semua Kelas (${entries.length})</span>
                </button>` : ''}
            </div>
          </div>

          <div class="guru-split-bar" style="background:#fff8eb;padding:8px 10px;border-radius:10px;border:1.5px solid #dec394">
            <div class="guru-toolbar-group">
              <button class="gbtn gbtn-green gbtn-sm" onclick="openTeacherDashboard()">🔄 Segarkan Data</button>
              <button class="gbtn gbtn-gold gbtn-sm" onclick="exportStudentsCSV()">📥 Ekspor CSV</button>
              <button class="gbtn gbtn-sm" onclick="navigate('town')">🌍 Open World</button>
              <button class="gbtn gbtn-red gbtn-sm" onclick="openBuilderPage('create')">📝 Bank Soal</button>
              <button class="gbtn gbtn-wood gbtn-sm" onclick="openGlobalChat()">💬 Chat Global</button>
            </div>
            <button class="gbtn gbtn-red gbtn-sm" onclick="openDeleteAccountModal()">🗑️ Hapus Akun Saya</button>
          </div>

          <div class="teacher-table-wrap">
            <table class="teacher-table">
              <thead>
                <tr>
                  <th>Nama Siswa</th>
                  <th>Status</th>
                  <th>Bintang</th>
                  <th>Akurasi</th>
                  <th>Streak</th>
                  <th>Koin</th>
                  <th>Aktivitas Terakhir</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${rows || `<tr><td colspan="8" style="text-align:center;color:var(--ink-soft);padding:18px">${loaded ? `Belum ada siswa yang bergabung di ${isAllScope ? 'kelas mana pun' : `Kode Kelas "${esc(state.classCode || '-')}"`}. Bagikan Kode Kelas ini agar siswa memasukkannya saat Login/Daftar!` : 'Memuat database siswa…'}</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel" style="display:grid;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <h2 class="gh wood" style="font-size:1.38rem">📊 Analitik Penguasaan Materi Kelas (9 Topik)</h2>
              <p class="heading-sub" style="font-size:0.86rem;color:var(--ink-soft)">Pantau materi mana yang sudah dikuasai atau masih lemah agar mudah menentukan remedial.</p>
            </div>
            ${classAnalytics.weakest
              ? `<button class="gbtn gbtn-red gbtn-sm" onclick="openBuilderPage('create','${classAnalytics.weakest.id}')">📝 Buat Soal Remedial (${esc(classAnalytics.weakest.title)})</button>`
              : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <span class="badge-pill">💪 Terkuat: ${classAnalytics.strongest ? `${classAnalytics.strongest.icon} ${esc(classAnalytics.strongest.title)} (${classAnalytics.strongest.masteryPct}%)` : 'Belum ada data latihan'}</span>
            <span class="badge-pill warn">⚠️ Perlu Penguatan: ${classAnalytics.weakest ? `${classAnalytics.weakest.icon} ${esc(classAnalytics.weakest.title)} (${classAnalytics.weakest.masteryPct}%)` : 'Belum ada data latihan'}</span>
          </div>
          ${renderTopicCardsHtml(classAnalytics.list, false)}
        </div>
      </div>
    </div>`;
}

function openJoinClassModal() {
  audio.play('click');
  if ($('#join-class-modal')) return;
  const m = document.createElement('div');
  m.id = 'join-class-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `
    <div class="panel modal-card" style="max-width:420px;display:grid;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2 style="font-family:var(--f-display);color:#543211;font-size:1.4rem">🏫 Gabung Kelas Guru</h2>
        <button class="gbtn gbtn-red gbtn-round" style="width:36px;height:36px" onclick="$('#join-class-modal')?.remove()">×</button>
      </div>
      <p style="font-size:0.88rem;color:var(--ink-soft)">
        Masukkan <b>Kode Kelas</b> dari Gurumu (contoh: <b>VII-3</b>) agar nilaimu tampil di kelas Gurumu. Kosongkan jika ingin keluar dari kelas.
      </p>
      <input class="input-journal" id="joinClassInput" maxlength="12" value="${esc(state.classCode || '')}"
        placeholder="Contoh: VII-3" style="text-transform:uppercase;letter-spacing:0.08em">
      <div id="joinClassErr" style="color:#b91c1c;font-weight:700;font-size:0.84rem"></div>
      <button class="gbtn gbtn-gold gbtn-full" onclick="submitJoinClass()">💾 Simpan Kode Kelas</button>
    </div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
}

async function submitJoinClass() {
  const cc = ($('#joinClassInput')?.value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  const errEl = $('#joinClassErr');
  try {
    const res = await mqApi.joinClass({ name: state.name, accountKey: state.accountKey || '', classCode: cc });
    if (!res || !res.ok) {
      if (errEl) errEl.textContent = (res && res.error) || 'Gagal mengganti kelas.';
      return;
    }
    state.classCode = res.classCode || cc;
  } catch {
    state.classCode = cc;
  }
  state.save('Gabung Kelas');
  if (typeof refreshClassBank === 'function') refreshClassBank();
  $('#join-class-modal')?.remove();
  audio.play('coin');
  render();
}

function openDeleteAccountModal() {
  audio.play('click');
  if ($('#del-acc-modal')) return;
  const m = document.createElement('div');
  m.id = 'del-acc-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `
    <div class="panel modal-card" style="max-width:420px;display:grid;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2 style="font-family:var(--f-display);color:#b91c1c;font-size:1.4rem">⚠️ Hapus Akun Permanen</h2>
        <button class="gbtn gbtn-red gbtn-round" style="width:36px;height:36px" onclick="$('#del-acc-modal')?.remove()">×</button>
      </div>
      <p style="font-size:0.88rem;color:var(--ink-soft)">
        Akun <b>${esc(state.name)}</b> beserta seluruh bintang, koin, dan progres akan <b>dihapus permanen</b> dari database. Masukkan PIN/Password Anda untuk konfirmasi:
      </p>
      <input class="input-journal" id="delAccPinInput" type="password" maxlength="24" placeholder="Masukkan PIN Anda">
      <div id="delAccErr" style="color:#b91c1c;font-weight:700;font-size:0.84rem"></div>
      <div style="display:flex;gap:8px">
        <button class="gbtn gbtn-red" style="flex:1" onclick="submitDeleteMyAccount()">🗑️ Hapus Permanen</button>
        <button class="gbtn gbtn-wood" onclick="$('#del-acc-modal')?.remove()">Batal</button>
      </div>
    </div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
}

async function submitDeleteMyAccount() {
  const pin = ($('#delAccPinInput')?.value || '').trim();
  const errEl = $('#delAccErr');
  if (pin.length < 4) {
    if (errEl) errEl.textContent = 'Masukkan PIN Anda (minimal 4 karakter).';
    return;
  }
  const key = state.accountKey || state.name.toLowerCase();
  try {
    const res = await mqApi.deleteUser({
      targetKey: key,
      requesterName: state.name,
      requesterKey: key,
      requesterRole: state.role,
      requesterPin: pin
    });
    if (!res || !res.ok) {
      if (errEl) errEl.textContent = (res && res.error) || 'Gagal menghapus akun.';
      return;
    }
  } catch {
    const users = JSON.parse(localStorage.getItem('mq_offline_users') || '{}');
    if (users[key] && users[key].pin !== pin) {
      if (errEl) errEl.textContent = 'PIN / Password konfirmasi salah.';
      return;
    }
  }
  try {
    const users = JSON.parse(localStorage.getItem('mq_offline_users') || '{}');
    delete users[key];
    localStorage.setItem('mq_offline_users', JSON.stringify(users));
    localStorage.removeItem('mathquest_session_v3');
  } catch {}
  $('#del-acc-modal')?.remove();
  doLogout(true);
}

function exportStudentsCSV() {
  const header = ['Nama,Kelas,Status,Bintang,Akurasi%,Benar,Dijawab,StreakTerbaik,Koin,TopikTerkuat,PerluLatihan,Aktivitas'];
  const lines = teacherStudentsCache.map(s => {
    const p = s.progress || {};
    const stars = Object.values(p.islandStars || {}).reduce((a, o) => a + Object.values(o || {}).reduce((x, y) => x + y, 0), 0);
    const ans = Number(p.totalAnswered || 0);
    const cor = Number(p.totalCorrect || 0);
    const acc = ans > 0 ? Math.round((cor / ans) * 100) : 0;
    const an = analyzeTopicsForProgress(p);
    const bestLbl = an.strongest ? `${an.strongest.title} (${an.strongest.masteryPct}%)` : '-';
    const weakLbl = an.weakest ? `${an.weakest.title}${an.weakest.masteryPct !== null ? ` (${an.weakest.masteryPct}%)` : ''}` : '-';
    const cc = s.classCode || p.classCode || '-';
    return `"${String(s.name).replace(/"/g, '""')}","${String(cc).replace(/"/g, '""')}",${s.online ? 'Online' : 'Offline'},${stars},${acc},${cor},${ans},${p.bestStreak || 0},${p.coins || 0},"${bestLbl.replace(/"/g, '""')}","${weakLbl.replace(/"/g, '""')}","${String(s.lastActivity || '').replace(/"/g, '""')}"`;
  });
  const blob = new Blob([header.concat(lines).join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `rekap_siswa_${teacherDashboardScope === 'all' ? 'semua_kelas' : (state.classCode || 'mathquest')}.csv`;
  a.click();
  audio.play('coin');
}

function openFirebaseSetupModal() {
  audio.play('click');
  if ($('#fb-modal')) return;
  const saved = localStorage.getItem('mq_firebase_cfg') || '';
  const m = document.createElement('div');
  m.id = 'fb-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `
    <div class="panel modal-card" role="dialog" aria-modal="true" style="max-width:560px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2 style="font-family:var(--f-display);color:#b91c1c;font-size:1.45rem">🔥 Pengaturan Firebase Cloud</h2>
        <button class="gbtn gbtn-red gbtn-round" style="width:38px;height:38px" onclick="$('#fb-modal')?.remove()">×</button>
      </div>
      <div class="explain-box ${mqApi.isFirebaseReady() ? '' : 'wrong'}" style="font-size:0.88rem">
        Status: <b>${mqApi.isFirebaseReady() ? '🔥 Tersambung ke Firebase Firestore!' : '💾 Belum tersambung (memakai server.py SQLite lokal)'}</b>
      </div>
      <ol style="padding-left:20px;display:grid;gap:4px;font-size:0.86rem;color:var(--ink-soft)">
        <li>Buka <b>console.firebase.google.com</b> → buat project gratis.</li>
        <li>Pilih <b>Build → Firestore Database → Create database → Start in test mode</b>.</li>
        <li>Masuk <b>Project Settings → Your apps → Web (&lt;/&gt;)</b>, salin isi <code>firebaseConfig</code>.</li>
        <li>Agar berlaku untuk semua siswa di <b>Netlify</b>, tempel isi config ke file <code>firebase-config.js</code> sebelum upload ke GitHub!</li>
      </ol>
      <textarea id="fbCfgInput" class="input-journal" rows="4" style="text-align:left;font-size:0.84rem"
        placeholder='Tempel isi firebaseConfig di sini (contoh: apiKey: "...", projectId: "...") untuk uji langsung…'>${esc(saved)}</textarea>
      <div id="fbCfgErr" style="color:#b91c1c;font-weight:700;font-size:0.84rem"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="gbtn gbtn-green" style="flex:1" onclick="saveFirebaseSetup()">💾 Sambungkan Sekarang</button>
        <button class="gbtn gbtn-wood gbtn-sm" onclick="clearFirebaseSetup()">🔄 Pakai Server Lokal</button>
      </div>
    </div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
}

function saveFirebaseSetup() {
  const raw = ($('#fbCfgInput')?.value || '').trim();
  const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
  const cfg = {};
  try {
    Object.assign(cfg, JSON.parse(raw));
  } catch {
    keys.forEach(k => {
      const m = raw.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
      if (m) cfg[k] = m[1].trim();
    });
  }
  if (!cfg.apiKey || !cfg.projectId) {
    if ($('#fbCfgErr')) $('#fbCfgErr').textContent = 'Pastikan apiKey dan projectId ada di dalam teks config.';
    return;
  }
  localStorage.setItem('mq_firebase_cfg', JSON.stringify(cfg));
  const ok = mqApi.reinitFirebase();
  if (!ok) {
    if ($('#fbCfgErr')) $('#fbCfgErr').textContent = mqApi.getFirebaseError() || 'Gagal menyambung Firebase.';
    return;
  }
  audio.play('victory');
  $('#fb-modal')?.remove();
  openTeacherDashboard();
}

function clearFirebaseSetup() {
  localStorage.removeItem('mq_firebase_cfg');
  $('#fb-modal')?.remove();
  location.reload();
}

// ── PAGE: Archipelago Hub ─────────────────────────────────────────
function renderHub() {
  let isl = islands.find(x => x.id === selectedIslandId) || islands[0];
  const reg = hubRegion === 2 ? 2 : 1;
  const regionIslands = islands.filter(p => (p.region || 1) === reg);
  if ((isl.region || 1) !== reg && regionIslands.length) {
    isl = regionIslands[0];
    selectedIslandId = isl.id;
    activeLabId = isl.id;
  }
  const doneStages = state.getCompletedStages(isl.id);
  const nextStage = Math.min(5, doneStages + 1);

  const pins = regionIslands.map(p => {
    const c = state.getCompletedStages(p.id);
    const active = p.id === isl.id;
    return `
      <button class="island-pin ${active ? 'selected' : ''}"
        style="left:${p.pos.x}%;top:${p.pos.y}%;--isl-color:${p.color}"
        onclick="selectIsland('${p.id}')">
        <div class="island-disc"><img src="${p.portrait}" alt="${p.title}"></div>
        <span class="island-label">${p.title} (${c}/5)</span>
      </button>`;
  }).join('');

  const stagesHtml = [1, 2, 3, 4, 5].map(st => {
    const stars = state.getStageStars(isl.id, st);
    const unlocked = st <= doneStages + 1;
    const cls = stars > 0 ? 'done' : (unlocked ? 'current' : '');
    return `
      <button class="stage-btn ${cls}" ${unlocked ? '' : 'disabled'}
        onclick="startExpedition('${isl.id}', 'mission', ${st})">
        ${st === 5 ? '👑' : st}
        <small>${stars > 0 ? '★'.repeat(stars) : (unlocked ? 'Siap' : '🔒')}</small>
      </button>`;
  }).join('');

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="panel tight" style="margin-bottom:12px">
        <div class="region-switcher" style="margin:0">
          <button class="gbtn gbtn-sm region-tab ${reg === 1 ? 'gbtn-gold' : 'gbtn-wood'}" onclick="selectRegion(1)">
            🌊 Wilayah 1: Kepulauan Dasar (4 Pulau)
          </button>
          <button class="gbtn gbtn-sm region-tab ${reg === 2 ? 'gbtn-gold' : 'gbtn-wood'}" onclick="selectRegion(2)">
            🧭 Wilayah 2: Kepulauan Lanjutan (5 Pulau)
          </button>
        </div>
      </div>
      <div class="hub-grid">
        <div class="sea-chart ${reg === 2 ? 'region-2' : ''}" aria-label="Peta Kepulauan Angka">
          ${pins}
          <div class="chart-vehicle" title="Kendaraan Ekspedisi">${state.hasItem('balloon-sky') ? '🎈' : '⛵'}</div>
        </div>

        <aside class="panel basecamp-panel">
          <div style="display:flex;align-items:center;gap:12px">
            ${guardianImg(isl.id, 'portrait-medallion')}
            <div>
              <small style="font-weight:700;color:${isl.color}">BASECAMP PULAU · WILAYAH ${reg}</small>
              <h2 style="font-family:var(--f-display);font-size:1.5rem;color:#543211">${isl.islandName}</h2>
              <div style="font-size:0.86rem;color:var(--ink-soft)">Topik: <b>${isl.title}</b> · ${isl.guardianName}</div>
            </div>
          </div>

          <p style="font-size:0.9rem;color:var(--ink-soft)">${isl.description}</p>

          <button class="gbtn gbtn-full" onclick="openIslandLab('${isl.id}')">
            🔬 Buka Lab Alat Peraga
          </button>

          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.86rem;font-weight:700;margin-bottom:6px">
              <span>Misi Ekspedisi Pulau (5 Stage)</span>
              <span class="tnum">${doneStages}/5 Selesai</span>
            </div>
            <div class="stage-strip">${stagesHtml}</div>
          </div>

          <button class="gbtn gbtn-gold gbtn-full" onclick="startExpedition('${isl.id}', 'mission', ${nextStage})">
            🧭 Jalankan Misi Stage ${nextStage}
          </button>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <button class="gbtn gbtn-green gbtn-sm" onclick="startExpedition('${isl.id}', 'practice', 0)">🌿 Latihan</button>
            <button class="gbtn gbtn-red gbtn-sm" onclick="startExpedition('${isl.id}', 'blitz', 0)">⚡ Blitz 60d</button>
          </div>
        </aside>
      </div>
    </div>`;
}

function selectRegion(r) {
  hubRegion = r === 2 ? 2 : 1;
  const first = islands.find(x => (x.region || 1) === hubRegion) || islands[0];
  if (!islands.some(x => x.id === selectedIslandId && (x.region || 1) === hubRegion)) {
    selectedIslandId = first.id;
    activeLabId = first.id;
  }
  audio.play('click');
  renderHub();
}
function selectIsland(id) {
  selectedIslandId = id;
  activeLabId = id;
  const found = islands.find(x => x.id === id);
  if (found) hubRegion = found.region || 1;
  audio.play('click');
  renderHub();
}
function openIslandLab(id) { activeLabId = id; state.markLabVisited(id); audio.play('click'); navigate('lab', { islandId: id }); }
function openIsland(id) { return openIslandLab(id); }

// ── PAGE: Interactive Math Labs ───────────────────────────────────
function renderLab() {
  const isl = islands.find(x => x.id === activeLabId) || islands[0];
  state.markLabVisited(isl.id);

  const tabsHtml = islands.map(m => `
    <button class="gbtn gbtn-sm ${m.id === isl.id ? 'gbtn-gold' : 'gbtn-wood'}" onclick="switchLab('${m.id}')">
      ${m.icon} ${m.title}
    </button>`).join('');

  const labRenderers = {
    'bilangan-bulat': renderNumberLineLab,
    pecahan: renderFractionLab,
    himpunan: renderVennLab,
    aljabar: renderAlgebraLab,
    'persamaan-linear': renderPlsvLab,
    pythagoras: renderPythagorasLab,
    statistika: renderStatistikaLab,
    peluang: renderPeluangLab,
    aritmetika: renderAritmetikaLab
  };
  const labWidgetHtml = (labRenderers[isl.id] || renderNumberLineLab)();

  const tries = (labState.interactions && labState.interactions[isl.id]) || 0;
  const isConcluded = !!(labState.concluded && labState.concluded[isl.id]);

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="panel tight" style="margin-bottom:12px;display:grid;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <b style="font-family:var(--f-display);color:#543211;font-size:1.05rem">📚 Pilih Materi &amp; Alat Peraga (9 Bab)</b>
          <span style="font-size:0.82rem;color:var(--ink-soft);font-weight:700">Lab Dipelajari: ${state.labsVisited.length}/${islands.length}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">${tabsHtml}</div>
      </div>

      <div class="lab-layout">
        <section class="panel">
          <h2 style="font-family:var(--f-display);font-size:1.5rem;color:#543211;margin-bottom:4px">🔬 ${isl.labName}</h2>
          <p style="font-size:0.9rem;color:var(--ink-soft);margin-bottom:12px">${isl.labDesc}</p>
          ${labWidgetHtml}
        </section>

        <aside class="panel" style="display:grid;gap:10px">
          <h3 style="font-family:var(--f-display);font-size:1.35rem;color:#543211">📘 Subtopik Konsep</h3>
          ${isl.concepts.map((c, idx) => `
            <div style="padding:10px 12px;border-radius:10px;background:#fffdf7;border:2px solid #dec394">
              <b style="color:#0f3f59">${idx + 1}. ${esc(c.title)}</b>
              <p style="font-size:0.86rem;color:var(--ink-soft);margin-top:2px">${formatMathHTML(c.body)}</p>
            </div>`).join('')}

          ${isConcluded ? `
            <div style="padding:11px 12px;border-radius:10px;background:#fef3c7;border:2px solid #f59e0b;font-size:0.88rem;animation:viewIn 0.25s ease">
              <b style="color:#9a3412">💡 Kesimpulan Rumus Utama:</b>
              <p style="margin-top:4px">${formatMathHTML(isl.formulaTip)}</p>
            </div>` : `
            <div style="padding:11px 12px;border-radius:10px;background:#f8fafc;border:2px dashed #94a3b8;display:grid;gap:8px;text-align:center">
              <small style="color:var(--ink-soft);font-weight:700">
                ${tries === 0
                  ? '🔒 Coba ubah angka atau klik tombol di simulasi (min. 1 percobaan) untuk menyimpulkan rumus!'
                  : `✅ Eksplorasi tercatat (${tries}× percobaan). Siap menarik kesimpulan?`}
              </small>
              <button class="gbtn gbtn-green gbtn-sm gbtn-full" ${tries === 0 ? 'disabled' : ''} onclick="concludeLabFormula('${isl.id}')">
                🔎 Simpulkan Rumus Sekarang!
              </button>
            </div>`}

          <button class="gbtn gbtn-gold gbtn-full" onclick="startExpedition('${isl.id}', 'practice', 0)">
            🌿 Uji Pemahaman (Latihan)
          </button>
        </aside>
      </div>
    </div>`;
}

function concludeLabFormula(id) {
  labState.concluded[id] = true;
  audio.play('correct');
  createConfetti(14);
  renderLab();
}

function switchLab(id) { activeLabId = id; audio.play('click'); renderLab(); }

function renderNumberLineLab() {
  const { numA: a, numOp: op, numB: b } = labState;
  const res = op === '+' ? a + b : a - b;
  const clamped = Math.max(-10, Math.min(10, res));
  const xPos = n => 30 + ((n + 10) / 20) * 540;
  const xa = xPos(Math.max(-10, Math.min(10, a)));
  const xr = xPos(clamped);
  const midX = (xa + xr) / 2;
  const arcY = Math.max(16, 68 - Math.abs(xr - xa) * 0.14);

  const ticks = Array.from({ length: 21 }, (_, idx) => {
    const val = idx - 10;
    const x = xPos(val);
    return `
      <line x1="${x}" y1="74" x2="${x}" y2="${val === 0 ? 94 : 88}" stroke="${val === 0 ? '#dc2626' : '#334155'}" stroke-width="${val === 0 ? 3 : 2}"/>
      <text x="${x}" y="110" font-family="Fredoka" font-size="12" font-weight="700" fill="${val < 0 ? '#dc2626' : (val > 0 ? '#0f766e' : '#0f172a')}" text-anchor="middle">${val}</text>`;
  }).join('');

  const mulOp = labState.mulOp || 'mul';
  const mA = labState.mulA;
  const mB = labState.mulB;
  const isDiv = mulOp === 'div';
  const divByZero = isDiv && mB === 0;
  let mulResText = '';
  if (divByZero) {
    mulResText = '∅';
  } else if (isDiv) {
    const q = mA / mB;
    mulResText = Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/\.?0+$/, '');
  } else {
    mulResText = String(mA * mB);
  }
  let signRuleNote = '';
  if (divByZero) {
    signRuleNote = '⚠️ Pembagian dengan 0 tidak terdefinisi!';
  } else if (mA === 0 || mB === 0) {
    signRuleNote = 'ℹ️ Bilangan 0 menghasilkan 0 (netral, bukan positif/negatif)';
  } else if ((mA > 0 && mB > 0) || (mA < 0 && mB < 0)) {
    signRuleNote = isDiv ? '✅ Tanda SAMA (Pembagian) → Hasil POSITIF (+)' : '✅ Tanda SAMA (Perkalian) → Hasil POSITIF (+)';
  } else {
    signRuleNote = isDiv ? '🔸 Tanda BEDA (Pembagian) → Hasil NEGATIF (−)' : '🔸 Tanda BEDA (Perkalian) → Hasil NEGATIF (−)';
  }

  return `
    <div class="lab-canvas-box">
      <b style="color:#543211;font-size:0.95rem">1. Simulasi Garis Bilangan (Penjumlahan &amp; Pengurangan)</b>
      <svg viewBox="0 0 600 130" style="width:100%;background:#f0f9ff;border-radius:10px;border:2px solid #bae6fd">
        <line x1="20" y1="82" x2="580" y2="82" stroke="#165e7a" stroke-width="3.5" stroke-linecap="round"/>
        ${ticks}
        ${xa !== xr ? `<path d="M ${xa} 76 Q ${midX} ${arcY} ${xr} 76" fill="none" stroke="#e5a93c" stroke-width="3.5" stroke-dasharray="5 4"/>` : ''}
        <circle cx="${xa}" cy="76" r="7" fill="#0284c7" stroke="#fff" stroke-width="2"/>
        <circle cx="${xr}" cy="76" r="9" fill="#16a34a" stroke="#fff" stroke-width="2.5"/>
        <text x="${xr}" y="60" font-family="Lilita One" font-size="14" fill="#15803d" text-anchor="middle">${res}</text>
      </svg>
      <div class="lab-controls eq-row">
        <div class="ctrl-group eq-num">
          <button class="num-btn" onclick="stepLab('numA',-1,-10,10)">−</button>
          <b class="eq-val tnum">${a}</b>
          <button class="num-btn" onclick="stepLab('numA',1,-10,10)">+</button>
        </div>
        <button class="gbtn gbtn-gold eq-op-btn" onclick="toggleLabOp()" title="Klik untuk ganti operasi + / −">${op === '+' ? '+' : '−'}</button>
        <div class="ctrl-group eq-num">
          <button class="num-btn" onclick="stepLab('numB',-1,-10,10)">−</button>
          <b class="eq-val tnum">${b < 0 ? `(${b})` : b}</b>
          <button class="num-btn" onclick="stepLab('numB',1,-10,10)">+</button>
        </div>
        <span class="eq-sign">=</span>
        <span class="eq-res tnum">${res}</span>
      </div>

      <div style="padding:10px;border-radius:10px;background:#fffbeb;border:2px solid #fde68a;display:grid;gap:8px;text-align:center">
        <b style="color:#543211;font-size:0.95rem">2. Simulasi Aturan Tanda Perkalian (×) &amp; Pembagian (÷)</b>
        <div class="lab-controls eq-row">
          <div class="ctrl-group eq-num">
            <button class="num-btn" onclick="stepLab('mulA',-1,-15,15)">−</button>
            <b class="eq-val tnum">${mA < 0 ? `(${mA})` : mA}</b>
            <button class="num-btn" onclick="stepLab('mulA',1,-15,15)">+</button>
          </div>
          <button class="gbtn gbtn-gold eq-op-btn" onclick="toggleMulDivOp()" title="Klik untuk ganti operasi × / ÷">${isDiv ? '÷' : '×'}</button>
          <div class="ctrl-group eq-num">
            <button class="num-btn" onclick="stepLab('mulB',-1,-9,9)">−</button>
            <b class="eq-val tnum">${mB < 0 ? `(${mB})` : mB}</b>
            <button class="num-btn" onclick="stepLab('mulB',1,-9,9)">+</button>
          </div>
          <span class="eq-sign">=</span>
          <span class="eq-res tnum">${mulResText}</span>
        </div>
        <div class="lab-controls" style="justify-content:center;gap:6px">
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setMulDivPreset(-12,'div',3)">−12 ÷ 3</button>
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setMulDivPreset(-15,'div',-5)">−15 ÷ (−5)</button>
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setMulDivPreset(-4,'mul',-3)">−4 × (−3)</button>
        </div>
        <div class="lab-readout tnum">${signRuleNote}</div>
      </div>
    </div>`;
}

function pizzaSVG(num, den, color) {
  const n = Math.max(0, Math.min(den, num));
  const cx = 65, cy = 65, r = 54;
  if (n === den) return `<svg viewBox="0 0 130 130" style="width:115px;height:115px"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="#543211" stroke-width="3"/></svg>`;
  const slices = Array.from({ length: den }, (_, i) => {
    const a1 = (i / den) * Math.PI * 2 - Math.PI / 2;
    const a2 = ((i + 1) / den) * Math.PI * 2 - Math.PI / 2;
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
    const large = (1 / den) > 0.5 ? 1 : 0;
    return `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z" fill="${i < n ? color : '#f3e7ce'}" stroke="#543211" stroke-width="2.2"/>`;
  }).join('');
  return `<svg viewBox="0 0 130 130" style="width:115px;height:115px">${slices}</svg>`;
}

function renderFractionLab() {
  const n1 = labState.fracNumA, d1 = labState.fracDenA;
  const n2 = labState.fracNumB, d2 = labState.fracDenB;
  const v1 = n1 / d1;
  const v2 = n2 / d2;
  const sym = Math.abs(v1 - v2) < 1e-9 ? '=' : (v1 > v2 ? '>' : '<');
  const note = sym === '=' ? 'Pecahan Senilai!' : (sym === '>' ? 'Pecahan Kiri Lebih Besar' : 'Pecahan Kanan Lebih Besar');
  const gcd = (x, y) => (y === 0 ? Math.abs(x) : gcd(y, x % y));
  const sumN = n1 * d2 + n2 * d1, sumD = d1 * d2, gs = gcd(sumN, sumD);
  const mulN = n1 * n2, mulD = d1 * d2, gm = gcd(mulN, mulD);

  return `
    <div class="lab-canvas-box">
      <b style="color:#543211;font-size:0.95rem">1. Pemotong Pizza, Persen &amp; Pecahan Senilai</b>
      <div class="frac-compare-grid">
        <div style="display:grid;justify-items:center;gap:8px">
          ${pizzaSVG(n1, d1, '#f59e0b')}
          <div class="frac-compare-line tnum">${fracHtml(n1, d1)} <span>= ${(v1 * 100).toFixed(0)}%</span></div>
          <div class="frac-stepper">
            <div class="frac-step-row"><button class="num-btn" onclick="stepFrac('A','num',-1)">−</button><b class="frac-step-val tnum">${n1}</b><button class="num-btn" onclick="stepFrac('A','num',1)">+</button></div>
            <div class="frac-step-bar"></div>
            <div class="frac-step-row"><button class="num-btn" onclick="stepFrac('A','den',-1)">−</button><b class="frac-step-val tnum">${d1}</b><button class="num-btn" onclick="stepFrac('A','den',1)">+</button></div>
          </div>
        </div>
        <div style="font-family:var(--f-display);font-size:2.2rem;color:#0f3f59">${sym}</div>
        <div style="display:grid;justify-items:center;gap:8px">
          ${pizzaSVG(n2, d2, '#0d9488')}
          <div class="frac-compare-line tnum">${fracHtml(n2, d2)} <span>= ${(v2 * 100).toFixed(0)}%</span></div>
          <div class="frac-stepper">
            <div class="frac-step-row"><button class="num-btn" onclick="stepFrac('B','num',-1)">−</button><b class="frac-step-val tnum">${n2}</b><button class="num-btn" onclick="stepFrac('B','num',1)">+</button></div>
            <div class="frac-step-bar"></div>
            <div class="frac-step-row"><button class="num-btn" onclick="stepFrac('B','den',-1)">−</button><b class="frac-step-val tnum">${d2}</b><button class="num-btn" onclick="stepFrac('B','den',1)">+</button></div>
          </div>
        </div>
      </div>
      <div class="lab-readout tnum">${fracHtml(n1, d1)} <span>(${v1.toFixed(2)})</span> <span>${sym}</span> ${fracHtml(n2, d2)} <span>(${v2.toFixed(2)}) — ${note}</span></div>
      <div style="padding:10px;border-radius:10px;background:#fffbeb;border:2px solid #fde68a;display:grid;gap:6px;text-align:center">
        <b style="color:#543211;font-size:0.94rem">2. Simulasi Operasi Otomatis Dua Pecahan</b>
        <div style="display:flex;justify-content:center;gap:14px;flex-wrap:wrap;font-size:0.96rem" class="tnum">
          <span>Tambah: ${fracHtml(n1, d1)} + ${fracHtml(n2, d2)} = <b>${fracHtml(sumN / gs, sumD / gs)}</b></span>
          <span>Kali: ${fracHtml(n1, d1)} × ${fracHtml(n2, d2)} = <b>${fracHtml(mulN / gm, mulD / gm)}</b></span>
        </div>
      </div>
    </div>`;
}

function renderVennLab() {
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const A = nums.filter(n => ['A', 'AB'].includes(labState.vennMap[n]));
  const B = nums.filter(n => ['B', 'AB'].includes(labState.vennMap[n]));
  const inter = nums.filter(n => labState.vennMap[n] === 'AB');
  const union = nums.filter(n => labState.vennMap[n] !== 'S');
  const diff = nums.filter(n => labState.vennMap[n] === 'A');
  const compA = nums.filter(n => !['A', 'AB'].includes(labState.vennMap[n]));

  let resultLabel = '', resultSet = [];
  if (labState.vennOp === 'inter') { resultLabel = 'Irisan (A ∩ B)'; resultSet = inter; }
  else if (labState.vennOp === 'union') { resultLabel = 'Gabungan (A ∪ B)'; resultSet = union; }
  else if (labState.vennOp === 'diff') { resultLabel = 'Selisih (A − B)'; resultSet = diff; }
  else { resultLabel = 'Komplemen (Aᶜ)'; resultSet = compA; }

  const onlyA = nums.filter(n => labState.vennMap[n] === 'A');
  const onlyB = nums.filter(n => labState.vennMap[n] === 'B');
  const outS = nums.filter(n => labState.vennMap[n] === 'S');

  const op = labState.vennOp;
  const activeRegionLayer = op === 'inter'
    ? `<circle cx="255" cy="94" r="64" clip-path="url(#vennClipA)" fill="#34d399" fill-opacity="0.88"/>`
    : (op === 'union'
      ? `<g opacity="0.86"><circle cx="165" cy="94" r="64" fill="#fbbf24"/><circle cx="255" cy="94" r="64" fill="#fbbf24"/></g>`
      : (op === 'diff'
        ? `<circle cx="165" cy="94" r="64" mask="url(#vennMaskOnlyA)" fill="#c084fc" fill-opacity="0.88"/>`
        : `<rect x="8" y="8" width="404" height="169" rx="10" mask="url(#vennMaskCompA)" fill="#fdba74" fill-opacity="0.86"/>`));

  const inOnlyA = op === 'union' || op === 'diff';
  const inInter = op === 'inter' || op === 'union';
  const inOnlyB = op === 'union' || op === 'comp';
  const inOutS = op === 'comp';

  return `
    <div class="lab-canvas-box">
      <svg viewBox="0 0 420 185" style="width:100%;background:#ffffff;border-radius:10px;border:2px solid #cbd5e1">
        <defs>
          <clipPath id="vennClipA"><circle cx="165" cy="94" r="64"/></clipPath>
          <mask id="vennMaskOnlyA">
            <rect x="0" y="0" width="420" height="185" fill="#fff"/>
            <circle cx="255" cy="94" r="64" fill="#000"/>
          </mask>
          <mask id="vennMaskCompA">
            <rect x="8" y="8" width="404" height="169" rx="10" fill="#fff"/>
            <circle cx="165" cy="94" r="64" fill="#000"/>
          </mask>
        </defs>
        <rect x="8" y="8" width="404" height="169" rx="10" fill="#f8fafc"/>
        <circle cx="165" cy="94" r="64" fill="#ffffff" fill-opacity="0.9"/>
        <circle cx="255" cy="94" r="64" fill="#ffffff" fill-opacity="0.9"/>
        ${activeRegionLayer}
        <rect x="8" y="8" width="404" height="169" rx="10" fill="none" stroke="#64748b" stroke-width="2"/>
        <circle cx="165" cy="94" r="64" fill="none" stroke="#7c3aed" stroke-width="3.5"/>
        <circle cx="255" cy="94" r="64" fill="none" stroke="#0284c7" stroke-width="3.5"/>
        <text x="20" y="26" font-family="Fredoka" font-size="13" font-weight="700" fill="#334155">S = {1..10}</text>
        <text x="103" y="34" font-family="Lilita One" font-size="17" fill="#6d28d9" paint-order="stroke" stroke="#ffffff" stroke-width="4">A</text>
        <text x="307" y="34" font-family="Lilita One" font-size="17" fill="#0369a1" paint-order="stroke" stroke="#ffffff" stroke-width="4">B</text>
        <text x="135" y="100" font-family="Fredoka" font-size="${inOnlyA ? '15.5' : '13.5'}" font-weight="${inOnlyA ? '800' : '600'}" fill="${inOnlyA ? '#0f172a' : '#64748b'}" text-anchor="middle">${onlyA.join(', ') || '-'}</text>
        <text x="210" y="100" font-family="Fredoka" font-size="${inInter ? '15.5' : '13.5'}" font-weight="${inInter ? '800' : '600'}" fill="${inInter ? '#0f172a' : '#64748b'}" text-anchor="middle">${inter.join(', ') || '-'}</text>
        <text x="285" y="100" font-family="Fredoka" font-size="${inOnlyB ? '15.5' : '13.5'}" font-weight="${inOnlyB ? '800' : '600'}" fill="${inOnlyB ? '#0f172a' : '#64748b'}" text-anchor="middle">${onlyB.join(', ') || '-'}</text>
        <text x="22" y="166" font-family="Fredoka" font-size="${inOutS ? '13.5' : '12'}" font-weight="${inOutS ? '800' : '600'}" fill="${inOutS ? '#0f172a' : '#475569'}">Luar: ${outS.join(', ') || '-'}</text>
      </svg>
      <div class="lab-controls">
        <button class="gbtn gbtn-sm ${labState.vennOp === 'inter' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setVennOp('inter')">A ∩ B</button>
        <button class="gbtn gbtn-sm ${labState.vennOp === 'union' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setVennOp('union')">A ∪ B</button>
        <button class="gbtn gbtn-sm ${labState.vennOp === 'diff' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setVennOp('diff')">A − B</button>
        <button class="gbtn gbtn-sm ${labState.vennOp === 'comp' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setVennOp('comp')">Aᶜ</button>
      </div>
      <div class="venn-grid">
        ${nums.map(n => {
          const loc = labState.vennMap[n];
          const cls = loc === 'A' ? 'in-a' : (loc === 'B' ? 'in-b' : (loc === 'AB' ? 'in-ab' : ''));
          return `<button class="venn-item-btn ${cls}" onclick="cycleVennNum(${n})">${n} (${loc === 'S' ? 'Luar' : loc})</button>`;
        }).join('')}
      </div>
      <div class="lab-readout">${resultLabel} = { ${resultSet.join(', ')} } · n(A)=${A.length} (Himp. Bagian 2ⁿ=${Math.pow(2, A.length)}) · n(B)=${B.length}</div>
    </div>`;
}

function renderAlgebraLab() {
  const val = labState.algA * labState.algX + labState.algB;
  const leftW = labState.scaleX + labState.scaleOffset;
  const diff = leftW - labState.scaleTarget;
  const tilt = Math.max(-14, Math.min(14, -diff * 3.5));
  const balanced = diff === 0;

  return `
    <div class="lab-canvas-box">
      <div style="padding:10px;border-radius:10px;background:#f8fafc;border:2px solid #cbd5e1;display:grid;gap:8px">
        <b>1. Mesin Substitusi: ${labState.algA}x + (${labState.algB})</b>
        <div class="lab-controls">
          <div class="ctrl-group">Koef (a): <b>${labState.algA}</b> <button class="num-btn" onclick="stepLab('algA',-1,1,9)">-</button><button class="num-btn" onclick="stepLab('algA',1,1,9)">+</button></div>
          <div class="ctrl-group">Konstanta (b): <b>${labState.algB}</b> <button class="num-btn" onclick="stepLab('algB',-1,-9,9)">-</button><button class="num-btn" onclick="stepLab('algB',1,-9,9)">+</button></div>
          <div class="ctrl-group">Nilai x: <b>${labState.algX}</b> <button class="num-btn" onclick="stepLab('algX',-1,-5,10)">-</button><button class="num-btn" onclick="stepLab('algX',1,-5,10)">+</button></div>
        </div>
        <div class="lab-readout tnum">${labState.algA}(${labState.algX}) + (${labState.algB}) = ${val}</div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#fffbeb;border:2px solid #fde68a;display:grid;gap:8px;text-align:center">
        <b>2. Timbangan Persamaan: Cari x agar x + ${labState.scaleOffset} = ${labState.scaleTarget}</b>
        <svg viewBox="0 0 360 118" style="width:100%;max-width:340px;margin:0 auto">
          <polygon points="180,50 165,106 195,106" fill="#8c5928"/>
          <g transform="rotate(${tilt} 180 50)">
            <line x1="50" y1="50" x2="310" y2="50" stroke="#543211" stroke-width="6" stroke-linecap="round"/>
            <rect x="42" y="22" width="76" height="24" rx="6" fill="#0d9488"/>
            <text x="80" y="39" font-family="Fredoka" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">${labState.scaleX} + ${labState.scaleOffset} = ${leftW}</text>
            <rect x="242" y="22" width="76" height="24" rx="6" fill="#d97706"/>
            <text x="280" y="39" font-family="Fredoka" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">${labState.scaleTarget}</text>
          </g>
        </svg>
        <div class="lab-controls" style="justify-content:center">
          <div class="ctrl-group">Coba nilai x: <b>${labState.scaleX}</b>
            <button class="num-btn" onclick="stepLab('scaleX',-1,0,12)">-</button>
            <button class="num-btn" onclick="stepLab('scaleX',1,0,12)">+</button>
          </div>
          <span style="font-weight:700;color:${balanced ? '#15803d' : '#b91c1c'}">
            ${balanced ? '✅ SEIMBANG! (x = ' + labState.scaleX + ')' : (leftW < labState.scaleTarget ? 'Terlalu ringan!' : 'Terlalu berat!')}
          </span>
        </div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#f0fdf4;border:2px solid #86efac;display:grid;gap:8px;text-align:center">
        <b>3. Simulasi Sifat Distributif: k(x + m) = kx + km</b>
        <div class="lab-controls" style="justify-content:center">
          <div class="ctrl-group">Pengali (k): <b>${labState.algDistK}</b> <button class="num-btn" onclick="stepLab('algDistK',-1,2,9)">-</button><button class="num-btn" onclick="stepLab('algDistK',1,2,9)">+</button></div>
          <div class="ctrl-group">Suku (m): <b>${labState.algDistM}</b> <button class="num-btn" onclick="stepLab('algDistM',-1,1,9)">-</button><button class="num-btn" onclick="stepLab('algDistM',1,1,9)">+</button></div>
        </div>
        <div class="lab-readout tnum">${labState.algDistK}(x + ${labState.algDistM}) = ${labState.algDistK}x + ${labState.algDistK * labState.algDistM}</div>
      </div>
    </div>`;
}

function stepLab(key, delta, min, max) {
  labState[key] = Math.max(min, Math.min(max, labState[key] + delta));
  labState.interactions[activeLabId] = (labState.interactions[activeLabId] || 0) + 1;
  audio.play('click');
  renderLab();
}
function toggleLabOp() {
  labState.numOp = labState.numOp === '+' ? '-' : '+';
  labState.interactions['bilangan-bulat'] = (labState.interactions['bilangan-bulat'] || 0) + 1;
  audio.play('click');
  renderLab();
}
function toggleMulDivOp() {
  labState.mulOp = labState.mulOp === 'div' ? 'mul' : 'div';
  if (labState.mulOp === 'div' && labState.mulB === 0) labState.mulB = 2;
  labState.interactions['bilangan-bulat'] = (labState.interactions['bilangan-bulat'] || 0) + 1;
  audio.play('click');
  renderLab();
}
function setMulDivPreset(a, op, b) {
  labState.mulA = a;
  labState.mulOp = op;
  labState.mulB = b;
  labState.interactions['bilangan-bulat'] = (labState.interactions['bilangan-bulat'] || 0) + 1;
  audio.play('click');
  renderLab();
}
function stepFrac(side, part, delta) {
  if (side === 'A') {
    if (part === 'den') { labState.fracDenA = Math.max(1, Math.min(12, labState.fracDenA + delta)); labState.fracNumA = Math.min(labState.fracNumA, labState.fracDenA); }
    else labState.fracNumA = Math.max(0, Math.min(labState.fracDenA, labState.fracNumA + delta));
  } else {
    if (part === 'den') { labState.fracDenB = Math.max(1, Math.min(12, labState.fracDenB + delta)); labState.fracNumB = Math.min(labState.fracNumB, labState.fracDenB); }
    else labState.fracNumB = Math.max(0, Math.min(labState.fracDenB, labState.fracNumB + delta));
  }
  labState.interactions.pecahan = (labState.interactions.pecahan || 0) + 1;
  audio.play('click');
  renderLab();
}
function setVennOp(op) {
  labState.vennOp = op;
  labState.interactions.himpunan = (labState.interactions.himpunan || 0) + 1;
  audio.play('click');
  renderLab();
}
function cycleVennNum(n) {
  const order = ['A', 'AB', 'B', 'S'];
  labState.vennMap[n] = order[(order.indexOf(labState.vennMap[n]) + 1) % order.length];
  labState.interactions.himpunan = (labState.interactions.himpunan || 0) + 1;
  audio.play('click');
  renderLab();
}

function renderPlsvLab() {
  const leftW = labState.plsvA * labState.plsvX + labState.plsvB;
  const rightW = labState.plsvC * labState.plsvX + labState.plsvD;
  const diff = leftW - rightW;
  const tilt = Math.max(-14, Math.min(14, -diff * 2.5));
  const balanced = diff === 0;
  const neg = labState.ptlsvSign < 0;

  return `
    <div class="lab-canvas-box">
      <div style="padding:10px;border-radius:10px;background:#eef2ff;border:2px solid #c7d2fe;display:grid;gap:8px;text-align:center">
        <b>1. Neraca Keadilan PLSV: ${labState.plsvA}x + ${labState.plsvB} = ${labState.plsvC}x + ${labState.plsvD}</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setPlsvPreset(2,3,1,7)">2x+3 = x+7</button>
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setPlsvPreset(3,2,1,10)">3x+2 = x+10</button>
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setPlsvPreset(4,1,2,11)">4x+1 = 2x+11</button>
        </div>
        <svg viewBox="0 0 360 116" style="width:100%;max-width:340px;margin:0 auto">
          <polygon points="180,50 165,104 195,104" fill="#8c5928"/>
          <g transform="rotate(${tilt} 180 50)">
            <line x1="46" y1="50" x2="314" y2="50" stroke="#543211" stroke-width="6" stroke-linecap="round"/>
            <rect x="26" y="20" width="110" height="26" rx="6" fill="#4f46e5"/>
            <text x="81" y="38" font-family="Fredoka" font-size="12" font-weight="700" fill="#fff" text-anchor="middle">${labState.plsvA}(${labState.plsvX})+${labState.plsvB} = ${leftW}</text>
            <rect x="224" y="20" width="110" height="26" rx="6" fill="#d97706"/>
            <text x="279" y="38" font-family="Fredoka" font-size="12" font-weight="700" fill="#fff" text-anchor="middle">${labState.plsvC}(${labState.plsvX})+${labState.plsvD} = ${rightW}</text>
          </g>
        </svg>
        <div class="lab-controls" style="justify-content:center">
          <div class="ctrl-group">Uji nilai x: <b>${labState.plsvX}</b> <button class="num-btn" onclick="stepLab('plsvX',-1,-3,12)">-</button><button class="num-btn" onclick="stepLab('plsvX',1,-3,12)">+</button></div>
          <div class="ctrl-group">Ruas Kanan (d): <b>${labState.plsvD}</b> <button class="num-btn" onclick="stepLab('plsvD',-1,1,15)">-</button><button class="num-btn" onclick="stepLab('plsvD',1,1,15)">+</button></div>
        </div>
        <div class="lab-readout tnum" style="color:${balanced ? '#15803d' : '#b91c1c'}">
          ${balanced ? `✅ SEIMBANG! Solusi tepat: x = ${labState.plsvX}` : (leftW < rightW ? `Ruas kiri (${leftW}) lebih ringan daripada kanan (${rightW})` : `Ruas kiri (${leftW}) lebih berat daripada kanan (${rightW})`)}
        </div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#fff7ed;border:2px solid #fed7aa;display:grid;gap:8px;text-align:center">
        <b>2. Aturan Pembalikan Tanda PtLSV: (${labState.ptlsvSign})x &lt; -8</b>
        <div>
          <button class="gbtn gbtn-sm gbtn-gold" onclick="togglePtlsvSign()">
            🔄 Ubah Koefisien (${labState.ptlsvSign} ↔ ${-labState.ptlsvSign})
          </button>
        </div>
        <div class="lab-readout tnum">
          ${neg
            ? `Dibagi ${labState.ptlsvSign} (negatif) → tanda &lt; BERBALIK menjadi &gt; → <b>x &gt; 4</b>`
            : `Dibagi +${labState.ptlsvSign} (positif) → tanda tetap &lt; → <b>x &lt; -4</b>`}
        </div>
      </div>
    </div>`;
}

function renderPythagorasLab() {
  const a = labState.pythA;
  const b = labState.pythB;
  const c2 = a * a + b * b;
  const c = Math.sqrt(c2);
  const isTriple = Number.isInteger(c);
  const cText = isTriple ? String(c) : c.toFixed(2);
  const wPx = Math.min(168, Math.max(48, a * 14));
  const hPx = Math.min(96, Math.max(36, b * 8));
  const x0 = 118, y0 = 122;

  return `
    <div class="lab-canvas-box">
      <div style="padding:10px;border-radius:10px;background:#f0fdfa;border:2px solid #99f6e4;display:grid;gap:8px;text-align:center">
        <b>1. Pembuktian Luas Kuadrat Siku-Siku: a² + b² = c²</b>
        <svg viewBox="0 0 360 152" style="width:100%;max-width:350px;margin:0 auto">
          <polygon points="${x0},${y0} ${x0 + wPx},${y0} ${x0},${y0 - hPx}" fill="#ccfbf1" stroke="#0f766e" stroke-width="3.5" stroke-linejoin="round"/>
          <polyline points="${x0 + 12},${y0} ${x0 + 12},${y0 - 12} ${x0},${y0 - 12}" fill="none" stroke="#0f766e" stroke-width="2.5"/>
          <text x="${x0 + wPx / 2}" y="${y0 + 18}" font-family="Fredoka" font-size="13" font-weight="700" fill="#0f766e" text-anchor="middle">a = ${a} (a² = ${a * a})</text>
          <text x="${x0 - 10}" y="${y0 - hPx / 2 - 2}" font-family="Fredoka" font-size="13" font-weight="700" fill="#0369a1" text-anchor="end">b = ${b}</text>
          <text x="${x0 - 10}" y="${y0 - hPx / 2 + 13}" font-family="Fredoka" font-size="11.5" font-weight="600" fill="#0369a1" text-anchor="end">(b² = ${b * b})</text>
          <text x="${x0 + wPx / 2 + 22}" y="${y0 - hPx / 2 - 4}" font-family="Lilita One" font-size="14" fill="#b45309">c = ${cText}</text>
        </svg>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setPythPreset(3,4)">Tripel (3,4,5)</button>
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setPythPreset(5,12)">Tripel (5,12,13)</button>
          <button class="gbtn gbtn-sm gbtn-wood" onclick="setPythPreset(8,6)">Tripel (6,8,10)</button>
        </div>
        <div class="lab-controls" style="justify-content:center">
          <div class="ctrl-group">Alas (a): <b>${a}</b> <button class="num-btn" onclick="stepLab('pythA',-1,2,12)">-</button><button class="num-btn" onclick="stepLab('pythA',1,2,12)">+</button></div>
          <div class="ctrl-group">Tinggi (b): <b>${b}</b> <button class="num-btn" onclick="stepLab('pythB',-1,2,12)">-</button><button class="num-btn" onclick="stepLab('pythB',1,2,12)">+</button></div>
        </div>
        <div class="lab-readout tnum">
          ${a * a} + ${b * b} = ${c2} → c = √${c2} = <b>${cText}</b>
          ${isTriple ? ' <span style="color:#15803d">✨ TRIPEL PYTHAGORAS!</span>' : ''}
        </div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#fefce8;border:2px solid #fde047;display:grid;gap:4px;text-align:center">
        <b>2. Efisiensi Rute Kapal</b>
        <span style="font-size:0.9rem;color:var(--ink-soft)">Memutar sisi siku-siku = <b>${a + b} mil</b> · Potong miring diagonal = <b>${cText} mil</b> (Hemat <b>${(a + b - c).toFixed(1)} mil</b>!)</span>
      </div>

      ${(() => {
        const sortedS = [labState.pythSideA, labState.pythSideB, labState.pythSideC].sort((x, y) => x - y);
        const s1 = sortedS[0], s2 = sortedS[1], sMax = sortedS[2];
        const validTri = s1 + s2 > sMax;
        const lhs = s1 * s1 + s2 * s2;
        const rhs = sMax * sMax;
        let triKind = '', triColor = '#b45309', cmpOp = '=';
        if (!validTri) {
          triKind = `⚠️ Bukan Segitiga (${s1} + ${s2} ≤ ${sMax})`;
          triColor = '#b91c1c';
        } else if (lhs === rhs) {
          cmpOp = '=';
          triKind = '✅ SEGITIGA SIKU-SIKU (a² + b² = c²)';
          triColor = '#15803d';
        } else if (lhs > rhs) {
          cmpOp = '>';
          triKind = '🔺 SEGITIGA LANCIP (a² + b² > c²)';
          triColor = '#0284c7';
        } else {
          cmpOp = '<';
          triKind = '📐 SEGITIGA TUMPUL (a² + b² < c²)';
          triColor = '#9333ea';
        }
        return `
          <div style="padding:10px;border-radius:10px;background:#eef2ff;border:2px solid #c7d2fe;display:grid;gap:8px;text-align:center">
            <b>3. Penguji Jenis Segitiga (Bandingkan a² + b² vs c²)</b>
            <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">
              <button class="gbtn gbtn-sm gbtn-wood" onclick="setPythTriPreset(3,4,5)">Siku (3,4,5)</button>
              <button class="gbtn gbtn-sm gbtn-wood" onclick="setPythTriPreset(4,5,6)">Lancip (4,5,6)</button>
              <button class="gbtn gbtn-sm gbtn-wood" onclick="setPythTriPreset(5,6,9)">Tumpul (5,6,9)</button>
            </div>
            <div class="lab-controls" style="justify-content:center">
              <div class="ctrl-group">Sisi 1: <b>${labState.pythSideA}</b> <button class="num-btn" onclick="stepLab('pythSideA',-1,3,12)">-</button><button class="num-btn" onclick="stepLab('pythSideA',1,3,12)">+</button></div>
              <div class="ctrl-group">Sisi 2: <b>${labState.pythSideB}</b> <button class="num-btn" onclick="stepLab('pythSideB',-1,3,12)">-</button><button class="num-btn" onclick="stepLab('pythSideB',1,3,12)">+</button></div>
              <div class="ctrl-group">Sisi 3: <b>${labState.pythSideC}</b> <button class="num-btn" onclick="stepLab('pythSideC',-1,3,18)">-</button><button class="num-btn" onclick="stepLab('pythSideC',1,3,18)">+</button></div>
            </div>
            <div class="lab-readout tnum" style="color:${triColor}">
              ${validTri ? `${s1}² + ${s2}² (${lhs}) ${cmpOp} ${sMax}² (${rhs}) → ` : ''}<b>${triKind}</b>
            </div>
          </div>`;
      })()}
    </div>`;
}

function renderStatistikaLab() {
  // Bagian 1: Data Tunggal Acak (Belum Berurutan)
  const raw = labState.statRaw;
  const sortedRaw = [...raw].sort((x, y) => x - y);
  const rawSum = raw.reduce((s, v) => s + v, 0);
  const rawMean = (rawSum / raw.length).toFixed(1).replace(/\.0$/, '');
  const rawMedian = sortedRaw[2];
  const rawCnt = {};
  raw.forEach(v => { rawCnt[v] = (rawCnt[v] || 0) + 1; });
  const rawMaxF = Math.max(...Object.values(rawCnt));
  const rawModes = rawMaxF <= 1 ? 'Tidak ada (unik)' : Object.keys(rawCnt).filter(k => rawCnt[k] === rawMaxF).join(', ') + ` (${rawMaxF}×)`;
  const rawRange = sortedRaw[sortedRaw.length - 1] - sortedRaw[0];

  // Bagian 2: Diagram Batang Frekuensi Nilai (Sumbu X = Nilai 6..10, Tinggi = Banyak Siswa)
  const scores = [6, 7, 8, 9, 10];
  const freq = labState.statFreq;
  const expanded = [];
  scores.forEach((sc, i) => { for (let k = 0; k < freq[i]; k++) expanded.push(sc); });
  const totalN = expanded.length;
  const wSum = expanded.reduce((s, v) => s + v, 0);
  const fMean = totalN > 0 ? (wSum / totalN).toFixed(2).replace(/\.?0+$/, '') : '0';
  const midA = Math.floor((totalN - 1) / 2);
  const midB = Math.floor(totalN / 2);
  const fMedianVal = totalN > 0 ? (expanded[midA] + expanded[midB]) / 2 : 0;
  const fMedian = String(fMedianVal).replace(/\.0$/, '');
  const nonZeroBars = freq.filter(f => f > 0);
  const maxFreqBar = Math.max(0, ...freq);
  const allEqualFreq = nonZeroBars.length > 1 && nonZeroBars.every(f => f === nonZeroBars[0]);
  const modeScores = scores.filter((_, i) => freq[i] === maxFreqBar && maxFreqBar > 0);
  const fModus = allEqualFreq ? 'Tidak ada (sama rata)' : (modeScores.length ? `Nilai ${modeScores.join(', ')} (${maxFreqBar}×)` : '-');
  const fRange = totalN > 0 ? (expanded[totalN - 1] - expanded[0]) : 0;
  const maxBarH = Math.max(4, ...freq);
  const colors = ['#0284c7', '#0d9488', '#d97706', '#9333ea', '#e11d48'];

  const expandedChips = expanded.map((v, i) => {
    const isMid = i === midA || i === midB;
    return `<span class="tnum" style="display:inline-block;padding:2px 6px;border-radius:6px;font-weight:800;font-size:0.82rem;${isMid ? 'background:#16a34a;color:#fff' : 'background:#f1f5f9;color:#334155'}">${v}</span>`;
  }).join(' ');

  return `
    <div class="lab-canvas-box">
      <div style="padding:10px;border-radius:10px;background:#f8fafc;border:2px solid #cbd5e1;display:grid;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <b>1. Pengolahan Data Tunggal Acak (Belum Berurutan)</b>
          <button class="gbtn gbtn-sm gbtn-gold" onclick="randomizeStatRaw()">🎲 Acak Data</button>
        </div>
        <div class="stat-5col" style="text-align:center">
          ${raw.map((val, idx) => `
            <div style="background:#fff;border:2px solid #cbd5e1;border-radius:10px;padding:6px 3px;display:grid;gap:4px;min-width:0">
              <small style="font-size:0.66rem;font-weight:700;color:#64748b">Data #${idx + 1}</small>
              <b class="tnum" style="font-size:1.1rem;color:${colors[idx]}">${val}</b>
              <div class="stat-btn-pair">
                <button class="num-btn" onclick="stepStatRaw(${idx},-1)">-</button>
                <button class="num-btn" onclick="stepStatRaw(${idx},1)">+</button>
              </div>
            </div>`).join('')}
        </div>
        <div style="background:#fff;border-radius:8px;padding:8px;border:1px solid #e2e8f0;font-size:0.86rem;display:grid;gap:4px;text-align:center">
          <div>Data Acak: <b class="tnum">[ ${raw.join(', ')} ]</b> · Jumlah = <b>${rawSum}</b></div>
          <div>
            Setelah Diurutkan: <span class="tnum">${sortedRaw.map((v, i) => i === 2
              ? `<b style="background:#16a34a;color:#fff;padding:1px 7px;border-radius:6px">${v}</b>`
              : `<b>${v}</b>`).join(', ')}</span>
            <small style="color:#15803d;font-weight:700"> (Tengah = Median)</small>
          </div>
        </div>
        <div class="stat-pills-grid">
          <div class="stat-pill"><small>MEAN (RATA²)</small><b class="tnum">${rawMean}</b></div>
          <div class="stat-pill"><small>MEDIAN (TENGAH)</small><b class="tnum">${rawMedian}</b></div>
          <div class="stat-pill"><small>MODUS (TERBANYAK)</small><b class="tnum">${rawModes}</b></div>
          <div class="stat-pill"><small>JANGKAUAN</small><b class="tnum">${rawRange}</b></div>
        </div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#fffbeb;border:2px solid #fde68a;display:grid;gap:9px">
        <div style="text-align:center">
          <b>2. Diagram Batang Frekuensi Nilai (Sumbu X = Nilai, Tinggi = Banyak Siswa)</b>
          <div style="font-size:0.78rem;color:var(--ink-soft)">Bukan kategori huruf — setiap batang menyatakan <b>berapa siswa</b> yang memperoleh nilai angka tersebut!</div>
        </div>
        <div class="stat-5col" style="align-items:end;height:132px;padding:8px 5px;background:#fff;border-radius:10px;border:1px solid #e2e8f0">
          ${scores.map((sc, idx) => `
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:3px;min-width:0">
              <span class="tnum" style="font-weight:800;font-size:0.76rem;color:${colors[idx]}">${freq[idx]}×</span>
              <div style="width:68%;height:${Math.round((freq[idx] / maxBarH) * 68) + (freq[idx] > 0 ? 6 : 2)}px;background:${freq[idx] > 0 ? colors[idx] : '#e2e8f0'};border-radius:6px 6px 2px 2px;transition:height 0.15s"></div>
              <small style="font-size:0.68rem;font-weight:800;color:#334155">Nilai ${sc}</small>
            </div>`).join('')}
        </div>
        <div class="stat-5col" style="text-align:center">
          ${scores.map((_, idx) => `
            <div class="stat-btn-pair">
              <button class="num-btn" onclick="stepStatFreq(${idx},-1)">-</button>
              <button class="num-btn" onclick="stepStatFreq(${idx},1)">+</button>
            </div>`).join('')}
        </div>
        <div style="background:#fff;border-radius:8px;padding:8px;border:1px solid #fde68a;font-size:0.82rem;display:grid;gap:5px;text-align:center">
          <div>Data Nilai Terurut (${totalN} siswa · hijau = posisi tengah Median):</div>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px">${expandedChips}</div>
          <div style="color:var(--ink-soft)">Total Skor = <b class="tnum">${wSum}</b> · Mean = <b class="tnum">${wSum} ÷ ${totalN} = ${fMean}</b></div>
        </div>
        <div class="stat-pills-grid">
          <div class="stat-pill"><small>MEAN FREKUENSI</small><b class="tnum">${fMean}</b></div>
          <div class="stat-pill"><small>MEDIAN (DATA KE-${midA === midB ? midA + 1 : `${midA + 1}&${midB + 1}`})</small><b class="tnum">${fMedian}</b></div>
          <div class="stat-pill"><small>MODUS (BATANG TERTINGGI)</small><b class="tnum">${fModus}</b></div>
          <div class="stat-pill"><small>JANGKAUAN NILAI</small><b class="tnum">${fRange}</b></div>
        </div>
      </div>
    </div>`;
}

function renderPeluangLab() {
  const evCfg = {
    genap: { label: 'Mata Genap {2,4,6}', nA: 3, frac: '3/6 = 1/2', match: r => r % 2 === 0 },
    prima: { label: 'Bilangan Prima {2,3,5}', nA: 3, frac: '3/6 = 1/2', match: r => [2, 3, 5].includes(r) },
    lebih4: { label: 'Lebih dari 4 {5,6}', nA: 2, frac: '2/6 = 1/3', match: r => r > 4 },
    faktor6: { label: 'Faktor dari 6 {1,2,3,6}', nA: 4, frac: '4/6 = 2/3', match: r => 6 % r === 0 }
  };
  const cfg = evCfg[labState.pelEvent] || evCfg.genap;
  const total = labState.pelCounts.reduce((s, n) => s + n, 0);
  const hits = labState.pelCounts.reduce((s, n, i) => s + (cfg.match(i + 1) ? n : 0), 0);
  const empRatio = total > 0 ? (hits / total).toFixed(2) : '0.00';
  const maxC = Math.max(1, ...labState.pelCounts);
  const compN = 6 - cfg.nA;
  const compSimpMap = { 2: '1/3', 3: '1/2', 4: '2/3' };
  const compFrac = compSimpMap[compN] || `${compN}/6`;
  const trialN = labState.pelTrialN || 60;

  return `
    <div class="lab-canvas-box">
      <div style="padding:10px;border-radius:10px;background:#faf5ff;border:2px solid #e9d5ff;display:grid;gap:8px;text-align:center">
        <b>1. Kejadian Target pada Dadu Bersisi 6 (n(S) = 6)</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">
          ${Object.entries(evCfg).map(([k, v]) => `
            <button class="gbtn gbtn-sm ${labState.pelEvent === k ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setPelEvent('${k}')">${v.label}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
          <button class="gbtn gbtn-sm gbtn-green" onclick="rollPelDice(1)">🎲 Lempar 1×</button>
          <button class="gbtn gbtn-sm" onclick="rollPelDice(20)">⚡ Lempar 20×</button>
          <button class="gbtn gbtn-sm gbtn-red" onclick="resetPelDice()">🔄 Reset</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;align-items:end;height:110px;padding:8px 6px;background:#fff;border-radius:10px;border:1px solid #e2e8f0">
          ${labState.pelCounts.map((cnt, i) => {
            const isTarget = cfg.match(i + 1);
            return `
              <div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:3px;min-width:0">
                <span class="tnum" style="font-size:0.78rem;font-weight:800">${cnt}</span>
                <div style="width:70%;height:${Math.round((cnt / maxC) * 62) + 4}px;background:${isTarget ? '#9333ea' : '#cbd5e1'};border-radius:5px 5px 2px 2px"></div>
                <small style="font-weight:800;color:${isTarget ? '#7e22ce' : '#64748b'}">⚀${i + 1}</small>
              </div>`;
          }).join('')}
        </div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#f8fafc;border:2px solid #cbd5e1;display:grid;gap:8px;text-align:center">
        <b>2. Peluang Komplemen P(Aᶜ) &amp; Frekuensi Harapan</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;align-items:center">
          <small style="font-weight:700;color:var(--ink-soft)">Jumlah Uji (N):</small>
          ${[30, 60, 120].map(n => `
            <button class="gbtn gbtn-sm ${trialN === n ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setPelTrialN(${n})">N = ${n}</button>`).join('')}
        </div>
        <div class="stat-pills-grid">
          <div class="stat-pill"><small>PELUANG P(A)</small><b class="tnum">${cfg.frac} (${(cfg.nA / 6).toFixed(2)})</b></div>
          <div class="stat-pill"><small>KOMPLEMEN P(Aᶜ)</small><b class="tnum">${compN}/6 = ${compFrac} (${(compN / 6).toFixed(2)})</b></div>
          <div class="stat-pill"><small>UJI EMPIRIK (${hits}/${total})</small><b class="tnum">${empRatio}</b></div>
          <div class="stat-pill"><small>HARAPAN (N=${trialN})</small><b class="tnum">${Math.round((cfg.nA / 6) * trialN)} kali</b></div>
        </div>
      </div>
    </div>`;
}

function renderAritmetikaLab() {
  const realKm = labState.ariMapCm * labState.ariScale;
  const discCut = Math.round(labState.ariSell * labState.ariDisc / 100);
  const finalSell = labState.ariSell - discCut;
  const diff = finalSell - labState.ariBuy;
  const pct = ((Math.abs(diff) / labState.ariBuy) * 100).toFixed(1);
  const status = diff > 0 ? `UNTUNG +${diff} Koin (${pct}%)` : (diff < 0 ? `RUGI ${diff} Koin (${pct}%)` : 'IMPAS (0%)');
  const isSenilai = labState.ariPropMode !== 'berbalik';
  const wDays = (60 / labState.ariWorkers).toFixed(1).replace(/\.0$/, '');

  return `
    <div class="lab-canvas-box">
      <div style="padding:10px;border-radius:10px;background:#fff1f2;border:2px solid #fecdd3;display:grid;gap:8px;text-align:center">
        <b>1. Skala Peta Pelayaran: 1 : ${labState.ariScale}00.000</b>
        <div class="lab-controls" style="justify-content:center">
          <div class="ctrl-group">Jarak Peta (cm): <b>${labState.ariMapCm} cm</b> <button class="num-btn" onclick="stepLab('ariMapCm',-1,1,20)">-</button><button class="num-btn" onclick="stepLab('ariMapCm',1,1,20)">+</button></div>
          <div class="ctrl-group">Faktor Skala: <b>${labState.ariScale}×10⁵</b> <button class="num-btn" onclick="stepLab('ariScale',-1,1,15)">-</button><button class="num-btn" onclick="stepLab('ariScale',1,1,15)">+</button></div>
        </div>
        <div style="background:#fff;border-radius:10px;padding:8px;border:1px solid #fda4af">
          <div style="height:10px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:6px">
            <div style="height:100%;width:${Math.min(100, labState.ariMapCm * 5)}%;background:#e11d48"></div>
          </div>
          <div class="lab-readout tnum">${labState.ariMapCm} cm × ${labState.ariScale}00.000 = <b>${realKm} km</b> jarak laut sebenarnya</div>
        </div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#f0fdf4;border:2px solid #bbf7d0;display:grid;gap:8px;text-align:center">
        <b>2. Neraca Dagang: Untung, Rugi &amp; Diskon</b>
        <div class="lab-controls" style="justify-content:center">
          <div class="ctrl-group">Modal Beli: <b>${labState.ariBuy}</b> <button class="num-btn" onclick="stepLab('ariBuy',-10,20,200)">-</button><button class="num-btn" onclick="stepLab('ariBuy',10,20,200)">+</button></div>
          <div class="ctrl-group">Harga Label: <b>${labState.ariSell}</b> <button class="num-btn" onclick="stepLab('ariSell',-10,20,250)">-</button><button class="num-btn" onclick="stepLab('ariSell',10,20,250)">+</button></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;align-items:center">
          <small style="font-weight:700;color:var(--ink-soft)">Diskon Pembeli:</small>
          ${[0, 10, 20, 25].map(d => `
            <button class="gbtn gbtn-sm ${labState.ariDisc === d ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setAriDisc(${d})">${d}%</button>`).join('')}
        </div>
        <div class="lab-readout tnum" style="color:${diff > 0 ? '#15803d' : (diff < 0 ? '#b91c1c' : '#475569')}">
          ${labState.ariDisc > 0 ? `Harga Jual Akhir = <b>${finalSell}</b> (−${discCut} diskon) · ` : ''}
          ${diff >= 0 ? '📈' : '📉'} ${status} terhadap Modal ${labState.ariBuy}
        </div>
      </div>

      <div style="padding:10px;border-radius:10px;background:#fffbeb;border:2px solid #fde68a;display:grid;gap:8px;text-align:center">
        <b>3. Simulasi Perbandingan Senilai &amp; Berbalik Nilai</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">
          <button class="gbtn gbtn-sm ${isSenilai ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setAriPropMode('senilai')">📈 Perbandingan Senilai</button>
          <button class="gbtn gbtn-sm ${!isSenilai ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setAriPropMode('berbalik')">⏱️ Berbalik Nilai</button>
        </div>
        ${isSenilai ? `
          <div class="lab-controls" style="justify-content:center">
            <div class="ctrl-group">Jumlah Kotak Kristal: <b>${labState.ariQty}</b>
              <button class="num-btn" onclick="stepLab('ariQty',-1,1,12)">-</button>
              <button class="num-btn" onclick="stepLab('ariQty',1,1,12)">+</button>
            </div>
          </div>
          <div class="lab-readout tnum">
            1 kotak = 7 Koin → <b>${labState.ariQty} kotak = ${labState.ariQty * 7} Koin</b> (Searah: kotak ↑ maka harga ↑)
          </div>
        ` : `
          <div class="lab-controls" style="justify-content:center">
            <div class="ctrl-group">Banyak Pekerja: <b>${labState.ariWorkers} orang</b>
              <button class="num-btn" onclick="stepAriWorkers(-1)">-</button>
              <button class="num-btn" onclick="stepAriWorkers(1)">+</button>
            </div>
          </div>
          <div class="lab-readout tnum">
            Proyek Dermaga (60 orang-hari): <b>${labState.ariWorkers} pekerja → selesai ${wDays} hari</b> (Pekerja ↑ maka hari ↓)
          </div>
        `}
      </div>
    </div>`;
}

function setPlsvPreset(a, b, c, d) {
  labState.plsvA = a; labState.plsvB = b; labState.plsvC = c; labState.plsvD = d;
  labState.interactions['persamaan-linear'] = (labState.interactions['persamaan-linear'] || 0) + 1;
  audio.play('click'); renderLab();
}
function togglePtlsvSign() {
  labState.ptlsvSign = -labState.ptlsvSign;
  labState.interactions['persamaan-linear'] = (labState.interactions['persamaan-linear'] || 0) + 1;
  audio.play('click'); renderLab();
}
function setPythPreset(a, b) {
  labState.pythA = a; labState.pythB = b;
  labState.interactions.pythagoras = (labState.interactions.pythagoras || 0) + 1;
  audio.play('click'); renderLab();
}
function stepStatRaw(idx, delta) {
  labState.statRaw[idx] = Math.max(1, Math.min(20, labState.statRaw[idx] + delta));
  labState.interactions.statistika = (labState.interactions.statistika || 0) + 1;
  audio.play('click'); renderLab();
}
function randomizeStatRaw() {
  labState.statRaw = Array.from({ length: 5 }, () => 4 + Math.floor(Math.random() * 12));
  labState.interactions.statistika = (labState.interactions.statistika || 0) + 1;
  audio.play('click'); renderLab();
}
function stepStatFreq(idx, delta) {
  const next = Math.max(0, Math.min(8, labState.statFreq[idx] + delta));
  const totalNext = labState.statFreq.reduce((s, v, i) => s + (i === idx ? next : v), 0);
  if (totalNext < 1) return;
  labState.statFreq[idx] = next;
  labState.interactions.statistika = (labState.interactions.statistika || 0) + 1;
  audio.play('click'); renderLab();
}
function setPelEvent(ev) {
  labState.pelEvent = ev;
  labState.interactions.peluang = (labState.interactions.peluang || 0) + 1;
  audio.play('click'); renderLab();
}
function rollPelDice(n) {
  for (let i = 0; i < n; i++) labState.pelCounts[Math.floor(Math.random() * 6)]++;
  labState.interactions.peluang = (labState.interactions.peluang || 0) + 1;
  audio.play('click'); renderLab();
}
function resetPelDice() {
  labState.pelCounts = [0, 0, 0, 0, 0, 0];
  labState.interactions.peluang = (labState.interactions.peluang || 0) + 1;
  audio.play('click'); renderLab();
}
function setPythTriPreset(a, b, c) {
  labState.pythSideA = a; labState.pythSideB = b; labState.pythSideC = c;
  labState.interactions.pythagoras = (labState.interactions.pythagoras || 0) + 1;
  audio.play('click'); renderLab();
}
function setPelTrialN(n) {
  labState.pelTrialN = n;
  labState.interactions.peluang = (labState.interactions.peluang || 0) + 1;
  audio.play('click'); renderLab();
}
function setAriDisc(d) {
  labState.ariDisc = d;
  labState.interactions.aritmetika = (labState.interactions.aritmetika || 0) + 1;
  audio.play('click'); renderLab();
}
function setAriPropMode(mode) {
  labState.ariPropMode = mode;
  labState.interactions.aritmetika = (labState.interactions.aritmetika || 0) + 1;
  audio.play('click'); renderLab();
}
function stepAriWorkers(delta) {
  const choices = [2, 3, 4, 5, 6, 10, 12];
  const cur = Math.max(0, choices.indexOf(labState.ariWorkers));
  const next = Math.max(0, Math.min(choices.length - 1, cur + delta));
  labState.ariWorkers = choices[next];
  labState.interactions.aritmetika = (labState.interactions.aritmetika || 0) + 1;
  audio.play('click'); renderLab();
}

// ── PAGE: Play (Mission, Practice, Blitz) ─────────────────────────
function buildQuestionBatch(islandId, count = 5, stage = 1) {
  const lvl = Math.max(1, Math.min(5, Number(stage) || 1));
  const curated = shuffle(curatedQuestions[islandId] || []);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (lvl >= 3 && i === 0 && curated[0]) out.push(curated[0]);
    else out.push(window.generateQuestion(islandId, lvl));
  }
  return shuffle(out);
}

function startExpedition(islandId, mode, stage = 1) {
  audio.play('click');
  const extraTime = state.hasItem('lantern-reef') ? 15 : 0;
  playState = {
    active: true, islandId, mode, stage,
    questions: mode === 'mission' ? buildQuestionBatch(islandId, 5, stage) : [window.generateQuestion(islandId, mode === 'blitz' ? 3 : 2)],
    idx: 0, score: 0, answeredCount: 0, streak: 0, coinsEarned: 0,
    guardianHP: 5, playerHP: 5, answered: false, selected: -1,
    eliminated: [], spyglassUsed: false, showFormula: false,
    timeLeft: mode === 'blitz' ? 60 + extraTime : 0, reviewLog: []
  };
  navigate('play', { islandId });

  if (mode === 'blitz') {
    blitzTimer = setInterval(() => {
      playState.timeLeft--;
      const el = $('#blitz-clock');
      if (el) el.textContent = `${playState.timeLeft}d`;
      if (playState.timeLeft <= 0) { clearTimers(); finishPlay(); }
    }, 1000);
  }
}

function renderPlay() {
  const ps = playState;
  const isl = islands.find(x => x.id === ps.islandId) || islands[0];
  const q = ps.questions[ps.idx];
  if (!q) return finishPlay();

  const canSpyglass = state.hasItem('spyglass') && !ps.spyglassUsed && !ps.answered;
  const canFormula = state.hasItem('journal-gold');
  const gPct = Math.max(0, (ps.guardianHP / 5) * 100);
  const pPct = Math.max(0, (ps.playerHP / 5) * 100);
  const lvlTag = { 1: 'Dasar', 2: 'Mudah', 3: 'Menengah', 4: 'Sulit', 5: 'Bos Penjaga' }[ps.stage] || 'Menengah';
  const modeTitle = ps.mode === 'mission' ? `Misi Stage ${ps.stage} (${lvlTag})` : (ps.mode === 'blitz' ? 'Mode Blitz' : 'Latihan Santai');

  const optsHtml = q.options.map((opt, i) => {
    let cls = 'opt-btn';
    const elim = ps.eliminated.includes(i);
    if (elim) cls += ' eliminated';
    if (ps.answered) {
      if (i === q.correct) cls += ' correct';
      else if (i === ps.selected && i !== q.correct) cls += ' wrong';
    }
    return `
      <button class="${cls}" onclick="${!ps.answered && !elim ? `answerQuestion(${i})` : ''}" ${ps.answered || elim ? 'disabled' : ''}>
        <span class="opt-key">${LABELS[i]}</span>
        <span>${formatMathHTML(opt)}</span>
      </button>`;
  }).join('');

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="encounter-wrap">
        <div class="sea-card vs-deck">
          <div class="duel-side">
            ${explorerImg('portrait-medallion')}
            <div style="flex:1;min-width:0">
              <b>${esc(state.name)}</b>
              <div class="hp-bar"><div class="hp-fill player" style="width:${ps.mode === 'practice' ? 100 : pPct}%"></div><div class="hp-txt">${ps.mode === 'practice' ? 'Mode Santai' : `Perisai ${ps.playerHP}/5`}</div></div>
            </div>
          </div>

          <div style="text-align:center;display:grid;justify-items:center;gap:4px">
            ${ps.mode === 'blitz'
              ? `<div class="timer-box tnum" id="blitz-clock">${ps.timeLeft}d</div>`
              : `<b style="font-family:var(--f-display);font-size:1.5rem;color:#ffd754">VS</b>`}
            <small style="color:#d2edf5">${modeTitle} · ${isl.title}</small>
            ${ps.streak >= 2 ? `<small style="color:#fde047;font-weight:700">🔥 Kombo ${ps.streak}x</small>` : ''}
          </div>

          <div class="duel-side right">
            ${guardianImg(isl.id, 'portrait-medallion')}
            <div style="flex:1;min-width:0">
              <b>${isl.guardianName}</b>
              <div class="hp-bar"><div class="hp-fill" style="width:${ps.mode === 'mission' ? gPct : 100}%"></div><div class="hp-txt">${ps.mode === 'mission' ? `HP ${ps.guardianHP}/5` : `Skor ${ps.score}`}</div></div>
            </div>
          </div>
        </div>

        <div class="panel" style="display:grid;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <b style="color:#543211">${ps.mode === 'mission' ? `Soal ${ps.idx + 1} dari 5` : `Soal #${ps.answeredCount + 1}`} <span style="font-size:0.84rem;color:#9a5b13;font-weight:700">· 🪙 +${ps.coinsEarned}${ps.mode === 'practice' ? '/16' : ''}</span></b>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="gbtn gbtn-sm gbtn-wood" onclick="openCalcModal()">🧮 Kalkulator</button>
              <button class="gbtn gbtn-sm gbtn-wood" onclick="openScratchpadModal('${esc(isl.title)}')">✏️ Kertas Hitung</button>
              ${canSpyglass ? `<button class="gbtn gbtn-sm gbtn-gold" onclick="useSpyglass()">🔭 Hapus 2 Salah</button>` : ''}
              ${canFormula ? `<button class="gbtn gbtn-sm" onclick="toggleFormulaHint()">📒 ${ps.showFormula ? 'Tutup Rumus' : 'Intip Rumus'}</button>` : ''}
              ${ps.mode === 'practice' ? `<button class="gbtn gbtn-sm gbtn-green" onclick="finishPlay()">Selesai & Rapor</button>` : ''}
            </div>
          </div>

          ${ps.showFormula ? `<div style="padding:10px 12px;border-radius:10px;background:#fef3c7;border:2px solid #f59e0b;font-size:0.9rem"><b>📒 Catatan Rumus:</b> ${formatMathHTML(isl.formulaTip)}</div>` : ''}

          <div class="q-box">${formatMathHTML(q.text)}</div>
          <div class="opts-grid">${optsHtml}</div>

          ${ps.answered ? `
            <div class="explain-box ${ps.selected !== q.correct ? 'wrong' : ''}">
              <b style="color:${ps.selected === q.correct ? '#15803d' : '#b91c1c'}">${ps.selected === q.correct ? '✅ Benar!' : '❌ Kurang Tepat!'}</b>
              <p style="margin-top:3px">${formatMathHTML(q.explanation)}</p>
            </div>
            <div style="display:flex;justify-content:flex-end">
              <button class="gbtn gbtn-gold" onclick="advancePlay()">
                ${ps.mode === 'mission' && ps.idx >= 4 ? '📓 Lihat Hasil & Pembahasan' : 'Soal Berikutnya →'}
              </button>
            </div>` : ''}
        </div>
      </div>
    </div>`;
}

function useSpyglass() {
  if (playState.spyglassUsed || playState.answered) return;
  const q = playState.questions[playState.idx];
  const wrongs = q.options.map((_, i) => i).filter(i => i !== q.correct);
  playState.eliminated = shuffle(wrongs).slice(0, 2);
  playState.spyglassUsed = true;
  audio.play('coin');
  renderPlay();
}
function toggleFormulaHint() { playState.showFormula = !playState.showFormula; audio.play('click'); renderPlay(); }

function answerQuestion(idx) {
  if (playState.answered) return;
  playState.answered = true;
  playState.selected = idx;
  playState.answeredCount++;

  const q = playState.questions[playState.idx];
  const ok = idx === q.correct;
  state.totalAnswered++;
  state.recordTopicAnswer(q.topic || playState.islandId, ok);
  playState.reviewLog.push({ text: q.text, chosen: q.options[idx], correct: q.options[q.correct], ok, explanation: q.explanation });

  if (ok) {
    state.totalCorrect++;
    playState.score++;
    playState.streak++;
    state.currentStreak++;
    if (state.currentStreak > state.bestStreak) state.bestStreak = state.currentStreak;
    playState.guardianHP = Math.max(0, playState.guardianHP - 1);
    const stageCoin = playState.stage >= 5 ? 8 : (playState.stage >= 3 ? 6 : 5);
    if (playState.mode === 'practice') {
      playState.coinsEarned = Math.min(16, playState.coinsEarned + 2);
    } else if (playState.mode === 'blitz') {
      playState.coinsEarned += 4 + (playState.streak >= 3 ? 2 : 0);
    } else {
      playState.coinsEarned += stageCoin + (playState.streak >= 3 ? 2 : 0);
    }
    audio.play('correct');
    createConfetti(16);
    if (state.totalCorrect === 1) state.unlockBadge('first-step');
    if (playState.streak >= 5 || state.currentStreak >= 5) state.unlockBadge('streak-5');
  } else {
    playState.streak = 0;
    state.currentStreak = 0;
    if (playState.mode !== 'practice') playState.playerHP = Math.max(0, playState.playerHP - 1);
    audio.play('wrong');
  }
  state.save('Misi / Tantangan');
  renderPlay();
}

function advancePlay() {
  audio.play('click');
  if (playState.mode === 'mission') {
    playState.idx++;
    if (playState.idx >= playState.questions.length) return finishPlay();
  } else {
    playState.questions.push(window.generateQuestion(playState.islandId));
    playState.idx++;
  }
  playState.answered = false;
  playState.selected = -1;
  playState.eliminated = [];
  renderPlay();
}

function finishPlay() {
  clearTimers();
  const ps = playState;
  const total = Math.max(1, ps.reviewLog.length);
  const score = ps.score;
  let passed = true, stars = 0, clearBonus = 0, perfectBonus = 0;

  if (ps.mode === 'mission') {
    passed = score >= 3;
    stars = score === 5 ? 3 : (score === 4 ? 2 : (score === 3 ? 1 : 0));
    if (passed) {
      const prevStars = state.getStageStars(ps.islandId, ps.stage);
      clearBonus = prevStars === 0 ? 10 : (prevStars < 3 ? 6 : 4);
      if (score === 5 && prevStars < 3) perfectBonus = 8;
      state.setStageStars(ps.islandId, ps.stage, stars);
      if (score === 5) state.unlockBadge('perfect-mission');
      if (islands.filter(i => state.getCompletedStages(i.id) > 0).length >= 4) state.unlockBadge('all-islands');
    }
  } else if (ps.mode === 'blitz') {
    state.recordModePlay('blitz');
    if (score > state.blitzBest) state.blitzBest = score;
    if (score >= 8) state.unlockBadge('blitz-master');
  }

  const finalCoins = ps.coinsEarned + clearBonus + perfectBonus + (ps.mode === 'mission' && passed && state.hasItem('compass-brass') ? 10 : 0);
  state.addCoins(finalCoins);
  const review = [...ps.reviewLog];
  playState.active = false;

  navigate('results', { islandId: ps.islandId, mode: ps.mode, stage: ps.stage, score, total, passed, stars, coinsEarned: finalCoins, review });
}

// ── PAGE: Results & Review ────────────────────────────────────────
function renderResults() {
  const p = pageParams;
  const isl = islands.find(x => x.id === p.islandId) || islands[0];
  if (p.passed) { audio.play('victory'); createConfetti(40); }

  const starsHtml = p.mode === 'mission'
    ? `<div style="font-size:2.4rem;letter-spacing:6px">${[1, 2, 3].map(i => `<span style="color:${i <= p.stars ? '#f59e0b' : '#cbd5e1'}">★</span>`).join('')}</div>` : '';

  const reviewHtml = (p.review || []).map((r, i) => `
    <div class="review-item ${r.ok ? 'ok' : 'bad'}">
      <div style="font-weight:700">${i + 1}. ${formatMathHTML(r.text)}</div>
      <div style="font-size:0.88rem;margin-top:4px">Jawabanmu: <b style="color:${r.ok ? '#15803d' : '#b91c1c'}">${formatMathHTML(r.chosen)}</b> ${!r.ok ? `· Seharusnya: <b style="color:#15803d">${formatMathHTML(r.correct)}</b>` : ''}</div>
      <div style="font-size:0.86rem;color:var(--ink-soft);margin-top:3px">💡 ${formatMathHTML(r.explanation)}</div>
    </div>`).join('');

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="panel" style="max-width:740px;margin:0 auto;text-align:center;display:grid;gap:12px">
        <h1 style="font-family:var(--f-display);font-size:2rem;color:#543211">
          ${p.mode === 'mission' ? (p.passed ? `Stempel ${isl.islandName} Diraih!` : 'Misi Belum Berhasil') : 'Ringkasan Sesi Selesai!'}
        </h1>
        ${starsHtml}
        <div style="font-size:1.12rem;font-weight:700">Benar: ${p.score}/${p.total} soal · Koin Diperoleh: 🪙 +${p.coinsEarned}</div>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button class="gbtn gbtn-gold" onclick="navigate('hub',{islandId:'${p.islandId}'})">🗺️ Kembali ke Peta</button>
          <button class="gbtn" onclick="openIslandLab('${p.islandId}')">🔬 Cek Lab Peraga</button>
        </div>
        <div style="border-top:2px solid #dec394;padding-top:12px">
          <h3 style="font-family:var(--f-display);color:#543211;text-align:left;margin-bottom:8px">📝 Pembahasan Jawaban</h3>
          <div class="review-list">${reviewHtml || '<p>Belum ada soal yang dijawab.</p>'}</div>
        </div>
      </div>
    </div>`;
}

// ── PAGE: Shop (Border Profil, Perlengkapan, Kostum & Pet) ────────
function renderShopCard(item) {
  const owned = state.hasItem(item.id);
  const roleLocked = Boolean(item.forRole && item.forRole !== state.role);
  const canBuy = !roleLocked && !owned && state.coins >= item.price;
  const isCosmetic = !!item.slot;
  const equipped = !roleLocked && isCosmetic && state.isEquipped(item.slot, item.id);
  let actionHtml = '';
  if (roleLocked) {
    actionHtml = `<button class="gbtn gbtn-sm gbtn-full gbtn-wood" disabled>🔒 ${item.forRole === 'teacher' ? 'Eksklusif Guru' : 'Eksklusif Siswa'}</button>`;
  } else if (!owned) {
    const buyLbl = item.price === 0 ? '🎁 Klaim Gratis' : (canBuy ? 'Beli Item' : `Kurang ${item.price - state.coins} 🪙`);
    actionHtml = `
      <button class="gbtn gbtn-sm gbtn-full ${canBuy ? 'gbtn-gold' : 'gbtn-wood'}"
        onclick="${canBuy ? `buyGear('${item.id}',${item.price})` : ''}" ${canBuy ? '' : 'disabled'}>
        ${buyLbl}
      </button>`;
  } else if (isCosmetic) {
    actionHtml = `
      <button class="gbtn gbtn-sm gbtn-full ${equipped ? 'gbtn-green' : 'gbtn-gold'}"
        onclick="toggleEquipGear('${item.slot}','${item.id}')">
        ${equipped ? '✅ Dipakai (Lepas)' : '👕 Pakai Sekarang'}
      </button>`;
  } else {
    actionHtml = `<span style="padding:7px;border-radius:8px;background:#dcfce7;color:#15803d;font-weight:700">✅ Aktif di Ekspedisi</span>`;
  }

  const previewHtml = item.slot === 'border'
    ? `<div style="display:flex;justify-content:center;padding:10px 0">
         ${renderAvatarWithBorder({
           photoUrl: state.photoUrl,
           name: item.name,
           role: item.forRole || state.role,
           borderId: item.id,
           size: 68
         })}
       </div>`
    : `<div style="font-size:2.4rem">${item.icon}</div>`;

  const roleChip = item.forRole
    ? `<span class="shop-role-chip ${item.forRole === 'teacher' ? 'guru' : 'siswa'}">${item.forRole === 'teacher' ? '👑 Khusus Guru' : '🎒 Khusus Siswa'}</span>`
    : `<span style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:#0f766e">${item.rarity}${isCosmetic ? ` · ${item.slot.toUpperCase()}` : ''}</span>`;

  return `
    <div class="panel tight shop-card" style="${roleLocked ? 'opacity:0.72' : ''}">
      ${roleChip}
      ${previewHtml}
      <b style="font-size:1.06rem;color:#543211">${item.name}</b>
      <p style="font-size:0.85rem;color:var(--ink-soft);flex:1">${item.description}</p>
      <b style="color:#b45309">${item.price === 0 ? '🎁 Gratis (Klaim Akun Guru)' : `🪙 ${item.price} Koin`}</b>
      ${actionHtml}
    </div>`;
}

function renderShop() {
  const isDev = state.role === 'developer';
  const isTeacher = state.role === 'teacher';
  const myBorders = shopItems.filter(x => x.slot === 'border' && x.forRole === (isTeacher ? 'teacher' : 'student'));
  const otherBorders = shopItems.filter(x => x.slot === 'border' && x.forRole !== (isTeacher ? 'teacher' : 'student'));
  const gearItems = shopItems.filter(x => x.slot !== 'border');

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <h1 class="gh white" style="font-size:clamp(1.7rem,4vw,2.3rem);margin-bottom:8px">🎒 Toko Kerajaan — Border Profil, Kostum &amp; Pet</h1>
      ${isDev ? `<div class="panel tight" style="margin-bottom:10px;background:#eef2ff;border-color:#818cf8;color:#312e81;font-weight:700;font-size:0.86rem">🛠️ Mode Developer aktif: Akun Developer tidak memakai border toko agar identitas Developer tetap bersih.</div>` : ''}

      <div class="shop-section-bar">
        <h2 class="gh white" style="font-size:clamp(1.15rem,2.6vw,1.45rem);margin:0">
          ${isTeacher ? '👑 Koleksi Border Profil Khusus Guru' : '🎨 Koleksi Border Profil Siswa'}
        </h2>
        <span class="badge-pill">✨ Tampil di Profil &amp; Chat Global</span>
      </div>
      <div class="shop-grid">${myBorders.map(renderShopCard).join('')}</div>

      <div class="shop-section-bar">
        <h2 class="gh white" style="font-size:clamp(1.15rem,2.6vw,1.45rem);margin:0">🧭 Perlengkapan Misi, Kostum &amp; Pet</h2>
      </div>
      <div class="shop-grid">${gearItems.map(renderShopCard).join('')}</div>

      <div class="shop-section-bar">
        <h2 class="gh white" style="font-size:clamp(1.08rem,2.4vw,1.35rem);margin:0">
          ${isTeacher ? '🔒 Koleksi Border Khusus Siswa' : '🔒 Koleksi Border Khusus Guru'}
        </h2>
      </div>
      <div class="shop-grid">${otherBorders.map(renderShopCard).join('')}</div>
    </div>`;
}

function buyGear(id, price) {
  const item = shopItems.find(x => x.id === id);
  if (!item || (item.forRole && item.forRole !== state.role)) return;
  if (state.coins < price || state.hasItem(id)) return;
  state.coins -= price;
  state.buyItem(id);
  audio.play('coin');
  createConfetti(18);
  renderShop();
}

function toggleEquipGear(slot, id) {
  state.toggleEquip(slot, id);
  audio.play('click');
  renderShop();
}

// ── PAGE: Leaderboard & Podium Juara Kelas ────────────────────────
let leaderboardCache = [];
let leaderboardScope = 'class';

function setLeaderboardScope(sc) {
  leaderboardScope = sc === 'all' ? 'all' : 'class';
  audio.play('click');
  renderLeaderboard();
}

async function renderLeaderboard() {
  const filterCc = (leaderboardScope === 'class' && state.classCode) ? state.classCode : '';
  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="panel" style="text-align:center;padding:20px">
        <h2 class="gh wood" style="font-size:1.75rem">🏆 Memuat Papan Peringkat…</h2>
      </div>
    </div>`;

  try {
    const data = await mqApi.getLeaderboard(filterCc);
    if (data && data.ok) leaderboardCache = data.leaderboard || [];
  } catch {
    const offline = Object.values(JSON.parse(localStorage.getItem('mq_offline_users') || '{}'))
      .filter(u => u.progress && u.progress.role !== 'teacher' && (!filterCc || String(u.progress.classCode || '').toUpperCase() === filterCc.toUpperCase()))
      .map(u => {
        const p = u.progress;
        const stars = Object.values(p.islandStars || {}).reduce((s, o) => s + Object.values(o).reduce((a, b) => a + b, 0), 0);
        const cor = p.totalCorrect || 0;
        const ans = p.totalAnswered || 0;
        const streak = p.bestStreak || 0;
        return {
          usernameKey: (p.name || '').toLowerCase(),
          name: p.name || 'Siswa',
          stars,
          totalCorrect: cor,
          accuracy: ans > 0 ? Math.round((cor / ans) * 100) : 0,
          bestStreak: streak,
          coins: p.coins || 0,
          equipped: p.equipped || {},
          score: stars * 100 + cor * 15 + streak * 10
        };
      });
    offline.sort((a, b) => b.score - a.score);
    leaderboardCache = offline;
  }

  if (currentPage !== 'leaderboard') return;
  const rows = leaderboardCache;
  const top3 = rows.slice(0, 3);
  const podiumOrder = [top3[1], top3[0], top3[2]]; // Silver, Gold Center, Bronze
  const rankMeta = [
    { pos: '#2', cls: 'silver', medal: '🥈' },
    { pos: '#1', cls: 'gold', medal: '🥇' },
    { pos: '#3', cls: 'bronze', medal: '🥉' }
  ];
  const petIconOf = eq => {
    if (!eq || !eq.pet) return '';
    return (shopItems.find(x => x.id === eq.pet) || {}).icon || '';
  };

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div style="display:grid;gap:14px">
        <div class="panel" style="text-align:center;display:grid;gap:14px">
          <h1 class="gh wood" style="font-size:clamp(1.65rem,3.8vw,2.2rem);margin-bottom:2px">🏆 Papan Peringkat &amp; Podium Juara</h1>
          <p style="font-size:0.88rem;color:var(--ink-soft)">
            Rumus Skor Peringkat: <b>(Total Bintang Pulau × 100) + (Jawaban Benar × 15) + (Streak Terbaik × 10)</b> · <span style="color:#9a5b13">🪙 Koin dipakai belanja di Toko (tidak dihitung ke skor peringkat)</span>.
          </p>
          ${state.classCode ? `
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
              <button class="gbtn gbtn-sm ${leaderboardScope === 'class' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setLeaderboardScope('class')">🏫 Teman Sekelas</button>
              <button class="gbtn gbtn-sm ${leaderboardScope === 'all' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="setLeaderboardScope('all')">🌍 Semua Siswa</button>
            </div>` : ''}

          ${top3.length ? `
            <div class="podium-row">
              ${podiumOrder.map((r, i) => {
                if (!r) return '<div></div>';
                const rm = rankMeta[i];
                const pet = petIconOf(r.equipped);
                const myKey = state.accountKey || state.name.toLowerCase();
                const isMe = state.role !== 'teacher' && r.usernameKey === myKey;
                return `
                  <div class="podium-col ${rm.cls}">
                    <div style="position:relative;display:inline-block">
                      ${renderAvatarWithBorder({
                        photoUrl: r.photoUrl,
                        name: r.name,
                        role: 'student',
                        borderId: r.equipped?.border,
                        size: i === 1 ? 82 : 66,
                        extraHtml: pet ? `<span style="position:absolute;right:-6px;bottom:-4px;font-size:1.35rem;z-index:5;filter:drop-shadow(0 2px 3px rgba(0,0,0,0.4))">${pet}</span>` : ''
                      })}
                    </div>
                    <b style="color:#543211;font-size:1rem">${rm.medal} ${esc(r.name)}${isMe ? ' (Anda)' : ''}</b>
                    <div class="podium-step ${rm.cls} tnum">
                      <span>${rm.pos}</span>
                      <small>${r.score} pts · ⭐${r.stars}</small>
                    </div>
                  </div>`;
              }).join('')}
            </div>` : '<p style="color:var(--ink-soft)">Belum ada siswa tercatat. Mulai selesaikan misi untuk menempati Podium #1!</p>'}
        </div>

        <div class="panel teacher-table-wrap">
          <h3 style="font-family:var(--f-display);color:#543211;margin-bottom:8px">📋 Daftar Peringkat Lengkap (${rows.length} Siswa)</h3>
          <table class="teacher-table">
            <thead>
              <tr><th>Peringkat</th><th>Nama Penjelajah</th><th>Pet / Aksesori</th><th>Bintang</th><th>Benar (Akurasi)</th><th>Koin</th><th>Skor</th></tr>
            </thead>
            <tbody>
              ${rows.map((r, idx) => {
                const myKey = state.accountKey || state.name.toLowerCase();
                const isMe = state.role !== 'teacher' && r.usernameKey === myKey;
                const pet = petIconOf(r.equipped);
                const hat = r.equipped?.hat ? '🤠' : '';
                return `
                  <tr style="${isMe ? 'background:#fef3c7;font-weight:700' : ''}">
                    <td class="tnum"><b>#${idx + 1}</b></td>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px">
                        ${renderAvatarWithBorder({ photoUrl: r.photoUrl, name: r.name, role: 'student', borderId: r.equipped?.border, size: 38 })}
                        <span>${esc(r.name)}</span>
                        ${isMe ? '<span class="badge-pill" style="font-size:0.72rem;padding:1px 6px">Anda</span>' : ''}
                      </div>
                    </td>
                    <td>${hat} ${pet || '—'}</td>
                    <td class="tnum">⭐ ${r.stars}</td>
                    <td class="tnum">${r.totalCorrect} (${r.accuracy}%)</td>
                    <td class="tnum">🪙 ${r.coins}</td>
                    <td class="tnum"><b style="color:#0f5f7d">${r.score}</b></td>
                  </tr>`;
              }).join('') || '<tr><td colspan="7" style="text-align:center">Belum ada data peringkat siswa.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
}

// ── PAGE: Global Chat & Perkenalan Lintas Kelas ───────────────────
let globalChatMessages = [];
let globalChatLoading = false;
let globalChatPollIv = null;
let globalChatInputVal = '';

function openGlobalChat() {
  audio.play('click');
  navigate('globalchat');
  refreshGlobalChat(true);
  if (globalChatPollIv) clearInterval(globalChatPollIv);
  globalChatPollIv = setInterval(() => {
    if (currentPage === 'globalchat' && document.activeElement?.id !== 'globalChatInput') {
      refreshGlobalChat(false);
    }
  }, 3000);
}

async function refreshGlobalChat(showLoading = false) {
  if (showLoading) {
    globalChatLoading = true;
    renderGlobalChatPage();
  }
  try {
    const d = await mqApi.globalChatList();
    if (d && d.ok) {
      const prevLen = globalChatMessages.length;
      const prevLast = prevLen ? globalChatMessages[prevLen - 1]?.id : '';
      globalChatMessages = d.messages || [];
      globalChatLoading = false;
      const nextLast = globalChatMessages.length ? globalChatMessages[globalChatMessages.length - 1]?.id : '';
      if (currentPage === 'globalchat' && (showLoading || prevLen !== globalChatMessages.length || prevLast !== nextLast)) {
        renderGlobalChatPage();
      }
    }
  } catch {
    globalChatLoading = false;
    if (currentPage === 'globalchat' && showLoading) renderGlobalChatPage();
  }
}

let globalChatWarnMsg = '';

let globalChatSendAs = 'auto';

function isChatSendingAsDeveloper() {
  if (state.role === 'developer') return true;
  return Boolean(adminSession.verified && globalChatSendAs !== 'account');
}

async function sendGlobalChatMessage() {
  const inp = $('#globalChatInput');
  const rawText = (inp?.value || globalChatInputVal || '').trim();
  if (!rawText) return;
  globalChatInputVal = '';
  if (inp) inp.value = '';
  const filtered = typeof window.filterProfanityChat === 'function'
    ? window.filterProfanityChat(rawText)
    : { text: rawText, flagged: false };
  globalChatWarnMsg = filtered.flagged
    ? '⚠️ Pesanmu mengandung kata kurang pantas dan telah disensor otomatis! Gunakan bahasa yang sopan.'
    : '';
  const asDev = isChatSendingAsDeveloper();
  audio.play('click');
  try {
    const d = await mqApi.globalChatSend({
      name: asDev ? (state.role === 'developer' ? 'DevAdmin' : state.name) : state.name,
      accountKey: asDev ? '__developer__' : (state.accountKey || ''),
      role: asDev ? 'developer' : state.role,
      adminCode: adminSession.verified ? adminSession.code : '',
      avatar: state.avatar,
      photoUrl: asDev ? '' : (state.photoUrl || ''),
      border: asDev ? '' : state.getBorderId(),
      text: rawText,
      flagged: filtered.flagged
    });
    if (d && d.ok) {
      globalChatMessages = d.messages || [];
      if (d.flagged) globalChatWarnMsg = '⚠️ Pesanmu mengandung kata kurang pantas dan telah disensor otomatis! Gunakan bahasa yang sopan.';
      audio.play(d.flagged || filtered.flagged ? 'wrong' : 'coin');
      if (currentPage === 'globalchat') renderGlobalChatPage();
    }
  } catch {}
}

async function deleteGlobalChatMessage(msgId) {
  const isAuthMod = state.role === 'teacher' || state.role === 'developer' || adminSession.verified;
  if (!isAuthMod || !msgId) return;
  audio.play('click');
  try {
    const d = await mqApi.globalChatDelete({
      msgId,
      requesterName: state.name || 'Developer',
      requesterKey: state.accountKey || '',
      requesterRole: state.role,
      adminCode: adminSession.verified ? adminSession.code : ''
    });
    if (d && d.ok) {
      globalChatMessages = d.messages || [];
      if (currentPage === 'globalchat') renderGlobalChatPage();
    }
  } catch {}
}

function renderGlobalChatPage() {
  const myKey = String(state.accountKey || state.name || '').trim().toLowerCase();
  const myBaseKey = String(state.name || '').trim().toLowerCase();
  const canModerate = state.role === 'teacher' || state.role === 'developer' || adminSession.verified;
  const sendingAsDev = isChatSendingAsDeveloper();
  const formatRankTag = msg => {
    if (msg.role === 'developer') return '<span class="gchat-rank-tag developer">🛠️ Developer</span>';
    if (msg.role === 'teacher') return '<span class="gchat-rank-tag teacher">👑 Guru</span>';
    const r = Number(msg.rank || 0);
    if (r === 1) return '<span class="gchat-rank-tag tnum">🥇 #1 Global</span>';
    if (r === 2) return '<span class="gchat-rank-tag tnum">🥈 #2 Global</span>';
    if (r === 3) return '<span class="gchat-rank-tag tnum">🥉 #3 Global</span>';
    if (r > 0) return `<span class="gchat-rank-tag tnum">· #${r} Global</span>`;
    return '<span class="gchat-rank-tag">· Penjelajah</span>';
  };

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="panel" style="max-width:860px;margin:0 auto;display:grid;gap:12px">
        ${renderSystemNoticesBanner()}
        <div class="guru-split-bar">
          <div>
            <h1 class="gh wood" style="font-size:clamp(1.45rem,3.4vw,1.9rem);margin:0">💬 Obrolan Global Kerajaan Angka</h1>
            <p class="heading-sub" style="font-size:0.86rem;color:var(--ink-soft);margin-top:4px">
              Sapa &amp; berkenalan dengan penjelajah dari berbagai kelas! Filter anti kata kasar aktif otomatis.
            </p>
          </div>
          <div class="guru-toolbar-group">
            <span class="badge-pill tnum">💬 ${globalChatMessages.length} Pesan</span>
            <button class="gbtn gbtn-gold gbtn-sm" onclick="refreshGlobalChat(true)">🔄 Segarkan</button>
          </div>
        </div>

        <div class="global-chat-log" id="globalChatLog">
          ${globalChatLoading && !globalChatMessages.length
            ? '<p style="text-align:center;color:var(--ink-soft);padding:20px">Memuat obrolan global…</p>'
            : (globalChatMessages.length
              ? globalChatMessages.map(m => {
                  const isMine = (m.key === myKey) || (m.key === myBaseKey && m.role === state.role);
                  const cls = m.role === 'developer' ? 'developer' : (m.role === 'teacher' ? 'teacher' : (isMine ? 'mine' : ''));
                  return `
                    <div class="gchat-item ${cls}">
                      ${renderAvatarWithBorder({ photoUrl: m.photoUrl, name: m.name, role: m.role, borderId: m.border, size: 48, allowDevBorder: true })}
                      <div style="flex:1;min-width:0">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                            <b style="color:#543211;font-size:0.94rem">${esc(m.name)}</b>
                            ${formatRankTag(m)}
                            ${m.flagged ? '<span class="gchat-flag-tag">⚠️ Kata tidak pantas disensor</span>' : ''}
                          </div>
                          <div style="display:flex;align-items:center;gap:6px">
                            <small style="color:var(--ink-soft);font-size:0.74rem">${esc(m.time || '')}</small>
                            ${canModerate
                              ? `<button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:10px;font-size:0.74rem" onclick="deleteGlobalChatMessage('${esc(m.id)}')">🗑️ Hapus</button>`
                              : ''}
                          </div>
                        </div>
                        <p style="margin-top:4px;font-size:0.92rem;color:#2b1e10;word-break:break-word">${esc(m.text)}</p>
                      </div>
                    </div>`;
                }).join('')
              : '<p style="text-align:center;color:var(--ink-soft);padding:24px">Belum ada obrolan global. Jadilah penjelajah pertama yang menyapa temanmu!</p>')}
        </div>

        ${globalChatWarnMsg ? `<div style="padding:7px 10px;border-radius:8px;background:#fee2e2;border:1.5px solid #fca5a5;color:#b91c1c;font-size:0.82rem;font-weight:700">${esc(globalChatWarnMsg)}</div>` : ''}

        ${adminSession.verified ? `
          <div class="gchat-dev-switch">
            <span>Identitas chat aktif: <b>${sendingAsDev ? '🛠️ Developer' : `${state.role === 'teacher' ? '👑 Guru' : '🎒 Siswa'} (${esc(state.name)})`}</b></span>
            ${state.role !== 'developer' ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="gbtn gbtn-sm ${sendingAsDev ? 'gbtn-gold' : 'gbtn-wood'}" style="--h:28px;--cap:10px;font-size:0.74rem" onclick="globalChatSendAs='developer';renderGlobalChatPage()">🛠️ Developer</button>
                <button class="gbtn gbtn-sm ${!sendingAsDev ? 'gbtn-gold' : 'gbtn-wood'}" style="--h:28px;--cap:10px;font-size:0.74rem" onclick="globalChatSendAs='account';renderGlobalChatPage()">${state.role === 'teacher' ? '👑 Guru' : '🎒 Siswa'}</button>
              </div>` : ''}
          </div>` : ''}

        <form style="display:flex;gap:8px;align-items:center" onsubmit="event.preventDefault();sendGlobalChatMessage()">
          <input class="input-journal" id="globalChatInput" maxlength="180" autocomplete="off"
            value="${esc(globalChatInputVal)}"
            oninput="globalChatInputVal=this.value"
            placeholder="${sendingAsDev ? 'Tulis pesan resmi sebagai Developer…' : 'Tulis sapaan sopan dengan teman di sini…'}"
            style="text-align:left;padding:9px 12px;font-size:0.96rem">
          <button class="gbtn gbtn-green gbtn-sm" type="submit">📤 Kirim</button>
        </form>
      </div>
    </div>`;

  const box = $('#globalChatLog');
  if (box) box.scrollTop = box.scrollHeight;
}

// ── PAGE: Developer & Admin Control Panel ────────────────────────
let adminTab = 'notices'; // 'notices' | 'users' | 'moderation' | 'tools'
let adminOverviewData = { users: [], rooms: [], quizzes: [], notices: [], snakesDuels: [], globalChat: [], teacherCode: 'JADIGURUMU', adminCode: 'DEV2026' };
let adminLoading = false;
let adminUserFilter = 'all'; // 'all' | 'teacher' | 'student'
let adminUserSearch = '';
let adminConfirmDeleteKey = '';
let adminNoticeDraft = { category: 'update', title: '', text: '' };
let adminTeacherCodeDraft = 'JADIGURUMU';
let adminDevCodeDraft = 'DEV2026';
let adminStatusMsg = '';
let adminStatusTimer = null;

function setAdminStatus(msg = '', skipRender = false) {
  if (adminStatusTimer) { clearTimeout(adminStatusTimer); adminStatusTimer = null; }
  adminStatusMsg = msg || '';
  if (adminStatusMsg) {
    adminStatusTimer = setTimeout(() => {
      adminStatusMsg = '';
      adminStatusTimer = null;
      const el = $('#adminStatusBanner');
      if (el) el.remove();
    }, 5000);
  }
  if (!skipRender && currentPage === 'admin') renderAdminDashboard();
}

async function openAdminDashboard(tab = '') {
  if (!adminSession.verified) return openCreditModal();
  if (tab) adminTab = tab;
  adminConfirmDeleteKey = '';
  navigate('admin');
  await refreshAdminOverview();
}

async function refreshAdminOverview() {
  if (!adminSession.verified) return;
  adminLoading = true;
  if (currentPage === 'admin') renderAdminDashboard();
  try {
    const d = await mqApi.adminGetOverview(adminSession.code);
    if (d && d.ok) {
      adminOverviewData = d;
      if (d.teacherCode) adminTeacherCodeDraft = d.teacherCode;
      if (d.adminCode) adminDevCodeDraft = d.adminCode;
      systemNoticesCache = (d.notices || []).filter(n => n.active);
    }
  } catch {}
  adminLoading = false;
  if (currentPage === 'admin') renderAdminDashboard();
}

const ADMIN_CODE_CFG = {
  teacher: {
    inputId: '#admTeacherCodeInput',
    label: 'Kode Akses Guru',
    field: 'teacherCode',
    prefix: 'GURU',
    getDraft: () => adminTeacherCodeDraft,
    setDraft: v => { adminTeacherCodeDraft = v; },
    getStored: () => adminOverviewData.teacherCode || 'JADIGURUMU',
    saveApi: code => mqApi.adminSetTeacherCode({ teacherCode: code, adminCode: adminSession.code }),
    onSaved: code => {
      adminOverviewData.teacherCode = code;
      setAdminStatus(`✅ Kode Akses Guru diubah ke "${code}"! Kode lama langsung mati untuk guru baru maupun guru yang sudah terdaftar.`);
    }
  },
  dev: {
    inputId: '#admDevCodeInput',
    label: 'Kode Akses Developer',
    field: 'adminCode',
    prefix: 'DEV',
    getDraft: () => adminDevCodeDraft,
    setDraft: v => { adminDevCodeDraft = v; },
    getStored: () => adminOverviewData.adminCode || adminSession.code || 'DEV2026',
    saveApi: code => mqApi.adminSetAdminCode({ newAdminCode: code, adminCode: adminSession.code }),
    onSaved: code => {
      adminOverviewData.adminCode = code;
      adminSession.code = code;
      setAdminStatus(`🛡️ Kode Akses Developer diubah ke "${code}"! Gunakan kode baru ini saat membuka portal Developer berikutnya.`);
    }
  }
};

async function adminSaveAccessCode(kind) {
  const cfg = ADMIN_CODE_CFG[kind];
  if (!cfg) return;
  const raw = ($(cfg.inputId)?.value || cfg.getDraft() || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (raw.length < 4) return setAdminStatus(`⚠️ ${cfg.label} minimal 4 karakter (huruf/angka).`);
  audio.play('click');
  try {
    const r = await cfg.saveApi(raw);
    const saved = r && r[cfg.field];
    if (r && r.ok && saved) {
      cfg.setDraft(saved);
      audio.play('coin');
      cfg.onSaved(saved);
    } else {
      setAdminStatus(`⚠️ ${(r && r.error) || `Gagal menyimpan ${cfg.label.toLowerCase()}.`}`);
    }
  } catch {
    setAdminStatus(`⚠️ Koneksi bermasalah saat menyimpan ${cfg.label.toLowerCase()}.`);
  }
}

function adminRandomAccessCode(kind) {
  const cfg = ADMIN_CODE_CFG[kind];
  if (!cfg) return;
  const pool = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suf = '';
  for (let i = 0; i < 4; i++) suf += pool[Math.floor(Math.random() * pool.length)];
  cfg.setDraft(`${cfg.prefix}-${suf}`);
  audio.play('click');
  renderAdminDashboard();
}

function adminCopyAccessCode(kind) {
  const cfg = ADMIN_CODE_CFG[kind];
  if (!cfg) return;
  const code = cfg.getStored();
  navigator.clipboard?.writeText(code).catch(() => {});
  audio.play('coin');
  setAdminStatus(`📋 ${cfg.label} "${code}" disalin ke clipboard.`);
}

function renderSingleCodePanel(opts) {
  return `
    <div class="panel" style="display:grid;gap:10px;background:#fffaf0">
      <div class="guru-split-bar">
        <div>
          <h2 style="font-family:var(--f-display);color:#543211;font-size:1.2rem;margin:0">${opts.title}</h2>
          <p style="font-size:0.83rem;color:var(--ink-soft);margin-top:3px">${opts.desc}</p>
        </div>
        <span class="badge-pill" style="font-size:0.92rem">Aktif: <b id="${opts.activeId}" style="color:#fde047;letter-spacing:0.04em">${esc(opts.activeCode)}</b></span>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <input class="input-journal" id="${opts.inputId}" maxlength="24"
          value="${esc(opts.draftCode || opts.activeCode)}"
          oninput="${opts.onInput}"
          placeholder="${opts.placeholder}"
          style="max-width:230px;padding:8px 12px;font-size:0.96rem;text-transform:uppercase;letter-spacing:0.06em">
        <button class="gbtn gbtn-green gbtn-sm" id="${opts.saveBtnId}" onclick="adminSaveAccessCode('${opts.kind}')">💾 Simpan</button>
        <button class="gbtn gbtn-gold gbtn-sm" onclick="adminRandomAccessCode('${opts.kind}')">🎲 Acak</button>
        <button class="gbtn gbtn-wood gbtn-sm" onclick="adminCopyAccessCode('${opts.kind}')">📋 Salin</button>
      </div>
    </div>`;
}

function renderAdminSecurityCodesCard(activeTc, activeAc) {
  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">
      ${renderSingleCodePanel({
        kind: 'teacher',
        title: '🔑 Kode Akses Guru (Aktif Global)',
        desc: 'Berlaku untuk pendaftaran Guru baru <b>maupun login ulang Guru yang sudah terdaftar sebelumnya</b>.',
        activeId: 'admActiveTeacherCode',
        activeCode: activeTc,
        inputId: 'admTeacherCodeInput',
        draftCode: adminTeacherCodeDraft,
        onInput: "adminTeacherCodeDraft=this.value.toUpperCase().replace(/[^A-Z0-9_-]/g,'')",
        placeholder: 'Contoh: JADIGURUMU',
        saveBtnId: 'admSaveTeacherCodeBtn'
      })}
      ${renderSingleCodePanel({
        kind: 'dev',
        title: '🛡️ Kode Akses Developer (Aktif Global)',
        desc: 'Kunci pembuka <b>Portal Developer &amp; Admin</b> dari menu ℹ️. Langsung menggantikan kode lama.',
        activeId: 'admActiveDevCode',
        activeCode: activeAc,
        inputId: 'admDevCodeInput',
        draftCode: adminDevCodeDraft,
        onInput: "adminDevCodeDraft=this.value.toUpperCase().replace(/[^A-Z0-9_-]/g,'')",
        placeholder: 'Contoh: DEV2026',
        saveBtnId: 'admSaveDevCodeBtn'
      })}
    </div>`;
}

async function adminPublishNotice() {
  const title = ($('#admNoticeTitle')?.value || adminNoticeDraft.title || '').trim();
  const text = ($('#admNoticeText')?.value || adminNoticeDraft.text || '').trim();
  const category = $('#admNoticeCat')?.value || adminNoticeDraft.category || 'info';
  if (!title && !text) return setAdminStatus('⚠️ Isi judul & isi pengumuman dulu.');
  audio.play('click');
  try {
    const r = await mqApi.adminSaveNotice({ category, title, text, active: true, adminCode: adminSession.code });
    if (r && r.ok) {
      adminNoticeDraft = { category, title: '', text: '' };
      setAdminStatus('✅ Pengumuman / Larangan berhasil diterbitkan ke semua pengguna!', true);
      audio.play('coin');
      await refreshAdminOverview();
    }
  } catch {}
}

async function adminToggleNotice(nid, nextActive) {
  const found = (adminOverviewData.notices || []).find(n => n.id === nid);
  if (!found) return;
  audio.play('click');
  await mqApi.adminSaveNotice({ ...found, active: nextActive, adminCode: adminSession.code }).catch(() => {});
  await refreshAdminOverview();
}

async function adminRemoveNotice(nid) {
  audio.play('click');
  await mqApi.adminDeleteNotice({ noticeId: nid, adminCode: adminSession.code }).catch(() => {});
  setAdminStatus('🗑️ Pengumuman dihapus.', true);
  await refreshAdminOverview();
}

async function adminRemoveUser(key, confirm = false) {
  if (!confirm) {
    adminConfirmDeleteKey = key;
    audio.play('click');
    return renderAdminDashboard();
  }
  audio.play('click');
  const r = await mqApi.adminDeleteUser({ targetKey: key, adminCode: adminSession.code }).catch(() => null);
  adminConfirmDeleteKey = '';
  if (r && r.ok) {
    setAdminStatus(`🗑️ Akun "${key}" berhasil dihapus oleh Developer.`, true);
    await refreshAdminOverview();
  }
}

function applyAdminUserEditToSession(targetKey, res) {
  if (!res || !res.ok || !state.name) return;
  const tKey = String(targetKey || '').trim().toLowerCase();
  const myKey = (state.accountKey || state.name).trim().toLowerCase();
  const rolePrefKey = `${state.role === 'teacher' ? 'guru' : 'siswa'}__${state.name.trim().toLowerCase()}`;
  const matches = tKey === myKey || tKey === rolePrefKey || (!state.accountKey && tKey === state.name.trim().toLowerCase());
  if (!matches) return;
  if (typeof res.coins === 'number') state.coins = res.coins;
  if (typeof res.classCode === 'string') state.classCode = res.classCode;
  if (res.role === 'student' || res.role === 'teacher') state.role = res.role;
  state.saveLocalOnly();
}

async function runAdminUserUpdate(key, payload, successMsgFn) {
  let res = null;
  try {
    res = await mqApi.adminUpdateUser({ targetKey: key, adminCode: adminSession.code, ...payload });
  } catch {
    res = { ok: false, error: 'Gagal terhubung ke database.' };
  }
  if (!res || !res.ok) {
    audio.play('wrong');
    setAdminStatus(`⚠️ Gagal memperbarui "${key}": ${(res && res.error) || 'Periksa Kode Developer.'}`);
    return false;
  }
  applyAdminUserEditToSession(key, res);
  setAdminStatus(successMsgFn(res), true);
  await refreshAdminOverview();
  return true;
}

async function adminAdjustCoins(key, delta) {
  audio.play('coin');
  const sign = delta >= 0 ? `+${delta}` : `${delta}`;
  await runAdminUserUpdate(
    key,
    { coinsDelta: delta },
    r => `🪙 Koin "${key}" (${sign}) berhasil disimpan → sekarang 🪙 ${r.coins} Koin.`
  );
}

async function adminToggleRole(key, nextRole) {
  audio.play('click');
  await runAdminUserUpdate(
    key,
    { role: nextRole },
    r => `✅ Peran "${key}" diubah menjadi ${r.role === 'teacher' ? 'Guru' : 'Siswa'}.`
  );
}

async function adminSaveUserRow(key) {
  const cur = (adminOverviewData.users || []).find(u => u.usernameKey === key);
  const escKey = CSS.escape(key);
  const clsInp = ($(`#admCls_${escKey}`)?.value ?? cur?.classCode ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  const rawCoins = $(`#admCoins_${escKey}`)?.value;
  const coinsVal = (rawCoins !== undefined && rawCoins !== '' && Number.isFinite(Number(rawCoins)))
    ? Math.max(0, Math.floor(Number(rawCoins)))
    : Math.max(0, Math.floor(Number(cur?.progress?.coins || 0)));
  audio.play('coin');
  await runAdminUserUpdate(
    key,
    { classCode: clsInp, coinsSet: coinsVal },
    r => `💾 Data "${key}" berhasil disimpan! (Kelas: ${r.classCode || 'Mandiri'} · 🪙 ${r.coins} Koin)`
  );
}

function adminInspectUser(key) {
  const u = (adminOverviewData.users || []).find(x => x.usernameKey === key);
  if (!u) return;
  teacherStudentsCache = (adminOverviewData.users || []).filter(x => x.usernameKey === key);
  openStudentDetailModal(key);
}

async function adminDeleteChatMsg(id) {
  audio.play('click');
  await mqApi.globalChatDelete({ msgId: id, requesterName: 'Developer', requesterRole: 'teacher', adminCode: adminSession.code }).catch(() => {});
  await refreshAdminOverview();
}

async function adminWipeAllChat() {
  audio.play('click');
  await mqApi.adminClearGlobalChat(adminSession.code).catch(() => {});
  setAdminStatus('🧹 Seluruh riwayat Chat Global telah dibersihkan.', true);
  await refreshAdminOverview();
}

async function adminRemoveRoom(rc) {
  audio.play('click');
  await mqApi.adminDeleteRoom({ roomCode: rc, adminCode: adminSession.code }).catch(() => {});
  setAdminStatus(`🗑️ Room Open World "${rc}" dihapus.`, true);
  await refreshAdminOverview();
}

async function adminRemoveQuiz(qc) {
  audio.play('click');
  await mqApi.adminDeleteQuiz({ quizCode: qc, adminCode: adminSession.code }).catch(() => {});
  setAdminStatus(`🗑️ Kuis kustom "${qc}" dihapus.`, true);
  await refreshAdminOverview();
}

async function adminRemoveSnakes(did) {
  audio.play('click');
  await mqApi.adminDeleteSnakes({ duelId: did, adminCode: adminSession.code }).catch(() => {});
  setAdminStatus(`🗑️ Meja Ular Tangga "${did}" ditutup.`, true);
  await refreshAdminOverview();
}

function ensureDevSandboxState() {
  if (!state.name) {
    state.applyProgress(Object.assign(state.defaults(), {
      accountKey: '__dev_sandbox__',
      name: 'DevAdmin',
      role: 'developer',
      classCode: 'DEV-01',
      classCodes: [{ code: 'DEV-01', label: 'Ruang Uji Developer' }],
      coins: 500
    }));
  }
}

function adminJumpFeature(targetPage, extraAction = '') {
  ensureDevSandboxState();
  audio.play('click');
  if (extraAction === 'builder') return openBuilderPage('create');
  if (extraAction === 'teacher') return openTeacherDashboard();
  if (extraAction === 'chat') return openGlobalChat();
  if (extraAction === 'video') return playOpening3D(null, true);
  navigate(targetPage);
}

function adminDevSandboxBoost(kind) {
  ensureDevSandboxState();
  if (kind === 'coins') {
    state.addCoins(1000);
    setAdminStatus('🎁 +1000 Koin ditambahkan ke sesi uji aktif.', true);
    audio.play('coin');
  } else if (kind === 'unlock') {
    islands.forEach(isl => {
      state.markLabVisited(isl.id);
      for (let st = 1; st <= 5; st++) state.setStageStars(isl.id, st, 3);
    });
    badgeDefs.forEach(b => state.unlockBadge(b.id));
    setAdminStatus('⭐ Seluruh 9 Lab, 45 Stage & Lencana dibuka pada sesi aktif!', true);
    audio.play('victory');
  } else if (kind === 'export') {
    const blob = new Blob([JSON.stringify(adminOverviewData, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mathquest_dev_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setAdminStatus('📥 Backup JSON seluruh database diunduh!', true);
    audio.play('coin');
  }
  renderAdminDashboard();
}

function renderAdminDashboard() {
  if (!adminSession.verified) { navigate(state.name ? 'lobby' : 'login'); return; }
  const d = adminOverviewData || {};
  const users = d.users || [];
  const teachersCount = users.filter(u => u.role === 'teacher').length;
  const studentsCount = users.filter(u => u.role !== 'teacher').length;
  const gcAll = d.globalChat || [];
  const rmsAll = d.rooms || [];
  const flaggedChatCount = gcAll.filter(m => m.flagged).length;

  const filteredUsers = users.filter(u => {
    if (adminUserFilter === 'teacher' && u.role !== 'teacher') return false;
    if (adminUserFilter === 'student' && u.role === 'teacher') return false;
    if (adminUserSearch) {
      const q = adminUserSearch.toLowerCase();
      if (!String(u.name || '').toLowerCase().includes(q) && !String(u.classCode || '').toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const activeTc = d.teacherCode || 'JADIGURUMU';
  const activeAc = d.adminCode || adminSession.code || 'DEV2026';

  let tabBody = '';
  if (adminTab === 'notices') {
    const notices = d.notices || [];
    tabBody = `
      <div class="panel" style="display:grid;gap:12px">
        <div class="guru-split-bar">
          <h2 style="font-family:var(--f-display);color:#543211;font-size:1.3rem;margin:0">📢 Terbitkan Update, Larangan &amp; Info Sistem</h2>
          <span class="badge-pill">Tampil di Login, Lobby &amp; Chat Global</span>
        </div>
        <div class="admin-sekat">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">
            <select class="input-journal" id="admNoticeCat" onchange="adminNoticeDraft.category=this.value" style="text-align:left;font-size:0.9rem;padding:8px 10px">
              <option value="update" ${adminNoticeDraft.category === 'update' ? 'selected' : ''}>🆕 Pembaruan / Update</option>
              <option value="ban" ${adminNoticeDraft.category === 'ban' ? 'selected' : ''}>⛔ Larangan / Tata Tertib</option>
              <option value="info" ${adminNoticeDraft.category === 'info' ? 'selected' : ''}>📢 Pengumuman Umum</option>
              <option value="maint" ${adminNoticeDraft.category === 'maint' ? 'selected' : ''}>🛠️ Info Pemeliharaan</option>
            </select>
            <input class="input-journal" id="admNoticeTitle" maxlength="80" value="${esc(adminNoticeDraft.title)}"
              oninput="adminNoticeDraft.title=this.value" placeholder="Judul (mis. Larangan Kata Kasar / Update v51)"
              style="text-align:left;font-size:0.92rem;padding:8px 10px">
          </div>
          <textarea class="input-journal" id="admNoticeText" rows="2" maxlength="300"
            oninput="adminNoticeDraft.text=this.value"
            placeholder="Isi pengumuman, larangan, atau changelog yang tampil untuk semua siswa &amp; guru…"
            style="text-align:left;font-size:0.92rem;padding:8px 10px">${esc(adminNoticeDraft.text)}</textarea>
          <div>
            <button class="gbtn gbtn-green gbtn-sm" onclick="adminPublishNotice()">🚀 Terbitkan Sekarang</button>
          </div>
        </div>
      </div>

      <div class="panel" style="display:grid;gap:10px">
        <div class="guru-split-bar">
          <b style="color:#543211;font-size:1.05rem">📋 Daftar Pengumuman &amp; Larangan (${notices.length})</b>
        </div>
        <div class="admin-sekat">
          ${notices.map(n => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 12px;border-radius:10px;background:#fffdf7;border:2px solid ${n.active ? '#d4b483' : '#cbd5e1'};opacity:${n.active ? 1 : 0.65}">
              <div style="flex:1;min-width:220px">
                <b>[${esc(n.category.toUpperCase())}] ${esc(n.title)}</b>
                <div style="font-size:0.86rem;color:var(--ink-soft)">${esc(n.text)}</div>
              </div>
              <div style="display:flex;gap:6px">
                <button class="gbtn gbtn-sm ${n.active ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminToggleNotice('${esc(n.id)}',${!n.active})">${n.active ? '✅ Aktif' : '⏸️ Nonaktif'}</button>
                <button class="gbtn gbtn-red gbtn-sm" onclick="adminRemoveNotice('${esc(n.id)}')">🗑️ Hapus</button>
              </div>
            </div>`).join('') || '<p style="color:var(--ink-soft);margin:0">Belum ada pengumuman sistem. Buat di atas agar tampil untuk semua siswa &amp; guru.</p>'}
        </div>
      </div>`;
  } else if (adminTab === 'users') {
    tabBody = `
      ${renderAdminSecurityCodesCard(activeTc, activeAc)}
      <div class="panel" style="display:grid;gap:12px">
        <div class="guru-split-bar">
          <div>
            <b style="color:#543211;font-size:1.08rem">👥 Manajemen Akun Terdaftar (${users.length})</b>
            <div style="font-size:0.78rem;color:var(--ink-soft);margin-top:2px">
              💡 Klik <b>+10🪙</b> / <b>-10🪙</b> untuk ubah koin instan, atau edit <b>Kelas &amp; Koin</b> lalu klik <b>💾 Simpan</b>. (Peringkat Leaderboard dihitung dari ⭐ Bintang, Benar &amp; Streak — bukan Koin).
            </div>
          </div>
          <input class="input-journal" style="max-width:260px;padding:7px 10px;font-size:0.88rem;text-align:left"
            value="${esc(adminUserSearch)}" oninput="adminUserSearch=this.value;renderAdminDashboard()"
            placeholder="🔍 Cari nama / kode kelas…">
        </div>
        <div class="admin-sekat">
          <div class="guru-toolbar-group">
            <button class="gbtn gbtn-sm ${adminUserFilter === 'all' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminUserFilter='all';renderAdminDashboard()">👥 Semua (${users.length})</button>
            <button class="gbtn gbtn-sm ${adminUserFilter === 'teacher' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminUserFilter='teacher';renderAdminDashboard()">👑 Guru (${teachersCount})</button>
            <button class="gbtn gbtn-sm ${adminUserFilter === 'student' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminUserFilter='student';renderAdminDashboard()">🎒 Siswa (${studentsCount})</button>
          </div>

          <div class="teacher-table-wrap">
            <table class="teacher-table">
              <thead>
                <tr><th>Akun</th><th>Peran</th><th>Kelas</th><th>Status</th><th>Koin &amp; Bintang</th><th>Aksi Developer</th></tr>
              </thead>
              <tbody>
                ${filteredUsers.map(u => {
                  const p = u.progress || {};
                  const stars = Object.values(p.islandStars || {}).reduce((a, o) => a + Object.values(o || {}).reduce((x, y) => x + y, 0), 0);
                  const isTeacher = u.role === 'teacher';
                  const confirming = adminConfirmDeleteKey === u.usernameKey;
                  const uKeyEsc = esc(u.usernameKey);
                  return `
                    <tr>
                      <td>
                        <div style="display:flex;align-items:center;gap:8px">
                          <img src="${portraitSrcOf(p.photoUrl)}" alt="${esc(u.name)}" style="width:32px;height:32px;border-radius:50%;object-fit:cover;border:2px solid #d99b38;flex:none">
                          <div><b>${esc(u.name)}</b><div style="font-size:0.74rem;color:var(--ink-soft)">${esc(u.lastActivity || '-')}</div></div>
                        </div>
                      </td>
                      <td><b>${isTeacher ? '👑 Guru' : '🎒 Siswa'}</b></td>
                      <td>
                        <input class="input-journal" id="admCls_${uKeyEsc}" value="${esc(u.classCode)}" maxlength="12"
                          onkeydown="if(event.key==='Enter')adminSaveUserRow('${uKeyEsc}')"
                          style="width:94px;padding:5px 7px;font-size:0.8rem;text-transform:uppercase">
                      </td>
                      <td>${u.online ? '<span style="color:#15803d;font-weight:700">🟢 Online</span>' : '<span style="color:#64748b">⚪ Offline</span>'}</td>
                      <td class="tnum">
                        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
                          <span>🪙</span>
                          <input class="input-journal tnum" type="number" min="0" max="999999" id="admCoins_${uKeyEsc}"
                            value="${Number(p.coins || 0)}" onkeydown="if(event.key==='Enter')adminSaveUserRow('${uKeyEsc}')"
                            style="width:74px;padding:5px 6px;font-size:0.8rem">
                          <span style="white-space:nowrap">· ⭐ ${stars}</span>
                        </div>
                      </td>
                      <td>
                        <div style="display:flex;gap:5px;flex-wrap:wrap">
                          <button class="gbtn gbtn-green gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminSaveUserRow('${uKeyEsc}')" title="Simpan perubahan Kelas &amp; Koin">💾 Simpan</button>
                          <button class="gbtn gbtn-gold gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminAdjustCoins('${uKeyEsc}',10)" title="Tambah +10 Koin">+10🪙</button>
                          <button class="gbtn gbtn-wood gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminAdjustCoins('${uKeyEsc}',-10)" title="Kurangi -10 Koin">-10🪙</button>
                          <button class="gbtn gbtn-blue gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminInspectUser('${uKeyEsc}')">🔍 Detail</button>
                          <button class="gbtn gbtn-wood gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminToggleRole('${uKeyEsc}','${isTeacher ? 'student' : 'teacher'}')">${isTeacher ? '→Siswa' : '→Guru'}</button>
                          ${confirming
                            ? `<button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminRemoveUser('${uKeyEsc}',true)">⚠️ Yakin</button>
                               <button class="gbtn gbtn-wood gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminConfirmDeleteKey='';renderAdminDashboard()">Batal</button>`
                            : `<button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:8px;font-size:0.72rem" onclick="adminRemoveUser('${uKeyEsc}')">🗑️ Hapus</button>`}
                        </div>
                      </td>
                    </tr>`;
                }).join('') || '<tr><td colspan="6" style="text-align:center;padding:16px">Tidak ada akun cocok dengan filter.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  } else if (adminTab === 'moderation') {
    const gc = gcAll;
    const rms = rmsAll;
    const qzs = d.quizzes || [];
    const sds = d.snakesDuels || [];
    tabBody = `
      <div class="panel" style="display:grid;gap:10px">
        <div class="guru-split-bar">
          <b style="color:#543211;font-size:1.05rem">💬 Moderasi Global Chat (${gc.length} pesan · ${flaggedChatCount} terdeteksi sensor)</b>
          <button class="gbtn gbtn-red gbtn-sm" onclick="adminWipeAllChat()">🧹 Kosongkan Chat Global</button>
        </div>
        <div class="admin-sekat">
          <div class="global-chat-log" style="max-height:240px">
            ${gc.map(m => `
              <div class="gchat-item ${m.role === 'developer' ? 'developer' : (m.flagged ? 'teacher' : '')}">
                <div style="flex:1">
                  <b>${m.role === 'developer' ? '🛠️ ' : (m.role === 'teacher' ? '👑 ' : '')}${esc(m.name)}</b> <small>(${esc(m.time)})</small>
                  ${m.flagged ? '<span class="gchat-flag-tag">⚠️ Terdeteksi kata tidak pantas</span>' : ''}
                  <div>${esc(m.text)}</div>
                </div>
                <button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:10px;font-size:0.72rem" onclick="adminDeleteChatMsg('${esc(m.id)}')">🗑️</button>
              </div>`).join('') || '<p style="color:var(--ink-soft);margin:0">Chat global kosong.</p>'}
          </div>
        </div>
      </div>

      <div class="panel" style="display:grid;gap:10px">
        <b style="color:#543211;font-size:1.05rem">🌍 Open World Rooms (${rms.length}) &amp; Meja Ular Tangga (${sds.length})</b>
        <div class="admin-sekat">
          ${rms.map(r => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border-radius:8px;background:#fffdf7;border:1.5px solid #dec394">
              <span><b>Room ${esc(r.roomCode)}</b> · Host: ${esc(r.hostName)} · Siswa: ${r.studentCount}/${r.maxCapacity}</span>
              <button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:10px;font-size:0.72rem" onclick="adminRemoveRoom('${esc(r.roomCode)}')">🗑️ Hapus Room</button>
            </div>`).join('') || '<p style="font-size:0.85rem;color:var(--ink-soft);margin:0">Tidak ada room Open World aktif.</p>'}
          ${sds.map(s => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border-radius:8px;background:#fef3c7;border:1.5px solid #f59e0b">
              <span>🎲 Meja Ular Tangga <b>${esc(s.roomCode)}</b> (${esc(s.p1Name)} vs ${esc(s.p2Name || 'Menunggu')})</span>
              <button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:10px;font-size:0.72rem" onclick="adminRemoveSnakes('${esc(s.id)}')">🗑️ Tutup</button>
            </div>`).join('')}
        </div>
      </div>

      <div class="panel" style="display:grid;gap:10px">
        <b style="color:#543211;font-size:1.05rem">📝 Semua Bank Soal &amp; Kuis Kustom (${qzs.length})</b>
        <div class="admin-sekat">
          ${qzs.map(q => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;background:#fffdf7;border:1.5px solid #dec394">
              <span><b>${esc(q.title)}</b> (${esc(q.quizCode)}) · Oleh ${esc(q.authorName)} · ${(q.questions || []).length} soal</span>
              <button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:10px;font-size:0.72rem" onclick="adminRemoveQuiz('${esc(q.quizCode)}')">🗑️ Hapus</button>
            </div>`).join('') || '<p style="font-size:0.85rem;color:var(--ink-soft);margin:0">Belum ada kuis kustom.</p>'}
        </div>
      </div>`;
  } else {
    tabBody = `
      <div class="panel" style="display:grid;gap:14px">
        <div class="guru-split-bar">
          <h2 style="font-family:var(--f-display);color:#543211;font-size:1.35rem;margin:0">🧪 Akses Cepat Semua Fitur &amp; Alat Uji Developer</h2>
          <span class="badge-pill">Masuk instan sebagai 🛠️ DevAdmin</span>
        </div>

        <div class="admin-sekat">
          <b style="color:#7c2d12;font-size:0.92rem">🗺️ Mode Belajar, Peta &amp; Permainan</b>
          <div class="admin-tools-grid">
            <button class="gbtn gbtn-gold gbtn-sm" onclick="adminJumpFeature('lobby')">🏠 Lobby Utama</button>
            <button class="gbtn gbtn-gold gbtn-sm" onclick="adminJumpFeature('hub')">🗺️ Peta 9 Pulau</button>
            <button class="gbtn gbtn-blue gbtn-sm" onclick="adminJumpFeature('lab')">🔬 9 Lab Peraga</button>
            <button class="gbtn gbtn-green gbtn-sm" onclick="adminJumpFeature('snakes')">🎲 Ular Tangga 100</button>
            <button class="gbtn gbtn-red gbtn-sm" onclick="adminJumpFeature('duel')">⚔️ Arena Duel 1v1</button>
            <button class="gbtn gbtn-gold gbtn-sm" onclick="adminJumpFeature('town')">🌍 Open World Plaza</button>
            <button class="gbtn gbtn-gold gbtn-sm" onclick="adminJumpFeature('escape')">🔐 Escape Room</button>
            <button class="gbtn gbtn-green gbtn-sm" onclick="adminJumpFeature('market')">⚖️ Simulasi Kasir</button>
          </div>
        </div>

        <div class="admin-sekat">
          <b style="color:#7c2d12;font-size:0.92rem">🏫 Sosial, Progres, Toko &amp; Pengajaran</b>
          <div class="admin-tools-grid">
            <button class="gbtn gbtn-wood gbtn-sm" onclick="adminJumpFeature('shop')">🎒 Toko &amp; Border</button>
            <button class="gbtn gbtn-gold gbtn-sm" onclick="adminJumpFeature('rapor')">📓 Rapor &amp; Sertifikat</button>
            <button class="gbtn gbtn-gold gbtn-sm" onclick="adminJumpFeature('leaderboard')">🏆 Papan Peringkat</button>
            <button class="gbtn gbtn-blue gbtn-sm" onclick="adminJumpFeature('','builder')">📝 Pembuat Kuis</button>
            <button class="gbtn gbtn-red gbtn-sm" onclick="adminJumpFeature('','teacher')">👑 Ruang Guru</button>
            <button class="gbtn gbtn-blue gbtn-sm" onclick="adminJumpFeature('','chat')">💬 Chat Global</button>
            <button class="gbtn gbtn-green gbtn-sm" onclick="adminJumpFeature('','video')">🎬 Video Opening 3D</button>
          </div>
        </div>

        <div class="admin-sekat">
          <b style="color:#7c2d12;font-size:0.92rem">⚙️ Alat Uji Sandbox Developer</b>
          <div class="guru-toolbar-group">
            <button class="gbtn gbtn-gold gbtn-sm" onclick="adminDevSandboxBoost('coins')">🎁 +1000 Koin Sesi Uji</button>
            <button class="gbtn gbtn-green gbtn-sm" onclick="adminDevSandboxBoost('unlock')">⭐ Buka Semua 45 Stage &amp; Lab</button>
            <button class="gbtn gbtn-blue gbtn-sm" onclick="adminDevSandboxBoost('export')">📥 Ekspor Backup DB JSON</button>
          </div>
        </div>
      </div>`;
  }

  app().innerHTML = `
    <div class="wrap">
      ${state.name ? navBar() : `
        <header class="nav-shell">
          <div class="nav-left">
            <button class="gbtn gbtn-wood gbtn-sm" onclick="audio.play('click');navigate('login')">🏠 Kembali ke Login</button>
            <span class="hud-plate">🛠️ Mode Developer</span>
          </div>
          <div class="nav-right">
            <button class="gbtn gbtn-gold gbtn-icon" onclick="toggleSound()">${audio.muted ? '🔇' : '🔊'}</button>
            <button class="gbtn gbtn-red gbtn-sm" onclick="lockAdminSession()">🔒 Kunci Admin</button>
          </div>
        </header>`}
      <div style="display:grid;gap:14px">
        <div class="panel" style="display:grid;gap:12px">
          <div class="guru-split-bar">
            <div>
              <h1 class="gh wood" style="font-size:clamp(1.45rem,3.4vw,1.9rem);margin:0">🛠️ Pusat Kontrol Developer &amp; Administrator</h1>
              <p class="heading-sub" style="font-size:0.86rem;color:var(--ink-soft);margin-top:4px">
                Akses penuh seluruh sistem: kelola akun Guru &amp; Siswa, terbitkan Update/Larangan, moderasi Chat &amp; Room, dan kontrol semua fitur.
              </p>
            </div>
            <div class="guru-toolbar-group">
              <button class="gbtn gbtn-green gbtn-sm" onclick="refreshAdminOverview()">🔄 Segarkan</button>
              <button class="gbtn gbtn-red gbtn-sm" onclick="lockAdminSession()">🔒 Kunci Panel</button>
            </div>
          </div>

          <div class="admin-kpi-grid">
            <button type="button" class="admin-kpi-tile clickable" onclick="adminTab='users';setAdminStatus('',true);renderAdminDashboard()" title="Klik untuk edit Kode Guru">
              <span class="admin-kpi-lbl">🔑 Kode Akses Guru</span>
              <span class="admin-kpi-val tnum">${esc(activeTc)}</span>
            </button>
            <button type="button" class="admin-kpi-tile clickable" onclick="adminTab='users';setAdminStatus('',true);renderAdminDashboard()" title="Klik untuk edit Kode Developer">
              <span class="admin-kpi-lbl">🛡️ Kode Developer</span>
              <span class="admin-kpi-val tnum">${esc(activeAc)}</span>
            </button>
            <div class="admin-kpi-tile">
              <span class="admin-kpi-lbl">👥 Akun Terdaftar</span>
              <span class="admin-kpi-val tnum">👑 ${teachersCount} Guru · 🎒 ${studentsCount} Siswa</span>
            </div>
            <div class="admin-kpi-tile">
              <span class="admin-kpi-lbl">🌐 Aktivitas Live</span>
              <span class="admin-kpi-val tnum">💬 ${gcAll.length} Chat · 🌍 ${rmsAll.length} Room</span>
            </div>
          </div>

          <div class="admin-tabs-grid">
            <button class="gbtn gbtn-sm ${adminTab === 'notices' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminTab='notices';setAdminStatus('',true);renderAdminDashboard()">📢 Update &amp; Info (${(d.notices || []).length})</button>
            <button class="gbtn gbtn-sm ${adminTab === 'users' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminTab='users';setAdminStatus('',true);renderAdminDashboard()">👥 Akun (${users.length})</button>
            <button class="gbtn gbtn-sm ${adminTab === 'moderation' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminTab='moderation';setAdminStatus('',true);renderAdminDashboard()">💬 Moderasi &amp; Room</button>
            <button class="gbtn gbtn-sm ${adminTab === 'tools' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="adminTab='tools';setAdminStatus('',true);renderAdminDashboard()">🧪 Menu &amp; Tools</button>
          </div>

          ${adminStatusMsg ? `<div id="adminStatusBanner" style="padding:8px 12px;border-radius:9px;background:#ecfdf5;border:1.5px solid #16a34a;color:#14532d;font-weight:700;font-size:0.86rem">${esc(adminStatusMsg)}</div>` : ''}
          ${adminLoading ? '<p style="text-align:center;color:var(--ink-soft);margin:0">Memuat seluruh data sistem…</p>' : ''}
        </div>
        ${tabBody}
      </div>
    </div>`;
}

// ── PAGE: Rapor & Sertifikat / Cetak PDF ──────────────────────────
function getRankNameForCorrect(cor) {
  const ranks = GAME_DATA.ranks || [];
  let cur = ranks[0];
  for (const r of ranks) if (Number(cor || 0) >= r.minCorrect) cur = r;
  return cur ? cur.name : 'Kelasi Magang';
}

function buildPrintableSheetHtml(kind, profile) {
  const p = profile || state.snapshot();
  const cor = Number(p.totalCorrect || 0);
  const ans = Number(p.totalAnswered || 0);
  const acc = ans > 0 ? Math.round((cor / ans) * 100) : 0;
  const totalStars = Object.values(p.islandStars || {}).reduce((s, o) => s + Object.values(o || {}).reduce((a, b) => a + Number(b || 0), 0), 0);
  const maxStars = islands.length * 15;
  const unlockedCount = badgeDefs.filter(b => (p.badges || []).includes(b.id)).length;
  const rankName = p.role === 'teacher' ? 'Pengajar MathQuest' : getRankNameForCorrect(cor);
  const an = analyzeTopicsForProgress(p);
  const dateStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const conqueredCount = an.list.filter(t => t.stars >= 5).length;

  if (kind === 'rapor') {
    return `
      <div class="cert-frame" style="text-align:left;background:#fff;border-color:#0f3f59">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f3f59;padding-bottom:8px;flex-wrap:wrap;gap:8px">
          <div>
            <div style="font-size:0.78rem;font-weight:800;letter-spacing:0.08em;color:#0f5f7d">MATHQUEST: KERAJAAN ANGKA</div>
            <h2 style="font-family:var(--f-display);font-size:1.45rem;color:#543211;margin:0">📄 RAPOR HASIL BELAJAR MATEMATIKA</h2>
          </div>
          <div style="text-align:right;font-size:0.8rem">
            <div>Tanggal: <b>${dateStr}</b></div>
            <div>Kelas: <b>${esc(p.classCode || 'Mandiri')}</b></div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;font-size:0.84rem;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #cbd5e1">
          <div>Nama: <b>${esc(p.name)}</b></div>
          <div>Pangkat: <b>${esc(rankName)}</b></div>
          <div>Bintang: <b>${totalStars}/${maxStars} ⭐</b></div>
          <div>Akurasi: <b>${acc}% (${cor}/${ans})</b></div>
          <div>Kombo Terbaik: <b>${p.bestStreak || 0}x</b></div>
          <div>Lencana: <b>${unlockedCount}/${badgeDefs.length}</b></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:0.82rem;margin-top:4px">
          <thead>
            <tr style="background:#0f3f59;color:#fff">
              <th style="padding:6px 8px;text-align:left">Materi / Pulau</th>
              <th style="padding:6px 8px;text-align:center">Bintang</th>
              <th style="padding:6px 8px;text-align:center">Benar / Soal</th>
              <th style="padding:6px 8px;text-align:center">Akurasi</th>
              <th style="padding:6px 8px;text-align:left">Status</th>
            </tr>
          </thead>
          <tbody>
            ${an.list.map((t, i) => `
              <tr style="background:${i % 2 ? '#f8fafc' : '#fff'};border-bottom:1px solid #e2e8f0">
                <td style="padding:6px 8px"><b>${t.icon} ${esc(t.title)}</b></td>
                <td style="padding:6px 8px;text-align:center">⭐ ${t.stars}/15</td>
                <td style="padding:6px 8px;text-align:center">${t.answered > 0 ? `${t.correct}/${t.answered}` : '—'}</td>
                <td style="padding:6px 8px;text-align:center"><b>${t.masteryPct !== null ? `${t.masteryPct}%` : '—'}</b></td>
                <td style="padding:6px 8px">${t.masteryPct === null ? 'Belum Dicoba' : (t.masteryPct >= 75 ? 'Tuntas Baik' : (t.masteryPct >= 50 ? 'Cukup, Perlu Latihan' : 'Perlu Penguatan'))}</td>
              </tr>`).join('')}
          </tbody>
        </table>
        <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:#475569;padding-top:6px">
          <span>Topik Terkuat: <b>${an.strongest ? esc(an.strongest.title) : '—'}</b></span>
          <span>Rekomendasi Latihan: <b>${an.weakest ? esc(an.weakest.title) : 'Pertahankan!'}</b></span>
        </div>
      </div>`;
  }

  return `
    <div class="cert-frame">
      <div style="font-size:0.82rem;font-weight:800;letter-spacing:0.14em;color:#b45309">⚓ MATHQUEST: EKSPEDISI KERAJAAN ANGKA ⚓</div>
      <h2 style="font-family:var(--f-display);font-size:1.72rem;color:#78350f;margin:0">🏅 SERTIFIKAT PENGHARGAAN</h2>
      <p style="font-size:0.88rem;color:#5f4e3c;margin:0">Diberikan dengan bangga kepada Penjelajah Matematika:</p>
      <div class="cert-name">${esc(p.name)}</div>
      <div style="font-size:0.88rem;color:#451a03;font-weight:600">
        Kelas: <b>${esc(p.classCode || 'Mandiri')}</b> · Pangkat: <b>${esc(rankName)}</b>
      </div>
      <p style="font-size:0.86rem;color:#3f2e1d;max-width:520px;margin:2px auto;line-height:1.45">
        Atas ketekunan dan keberhasilan dalam ekspedisi pembelajaran Matematika SMP dengan perolehan
        <b>${totalStars}/${maxStars} Bintang</b>, akurasi jawaban <b>${acc}%</b>, penaklukan <b>${conqueredCount}/${islands.length} Pulau</b>, serta <b>${unlockedCount} Lencana Kehormatan</b>.
      </p>
      <div class="cert-stamps">
        ${an.list.map(t => `
          <div class="cert-stamp-cell">
            <b>${t.icon} ${esc(t.title)}</b>
            <div style="color:#5f4e3c">⭐ ${t.stars}/15 · ${t.masteryPct !== null ? `${t.masteryPct}%` : 'Proses'}</div>
          </div>`).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:10px;padding-top:8px;border-top:1.5px dashed #d97706;font-size:0.78rem;color:#5f4e3c">
        <div style="text-align:left">
          <div>Diterbitkan: <b>${dateStr}</b></div>
          <div>Platform: MathQuest Kerajaan Angka</div>
        </div>
        <div style="text-align:right">
          <div style="font-weight:800;color:#78350f">Mayzam Idzhar Hanafi</div>
          <div>Pengembang MathQuest © 2026</div>
        </div>
      </div>
    </div>`;
}

let printModalTargetKey = '';
let printModalKind = 'cert';

function openPrintSheetModal(kind = 'cert', studentKey = '') {
  audio.play('click');
  printModalKind = kind === 'rapor' ? 'rapor' : 'cert';
  printModalTargetKey = studentKey || '';
  $('#print-modal')?.remove();
  const m = document.createElement('div');
  m.id = 'print-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `<div class="panel modal-card" style="max-width:760px;display:grid;gap:12px" id="printBox"></div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  renderPrintPreviewModal();
}

function getPrintProfile() {
  if (printModalTargetKey) {
    const found = teacherStudentsCache.find(s => s.usernameKey === printModalTargetKey);
    if (found) {
      return Object.assign({}, found.progress || {}, {
        name: found.name,
        classCode: found.classCode || found.progress?.classCode || ''
      });
    }
  }
  return state.snapshot();
}

function renderPrintPreviewModal() {
  const box = $('#printBox');
  if (!box) return;
  const profile = getPrintProfile();
  const sheetHtml = buildPrintableSheetHtml(printModalKind, profile);
  let area = $('#mq-print-area');
  if (!area) {
    area = document.createElement('div');
    area.id = 'mq-print-area';
    document.body.appendChild(area);
  }
  area.innerHTML = sheetHtml;

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <h2 style="font-family:var(--f-display);color:#543211;font-size:1.38rem">🖨️ Pratinjau Cetak / Simpan PDF</h2>
      <button class="gbtn gbtn-red gbtn-round" style="width:36px;height:36px" onclick="$('#print-modal')?.remove()">×</button>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="gbtn gbtn-sm ${printModalKind === 'cert' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="printModalKind='cert';audio.play('click');renderPrintPreviewModal()">🏅 Sertifikat Ekspedisi</button>
        <button class="gbtn gbtn-sm ${printModalKind === 'rapor' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="printModalKind='rapor';audio.play('click');renderPrintPreviewModal()">📄 Rapor Hasil Belajar</button>
      </div>
      <button class="gbtn gbtn-green gbtn-sm" onclick="triggerPdfPrint()">🖨️ Cetak / Simpan PDF</button>
    </div>
    <div class="print-preview-wrap">${sheetHtml}</div>
    <small style="color:var(--ink-soft)">💡 Tip: Saat jendela cetak muncul, pilih <b>Simpan sebagai PDF / Save as PDF</b> untuk mengunduh file PDF.</small>`;
}

function triggerPdfPrint() {
  const area = $('#mq-print-area');
  if (area) area.innerHTML = buildPrintableSheetHtml(printModalKind, getPrintProfile());
  audio.play('coin');
  setTimeout(() => window.print(), 80);
}

function renderRapor() {
  const acc = state.totalAnswered > 0 ? Math.round((state.totalCorrect / state.totalAnswered) * 100) : 0;
  const unlockedCount = badgeDefs.filter(b => state.hasBadge(b.id)).length;
  const topicAn = analyzeTopicsForProgress(state.snapshot());
  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="rapor-grid">
        <div class="panel" style="text-align:center;display:grid;justify-items:center;gap:8px">
          ${renderAvatarWithBorder({ photoUrl: state.photoUrl, name: state.name, role: state.role, borderId: state.getBorderId(), size: 112 })}
          <h2 style="font-family:var(--f-display);color:#543211">${esc(state.name)}</h2>
          <b style="color:#0d9488">${state.role === 'teacher' ? 'Akun Guru' : state.rank.name}</b>
          <small style="color:var(--ink-soft)">
            Total Koin: 🪙 ${state.coins} · Kelas: <b>${esc(state.classCode || 'Mandiri')}</b>
          </small>
          <button class="gbtn gbtn-green gbtn-sm gbtn-full" onclick="openPrintSheetModal('cert')">🏅 Cetak Sertifikat / PDF</button>
          <button class="gbtn gbtn-blue gbtn-sm gbtn-full" onclick="openPrintSheetModal('rapor')">📄 Cetak Rapor / PDF</button>
          ${state.role !== 'teacher' ? `<button class="gbtn gbtn-gold gbtn-sm gbtn-full" onclick="openJoinClassModal()">🏫 ${state.classCode ? 'Ganti Kode Kelas' : 'Gabung Kelas Guru'}</button>` : ''}
          <button class="gbtn gbtn-wood gbtn-sm gbtn-full" style="margin-top:4px" onclick="doLogout()">🚪 Keluar Akun</button>
          <button class="gbtn gbtn-red gbtn-sm gbtn-full" onclick="openDeleteAccountModal()">🗑️ Hapus Akun Saya</button>
        </div>

        <div style="display:grid;gap:14px">
          <div class="panel">
            <h3 style="font-family:var(--f-display);color:#543211;margin-bottom:10px">📊 Statistik Belajar</h3>
            <div class="stat-tiles">
              <div class="stat-tile"><b class="tnum">${acc}%</b><span>Akurasi</span></div>
              <div class="stat-tile"><b class="tnum">${state.totalCorrect}</b><span>Jawaban Benar</span></div>
              <div class="stat-tile"><b class="tnum">${state.bestStreak}x</b><span>Kombo Terbaik</span></div>
              <div class="stat-tile"><b class="tnum">${state.getTotalStars()}</b><span>Total Bintang</span></div>
              <div class="stat-tile"><b class="tnum">${(state.escapeCleared || []).length}/3</b><span>Brankas Dibuka</span></div>
              <div class="stat-tile"><b class="tnum">${state.marketServed || 0}</b><span>Pelanggan Pasar</span></div>
            </div>
          </div>

          <div class="panel" style="display:grid;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              <h3 style="font-family:var(--f-display);color:#543211">🧭 Analisis Topik &amp; Rekomendasi</h3>
              ${topicAn.weakest
                ? `<button class="gbtn gbtn-gold gbtn-sm" onclick="openIsland('${topicAn.weakest.id}')">🔬 Latih ${esc(topicAn.weakest.title)}</button>`
                : ''}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <span class="badge-pill">💪 Terkuat: ${topicAn.strongest ? `${topicAn.strongest.icon} ${esc(topicAn.strongest.title)} (${topicAn.strongest.masteryPct}%)` : 'Mulai Misi dulu!'}</span>
              <span class="badge-pill warn">🎯 Fokus Berikutnya: ${topicAn.weakest ? `${topicAn.weakest.icon} ${esc(topicAn.weakest.title)}${topicAn.weakest.masteryPct !== null ? ` (${topicAn.weakest.masteryPct}%)` : ''}` : 'Semua Tuntas!'}</span>
            </div>
            ${renderTopicCardsHtml(topicAn.list, true)}
          </div>

          <div class="panel">
            <h3 style="font-family:var(--f-display);color:#543211;margin-bottom:10px">🏅 Lencana (${unlockedCount}/${badgeDefs.length})</h3>
            <div class="badge-grid">
              ${badgeDefs.map(b => `
                <div class="badge-tile ${state.hasBadge(b.id) ? '' : 'locked'}">
                  <div style="font-size:1.9rem">${b.icon}</div>
                  <b>${b.name}</b>
                  <div style="font-size:0.78rem;color:var(--ink-soft)">${b.description}</div>
                </div>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

// ── Boot & Asset Preloader ────────────────────────────────────────
let secondaryPrefetched = false;
function prefetchRemainingAssets() {
  if (secondaryPrefetched) return;
  secondaryPrefetched = true;
  const extra = [
    'assets/bg-lab.jpg', 'assets/bg-arena.jpg',
    'assets/map-archipelago.jpg', 'assets/map-archipelago-2.jpg',
    'assets/guardian-bulat.jpg', 'assets/guardian-pecahan.jpg', 'assets/guardian-himpunan.jpg', 'assets/guardian-aljabar.jpg',
    'assets/guardian-plsv.jpg', 'assets/guardian-pythagoras.jpg', 'assets/guardian-statistika.jpg',
    'assets/guardian-peluang.jpg', 'assets/guardian-aritmetika.jpg',
    'assets/fighter-hero.png', 'assets/fighter-bulat.png', 'assets/fighter-himpunan.png', 'assets/fighter-aljabar.png',
    'assets/openworld-plaza.jpg', 'assets/mode-escape.jpg', 'assets/mode-market.jpg', 'assets/mode-builder.jpg'
  ];
  setTimeout(() => {
    extra.forEach(src => { const img = new Image(); img.src = src; });
  }, 350);
}
window.prefetchRemainingAssets = prefetchRemainingAssets;

function runPreloader() {
  const bar = $('#loadBar');
  const pct = $('#loadPct');
  const loader = $('#loader');
  // Preload only essential UI textures on boot so opening video does not compete for bandwidth
  const assets = [
    'assets/bg-ocean.jpg', 'assets/ui-panel.png',
    'assets/btn-gold.png', 'assets/btn-blue.png', 'assets/btn-green.png',
    'assets/btn-red.png', 'assets/btn-wood.png', 'assets/btn-round.png',
    'assets/explorer-hero.jpg'
  ];

  let loaded = 0;
  let finished = false;
  const finishLoad = () => {
    if (finished) return;
    finished = true;
    setTimeout(() => {
      loader?.classList.add('done');
      window.prefetchRemainingAssets?.();
    }, 100);
  };

  const step = () => {
    loaded++;
    const p = Math.min(100, Math.round((loaded / assets.length) * 100));
    if (bar) bar.style.width = `${p}%`;
    if (pct) pct.textContent = `${p}%`;
    if (loaded >= assets.length) finishLoad();
  };

  assets.forEach(src => {
    const img = new Image();
    img.onload = step;
    img.onerror = step;
    img.src = src;
  });

  setTimeout(() => {
    if (bar) bar.style.width = '100%';
    if (pct) pct.textContent = '100%';
    finishLoad();
  }, 1200);
}

document.addEventListener('DOMContentLoaded', () => {
  // Setiap kali web di-refresh, bersihkan sesi lokal & semua input agar selalu mulai ulang dari layar login bersih.
  resetAuthForms();
  adminSession = { verified: false, code: '', err: '' };
  if (typeof snakesPvp !== 'undefined') {
    Object.assign(snakesPvp, { roomCode: '', openDuels: [], myDuel: null, lastRollSeq: 0, lastClashSeq: 0, lastTreasureSeq: 0, rewardedId: '', clashReplay: null, error: '' });
  }
  state.load();
  createParticles();
  audio.tryStartBgm('adventure');
  if (typeof refreshClassBank === 'function') refreshClassBank();
  refreshSystemNotices(true);
  runPreloader();
  startPresenceLoop();
  navigate('login');
});

window.addEventListener('pagehide', () => {
  try {
    if (typeof snakesPvp !== 'undefined' && snakesPvp.myDuel?.id && snakesPvp.myDuel.status === 'waiting') {
      if (window.mqApi?.isFirebaseReady?.()) {
        window.mqApi.snakesCancel?.({ duelId: snakesPvp.myDuel.id });
      } else if (navigator.sendBeacon) {
        navigator.sendBeacon(
          '/api/snakes/cancel',
          new Blob([JSON.stringify({ duelId: snakesPvp.myDuel.id })], { type: 'application/json' })
        );
      }
    }
  } catch {}
  if (!state.name || state.accountKey === '__dev_sandbox__' || state.role === 'developer') return;
  try {
    if (window.mqApi?.isFirebaseReady?.()) {
      window.mqApi.pingPresence?.({ name: state.name, accountKey: state.accountKey || '', role: state.role || '', online: false, page: '' });
    } else if (navigator.sendBeacon) {
      navigator.sendBeacon(
        '/api/presence',
        new Blob([JSON.stringify({ name: state.name, accountKey: state.accountKey || '', role: state.role || '', online: false, page: '' })], { type: 'application/json' })
      );
    }
  } catch {}
});

document.addEventListener('visibilitychange', () => {
  audio.handleVisibilityChange(document.hidden);
  if (!document.hidden && state.name) sendPresenceHeartbeat(true);
});

document.addEventListener('keydown', e => {
  const tag = document.activeElement?.tagName;
  if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
    toggleSound();
  }
});
