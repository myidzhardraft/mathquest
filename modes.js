// ═══════════════════════════════════════════════════════════════════
// MathQuest: Ekspedisi Kerajaan Angka
// 3 Mode Tambahan: Escape Room Detektif, Simulasi Pasar, Pembuat Kuis
// ═══════════════════════════════════════════════════════════════════

// ── 5. MODE DETEKTIF / ESCAPE ROOM MATEMATIKA ─────────────────────
let escapeTimers = [];
function stopEscapeTimers() {
  escapeTimers.forEach(id => clearTimeout(id));
  escapeTimers = [];
  if (typeof escapeState !== 'undefined' && escapeState.active && escapeState.status !== 'playing') {
    escapeState.active = false;
  }
}

const ESCAPE_CASES = [
  {
    id: 'vault-compass',
    title: 'Brankas Kompas Emas',
    subtitle: 'Tingkat Pemula · Petunjuk 4 Bab Dasar',
    img: 'assets/mode-escape.jpg',
    reward: 45,
    minReward: 20,
    penalty: 5,
    intro: 'Kapten! Peta Kompas Emas terkunci di dalam brankas kuno ruang bawah tanah. Pecahkan 4 petunjuk di meja detektif untuk menemukan kombinasi 4 digitnya!'
  },
  {
    id: 'vault-crystal',
    title: 'Ruang Rahasia Candi Kristal',
    subtitle: 'Tingkat Menengah · Persentase & Irisan',
    img: 'assets/guardian-himpunan.jpg',
    reward: 65,
    minReward: 25,
    penalty: 6,
    intro: 'Pintu batu Candi Himpunan menyegel permata pengetahuan. Hitung takaran pecahan, suhu gua, dan irisan artefak untuk membuka kuncinya!'
  },
  {
    id: 'vault-master',
    title: 'Gudang Sandi Mahaguru',
    subtitle: 'Tingkat Tantangan · Perkalian Negatif & Komplemen',
    img: 'assets/guardian-aljabar.jpg',
    reward: 90,
    minReward: 35,
    penalty: 8,
    intro: 'Lemari besi Automaton Sandi memiliki kunci angka acak terbaru setiap misi. Gunakan ketelitianmu dan buktikan dirimu Detektif Kerajaan!'
  }
];

let escapeState = {
  active: false,
  caseCfg: null,
  clues: [],
  code: [0, 0, 0, 0],
  activeClue: 0,
  hintsUsed: [false, false, false, false],
  attempts: 0,
  maxAttempts: 6,
  history: [],
  status: 'playing', // 'playing' | 'won' | 'lost'
  feedback: 'Baca Petunjuk #1–#4, putar dial angka brankas, lalu tekan Uji Kode!',
  bannerBonusCoins: 0
};

function generateEscapeClues(caseId) {
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const isHard = caseId === 'vault-master';
  const isMid = caseId === 'vault-crystal';

  // Digit 1: Bilangan Bulat (strictly 1..9)
  let d1 = randInt(1, 9);
  let clue1;
  if (isHard) {
    const p1 = -randInt(2, 4);
    const p2 = -randInt(2, 3);
    const prod = p1 * p2; // 4..12
    d1 = randInt(1, Math.min(9, prod));
    const off = prod - d1;
    clue1 = {
      topic: 'Bilangan Bulat',
      title: 'Termometer & Sandi Perkalian',
      story: `Prasasti besi bertuliskan: (${p1}) × (${p2}) − ${off}. Hasil operasinya adalah Digit ke-1!`,
      hint: `Negatif × Negatif = Positif. Hitung ${p1} × ${p2} = ${prod}, lalu kurangi ${off}.`,
      answer: d1
    };
  } else {
    const a = -randInt(2, 8);
    const b = d1 - a;
    clue1 = {
      topic: 'Bilangan Bulat',
      title: isMid ? 'Kedalaman Gua Kristal' : 'Suhu Ruang Bawah Tanah',
      story: `Termometer gua menunjuk angka ${a}°C. Setelah obor menyala, suhu naik ${b}°C. Angka suhu sekarang menjadi Digit ke-1.`,
      hint: `Mulai dari ${a} di garis bilangan lalu melompat ke kanan (+) sejauh ${b} langkah.`,
      answer: d1
    };
  }

  // Digit 2: Pecahan / Persentase (strictly 1..9)
  let clue2;
  if (isMid || (isHard && Math.random() > 0.45)) {
    const combos = [
      [10, 40, 4], [10, 70, 7], [10, 90, 9],
      [20, 15, 3], [20, 25, 5], [20, 40, 8],
      [25, 16, 4], [25, 24, 6], [25, 32, 8],
      [50, 14, 7], [50, 18, 9], [75, 12, 9]
    ];
    const [pct, base, ans] = pick(combos);
    clue2 = {
      topic: 'Persentase & Pecahan',
      title: 'Porsi Kristal Asli',
      story: `Dari ${base} batu berkilau di meja detektif, tepat ${pct}% di antaranya adalah kunci asli. Banyak kunci asli adalah Digit ke-2.`,
      hint: `Hitung (${pct}/100) × ${base}. Misalnya 25% sama dengan 1/4 bagian.`,
      answer: ans
    };
  } else {
    const combos = [
      [1, 2, 3, 6], [1, 2, 4, 8], [3, 4, 3, 4], [3, 4, 6, 8], [3, 4, 9, 12],
      [2, 3, 4, 6], [2, 3, 6, 9], [2, 5, 4, 10], [3, 5, 6, 10], [5, 6, 5, 6]
    ];
    const [num, den, ans, total] = pick(combos);
    clue2 = {
      topic: 'Pecahan',
      title: 'Timbangan Keping Giok',
      story: `Ada ${total} keping giok di peti perak, tetapi hanya ${num}/${den} bagian yang bermagnet. Jumlah keping bermagnet adalah Digit ke-2.`,
      hint: `Bagilah ${total} dengan penyebut ${den}, lalu kalikan pembilang ${num}.`,
      answer: ans
    };
  }

  // Digit 3: Himpunan (strictly 1..7)
  let clue3;
  if (isHard) {
    const d3 = randInt(2, 6);
    const univ = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const shuffled = shuffle(univ);
    const inA = shuffled.slice(0, 9 - d3).sort((x, y) => x - y);
    clue3 = {
      topic: 'Himpunan',
      title: 'Kode Komplemen Candi',
      story: `Diketahui Semesta S = {1, 2, 3, 4, 5, 6, 7, 8, 9} dan himpunan A = {${inA.join(', ')}}. Banyak anggota komplemen n(Aᶜ) adalah Digit ke-3.`,
      hint: `Hitung ada berapa angka di S = {1..9} yang TIDAK terdapat di dalam A.`,
      answer: d3
    };
  } else {
    const d3 = randInt(2, 5);
    const pool = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const common = pool.slice(0, d3);
    const onlyA = pool.slice(d3, d3 + 2);
    const onlyB = pool.slice(d3 + 2, d3 + 4);
    const setA = [...common, ...onlyA].sort((x, y) => x - y);
    const setB = [...common, ...onlyB].sort((x, y) => x - y);
    clue3 = {
      topic: 'Himpunan',
      title: 'Irisan Dua Lingkaran',
      story: `Pada dinding terdapat himpunan A = {${setA.join(', ')}} dan B = {${setB.join(', ')}}. Banyak anggota irisan n(A ∩ B) adalah Digit ke-3!`,
      hint: `Daftar angka yang muncul di himpunan A sekaligus himpunan B, lalu hitung jumlah angkanya.`,
      answer: d3
    };
  }

  // Digit 4: Aljabar (strictly 1..9)
  const d4 = randInt(1, 9);
  const coef = randInt(2, isHard ? 6 : 4);
  const cnst = randInt(1, 9);
  const rhs = coef * d4 + cnst;
  const clue4 = {
    topic: 'Bentuk Aljabar',
    title: 'Ukiran Kunci Variabel X',
    story: `Ukiran mekanik di gagang brankas tertulis: ${coef}x + ${cnst} = ${rhs}. Nilai x yang menyeimbangkannya adalah Digit ke-4!`,
    hint: `Kurangi ${rhs} dengan ${cnst} terlebih dahulu (${rhs - cnst}), lalu bagi dengan ${coef}.`,
    answer: d4
  };

  return [clue1, clue2, clue3, clue4];
}

function startEscapeCase(caseId) {
  stopEscapeTimers();
  const cfg = ESCAPE_CASES.find(c => c.id === caseId) || ESCAPE_CASES[0];
  escapeState = {
    active: true,
    caseCfg: cfg,
    clues: generateEscapeClues(cfg.id),
    code: [0, 0, 0, 0],
    activeClue: 0,
    hintsUsed: [false, false, false, false],
    attempts: 0,
    maxAttempts: 6,
    history: [],
    status: 'playing',
    feedback: 'Klik tombol ▲/▼ pada dial brankas atau isi tiap petunjuk untuk membuka kunci!',
    bannerBonusCoins: 0
  };
  audio.play('click');
  navigate('escape');
}

function stepEscapeDial(idx, delta) {
  if (!escapeState.active || escapeState.status !== 'playing') return;
  escapeState.code[idx] = (escapeState.code[idx] + delta + 10) % 10;
  escapeState.activeClue = idx;
  audio.play('click');
  renderEscapeRoom();
}

function setEscapeDial(idx, val) {
  if (!escapeState.active || escapeState.status !== 'playing') return;
  const n = Math.max(0, Math.min(9, parseInt(val, 10) || 0));
  escapeState.code[idx] = n;
  audio.play('click');
  renderEscapeRoom();
}

function revealEscapeHint(idx) {
  if (!escapeState.active || escapeState.status !== 'playing') return;
  escapeState.hintsUsed[idx] = true;
  audio.play('coin');
  renderEscapeRoom();
}

function submitEscapeCode() {
  const es = escapeState;
  if (!es.active || es.status !== 'playing') return;
  es.attempts++;
  const target = es.clues.map(c => c.answer);
  let exact = 0;
  for (let i = 0; i < 4; i++) {
    if (es.code[i] === target[i]) exact++;
  }
  es.history.unshift({ attempt: es.attempts, code: [...es.code], exact });

  if (exact === 4) {
    es.status = 'won';
    const firstClear = !Array.isArray(state.escapeCleared) || !state.escapeCleared.includes(es.caseCfg.id);
    const fullReward = Math.max(es.caseCfg.minReward || 20, es.caseCfg.reward - (es.attempts - 1) * (es.caseCfg.penalty || 5));
    const reward = firstClear ? fullReward : Math.max(10, Math.round(fullReward * 0.35));
    es.bannerBonusCoins = reward;
    es.feedback = `🔓 BRANKAS TERBUKA! Kombinasi ${target.join(' - ')} tepat! Kamu meraih 🪙 +${reward} Koin${firstClear ? '' : ' (Hadiah Ulang)'}!`;
    state.totalAnswered += 4;
    state.totalCorrect += 4;
    state.addCoins(reward);
    state.markEscapeCleared(es.caseCfg.id);
    audio.play('victory');
    createConfetti(42);
  } else if (es.attempts >= es.maxAttempts) {
    es.status = 'lost';
    es.feedback = `🚨 Alarm Brankas Berbunyi! Kombinasi yang benar adalah ${target.join(' - ')}. Ayo ulangi kasus dengan soal baru!`;
    state.totalAnswered += 1;
    state.save('Escape Room Detektif');
    audio.play('wrong');
  } else {
    es.feedback = `🔍 Hasil Uji #${es.attempts}: ${exact} dari 4 digit sudah tepat posisi! Periksa kembali petunjuk yang masih ragu.`;
    audio.play('wrong');
  }
  renderEscapeRoom();
}

function renderEscapeRoom() {
  if (!escapeState.active) {
    const clearedList = state.escapeCleared || [];
    app().innerHTML = `
      <div class="wrap">
        ${navBar()}
        <h1 class="gh white" style="font-size:clamp(1.7rem,4vw,2.4rem);margin-bottom:10px">🔐 Mode Detektif: Escape Room</h1>
        <div class="duel-lobby-grid">
          <div class="panel" style="display:grid;gap:12px">
            <img src="assets/mode-escape.jpg" alt="Brankas Detektif" style="width:100%;height:175px;object-fit:cover;border-radius:12px;border:3px solid #8a5624">
            <h2 style="font-family:var(--f-display);color:#543211">Pilih Kasus Misteri Brankas</h2>
            ${ESCAPE_CASES.map(c => {
              const cleared = clearedList.includes(c.id);
              return `
                <div class="duel-bot-row">
                  <img class="portrait-medallion" src="${c.img}" alt="${esc(c.title)}">
                  <div style="flex:1">
                    <b style="font-size:1.05rem;color:#543211">${esc(c.title)} ${cleared ? '✅' : ''}</b>
                    <div style="font-size:0.84rem;color:var(--ink-soft)">${esc(c.subtitle)} · Hadiah hingga 🪙 ${c.reward}</div>
                  </div>
                  <button class="gbtn gbtn-gold gbtn-sm" onclick="startEscapeCase('${c.id}')">🔎 Selidiki</button>
                </div>`;
            }).join('')}
          </div>

          <div class="panel" style="display:grid;gap:10px">
            <h2 style="font-family:var(--f-display);color:#543211">Cara Kerja Detektif Brankas</h2>
            <ul style="padding-left:20px;display:grid;gap:7px;font-size:0.93rem">
              <li>Setiap brankas dilindungi <b>4 digit kunci rahasia (0–9)</b>.</li>
              <li>Digit 1 sampai 4 tersembunyi di balik teka-teki cerita <b>Bilangan Bulat, Pecahan, Himpunan, dan Aljabar</b>.</li>
              <li>Putar dial kombinasi emas untuk menyusun kode, lalu tekan <b>🔓 Uji Kode Brankas</b> (maksimal 6 kali percobaan).</li>
              <li>Sistem pemindaian memberi tahu berapa digit yang posisinya sudah benar tanpa langsung membocorkan angka!</li>
            </ul>
            <div style="padding:10px 12px;border-radius:10px;background:#fef3c7;border:2px solid #d97706;font-weight:700;color:#78350f">
              🏆 Kasus Terpecahkan: ${clearedList.length}/${ESCAPE_CASES.length} Brankas
            </div>
          </div>
        </div>
      </div>`;
    return;
  }

  const es = escapeState;
  const active = es.clues[es.activeClue] || es.clues[0];

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="escape-grid">
        <!-- Left: Visual Vault & 4 Brass Combination Dials -->
        <section class="panel" style="display:grid;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div style="display:grid;gap:6px">
              <h2 class="gh wood" style="font-size:1.55rem">🔐 ${esc(es.caseCfg.title)}</h2>
              <small style="color:var(--ink-soft);font-weight:600">Percobaan: <b class="tnum">${es.attempts}/${es.maxAttempts}</b></small>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮 Kalkulator</button>
              <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Escape Room')">✏️ Kertas Hitung</button>
              <button class="gbtn gbtn-red gbtn-sm" onclick="escapeState.active=false;renderEscapeRoom()">↩️ Pilih Kasus</button>
            </div>
          </div>

          <div class="vault-stage ${es.status === 'won' ? 'unlocked' : ''}">
            <img class="vault-bg" src="${es.caseCfg.img}" alt="${esc(es.caseCfg.title)}">
            <div class="vault-overlay">
              <div class="vault-badge">${es.status === 'won' ? '🔓 BRANKAS TERBUKA!' : (es.status === 'lost' ? '🚨 TERKUNCI' : '🔒 MASUKKAN KOMBINASI 4 DIGIT')}</div>
              <div class="vault-dials">
                ${es.code.map((dig, i) => `
                  <div class="vault-dial ${es.activeClue === i ? 'focus' : ''}">
                    <button class="dial-step" onclick="stepEscapeDial(${i}, 1)" ${es.status !== 'playing' ? 'disabled' : ''}>▲</button>
                    <button class="dial-face tnum" onclick="escapeState.activeClue=${i};audio.play('click');renderEscapeRoom()" title="Klik untuk lihat Petunjuk #${i + 1}">
                      <span>#${i + 1}</span>
                      <b>${dig}</b>
                    </button>
                    <button class="dial-step" onclick="stepEscapeDial(${i}, -1)" ${es.status !== 'playing' ? 'disabled' : ''}>▼</button>
                  </div>`).join('')}
              </div>
            </div>
          </div>

          <div class="explain-box ${es.status === 'lost' ? 'wrong' : ''}" style="font-weight:600">
            ${esc(es.feedback)}
          </div>

          ${es.status === 'playing'
            ? `<button class="gbtn gbtn-gold gbtn-lg gbtn-full" onclick="submitEscapeCode()">🔓 Uji Kode Brankas Sekarang!</button>`
            : `<div style="display:flex;gap:10px;flex-wrap:wrap">
                 <button class="gbtn gbtn-green" style="flex:1" onclick="startEscapeCase('${es.caseCfg.id}')">🔄 Main Ulang (Kode Baru)</button>
                 <button class="gbtn gbtn-gold" style="flex:1" onclick="escapeState.active=false;renderEscapeRoom()">🗺️ Daftar Kasus Lain</button>
               </div>`}

          ${es.history.length ? `
            <div style="border-top:2px solid #dec394;padding-top:8px">
              <small style="font-weight:700;color:#543211">📜 Log Pemindaian Kunci:</small>
              <div style="display:grid;gap:4px;margin-top:4px;max-height:110px;overflow-y:auto">
                ${es.history.map(h => `
                  <div class="ow-live-row tnum" style="padding:5px 10px;font-size:0.84rem">
                    <span>Uji #${h.attempt}: <b>[ ${h.code.join(' · ')} ]</b></span>
                    <b style="color:${h.exact === 4 ? '#15803d' : '#b45309'}">${h.exact}/4 digit tepat</b>
                  </div>`).join('')}
              </div>
            </div>` : ''}
        </section>

        <!-- Right: 4 Detective Clues + Quick Digit Pad -->
        <aside class="panel" style="display:grid;gap:12px;min-width:0">
          <h3 style="font-family:var(--f-display);color:#543211;font-size:1.35rem">🔎 Berkas Petunjuk Detektif</h3>
          <p style="font-size:0.88rem;color:var(--ink-soft)">${esc(es.caseCfg.intro)}</p>

          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px">
            ${es.clues.map((cl, i) => `
              <button class="gbtn gbtn-sm ${es.activeClue === i ? 'gbtn-gold' : 'gbtn-wood'}"
                style="--cap:10px;padding:4px 4px 6px;min-width:0;font-size:0.82rem"
                onclick="escapeState.activeClue=${i};audio.play('click');renderEscapeRoom()">
                #${i + 1} (${es.code[i]})
              </button>`).join('')}
          </div>

          <div style="padding:12px;border-radius:12px;background:#fffdf7;border:2.5px solid #c9a66b;display:grid;gap:10px;min-width:0">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="badge-pill">Digit #${es.activeClue + 1} · ${esc(active.topic)}</span>
              <b style="color:#543211">${esc(active.title)}</b>
            </div>
            <div class="q-box" style="font-size:1.03rem">${formatMathHTML(active.story)}</div>

            <div>
              <small style="display:block;font-weight:700;color:#5f4e3c;margin-bottom:6px">Pilih Angka untuk Digit #${es.activeClue + 1}:</small>
              <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">
                ${[0,1,2,3,4,5,6,7,8,9].map(d => `
                  <button class="gbtn gbtn-sm ${es.code[es.activeClue] === d ? 'gbtn-green' : 'gbtn-wood'}"
                    style="--cap:8px;padding:4px 2px 6px;min-width:0"
                    ${es.status !== 'playing' ? 'disabled' : ''}
                    onclick="setEscapeDial(${es.activeClue}, ${d})">${d}</button>`).join('')}
              </div>
            </div>

            ${es.hintsUsed[es.activeClue]
              ? `<div style="padding:9px 11px;border-radius:9px;background:#fef3c7;border:2px solid #f59e0b;font-size:0.88rem">
                   💡 <b>Petunjuk Detektif:</b> ${formatMathHTML(active.hint)}
                 </div>`
              : `<button class="gbtn gbtn-sm" onclick="revealEscapeHint(${es.activeClue})">💡 Intip Cara Hitung Digit #${es.activeClue + 1}</button>`}
          </div>
        </aside>
      </div>
    </div>`;
}

// ── 6. SIMULASI PASAR & PEDAGANG PULAU (Applied Math Merchant) ────
let marketTimer = null;
let marketAnim = {
  rafId: null,
  enterStartMs: 0,
  scanStartMs: 0,
  txStartMs: 0,
  txOk: false,
  goodIcon: '🍟',
  goodName: 'Keripik Renyah',
  spriteCache: {}
};

function getMarketSprite(src) {
  if (!src) return null;
  if (!marketAnim.spriteCache[src]) {
    const im = new Image();
    im.src = src;
    marketAnim.spriteCache[src] = im;
  }
  return marketAnim.spriteCache[src];
}
getMarketSprite('assets/bg-kasir-3d.jpg');
getMarketSprite('assets/kasir-cashier-3d.png');
getMarketSprite('assets/kasir-customer-3d.png');

function triggerMarketScan(playSound = false) {
  marketAnim.scanStartMs = performance.now();
  if (playSound) audio.play('click');
}

function stopMarketClockOnly() {
  if (marketTimer) { clearInterval(marketTimer); marketTimer = null; }
}

function stopMarketTimers() {
  stopMarketClockOnly();
  if (marketAnim.rafId) { cancelAnimationFrame(marketAnim.rafId); marketAnim.rafId = null; }
  if (typeof marketState !== 'undefined' && marketState.active && marketState.finished) {
    marketState.active = false;
  }
}

const MARKET_CUSTOMERS = [
  { name: 'Ibu Sari & Adik', img: 'assets/kasir-customer-3d.png', sprite: 'assets/kasir-customer-3d.png' },
  { name: 'Kak Nisa', img: 'assets/companion-front.png', sprite: 'assets/companion-front.png' },
  { name: 'Mas Bima', img: 'assets/hero-front.png', sprite: 'assets/hero-front.png' },
  { name: 'Ibu Rina & Adik', img: 'assets/kasir-customer-3d.png', sprite: 'assets/kasir-customer-3d.png' },
  { name: 'Kak Raka', img: 'assets/hero-front.png', sprite: 'assets/hero-front.png' }
];
const MARKET_GOODS = [
  { name: 'Keripik Renyah', icon: '🍟', pkgColor: '#dc2626', accent: '#fde047', kind: 'pouch' },
  { name: 'Teh Botol Segar', icon: '🧋', pkgColor: '#b45309', accent: '#fef3c7', kind: 'bottle' },
  { name: 'Mi Cup Hangat', icon: '🍜', pkgColor: '#ea580c', accent: '#fef08a', kind: 'cup' },
  { name: 'Roti Croissant', icon: '🥐', pkgColor: '#9a5b13', accent: '#fde68a', kind: 'box' },
  { name: 'Jeruk Manis Segar', icon: '🍊', pkgColor: '#f97316', accent: '#ecfccb', kind: 'fruit' }
];

let marketState = {
  active: false,
  relaxedMode: false,
  customerIdx: 0,
  totalCustomers: 5,
  reputation: 5,
  profit: 0,
  servedOk: 0,
  current: null,
  inputVal: '',
  trayCoins: [],
  timeLeftMs: 45000,
  maxTimeMs: 45000,
  feedback: null, // { ok, msg }
  finished: false,
  rewardSaved: false
};

function generateMarketCustomer(idx) {
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const npc = MARKET_CUSTOMERS[idx % MARKET_CUSTOMERS.length];
  const g1 = MARKET_GOODS[idx % MARKET_GOODS.length];
  const g2 = MARKET_GOODS[(idx + 2) % MARKET_GOODS.length];

  const types = ['pecahan', 'persen', 'kembalian'];
  const type = types[idx % types.length];

  if (type === 'pecahan') {
    const combos = [
      [1, 2, 16, 8], [1, 2, 24, 12], [1, 4, 20, 5], [3, 4, 20, 15], [3, 4, 32, 24],
      [2, 3, 18, 12], [2, 5, 25, 10], [3, 5, 30, 18], [4, 5, 25, 20]
    ];
    const [num, den, unitPrice, ans] = pick(combos);
    return {
      type, npc, goodIcon: g1.icon, goodName: g1.name, goodMeta: g1,
      title: '⚖️ Timbangan Takaran Pecahan',
      dialogue: `"Permisi pedagang! Saya ingin membeli ${num}/${den} kg ${g1.name}. Kalau 1 kg harganya ${unitPrice} 🪙, berapa total yang harus saya bayar?"`,
      receipt: [
        { label: 'Barang', val: `${g1.icon} ${g1.name}` },
        { label: 'Takaran Dibeli', val: `${num}/${den} kg` },
        { label: 'Harga per 1 kg', val: `🪙 ${unitPrice}` }
      ],
      prompt: 'Masukkan Total Tagihan (Koin):',
      answer: ans,
      explain: `(${num}/${den}) × ${unitPrice} = ${ans} Koin.`
    };
  }

  if (type === 'persen') {
    const promos = [
      [40, 10, 36], [60, 10, 54], [80, 25, 60], [100, 25, 75],
      [50, 20, 40], [100, 20, 80], [80, 50, 40], [120, 25, 90]
    ];
    const [basePrice, pct, ans] = pick(promos);
    return {
      type, npc, goodIcon: g1.icon, goodName: g1.name, goodMeta: g1,
      title: '🏷️ Promo Diskon Minimarket',
      dialogue: `"Wah ${g1.name} sedang diskon ${pct}% ya! Harga normalnya ${basePrice} 🪙. Jadi saya cukup bayar berapa nih?"`,
      receipt: [
        { label: 'Barang', val: `${g1.icon} ${g1.name}` },
        { label: 'Harga Normal', val: `🪙 ${basePrice}` },
        { label: 'Diskon Kios', val: `-${pct}%` }
      ],
      prompt: 'Masukkan Harga Setelah Diskon (Koin):',
      answer: ans,
      explain: `Diskon ${pct}% × ${basePrice} = ${(basePrice * pct) / 100}. Harga bayar = ${basePrice} − ${(basePrice * pct) / 100} = ${ans} Koin.`
    };
  }

  // Kembalian (Cash Register Drawer!)
  const qty = randInt(2, 4);
  const p1 = randInt(5, 13);
  const p2 = randInt(4, 11);
  const total = qty * p1 + p2;
  const paid = total < 20 ? 20 : (total < 50 ? 50 : 100);
  const ans = paid - total;
  return {
    type, npc, goodIcon: g1.icon, goodName: g1.name, goodMeta: g1,
    title: '🪙 Mesin Kasir Kembalian',
    dialogue: `"Saya ambil ${qty} ${g1.name} dan 1 ${g2.name}. Ini uang saya 🪙 ${paid}, tolong siapkan kembaliannya pas ya!"`,
    receipt: [
      { label: `${g1.icon} ${qty} × ${g1.name}`, val: `@ 🪙 ${p1}` },
      { label: `${g2.icon} 1 × ${g2.name}`, val: `🪙 ${p2}` },
      { label: 'Uang Pelanggan', val: `💵 🪙 ${paid}` }
    ],
    prompt: 'Klik keping koin di laci kasir hingga jumlah kembaliannya PAS:',
    answer: ans,
    explain: `Total belanja = (${qty} × ${p1}) + ${p2} = ${total}. Kembalian = ${paid} − ${total} = ${ans} Koin.`
  };
}

function startMarketShift(relaxed = false) {
  stopMarketTimers();
  const firstCust = generateMarketCustomer(0);
  marketAnim.enterStartMs = performance.now();
  marketAnim.scanStartMs = marketAnim.enterStartMs + 350;
  marketAnim.txStartMs = 0;
  marketAnim.goodIcon = firstCust.goodIcon || '🧀';
  marketAnim.goodName = firstCust.goodName || 'Dagangan';
  marketState = {
    active: true,
    relaxedMode: relaxed,
    customerIdx: 0,
    totalCustomers: 5,
    reputation: 5,
    profit: 0,
    servedOk: 0,
    current: firstCust,
    inputVal: '',
    trayCoins: [],
    timeLeftMs: 45000,
    maxTimeMs: 45000,
    feedback: null,
    finished: false,
    rewardSaved: false
  };
  audio.play('click');
  navigate('market');
  startMarketClock();
}

function startMarketClock() {
  stopMarketClockOnly();
  if (!marketState.active || marketState.relaxedMode || marketState.finished || marketState.feedback) return;
  let last = performance.now();
  marketTimer = setInterval(() => {
    if (currentPage !== 'market' || !marketState.active || marketState.finished || marketState.feedback) {
      stopMarketClockOnly();
      return;
    }
    const now = performance.now();
    const dt = now - last;
    last = now;
    marketState.timeLeftMs = Math.max(0, marketState.timeLeftMs - dt);
    const bar = $('#mktTimerFill');
    const txt = $('#mktTimerTxt');
    if (bar) bar.style.width = `${Math.round((marketState.timeLeftMs / marketState.maxTimeMs) * 100)}%`;
    if (txt) txt.textContent = `${Math.ceil(marketState.timeLeftMs / 1000)}d`;
    if (marketState.timeLeftMs <= 0) {
      stopMarketTimers();
      handleMarketSubmit(true);
    }
  }, 180);
}

function marketKeyPress(ch) {
  if (!marketState.active || marketState.feedback) return;
  if (ch === 'C') marketState.inputVal = '';
  else if (ch === 'B') marketState.inputVal = marketState.inputVal.slice(0, -1);
  else if (marketState.inputVal.length < 4) marketState.inputVal += ch;
  audio.play('click');
  renderMarketSim();
}

function marketAddCoin(val) {
  if (!marketState.active || marketState.feedback) return;
  if (marketState.trayCoins.length < 18) marketState.trayCoins.push(val);
  triggerMarketScan(false);
  audio.play('coin');
  renderMarketSim();
}
function marketPopCoin() {
  if (!marketState.active || marketState.feedback) return;
  marketState.trayCoins.pop();
  audio.play('click');
  renderMarketSim();
}
function marketClearCoins() {
  if (!marketState.active || marketState.feedback) return;
  marketState.trayCoins = [];
  audio.play('click');
  renderMarketSim();
}

function handleMarketSubmit(timedOut = false) {
  const ms = marketState;
  if (!ms.active || ms.feedback || !ms.current) return;
  stopMarketTimers();

  const cur = ms.current;
  const given = cur.type === 'kembalian'
    ? ms.trayCoins.reduce((a, b) => a + b, 0)
    : (parseInt(ms.inputVal, 10) || 0);

  const ok = !timedOut && given === cur.answer;
  state.totalAnswered++;
  marketAnim.txStartMs = performance.now();
  marketAnim.txOk = ok;
  if (ok) {
    state.totalCorrect++;
    ms.servedOk++;
    const bonus = ms.relaxedMode ? 6 : 8 + Math.floor(ms.timeLeftMs / 7500);
    ms.profit += bonus;
    ms.feedback = { ok: true, msg: `✅ Tepat! Pelanggan senang (+🪙 ${bonus} Laba). ${cur.explain}` };
    audio.play('correct');
    createConfetti(14);
  } else {
    ms.reputation = Math.max(1, ms.reputation - 1);
    const reason = timedOut ? '⏰ Waktu tunggu pelanggan habis!' : `❌ Hitungan belum pas (kamu isi ${given}, seharusnya ${cur.answer}).`;
    ms.feedback = { ok: false, msg: `${reason} ${cur.explain}` };
    audio.play('wrong');
  }
  state.save('Simulasi Pasar Pulau');
  renderMarketSim();
}

function nextMarketCustomer() {
  const ms = marketState;
  if (!ms.active) return;
  ms.customerIdx++;
  ms.feedback = null;
  ms.inputVal = '';
  ms.trayCoins = [];
  if (ms.customerIdx >= ms.totalCustomers) {
    ms.finished = true;
    if (!ms.rewardSaved) {
      ms.rewardSaved = true;
      const totalEarned = ms.profit + (ms.servedOk === ms.totalCustomers ? 12 : 0);
      state.addCoins(totalEarned);
      state.recordMarketShift(ms.servedOk, totalEarned);
      audio.play('victory');
      createConfetti(36);
    }
    renderMarketSim();
    return;
  }
  ms.current = generateMarketCustomer(ms.customerIdx);
  marketAnim.enterStartMs = performance.now();
  marketAnim.scanStartMs = marketAnim.enterStartMs + 350;
  marketAnim.txStartMs = 0;
  marketAnim.goodIcon = ms.current.goodIcon || '🧀';
  marketAnim.goodName = ms.current.goodName || 'Dagangan';
  ms.timeLeftMs = ms.maxTimeMs;
  audio.play('click');
  renderMarketSim();
  startMarketClock();
}

function drawMarketCharacter(ctx, img, x, floorY, height, facing, opts = {}) {
  const { bob = 0, rot = 0, scale = 1, shadowW = 46, showShadow = true } = opts;
  ctx.save();
  ctx.translate(x, floorY + bob);
  if (showShadow) {
    ctx.fillStyle = 'rgba(10, 22, 34, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, -bob, shadowW * scale, 9 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(rot);
  ctx.scale(facing * scale, scale);
  if (img && img.complete && img.naturalWidth > 0) {
    const w = (img.naturalWidth / img.naturalHeight) * height;
    ctx.drawImage(img, -w / 2, -height, w, height);
  }
  ctx.restore();
}

function drawMarketSpeechBubble(ctx, cx, topY, txt, isOk, isErr) {
  ctx.save();
  ctx.font = '700 12px Fredoka, sans-serif';
  const w = Math.max(108, ctx.measureText(txt).width + 20);
  const h = 24;
  const x = cx - w / 2;
  const y = topY;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = isOk ? 'rgba(220, 252, 231, 0.96)' : (isErr ? 'rgba(254, 226, 226, 0.96)' : 'rgba(255, 253, 247, 0.95)');
  ctx.strokeStyle = isOk ? '#16a34a' : (isErr ? '#dc2626' : '#c98a3b');
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.fillStyle = isOk ? '#14532d' : (isErr ? '#991b1b' : '#4a2c10');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, cx, y + h / 2 + 1);
  ctx.restore();
}

function drawMarket3DBeltItem(ctx, x, y, meta, icon, pulse) {
  ctx.save();
  ctx.translate(x, y);
  // Contact shadow on conveyor belt
  ctx.fillStyle = 'rgba(6, 12, 20, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const col = meta?.pkgColor || '#dc2626';
  const acc = meta?.accent || '#fde047';
  const kind = meta?.kind || 'pouch';
  ctx.translate(0, Math.sin(pulse) * 1.4);

  // 3D-shaded convenience-store product packaging + icon highlight
  const g = ctx.createLinearGradient(-18, -32, 18, 12);
  g.addColorStop(0, col);
  g.addColorStop(1, '#1e293b');
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.5;

  if (kind === 'bottle') {
    ctx.beginPath();
    ctx.roundRect(-11, -30, 22, 42, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = acc;
    ctx.fillRect(-10, -14, 20, 12);
  } else if (kind === 'cup') {
    ctx.beginPath();
    ctx.moveTo(-16, -24); ctx.lineTo(16, -24); ctx.lineTo(12, 12); ctx.lineTo(-12, 12); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = acc;
    ctx.fillRect(-17, -28, 34, 6);
  } else {
    ctx.beginPath();
    ctx.roundRect(-18, -30, 36, 42, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.roundRect(-14, -22, 28, 18, 5);
    ctx.fill();
  }

  ctx.font = '20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon || '🍟', 0, -10);
  ctx.restore();
}

function drawRupiahBill(ctx, x, y, angle, scale, isPink = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale * 0.72);
  ctx.fillStyle = isPink ? '#f472b6' : '#38bdf8';
  ctx.strokeStyle = isPink ? '#be185d' : '#0369a1';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-18, -9, 36, 18, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(-6, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '800 7px monospace';
  ctx.fillStyle = isPink ? '#831843' : '#0c4a6e';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(isPink ? '100K' : '50K', 15, 0);
  ctx.restore();
}

function drawMarketStage(canvas, nowMs) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const ms = marketState;
  const cur = ms.current;
  if (!cur) return;

  const tSec = nowMs / 1000;
  const enterT = Math.min(1, Math.max(0, (nowMs - (marketAnim.enterStartMs || nowMs)) / 650));
  const easeOut = 1 - Math.pow(1 - enterT, 3);
  const txAge = marketAnim.txStartMs ? (nowMs - marketAnim.txStartMs) / 1000 : 99;
  const scanAge = marketAnim.scanStartMs ? (nowMs - marketAnim.scanStartMs) / 1000 : 99;

  // Gentle shake on wrong calculation
  let sx = 0, sy = 0;
  if (txAge < 0.45 && !marketAnim.txOk) sx = Math.sin(txAge * 45) * 4;

  // Smooth 3D minimarket camera parallax sway & scale box for 1344x756 scene
  const parX = Math.sin(tSec * 0.7) * 5;
  const bgW = W + 16;
  const bgH = (756 / 1344) * bgW;
  const bgX = -8 + parX;
  const bgY = Math.round((H - bgH) * 0.68);
  const uX = u => bgX + u * bgW;
  const vY = v => bgY + v * bgH;

  ctx.save();
  ctx.translate(sx, sy);

  // Layer 0: 3D Pixar Indonesian Minimarket Backdrop
  const bg = getMarketSprite('assets/bg-kasir-3d.jpg');
  if (bg && bg.complete && bg.naturalWidth > 0) {
    ctx.drawImage(bg, bgX, bgY, bgW, bgH);
  } else {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, W, H);
  }

  // Layer 1: 3D Male Kasir behind the counter (facing left toward buyer)
  const cashierSprite = getMarketSprite('assets/kasir-cashier-3d.png');
  const cashierHappy = (txAge < 1.0 && marketAnim.txOk) ? -Math.abs(Math.sin(txAge * 7.5)) * 11 : 0;
  const scanDip = scanAge < 0.65 ? Math.sin((scanAge / 0.65) * Math.PI) * 5 : 0;
  const cashierX = uX(0.668);
  const cashierFloorY = vY(0.818);
  const cashierH = bgH * 0.59;
  drawMarketCharacter(ctx, cashierSprite, cashierX, cashierFloorY, cashierH, 1, {
    bob: Math.sin(tSec * 2.3) * 2.2 + cashierHappy + scanDip,
    rot: (scanAge < 0.65 ? -0.04 * Math.sin((scanAge / 0.65) * Math.PI) : 0) + Math.sin(tSec * 1.6) * 0.012,
    showShadow: false
  });

  // Layer 2: Foreground Checkout Counter & POS Hardware Mask (authentic 3D occlusion!)
  if (bg && bg.complete && bg.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(uX(0.265), vY(1.0));
    ctx.lineTo(uX(0.265), vY(0.630));
    ctx.lineTo(uX(0.495), vY(0.618));
    ctx.lineTo(uX(0.528), vY(0.515));
    ctx.lineTo(uX(0.635), vY(0.525));
    ctx.lineTo(uX(0.642), vY(0.665));
    ctx.lineTo(uX(0.715), vY(0.678));
    ctx.lineTo(uX(0.755), vY(0.640));
    ctx.lineTo(uX(0.815), vY(0.645));
    ctx.lineTo(uX(0.895), vY(0.715));
    ctx.lineTo(uX(0.925), vY(1.0));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(bg, bgX, bgY, bgW, bgH);
    ctx.restore();
  }

  // Layer 3: Live Green LED POS Customer Display Screen Overlay (no spoiler!)
  const dispX = uX(0.500), dispY = vY(0.674), dispW = bgW * 0.058, dispH = bgH * 0.058;
  ctx.save();
  ctx.translate(dispX + dispW / 2, dispY + dispH / 2);
  ctx.rotate(-0.04);
  ctx.fillStyle = '#052e16';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-dispW / 2, -dispH / 2, dispW, dispH, 3);
  ctx.fill();
  ctx.stroke();
  const shownVal = ms.feedback
    ? (ms.feedback.ok ? 'LUNAS' : 'CEK!')
    : (cur.type === 'kembalian' ? `${ms.trayCoins.reduce((a, b) => a + b, 0)}` : `${ms.inputVal || '0'}`);
  ctx.font = '800 10px monospace';
  ctx.fillStyle = ms.feedback?.ok === false ? '#fb923c' : '#4ade80';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shownVal.slice(0, 6), 0, 1);
  ctx.restore();

  // Layer 4: Conveyor Belt Sliding 3D Minimarket Item
  const beltSlideT = Math.min(1, enterT * 1.15);
  const itemX = uX(0.315 + 0.11 * easeOut * beltSlideT);
  const itemY = vY(0.635 - 0.015 * easeOut);
  drawMarket3DBeltItem(ctx, itemX, itemY, cur.goodMeta, cur.goodIcon, tSec * 3.2);

  // Layer 5: Red Barcode Laser Scanner Beam (sweeps onto conveyor item!)
  if (scanAge >= 0 && scanAge < 0.72) {
    const sweep = Math.sin((scanAge / 0.72) * Math.PI);
    const beamX = itemX + Math.sin(scanAge * 26) * 9;
    const gunX = uX(0.558), gunY = vY(0.468);
    ctx.save();
    const beamGrad = ctx.createLinearGradient(gunX, gunY, beamX, itemY);
    beamGrad.addColorStop(0, `rgba(239, 68, 68, ${0.58 * sweep})`);
    beamGrad.addColorStop(1, `rgba(248, 113, 113, ${0.18 * sweep})`);
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(gunX, gunY);
    ctx.lineTo(beamX - 20, itemY + 6);
    ctx.lineTo(beamX + 20, itemY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(254, 202, 202, ${0.9 * sweep})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(beamX - 18, itemY + 2);
    ctx.lineTo(beamX + 18, itemY + 2);
    ctx.stroke();
    ctx.restore();
  }

  // Layer 6: Thermal Paper Receipt Unrolling out of Printer on Correct Transaction
  if (marketAnim.txStartMs && marketAnim.txOk && txAge < 2.8) {
    const recGrow = Math.min(1, txAge / 0.55);
    const recH = 38 * recGrow;
    const rx = uX(0.654), ry = vY(0.678);
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(rx - 13, ry - recH, 26, recH + 4, 2);
    ctx.fill();
    ctx.stroke();
    if (recGrow > 0.45) {
      ctx.fillStyle = '#16a34a';
      ctx.font = '800 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LUNAS', rx, ry - recH + 10);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(rx - 8, ry - recH + 15, 16, 2);
      ctx.fillRect(rx - 8, ry - recH + 20, 12, 2);
    }
    ctx.restore();
  }

  // Layer 7: Foreground 3D Shopper Customer Walking in from Doorway
  const custSprite = getMarketSprite(cur.npc.sprite || 'assets/kasir-customer-3d.png');
  const stepBounce = enterT < 1 ? -Math.abs(Math.sin(enterT * Math.PI * 3)) * 10 : Math.sin(tSec * 2.5 + 0.8) * 1.8;
  const custHappy = (txAge < 1.0 && marketAnim.txOk) ? -Math.abs(Math.sin(txAge * 6.5 + 0.4)) * 11 : 0;
  const custU = 0.08 + 0.135 * easeOut;
  const custScale = 0.84 + 0.16 * easeOut;
  const custX = uX(custU);
  const custFloorY = vY(0.965);
  const custH = bgH * 0.65;
  drawMarketCharacter(ctx, custSprite, custX, custFloorY, custH, 1, {
    bob: stepBounce + custHappy,
    rot: Math.sin(tSec * 1.9 + 1) * 0.014,
    scale: custScale,
    shadowW: 56
  });

  // Layer 8: Flying 3D Rupiah Banknotes & Golden Sparkles across Counter!
  if (marketAnim.txStartMs && marketAnim.txOk && txAge < 1.45) {
    const startX = custX + 68, startY = vY(0.55);
    const endX = cashierX - 38, endY = vY(0.60);
    for (let i = 0; i < 4; i++) {
      const p = Math.min(1, Math.max(0, (txAge - i * 0.11) / 0.62));
      if (p <= 0 || p >= 1) continue;
      const bx = startX + (endX - startX) * p;
      const by = startY + (endY - startY) * p - Math.sin(p * Math.PI) * 58;
      drawRupiahBill(ctx, bx, by, Math.sin(p * 6 + i) * 0.35, 1 + Math.sin(p * Math.PI) * 0.25, i % 2 === 0);
    }
    for (let j = 0; j < 7; j++) {
      const p2 = Math.min(1, Math.max(0, (txAge - j * 0.06) / 0.9));
      if (p2 <= 0 || p2 >= 1) continue;
      ctx.fillStyle = j % 2 ? `rgba(250, 204, 21, ${1 - p2})` : `rgba(74, 222, 128, ${1 - p2})`;
      ctx.beginPath();
      ctx.arc(uX(0.42) + Math.cos(j * 1.4) * 55 * p2, vY(0.52) - p2 * 48 + Math.sin(j * 2) * 18, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Layer 9: Clean Dialogue Bubbles (positioned cleanly clear of KASIR ceiling sign)
  const heroTxt = ms.feedback
    ? (ms.feedback.ok ? '🧾 Terima kasih, pas!' : '🔄 Cek hitungan lagi ya!')
    : '📦 Sedang di-scan kasir…';
  const custTxt = ms.feedback
    ? (ms.feedback.ok ? '😄 Hore! Kembalian pas!' : '🤔 Hmm kurang tepat ya?')
    : (cur.type === 'kembalian' ? '💵 Ini uangnya, kembalian?' : `🛒 Beli ${cur.goodName}!`);
  drawMarketSpeechBubble(ctx, Math.min(W - 115, cashierX + 6), Math.max(12, vY(0.20) - 28), heroTxt, ms.feedback?.ok === true, ms.feedback?.ok === false);
  drawMarketSpeechBubble(ctx, Math.max(105, custX + 12), Math.max(12, vY(0.27) - 24), custTxt, ms.feedback?.ok === true, ms.feedback?.ok === false);

  ctx.restore();
}

function syncMarketStageCanvas() {
  const cv = document.getElementById('marketCanvas');
  if (!cv) return;
  drawMarketStage(cv, performance.now());
  if (marketAnim.rafId) cancelAnimationFrame(marketAnim.rafId);
  const loop = now => {
    const c = document.getElementById('marketCanvas');
    if (!c || currentPage !== 'market' || !marketState.active || marketState.finished) {
      marketAnim.rafId = null;
      return;
    }
    drawMarketStage(c, now);
    marketAnim.rafId = requestAnimationFrame(loop);
  };
  marketAnim.rafId = requestAnimationFrame(loop);
}

function renderMarketSim() {
  const ms = marketState;
  if (!ms.active) {
    app().innerHTML = `
      <div class="wrap">
        ${navBar()}
        <h1 class="gh white" style="font-size:clamp(1.7rem,4vw,2.4rem);margin-bottom:10px">🛒 Simulasi Kasir Minimarket 3D</h1>
        <div class="duel-lobby-grid">
          <div class="panel" style="display:grid;gap:12px">
            <img src="assets/bg-kasir-3d.jpg" alt="Kasir Minimarket 3D" style="width:100%;height:190px;object-fit:cover;border-radius:12px;border:3px solid #8a5624">
            <h2 style="font-family:var(--f-display);color:#543211">Buka Kasir Minimarket!</h2>
            <p style="font-size:0.93rem;color:var(--ink-soft)">
              Jadilah kasir andalan di toko! Layani 5 pelanggan secara langsung: scan barang, hitung takaran pecahan, promo diskon persen, dan siapkan uang kembalian pas.
            </p>
            <button class="gbtn gbtn-gold gbtn-lg gbtn-full" onclick="startMarketShift(false)">⚡ Mulai Shift Kasir (Timer 45d)</button>
            <button class="gbtn gbtn-green gbtn-full" onclick="startMarketShift(true)">🌿 Latihan Santai (Tanpa Timer)</button>
          </div>

          <div class="panel" style="display:grid;gap:10px">
            <h2 style="font-family:var(--f-display);color:#543211">Aktivitas Matematika Terapan</h2>
            <ul style="padding-left:20px;display:grid;gap:7px;font-size:0.93rem">
              <li><b>Takaran Pecahan:</b> Mengalikan berat pecahan (mis. 3/4 kg) dengan harga satuan barang.</li>
              <li><b>Promo Diskon:</b> Menghitung harga akhir barang setelah dipotong diskon 10%, 20%, 25%, atau 50%.</li>
              <li><b>Mesin Kasir Interaktif:</b> Klik keping koin pecahan (50, 20, 10, 5, 1) hingga jumlah kembalian pelanggan pas.</li>
            </ul>
            <div style="padding:10px 12px;border-radius:10px;background:#fef3c7;border:2px solid #d97706;font-weight:700;color:#78350f">
              📊 Rekor Kiosmu: <b>${state.marketServed || 0}</b> Pelanggan Terlayani · Laba Tertinggi: <b>🪙 ${state.marketBest || 0}</b>
            </div>
          </div>
        </div>
      </div>`;
    return;
  }

  if (ms.finished) {
    const bonus = ms.servedOk === ms.totalCustomers ? 30 : 0;
    const total = ms.profit + bonus;
    app().innerHTML = `
      <div class="wrap">
        ${navBar()}
        <div class="panel" style="max-width:660px;margin:0 auto;text-align:center;display:grid;gap:14px">
          <h1 class="gh wood" style="font-size:2rem">⚖️ Tutup Buku Shift Pasar!</h1>
          <div style="font-size:2rem">${'⭐'.repeat(ms.reputation)}${'☆'.repeat(5 - ms.reputation)}</div>
          <div class="stat-tiles">
            <div class="stat-tile"><b class="tnum">${ms.servedOk}/${ms.totalCustomers}</b><span>Pelanggan Puas</span></div>
            <div class="stat-tile"><b class="tnum">${ms.reputation}/5</b><span>Reputasi Kios</span></div>
            <div class="stat-tile"><b class="tnum">🪙 +${total}</b><span>Koin Diperoleh</span></div>
          </div>
          <p style="font-size:0.94rem;color:var(--ink-soft)">
            ${ms.servedOk === ms.totalCustomers ? 'Luar biasa! Kamu melayani seluruh 5 pelanggan dengan sempurna (+30 Bonus Saudagar)!' : 'Kerja bagus! Layani semua 5 pelanggan dengan tepat untuk membuka lencana Saudagar Pulau!'}
          </p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="gbtn gbtn-gold" onclick="startMarketShift(${ms.relaxedMode})">🔄 Buka Shift Baru</button>
            <button class="gbtn gbtn-wood" onclick="marketState.active=false;renderMarketSim()">🏠 Menu Pasar</button>
          </div>
        </div>
      </div>`;
    return;
  }

  const cur = ms.current;
  const trayTotal = ms.trayCoins.reduce((a, b) => a + b, 0);
  const timerPct = Math.max(0, Math.round((ms.timeLeftMs / ms.maxTimeMs) * 100));

  const registerControlHtml = cur.type === 'kembalian' ? `
    <div style="display:grid;gap:10px">
      <div class="market-tray">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>Baki Kembalian:</b>
          <span class="badge-pill tnum" style="font-size:1.1rem">🪙 ${trayTotal}</span>
        </div>
        <div class="market-coins-chips">
          ${ms.trayCoins.length
            ? ms.trayCoins.map(v => `<span class="coin-chip tnum">🪙 ${v}</span>`).join('')
            : '<small style="color:var(--ink-soft)">Belum ada koin dipilih — klik koin di bawah!</small>'}
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">
        ${[50, 20, 10, 5, 1].map(v => `
          <button class="gbtn gbtn-gold gbtn-sm tnum" style="--cap:8px;padding:4px 2px 6px;min-width:0" ${ms.feedback ? 'disabled' : ''} onclick="marketAddCoin(${v})">+${v}</button>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <button class="gbtn gbtn-wood gbtn-sm" ${ms.feedback ? 'disabled' : ''} onclick="marketPopCoin()">↩️ Tarik 1 Koin</button>
        <button class="gbtn gbtn-red gbtn-sm" ${ms.feedback ? 'disabled' : ''} onclick="marketClearCoins()">🔄 Kosongkan</button>
      </div>
    </div>` : `
    <div style="display:grid;gap:10px">
      <input class="input-journal tnum" value="${esc(ms.inputVal || '0')}" readonly style="font-size:1.55rem;color:#0f3f59">
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">
        ${['1','2','3','B','4','5','6','C','7','8','9','0'].map(k => {
          const cls = k === 'C' ? 'gbtn-red' : (k === 'B' ? 'gbtn-wood' : 'gbtn-blue');
          const lbl = k === 'B' ? '⌫' : k;
          return `<button class="gbtn ${cls} gbtn-sm tnum" ${ms.feedback ? 'disabled' : ''} onclick="marketKeyPress('${k}')">${lbl}</button>`;
        }).join('')}
      </div>
    </div>`;

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="encounter-wrap">
        <div class="sea-card vs-deck">
          <div class="duel-side">
            <img class="portrait-medallion" src="${portraitSrcOf(state.photoUrl)}" alt="Kasir">
            <div>
              <b>Kasir ${esc(state.name)}</b>
              <div style="font-size:0.86rem;color:#fde047">${'⭐'.repeat(ms.reputation)} · Laba 🪙 ${ms.profit}</div>
            </div>
          </div>
          <div style="text-align:center">
            <b style="font-family:var(--f-display);font-size:1.35rem;color:#ffd754">Pelanggan ${ms.customerIdx + 1}/${ms.totalCustomers}</b>
            ${!ms.relaxedMode
              ? `<div style="margin:4px auto 0;width:min(160px,100%)">
                   <div class="hp-bar"><div class="hp-fill player" id="mktTimerFill" style="width:${timerPct}%"></div><div class="hp-txt tnum" id="mktTimerTxt">${Math.ceil(ms.timeLeftMs / 1000)}d</div></div>
                 </div>`
              : '<div style="font-size:0.8rem;color:#86efac">🌿 Mode Santai</div>'}
          </div>
          <div class="duel-side right">
            <img class="portrait-medallion" style="object-position:center top;background:#eef6fa" src="${cur.npc.img}" alt="${esc(cur.npc.name)}">
            <div>
              <b>${esc(cur.npc.name)}</b>
              <div style="font-size:0.82rem;color:#d2edf5">Sedang Bertransaksi</div>
            </div>
          </div>
        </div>

        <div class="market-stage">
          <canvas id="marketCanvas" width="840" height="430" onclick="triggerMarketScan(true)" title="Klik area kasir untuk memindai barang!"></canvas>
        </div>

        <div class="duel-lobby-grid">
          <section class="panel" style="display:grid;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <h3 style="font-family:var(--f-display);color:#543211">${esc(cur.title)}</h3>
              <button class="gbtn gbtn-red gbtn-sm" onclick="stopMarketTimers();marketState.active=false;renderMarketSim()">↩️ Keluar Kios</button>
            </div>
            <div class="q-box" style="font-size:0.98rem">${formatMathHTML(cur.dialogue)}</div>
            <div class="market-receipt">
              <div style="font-weight:700;color:#543211;border-bottom:2px dashed #c9a66b;padding-bottom:4px">🧾 STRUK PESANAN PELANGGAN</div>
              ${cur.receipt.map(r => `
                <div style="display:flex;justify-content:space-between;font-size:0.94rem">
                  <span>${formatMathHTML(r.label)}</span>
                  <b class="tnum" style="color:#0f3f59">${formatMathHTML(r.val)}</b>
                </div>`).join('')}
            </div>
          </section>

          <aside class="panel" style="display:grid;gap:10px">
            <b style="color:#543211">${esc(cur.prompt)}</b>
            ${registerControlHtml}

            ${ms.feedback ? `
              <div class="explain-box ${ms.feedback.ok ? '' : 'wrong'}">${formatMathHTML(ms.feedback.msg)}</div>
              <button class="gbtn gbtn-gold gbtn-full" onclick="nextMarketCustomer()">
                ${ms.customerIdx + 1 >= ms.totalCustomers ? '📊 Tutup Buku & Lihat Hasil' : 'Pelanggan Berikutnya →'}
              </button>` : `
              <button class="gbtn gbtn-green gbtn-lg gbtn-full" onclick="handleMarketSubmit(false)">
                💰 ${cur.type === 'kembalian' ? 'Berikan Kembalian & Struk!' : 'Tagih Pembayaran Pas!'}
              </button>`}
          </aside>
        </div>
      </div>
    </div>`;
  syncMarketStageCanvas();
}

// ── 7. PEMBUAT TANTANGAN & BANK SOAL KUSTOM (Guru & Siswa) ────────
let builderTab = 'play'; // 'play' | 'create'
let builderQuizzes = [];
let builderLoading = false;
let builderSearchCode = '';
let builderError = '';
let builderSuccess = '';
const BUILDER_TOPIC_NAMES = {
  all: 'Campuran 9 Bab',
  'bilangan-bulat': 'Bilangan Bulat',
  pecahan: 'Pecahan',
  himpunan: 'Himpunan',
  aljabar: 'Aljabar',
  'persamaan-linear': 'PLSV & PtLSV',
  pythagoras: 'Pythagoras',
  statistika: 'Statistika',
  peluang: 'Peluang',
  aritmetika: 'Skala & Niaga'
};

let builderConfirmDelete = '';
let builderScoreViewCode = '';
let builderPlaySession = null;

function defaultBuilderDraft() {
  return {
    title: '',
    topic: 'all',
    quizCode: '',
    inClassBank: typeof state !== 'undefined' && state.role === 'teacher',
    questions: [
      { text: '', options: ['', '', '', ''], correct: 0, explanation: '' },
      { text: '', options: ['', '', '', ''], correct: 0, explanation: '' }
    ]
  };
}
let builderDraft = defaultBuilderDraft();

function mergeClassBankFromQuizzes(quizzes) {
  const bank = {
    'bilangan-bulat': [], pecahan: [], himpunan: [], aljabar: [],
    'persamaan-linear': [], pythagoras: [], statistika: [], peluang: [], aritmetika: []
  };
  const myCc = String(state.classCode || '').trim().toUpperCase();
  (quizzes || []).forEach(qz => {
    if (!qz.inClassBank) return;
    const qCc = String(qz.classCode || '').trim().toUpperCase();
    if (myCc && qCc && qCc !== myCc) return;
    (qz.questions || []).forEach(q => {
      const tp = (q.topic && bank[q.topic]) ? q.topic : (bank[qz.topic] ? qz.topic : 'bilangan-bulat');
      bank[tp].push(q);
    });
  });
  window.CUSTOM_CLASS_BANK = bank;
}

async function refreshClassBank() {
  try {
    const data = await mqApi.getCustomQuizzes();
    if (data && data.ok) {
      builderQuizzes = data.quizzes || [];
      mergeClassBankFromQuizzes(builderQuizzes);
      return true;
    }
  } catch {
    const local = JSON.parse(localStorage.getItem('mq_offline_quizzes') || '[]');
    builderQuizzes = local;
    mergeClassBankFromQuizzes(local);
  }
  return false;
}

async function openBuilderPage(tab = 'play', presetTopic = '') {
  builderTab = tab === 'create' ? 'create' : 'play';
  builderPlaySession = null;
  builderLoading = true;
  builderError = '';
  builderSuccess = '';
  builderConfirmDelete = '';
  if (builderTab === 'create' && !builderDraft.title && builderDraft.questions.every(q => !q.text)) {
    builderDraft = defaultBuilderDraft();
  }
  if (presetTopic && BUILDER_TOPIC_NAMES[presetTopic]) {
    builderDraft = defaultBuilderDraft();
    builderDraft.topic = presetTopic;
    if (state.role === 'teacher') {
      builderDraft.title = `Remedial ${BUILDER_TOPIC_NAMES[presetTopic]}`;
      builderDraft.inClassBank = true;
    }
  }
  navigate('builder');
  await refreshClassBank();
  builderLoading = false;
  if (currentPage === 'builder' && !builderPlaySession) renderQuizBuilder();
}

function switchBuilderTab(tab) {
  builderTab = tab;
  builderError = '';
  builderSuccess = '';
  builderConfirmDelete = '';
  if (tab === 'create') {
    if (!builderDraft.questions.length || (!builderDraft.title && builderDraft.questions.every(q => !q.text))) {
      builderDraft = defaultBuilderDraft();
    }
  }
  audio.play('click');
  renderQuizBuilder();
}

function addBuilderQuestionRow() {
  if (builderDraft.questions.length >= 10) return;
  builderDraft.questions.push({ text: '', options: ['', '', '', ''], correct: 0, explanation: '' });
  audio.play('click');
  renderQuizBuilder();
}

function removeBuilderQuestionRow(idx) {
  if (builderDraft.questions.length <= 1) return;
  builderDraft.questions.splice(idx, 1);
  audio.play('click');
  renderQuizBuilder();
}

async function submitBuilderQuiz() {
  builderError = '';
  builderSuccess = '';
  const title = (builderDraft.title || '').trim();
  if (title.length < 3) {
    builderError = 'Judul tantangan minimal 3 karakter.';
    return renderQuizBuilder();
  }
  const cleanQs = [];
  for (let i = 0; i < builderDraft.questions.length; i++) {
    const q = builderDraft.questions[i];
    const txt = (q.text || '').trim();
    const opts = (q.options || []).map(o => String(o || '').trim());
    if (!txt || opts.some(o => !o)) {
      builderError = `Soal #${i + 1} belum lengkap (isi pertanyaan & seluruh pilihan A–D).`;
      return renderQuizBuilder();
    }
    cleanQs.push({
      text: txt,
      options: opts,
      correct: Number(q.correct) || 0,
      explanation: (q.explanation || '').trim() || `Jawaban benar: ${opts[Number(q.correct) || 0]}.`,
      topic: builderDraft.topic === 'all' ? 'bilangan-bulat' : builderDraft.topic
    });
  }

  const payload = {
    title,
    topic: builderDraft.topic,
    quizCode: (builderDraft.quizCode || '').trim().toUpperCase(),
    authorName: state.name,
    authorKey: state.accountKey || '',
    authorRole: state.role,
    classCode: state.classCode || '',
    inClassBank: state.role === 'teacher' && !!builderDraft.inClassBank,
    questions: cleanQs
  };

  let created = null;
  try {
    const data = await mqApi.createCustomQuiz(payload);
    if (!data || !data.ok) {
      builderError = (data && data.error) || 'Gagal menyimpan tantangan.';
      return renderQuizBuilder();
    }
    created = data.quiz;
  } catch {
    const qc = payload.quizCode || `KUZ-${Math.floor(100 + Math.random() * 900)}`;
    created = {
      quizCode: qc, title: payload.title, topic: payload.topic,
      authorKey: state.name.toLowerCase(), authorName: state.name, authorRole: state.role,
      inClassBank: payload.inClassBank, questions: cleanQs, plays: [], createdAt: Math.floor(Date.now() / 1000)
    };
    const local = JSON.parse(localStorage.getItem('mq_offline_quizzes') || '[]');
    local.unshift(created);
    localStorage.setItem('mq_offline_quizzes', JSON.stringify(local));
  }

  state.unlockBadge('quiz-creator');
  state.addCoins(15);
  await refreshClassBank();
  builderDraft = defaultBuilderDraft();
  builderTab = 'play';
  builderSuccess = `✅ Tantangan "${created.title}" tersimpan dengan Kode: ${created.quizCode}!${created.inClassBank ? ' (Sudah masuk Bank Soal Kelas!)' : ''}`;
  audio.play('victory');
  createConfetti(22);
  renderQuizBuilder();
}

async function searchAndPlayCustomCode() {
  const code = (builderSearchCode || $('#builderCodeInput')?.value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!code) {
    builderError = 'Masukkan Kode Tantangan dulu!';
    return renderQuizBuilder();
  }
  builderError = '';
  let found = builderQuizzes.find(q => q.quizCode === code);
  if (!found) {
    try {
      const d = await mqApi.getCustomQuizzes(code);
      if (d && d.ok && d.quiz) found = d.quiz;
      else builderError = (d && d.error) || `Kode '${code}' tidak ditemukan.`;
    } catch {
      builderError = `Kode '${code}' tidak ditemukan.`;
    }
  }
  if (found) startCustomQuizPlay(found);
  else renderQuizBuilder();
}

function startCustomQuizPlay(quiz) {
  const qObj = typeof quiz === 'string'
    ? (builderQuizzes.find(x => x.quizCode === quiz) || (builderPlaySession?.quiz?.quizCode === quiz ? builderPlaySession.quiz : null))
    : quiz;
  if (!qObj || !qObj.questions?.length) return;
  builderPlaySession = {
    quiz: qObj,
    idx: 0,
    score: 0,
    answered: false,
    chosen: -1,
    finished: false,
    saved: false
  };
  audio.play('click');
  renderQuizBuilder();
}

async function answerCustomQuiz(optIdx) {
  const ps = builderPlaySession;
  if (!ps || ps.answered) return;
  ps.answered = true;
  ps.chosen = optIdx;
  const q = ps.quiz.questions[ps.idx];
  const ok = optIdx === Number(q.correct);
  state.totalAnswered++;
  state.recordTopicAnswer(q.topic || ps.quiz.topic, ok);
  if (ok) {
    state.totalCorrect++;
    ps.score++;
    audio.play('correct');
    createConfetti(10);
  } else {
    audio.play('wrong');
  }
  state.save('Kuis Kustom');
  renderQuizBuilder();
}

async function nextCustomQuizQuestion() {
  const ps = builderPlaySession;
  if (!ps) return;
  ps.idx++;
  ps.answered = false;
  ps.chosen = -1;
  if (ps.idx >= ps.quiz.questions.length) {
    ps.finished = true;
    if (!ps.saved) {
      ps.saved = true;
      const reward = state.markCustomCleared(ps.quiz.quizCode) ? (10 + ps.score * 3) : (4 + ps.score * 1);
      state.addCoins(reward);
      state.unlockBadge('quiz-creator');
      ps.coinReward = reward;
      audio.play('victory');
      createConfetti(30);
      try {
        await mqApi.playCustomQuiz({ quizCode: ps.quiz.quizCode, name: state.name, score: ps.score, total: ps.quiz.questions.length });
        await refreshClassBank();
      } catch {}
    }
  } else {
    audio.play('click');
  }
  renderQuizBuilder();
}

async function deleteCustomQuiz(code) {
  try {
    const d = await mqApi.deleteCustomQuiz({ quizCode: code, name: state.name, role: state.role, accountKey: state.accountKey || '' });
    if (!d || !d.ok) builderError = (d && d.error) || 'Gagal menghapus.';
  } catch {
    const local = JSON.parse(localStorage.getItem('mq_offline_quizzes') || '[]').filter(x => x.quizCode !== code);
    localStorage.setItem('mq_offline_quizzes', JSON.stringify(local));
  }
  builderConfirmDelete = '';
  await refreshClassBank();
  audio.play('click');
  renderQuizBuilder();
}

function copyCustomCode(code) {
  navigator.clipboard?.writeText(code).catch(() => {});
  audio.play('coin');
  builderSuccess = `📋 Kode Tantangan ${code} disalin! Bagikan ke teman sekelas untuk dimainkan.`;
  renderQuizBuilder();
}

function renderQuizBuilder() {
  // Active Custom Quiz Gameplay View
  if (builderPlaySession) {
    const ps = builderPlaySession;
    const total = ps.quiz.questions.length;
    if (ps.finished) {
      app().innerHTML = `
        <div class="wrap">
          ${navBar()}
          <div class="panel" style="max-width:650px;margin:0 auto;text-align:center;display:grid;gap:14px">
            <h1 class="gh wood" style="font-size:1.9rem">🏆 Tantangan Kustom Selesai!</h1>
            <b style="color:#543211">${esc(ps.quiz.title)} (${esc(ps.quiz.quizCode)})</b>
            <div class="stat-tiles">
              <div class="stat-tile"><b class="tnum">${ps.score}/${total}</b><span>Jawaban Benar</span></div>
              <div class="stat-tile"><b class="tnum">${Math.round((ps.score / total) * 100)}%</b><span>Akurasi</span></div>
              <div class="stat-tile"><b class="tnum">🪙 +${ps.coinReward ?? 0}</b><span>Koin Diperoleh</span></div>
            </div>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
              <button class="gbtn gbtn-gold" onclick="startCustomQuizPlay('${esc(ps.quiz.quizCode)}')">🔄 Ulangi Kuis</button>
              <button class="gbtn gbtn-wood" onclick="builderPlaySession=null;renderQuizBuilder()">← Daftar Tantangan</button>
            </div>
          </div>
        </div>`;
      return;
    }

    const q = ps.quiz.questions[ps.idx];
    app().innerHTML = `
      <div class="wrap">
        ${navBar()}
        <div class="encounter-wrap">
          <div class="sea-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <b>📝 ${esc(ps.quiz.title)}</b>
              <div style="font-size:0.84rem;color:#d2edf5">Kode ${esc(ps.quiz.quizCode)} · Oleh ${esc(ps.quiz.authorName)}</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <span class="badge-pill tnum">Soal ${ps.idx + 1}/${total}</span>
              <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮</button>
              <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Kuis Kustom')">✏️ Hitung</button>
              <button class="gbtn gbtn-red gbtn-sm" onclick="builderPlaySession=null;renderQuizBuilder()">↩️ Keluar</button>
            </div>
          </div>

          <div class="panel" style="display:grid;gap:12px">
            <div class="q-box">${formatMathHTML(q.text)}</div>
            <div class="opts-grid">
              ${q.options.map((opt, oi) => {
                let cls = 'opt-btn';
                if (ps.answered) {
                  if (oi === Number(q.correct)) cls += ' correct';
                  else if (oi === ps.chosen) cls += ' wrong';
                }
                return `
                  <button class="${cls}" ${ps.answered ? 'disabled' : ''} onclick="answerCustomQuiz(${oi})">
                    <span class="opt-key">${LABELS[oi]}</span>
                    <span>${formatMathHTML(opt)}</span>
                  </button>`;
              }).join('')}
            </div>
            ${ps.answered ? `
              <div class="explain-box ${ps.chosen === Number(q.correct) ? '' : 'wrong'}">
                <b>${ps.chosen === Number(q.correct) ? '✅ Benar!' : '❌ Kurang Tepat!'}</b>
                <p style="margin-top:3px">${formatMathHTML(q.explanation || '')}</p>
              </div>
              <button class="gbtn gbtn-gold gbtn-full" onclick="nextCustomQuizQuestion()">
                ${ps.idx + 1 >= total ? '🏁 Lihat Hasil Akhir' : 'Soal Berikutnya →'}
              </button>` : ''}
          </div>
        </div>
      </div>`;
    return;
  }

  const isCreate = builderTab === 'create';
  const topicNames = BUILDER_TOPIC_NAMES;
  const myKey = state.name.toLowerCase();

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <h1 class="gh white" style="font-size:clamp(1.7rem,4vw,2.4rem);margin-bottom:10px">📝 Pembuat Tantangan &amp; Bank Soal Kustom</h1>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button class="gbtn gbtn-sm ${!isCreate ? 'gbtn-gold' : 'gbtn-wood'}" onclick="switchBuilderTab('play')">🎯 Mainkan Kode Tantangan</button>
        <button class="gbtn gbtn-sm ${isCreate ? 'gbtn-gold' : 'gbtn-wood'}" onclick="switchBuilderTab('create')">
          ${state.role === 'teacher' ? '🏛️ Tambah Bank Soal / Kuis Guru' : '🛠️ Buat Tantangan Sendiri'}
        </button>
      </div>

      ${builderError ? `<div class="panel tight" style="background:#fee2e2;color:#991b1b;font-weight:700;margin-bottom:12px">⚠️ ${esc(builderError)}</div>` : ''}
      ${builderSuccess ? `<div class="panel tight" style="background:#dcfce7;color:#14532d;font-weight:700;margin-bottom:12px">${esc(builderSuccess)}</div>` : ''}

      ${!isCreate ? `
        <div class="duel-lobby-grid">
          <div class="panel" style="display:grid;gap:12px">
            <img src="assets/mode-builder.jpg" alt="Meja Pembuat Soal" style="width:100%;height:155px;object-fit:cover;border-radius:12px;border:3px solid #8a5624">
            <h2 style="font-family:var(--f-display);color:#543211">🔍 Masukkan Kode Tantangan</h2>
            <form style="display:flex;gap:8px" onsubmit="event.preventDefault();searchAndPlayCustomCode()">
              <input class="input-journal" id="builderCodeInput" maxlength="12" value="${esc(builderSearchCode)}"
                placeholder="Contoh: KUZ-482" style="text-transform:uppercase;padding:8px 12px"
                oninput="builderSearchCode=this.value">
              <button class="gbtn gbtn-gold gbtn-sm" type="submit">▶️ Mainkan</button>
            </form>
            <p style="font-size:0.88rem;color:var(--ink-soft)">
              Punya kode tantangan dari Guru atau teman sekelas? Masukkan kodenya atau pilih dari daftar di samping!
            </p>
            <button class="gbtn gbtn-green gbtn-full" onclick="switchBuilderTab('create')">🛠️ Rancang Tantangan Baru (+25 🪙)</button>
          </div>

          <div class="panel" style="display:grid;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h2 style="font-family:var(--f-display);color:#543211">📚 Kuis &amp; Bank Soal Tersedia (${builderQuizzes.length})</h2>
              <button class="gbtn gbtn-wood gbtn-sm" onclick="openBuilderPage()">🔄 Segarkan</button>
            </div>
            <div style="display:grid;gap:8px;max-height:390px;overflow-y:auto">
              ${builderLoading ? '<p>Memuat daftar kuis kustom…</p>' : builderQuizzes.map(qz => {
                const canDel = qz.authorKey === myKey || state.role === 'teacher';
                const showScores = builderScoreViewCode === qz.quizCode;
                return `
                  <div style="padding:10px 12px;border-radius:10px;background:#fffdf7;border:2px solid ${qz.inClassBank ? '#d97706' : '#c9a66b'};display:grid;gap:6px">
                    <div style="display:flex;justify-content:space-between;align-items:start;gap:8px">
                      <div>
                        <b style="color:#543211;font-size:1rem">${esc(qz.title)}</b>
                        <div style="font-size:0.8rem;color:var(--ink-soft)">
                          ${qz.inClassBank ? '<b style="color:#b91c1c">🏛️ Bank Soal Guru</b> · ' : ''}
                          Kode: <b>${esc(qz.quizCode)}</b> · ${esc(topicNames[qz.topic] || qz.topic)} · ${qz.questions.length} Soal · Oleh ${esc(qz.authorName)}
                        </div>
                      </div>
                      <span class="badge-pill tnum" style="font-size:0.75rem">${(qz.plays || []).length}x dimainkan</span>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                      <button class="gbtn gbtn-gold gbtn-sm" onclick="startCustomQuizPlay('${esc(qz.quizCode)}')">▶️ Main</button>
                      <button class="gbtn gbtn-wood gbtn-sm" onclick="copyCustomCode('${esc(qz.quizCode)}')">📋 Salin Kode</button>
                      <button class="gbtn gbtn-sm" onclick="builderScoreViewCode='${showScores ? '' : esc(qz.quizCode)}';renderQuizBuilder()">🏆 Skor (${(qz.plays || []).length})</button>
                      ${canDel ? (builderConfirmDelete === qz.quizCode
                        ? `<button class="gbtn gbtn-red gbtn-sm" onclick="deleteCustomQuiz('${esc(qz.quizCode)}')">⚠️ Konfirmasi Hapus</button>
                           <button class="gbtn gbtn-wood gbtn-sm" onclick="builderConfirmDelete='';renderQuizBuilder()">Batal</button>`
                        : `<button class="gbtn gbtn-red gbtn-sm" onclick="builderConfirmDelete='${esc(qz.quizCode)}';renderQuizBuilder()">🗑️ Hapus</button>`) : ''}
                    </div>
                    ${showScores ? `
                      <div style="padding:8px;border-radius:8px;background:#fef3c7;border:1.5px solid #d97706;font-size:0.82rem;display:grid;gap:3px">
                        ${(qz.plays || []).slice(0, 6).map(pl => `
                          <div style="display:flex;justify-content:space-between">
                            <span>${esc(pl.name)}</span><b class="tnum">${pl.score}/${pl.total}</b>
                          </div>`).join('') || '<span>Belum ada yang memainkan tantangan ini.</span>'}
                      </div>` : ''}
                  </div>`;
              }).join('') || '<p style="color:var(--ink-soft)">Belum ada kuis kustom tersimpan. Jadilah yang pertama membuatnya!</p>'}
            </div>
          </div>
        </div>` : `
        <div class="panel" style="display:grid;gap:14px">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
            <div>
              <label style="display:block;font-weight:700;font-size:0.85rem;margin-bottom:4px;color:#543211">Judul Tantangan / Paket Soal</label>
              <input class="input-journal" maxlength="60" value="${esc(builderDraft.title)}" placeholder="Contoh: Kuis Pecahan Regu A"
                style="padding:8px 12px;font-size:0.98rem;text-align:left" oninput="builderDraft.title=this.value">
            </div>
            <div>
              <label style="display:block;font-weight:700;font-size:0.85rem;margin-bottom:4px;color:#543211">Materi Topik</label>
              <select class="input-journal" style="padding:8px 12px;font-size:0.98rem;text-align:left" onchange="builderDraft.topic=this.value">
                ${Object.entries(topicNames).map(([k, v]) => `<option value="${k}" ${builderDraft.topic === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
            <div>
              <label style="display:block;font-weight:700;font-size:0.85rem;margin-bottom:4px;color:#543211">Kode Kustom (Opsional)</label>
              <input class="input-journal" maxlength="12" value="${esc(builderDraft.quizCode)}" placeholder="Kosongkan = KUZ-acak"
                style="padding:8px 12px;font-size:0.98rem;text-transform:uppercase" oninput="builderDraft.quizCode=this.value">
            </div>
          </div>

          ${state.role === 'teacher' ? `
            <label style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:#fef3c7;border:2px solid #d97706;font-weight:700;color:#78350f;cursor:pointer">
              <input type="checkbox" ${builderDraft.inClassBank ? 'checked' : ''} onchange="builderDraft.inClassBank=this.checked" style="width:18px;height:18px">
              <span>🏛️ Masukkan juga ke Bank Soal Kelas (soal langsung ikut muncul saat siswa main Misi Pulau, Arena Duel &amp; Kuis Akhir!)</span>
            </label>` : ''}

          <div style="display:grid;gap:12px">
            ${builderDraft.questions.map((q, qi) => `
              <div style="padding:12px;border-radius:12px;background:#fffdf7;border:2px solid #c9a66b;display:grid;gap:8px">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <b style="color:#543211">Soal #${qi + 1}</b>
                  ${builderDraft.questions.length > 1 ? `<button class="gbtn gbtn-red gbtn-sm" onclick="removeBuilderQuestionRow(${qi})">🗑️ Hapus Soal</button>` : ''}
                </div>
                <input class="input-journal" maxlength="240" value="${esc(q.text)}" placeholder="Tulis pertanyaan (pecahan tulis mis. 3/4 agar tampil atas-bawah)…"
                  style="padding:8px 12px;font-size:0.95rem;text-align:left" oninput="builderDraft.questions[${qi}].text=this.value">
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">
                  ${[0, 1, 2, 3].map(oi => `
                    <div style="display:flex;gap:6px;align-items:center">
                      <button type="button" class="gbtn gbtn-sm ${Number(q.correct) === oi ? 'gbtn-green' : 'gbtn-wood'}" style="--cap:10px;min-width:44px"
                        onclick="builderDraft.questions[${qi}].correct=${oi};audio.play('click');renderQuizBuilder()" title="Tandai sebagai kunci benar">
                        ${LABELS[oi]} ${Number(q.correct) === oi ? '✓' : ''}
                      </button>
                      <input class="input-journal" maxlength="100" value="${esc(q.options[oi])}" placeholder="Pilihan ${LABELS[oi]}"
                        style="padding:7px 10px;font-size:0.92rem;text-align:left" oninput="builderDraft.questions[${qi}].options[${oi}]=this.value">
                    </div>`).join('')}
                </div>
                <input class="input-journal" maxlength="200" value="${esc(q.explanation)}" placeholder="Pembahasan singkat (opsional)…"
                  style="padding:7px 10px;font-size:0.88rem;text-align:left" oninput="builderDraft.questions[${qi}].explanation=this.value">
              </div>`).join('')}
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap">
            ${builderDraft.questions.length < 10 ? `<button class="gbtn gbtn-wood" onclick="addBuilderQuestionRow()">➕ Tambah Soal (${builderDraft.questions.length}/10)</button>` : ''}
            <button class="gbtn gbtn-gold gbtn-lg" style="flex:1" onclick="submitBuilderQuiz()">🚀 Simpan &amp; Buat Kode Tantangan!</button>
          </div>
        </div>`}
    </div>`;
}
