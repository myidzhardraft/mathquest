// ═══════════════════════════════════════════════════════════════════
// MathQuest: Ular Tangga Matematika, Arena Duel, Kota & Kalkulator
// ═══════════════════════════════════════════════════════════════════

// ── 1. ULAR TANGGA MATEMATIKA (100-Tile Board + 3D Dice + Duel 1v1 Siswa) ──
let snakesState = {
  runId: 0,
  mode: 'bot', // 'bot' | 'pvp' | 'solo'
  vsBot: true,
  turn: 'player', // 'player' | 'bot'
  playerPos: 1,
  botPos: 1,
  dice: 1,
  rolling: false,
  movingWho: null, // 'player' | 'bot' | null
  steppingTile: 0,
  log: 'Lempar dadu 3D untuk memulai perjalanan menuju Petak 100!',
  pendingChallenge: null, // { type: 'ladder'|'snake'|'duel', who, from, to, q, ... }
  winner: null
};
let snakesSpinIv = null;
let snakesWaitTo = null;
let snakesPollTimer = null;
let snakesPvp = {
  roomCode: '', openDuels: [], myDuel: null,
  lastRollSeq: 0, lastClashSeq: 0, lastTreasureSeq: 0,
  rewardedId: '', chosenMove: 'lurus',
  clashReplay: null, clashTo: null, error: ''
};

function stopSnakesTimers() {
  snakesState.runId = (snakesState.runId || 0) + 1;
  if (snakesSpinIv) { clearInterval(snakesSpinIv); snakesSpinIv = null; }
  if (snakesWaitTo) { clearTimeout(snakesWaitTo); snakesWaitTo = null; }
  if (snakesPollTimer) { clearInterval(snakesPollTimer); snakesPollTimer = null; }
  if (snakesPvp.clashTo) { clearTimeout(snakesPvp.clashTo); snakesPvp.clashTo = null; }
  snakesState.rolling = false;
  snakesState.movingWho = null;
  snakesState.steppingTile = 0;
  snakesPvp.clashReplay = null;
  if (typeof stopDuelCanvas === 'function') stopDuelCanvas();
}

function resetSnakes(modeOrBool = snakesState.mode) {
  stopSnakesTimers();
  let mode = modeOrBool === true ? 'bot' : (modeOrBool === false ? 'solo' : (modeOrBool || 'bot'));
  if (mode === 'pvp2') mode = 'pvp';
  snakesState = {
    runId: snakesState.runId + 1,
    mode,
    vsBot: mode !== 'solo',
    turn: 'player',
    playerPos: 1,
    botPos: 1,
    dice: 1,
    rolling: false,
    movingWho: null,
    steppingTile: 0,
    log: mode === 'pvp'
      ? '⚔️ Mode Duel 1v1 Siswa! Buat meja atau gabung meja teman sekelas di sebelah kanan.'
      : 'Lempar dadu 3D untuk memulai perjalanan menuju Petak 100!',
    pendingChallenge: null,
    winner: null
  };
  if (mode === 'pvp') {
    snakesPvp.error = '';
    if (snakesPvp.roomCode || snakesPvp.myDuel) startSnakesPvpPolling();
  }
  if (typeof render === 'function') render();
}

function snakesActorLabel(who) {
  if (who === 'player') return state.name || 'Kamu';
  if (snakesState.mode === 'pvp') {
    const md = snakesPvp.myDuel;
    if (md) {
      const amP1 = md.p1?.key === String(state.name || '').trim().toLowerCase();
      return (amP1 ? md.p2?.name : md.p1?.name) || 'Lawan';
    }
    return 'Lawan';
  }
  return 'Bot Penjelajah';
}

const SNAKES_MAX = () => Number((GAME_DATA.snakesBoard && GAME_DATA.snakesBoard.size) || 100);
const DIE_ANGLES = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(-90deg) rotateY(0deg)',
  3: 'rotateX(0deg) rotateY(-90deg)',
  4: 'rotateX(0deg) rotateY(90deg)',
  5: 'rotateX(90deg) rotateY(0deg)',
  6: 'rotateX(0deg) rotateY(180deg)'
};
const DIE_PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};

function renderDiceFaceHtml(n) {
  const on = new Set(DIE_PIPS[n] || []);
  let cells = '';
  for (let i = 0; i < 9; i++) {
    cells += on.has(i) ? `<span class="dice3d-pip ${n === 1 ? 'red' : ''}"></span>` : '<span></span>';
  }
  return `<div class="dice3d-face f${n}">${cells}</div>`;
}

function renderDice3D(val, rolling) {
  const rot = DIE_ANGLES[val] || DIE_ANGLES[1];
  return `
    <div class="dice3d-scene ${rolling ? 'rolling' : ''}" aria-label="Dadu 3D bernilai ${val}">
      <div class="dice3d-shadow"></div>
      <div class="dice3d-tilt">
        <div class="dice3d-cube ${rolling ? 'rolling' : ''}" style="${rolling ? '' : `transform:${rot}`}">
          ${[1, 2, 3, 4, 5, 6].map(renderDiceFaceHtml).join('')}
        </div>
      </div>
    </div>`;
}

function tileCoords(tileNum) {
  const idx = tileNum - 1;
  const rowFromBottom = Math.floor(idx / 10);
  const colInRow = idx % 10;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const rowFromTop = 9 - rowFromBottom;
  return {
    xPct: ((col + 0.5) / 10) * 100,
    yPct: ((rowFromTop + 0.5) / 10) * 100
  };
}

function renderSnakesLadders() {
  const ss = snakesState;
  const cfg = GAME_DATA.snakesBoard;
  const maxTile = SNAKES_MAX();
  const duelTiles = cfg.duels || [];
  const isPvp = ss.mode === 'pvp';
  if (isPvp && !snakesPollTimer) startSnakesPvpPolling();
  const md = isPvp ? snakesPvp.myDuel : null;
  const myKey = String(state.name || '').trim().toLowerCase();
  const pvpInMatch = isPvp && md && (md.status === 'active' || md.status === 'done');
  const amP1 = pvpInMatch ? (md.p1?.key === myKey) : true;
  const mySlot = amP1 ? 'p1' : 'p2';
  const oppSlot = amP1 ? 'p2' : 'p1';
  const showOppOnBoard = (ss.mode === 'bot') || pvpInMatch;

  if (pvpInMatch && !ss.movingWho) {
    ss.playerPos = Number(amP1 ? md.p1Pos : md.p2Pos) || 1;
    ss.botPos = Number(amP1 ? md.p2Pos : md.p1Pos) || 1;
    if (!ss.rolling) ss.dice = Number(md.dice || 1);
    ss.log = md.log || ss.log;
  }

  const p1Tag = 'KAMU';
  const p2Tag = isPvp ? 'LAWAN' : 'BOT';
  const p2Icon = isPvp ? '🛡️' : '🤖';

  // Build 100 cells (10x10 boustrophedon, top-left = 100)
  const cells = [];
  for (let rTop = 0; rTop < 10; rTop++) {
    const rBot = 9 - rTop;
    for (let c = 0; c < 10; c++) {
      const colInRow = rBot % 2 === 0 ? c : 9 - c;
      const num = rBot * 10 + colInRow + 1;
      const hasLadder = cfg.ladders[num];
      const hasSnake = cfg.snakes[num];
      const hasDuel = ss.mode !== 'solo' && duelTiles.includes(num);
      const hasTreasure = cfg.treasures.includes(num);
      const isEnd = num === maxTile;
      const pHere = ss.playerPos === num;
      const bHere = showOppOnBoard && ss.botPos === num;

      let badge = '';
      if (isEnd) badge = '👑';
      else if (hasLadder) badge = `🪜${hasLadder}`;
      else if (hasSnake) badge = `🐍${hasSnake}`;
      else if (hasDuel) badge = '⚔️';
      else if (hasTreasure) badge = '🪙';

      cells.push(`
        <div class="sl-cell ${hasLadder ? 'is-ladder' : ''} ${hasSnake ? 'is-snake' : ''} ${hasDuel ? 'is-duel' : ''} ${isEnd ? 'is-goal' : ''} ${ss.steppingTile === num ? 'is-step' : ''}">
          <span class="sl-num tnum">${num}</span>
          ${badge ? `<span class="sl-tag">${badge}</span>` : ''}
          <div class="sl-tokens">
            ${pHere ? `<span class="sl-tok player ${ss.movingWho === 'player' ? 'hopping' : ''}" data-lbl="${p1Tag}" title="${esc(state.name)}">${state.avatarIcon}</span>` : ''}
            ${bHere ? `<span class="sl-tok bot ${ss.movingWho === 'bot' ? 'hopping' : ''}" data-lbl="${p2Tag}" title="${esc(snakesActorLabel('bot'))}">${p2Icon}</span>` : ''}
          </div>
        </div>`);
    }
  }

  // SVG connectors for Ladders & Snakes across 1000x1000 coordinate box
  const ladderSvg = Object.entries(cfg.ladders).map(([from, to]) => {
    const a = tileCoords(Number(from));
    const b = tileCoords(Number(to));
    return `<line x1="${a.xPct * 10}" y1="${a.yPct * 10}" x2="${b.xPct * 10}" y2="${b.yPct * 10}" stroke="#16a34a" stroke-width="12" stroke-linecap="round" stroke-dasharray="14 10" opacity="0.58"/>`;
  }).join('');

  const snakeSvg = Object.entries(cfg.snakes).map(([from, to]) => {
    const a = tileCoords(Number(from));
    const b = tileCoords(Number(to));
    const mx = (a.xPct * 10 + b.xPct * 10) / 2 + 34;
    const my = (a.yPct * 10 + b.yPct * 10) / 2;
    return `<path d="M ${a.xPct * 10} ${a.yPct * 10} Q ${mx} ${my} ${b.xPct * 10} ${b.yPct * 10}" fill="none" stroke="#dc2626" stroke-width="10" stroke-linecap="round" opacity="0.55"/>`;
  }).join('');

  let sideBody = '';
  if (isPvp && !pvpInMatch) {
    const others = (snakesPvp.openDuels || []).filter(d => d.p1Key !== myKey);
    const activeCode = snakesPvp.roomCode || '';
    sideBody = `
      <div style="display:grid;gap:8px;padding:10px;border-radius:10px;background:#fff8eb;border:2px solid #d4b483">
        <b style="color:#543211;font-size:0.9rem">🏠 Meja Duel 1v1 Siswa vs Siswa</b>
        <form style="display:flex;gap:6px" onsubmit="event.preventDefault();refreshSnakesPvpState($('#slPvpRoomInput')?.value)">
          <input class="input-journal" id="slPvpRoomInput" maxlength="12" autocomplete="off" value="${esc(activeCode)}"
            placeholder="Ketik Kode Meja (mis. UT-482)" style="padding:7px 9px;font-size:0.84rem;text-transform:uppercase">
          <button class="gbtn gbtn-gold gbtn-sm" type="submit">🔍 Cari</button>
        </form>
        ${snakesPvp.error ? `<div style="color:#b91c1c;font-weight:700;font-size:0.82rem">${esc(snakesPvp.error)}</div>` : ''}
        ${md && md.status === 'waiting' ? `
          <div style="padding:10px;border-radius:9px;background:#fef3c7;border:2px solid #d97706;display:grid;gap:6px;text-align:center;font-size:0.84rem">
            <b>⏳ Menunggu teman bergabung…</b>
            <div style="font-size:0.95rem;color:#991b1b">Kode Meja: <b>${esc(md.roomCode)}</b></div>
            <div style="font-size:0.76rem;color:#78350f">Bagikan kode ini agar temanmu mengetiknya di kolom Cari lalu klik Gabung!</div>
            <button class="gbtn gbtn-red gbtn-sm" onclick="cancelOrLeaveSnakesPvp()">❌ Batalkan Meja</button>
          </div>` : `
          <button class="gbtn gbtn-green gbtn-sm gbtn-full" onclick="createSnakesPvpTable()">🎲 Buat Meja Ular Tangga 1v1</button>`}
      </div>
      <div style="display:grid;gap:6px;max-height:210px;overflow-y:auto">
        <b style="color:#543211;font-size:0.85rem">📋 ${activeCode ? `Meja Terbuka di ${esc(activeCode)} (${others.length})` : 'Daftar Meja Duel 1v1'}</b>
        ${activeCode
          ? (others.map(d => {
              const pet = petIconFromEq(d.p1Equipped);
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:9px;background:#fffdf7;border:1.5px solid #dec394">
                  <div style="font-size:0.84rem"><b>🎲 ${esc(d.p1Name)} ${pet}</b><div style="font-size:0.75rem;color:var(--ink-soft)">Papan 100 Petak · 1v1</div></div>
                  <button class="gbtn gbtn-gold gbtn-sm" onclick="acceptSnakesPvpTable('${esc(d.id)}')">⚔️ Gabung!</button>
                </div>`;
            }).join('') || '<p style="font-size:0.82rem;color:var(--ink-soft)">Belum ada meja terbuka di kode ini. Klik <b>Buat Meja</b> atau masukkan kode dari temanmu!</p>')
          : '<p style="font-size:0.82rem;color:var(--ink-soft)">Belum ada kode meja aktif. Ketik kode meja dari teman lalu klik <b>Cari</b>, atau klik <b>Buat Meja</b> untuk membuat kode meja baru!</p>'}
      </div>`;
  } else {
    const isMyPvpTurn = pvpInMatch && md.status === 'active' && md.turn === mySlot && !md.pendingEvent && !snakesPvp.clashReplay;
    const isOppPvpTurn = pvpInMatch && md.status === 'active' && !isMyPvpTurn;
    const pvpDone = pvpInMatch && md.status === 'done';
    const isLocalDone = !isPvp && !!ss.winner;
    const canRoll = isPvp
      ? (isMyPvpTurn && !ss.rolling && !ss.movingWho)
      : (!ss.rolling && !ss.movingWho && !ss.pendingChallenge && !ss.winner && ss.turn === 'player');

    let rollText = '🎲 Lempar Dadu!';
    if (pvpDone || isLocalDone) rollText = 'Selesai!';
    else if (ss.rolling) rollText = 'Dadu Berputar 3D…';
    else if (ss.movingWho) rollText = 'Melompat…';
    else if (isPvp) {
      if (md.pendingEvent) rollText = '⚔️ Selesaikan Tantangan!';
      else rollText = isMyPvpTurn ? '🎲 Giliranmu! Lempar!' : `⏳ Giliran ${esc(snakesActorLabel('bot'))}…`;
    } else if (ss.mode === 'bot' && ss.turn === 'bot') {
      rollText = '🤖 Giliran Bot…';
    }

    const oppName = snakesActorLabel('bot');
    const pvpWaitMsg = (pvpInMatch && md.pendingEvent && md.pendingEvent.slot && md.pendingEvent.slot !== mySlot)
      ? `<div style="padding:7px 9px;border-radius:8px;background:#fef3c7;border:1.5px solid #f59e0b;font-size:0.82rem;font-weight:700;color:#78350f">⏳ ${esc(oppName)} sedang menjawab tantangan ${md.pendingEvent.type === 'ladder' ? 'Tangga 🪜' : 'Ular 🐍'}…</div>`
      : '';

    sideBody = `
      <div class="sl-status-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span>${state.avatarIcon} <b>${esc(state.name)}</b>: Petak <b class="tnum">${ss.playerPos}/${maxTile}</b></span>
          ${((isPvp && md.status === 'active' && md.turn === mySlot) || (!isPvp && ss.mode !== 'solo' && ss.turn === 'player' && !ss.winner))
            ? '<span style="font-size:0.74rem;color:#15803d;font-weight:800">● Giliranmu</span>' : ''}
        </div>
        ${showOppOnBoard ? `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <span>${p2Icon} <b>${esc(oppName)}</b>: Petak <b class="tnum">${ss.botPos}/${maxTile}</b></span>
            ${((isPvp && md.status === 'active' && md.turn === oppSlot) || (!isPvp && ss.turn === 'bot' && !ss.winner))
              ? '<span style="font-size:0.74rem;color:#b91c1c;font-weight:800">● Giliran</span>' : ''}
          </div>` : ''}
      </div>
      ${pvpWaitMsg}
      <div class="sl-dice-area">
        ${renderDice3D(ss.dice, ss.rolling)}
        <button class="gbtn gbtn-gold gbtn-lg gbtn-full" onclick="rollSnakesDice()" ${canRoll ? '' : 'disabled'}>
          ${rollText}
        </button>
      </div>
      <div class="sl-log">${ss.log}</div>
      ${pvpDone ? `
        <div style="padding:10px;border-radius:9px;background:${md.winner === myKey ? '#ecfdf5' : '#fef2f2'};border:2px solid ${md.winner === myKey ? '#16a34a' : '#dc2626'};text-align:center;font-weight:800;color:${md.winner === myKey ? '#166534' : '#991b1b'}">
          ${md.winner === myKey ? '🏆 KAMU MENANG DUEL 1v1! (+150 🪙)' : `🏆 ${esc(oppName)} Menang! (+30 🪙)`}
        </div>
        <button class="gbtn gbtn-green gbtn-full" onclick="cancelOrLeaveSnakesPvp()">🔄 Cari Lawan Lagi</button>
      ` : (isPvp ? `
        <button class="gbtn gbtn-wood gbtn-sm gbtn-full" onclick="cancelOrLeaveSnakesPvp()">↩️ Keluar Meja 1v1</button>
      ` : (ss.winner ? `<button class="gbtn gbtn-green gbtn-full" onclick="resetSnakes(snakesState.mode)">🔄 Main Lagi</button>` : ''))}`;
  }

  let modalHtml = '';
  let pvpClashCanvasCfg = null;
  if (isPvp && snakesPvp.clashReplay) {
    const cr = snakesPvp.clashReplay;
    const oppName = snakesActorLabel('bot');
    const myOk = amP1 ? cr.p1Ok : cr.p2Ok;
    modalHtml = `
      <div class="modal-backdrop">
        <div class="panel modal-card" style="max-width:620px;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 style="font-family:var(--f-display);color:#b91c1c;font-size:1.38rem">⚡ Pertarungan Petak ${cr.tile}!</h2>
            <span class="badge-pill" style="font-size:0.75rem">${esc(state.name)} vs ${esc(oppName)}</span>
          </div>
          <div class="sl-duel-stage"><canvas id="snakesDuelCanvas" width="800" height="265"></canvas></div>
          <div class="explain-box ${myOk ? '' : 'wrong'}" style="text-align:center;font-weight:700">${esc(cr.note)}</div>
        </div>
      </div>`;
    pvpClashCanvasCfg = {
      canvasId: 'snakesDuelCanvas', page: 'snakes',
      leftSrc: 'assets/fighter-hero.png', rightSrc: 'assets/fighter-hero.png',
      leftName: `🤠 ${state.name}`, rightName: `🛡️ ${oppName}`,
      leftEq: state.equipped || {}, rightEq: (amP1 ? md.p2?.equipped : md.p1?.equipped) || {}, doneState: ''
    };
  } else if (pvpInMatch && md.status === 'active' && md.pendingEvent && !ss.movingWho) {
    const pe = md.pendingEvent;
    if (pe.type === 'clash') {
      const oppName = snakesActorLabel('bot');
      const oppObj = amP1 ? md.p2 : md.p1;
      const q = pe.q || window.generateQuestion('bilangan-bulat');
      modalHtml = `
        <div class="modal-backdrop">
          <div class="panel modal-card" style="max-width:620px;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <h2 style="font-family:var(--f-display);color:#b91c1c;font-size:1.38rem">
                ⚔️ ${pe.clashCollision ? 'Tabrakan Siswa vs Siswa!' : 'Duel Ular Tangga 1v1!'} (Petak ${pe.tile})
              </h2>
              <span class="badge-pill" style="font-size:0.75rem">${esc(state.name)} vs ${esc(oppName)}</span>
            </div>
            <div class="sl-duel-stage"><canvas id="snakesDuelCanvas" width="800" height="265"></canvas></div>
            ${pe.mySubmitted ? `
              <div style="text-align:center;padding:12px;font-weight:700;color:#0f5f7d">
                ⏳ Jurus &amp; jawabanmu sudah terkirim! Menunggu <b>${esc(oppName)}</b> menyelesaikan duel…
              </div>
            ` : `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <b style="font-size:0.88rem;color:#543211">Pilih Jurus lalu Jawab Soal Bersamaan!</b>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${DUEL_MOVES.map(m => `
                    <button class="gbtn gbtn-sm ${snakesPvp.chosenMove === m.id ? 'gbtn-gold' : 'gbtn-wood'}"
                      onclick="snakesPvp.chosenMove='${m.id}';audio.play('click');renderSnakesLadders()">
                      ${m.icon} ${m.name}
                    </button>`).join('')}
                  <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮</button>
                  <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Duel 1v1')">✏️</button>
                </div>
              </div>
              <div class="q-box">${formatMathHTML(q.text)}</div>
              <div class="opts-grid">
                ${q.options.map((opt, i) => `
                  <button class="opt-btn" onclick="submitSnakesPvpClashAnswer(${i})">
                    <span class="opt-key">${LABELS[i]}</span>
                    <span>${formatMathHTML(opt)}</span>
                  </button>`).join('')}
              </div>`}
          </div>
        </div>`;
      pvpClashCanvasCfg = {
        canvasId: 'snakesDuelCanvas', page: 'snakes',
        leftSrc: 'assets/fighter-hero.png', rightSrc: 'assets/fighter-hero.png',
        leftName: `🤠 ${state.name}`, rightName: `🛡️ ${oppName}`,
        leftEq: state.equipped || {}, rightEq: (oppObj && oppObj.equipped) || {}, doneState: ''
      };
    } else if ((pe.type === 'ladder' || pe.type === 'snake') && pe.slot === mySlot && !ss.movingWho) {
      const q = pe.q || window.generateQuestion('bilangan-bulat');
      const isLadder = pe.type === 'ladder';
      modalHtml = `
        <div class="modal-backdrop">
          <div class="panel modal-card" style="gap:12px">
            <h2 style="font-family:var(--f-display);color:${isLadder ? '#15803d' : '#b91c1c'};font-size:1.5rem">
              ${isLadder ? `🪜 Tangga Menuju Petak ${pe.to}!` : `🐍 Serangan Ular di Petak ${pe.from}!`}
            </h2>
            <p style="font-size:0.94rem">
              ${isLadder
                ? 'Jawab soal ini dengan BENAR untuk langsung memanjat tangga!'
                : `Jawab dengan BENAR untuk bertahan di Petak ${pe.from}, atau meluncur ke Petak ${pe.to}!`}
            </p>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-size:0.84rem;color:var(--ink-soft);font-weight:600">Alat bantu:</span>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮 Kalkulator</button>
                <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Ular Tangga 1v1')">✏️ Kertas Hitung</button>
              </div>
            </div>
            <div class="q-box">${formatMathHTML(q.text)}</div>
            <div class="opts-grid">
              ${q.options.map((opt, i) => `
                <button class="opt-btn" onclick="answerSnakesPvpChallenge(${i})">
                  <span class="opt-key">${LABELS[i]}</span>
                  <span>${formatMathHTML(opt)}</span>
                </button>`).join('')}
            </div>
          </div>
        </div>`;
    }
  } else if (ss.pendingChallenge) {
    modalHtml = renderSnakesModal();
  }

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="sl-layout">
        <div class="panel sl-board-panel">
          <div class="sl-board-wrap">
            <svg class="sl-overlay-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
              ${ladderSvg}
              ${snakeSvg}
            </svg>
            <div class="sl-grid">${cells.join('')}</div>
          </div>
        </div>

        <aside class="panel sl-side">
          <h2 class="gh wood" style="font-size:1.75rem;margin-bottom:2px">🎲 Ular Tangga 100</h2>
          <p class="heading-sub" style="font-size:0.88rem;color:var(--ink-soft)">
            Capai <b>Petak ${maxTile}</b> lebih dulu! Taklukkan <b>Tangga (🪜)</b>, hindari <b>Ular (🐍)</b>, dan adu jurus <b>Duel Siswa vs Siswa (⚔️)</b>!
          </p>

          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="gbtn gbtn-sm ${ss.mode === 'bot' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="resetSnakes('bot')">🤖 Lawan Bot</button>
            <button class="gbtn gbtn-sm ${ss.mode === 'pvp' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="resetSnakes('pvp')">⚔️ Duel 1v1 Siswa</button>
            <button class="gbtn gbtn-sm ${ss.mode === 'solo' ? 'gbtn-gold' : 'gbtn-wood'}" onclick="resetSnakes('solo')">🧭 Solo</button>
          </div>

          ${sideBody}
        </aside>
      </div>

      ${modalHtml}
    </div>`;

  if (pvpClashCanvasCfg) {
    syncDuelStageCanvas(pvpClashCanvasCfg);
  } else if (ss.pendingChallenge && ss.pendingChallenge.type === 'duel') {
    const ch = ss.pendingChallenge;
    const isP1Attacker = ch.who === 'player';
    syncDuelStageCanvas({
      canvasId: 'snakesDuelCanvas',
      page: 'snakes',
      leftSrc: 'assets/fighter-hero.png',
      rightSrc: 'assets/fighter-bulat.png',
      leftName: isP1Attacker ? `🤠 ${state.name}` : '🤖 Bot Penjelajah',
      rightName: isP1Attacker ? '🤖 Bot Penjelajah' : `🤠 ${state.name}`,
      leftEq: isP1Attacker ? (state.equipped || {}) : {},
      rightEq: isP1Attacker ? {} : (state.equipped || {}),
      doneState: ''
    });
  }
}

function renderSnakesModal() {
  const ch = snakesState.pendingChallenge;
  if (ch.type === 'duel') {
    const fighterName = snakesActorLabel(ch.who);
    const oppName = ch.who === 'player' ? snakesActorLabel('bot') : snakesActorLabel('player');
    let duelBody = '';
    if (ch.phase === 'pick') {
      duelBody = `
        <p style="font-size:0.9rem;color:var(--ink-soft);margin:0">
          ${ch.clashCollision
            ? `<b>${esc(fighterName)}</b> berhadapan langsung dengan <b>${esc(oppName)}</b> di Petak ${ch.from}!`
            : (ch.botInitiated
                ? `🤖 <b>Bot Penjelajah</b> menantangmu Duel di Petak ${ch.from}! Menangkan duel agar Bot terdorong mundur!`
                : `<b>${esc(fighterName)}</b> menginjak <b>Petak Arena Duel ${ch.from}</b> melawan <b>${esc(oppName)}</b>!`)}
          Pilih jurus untuk mengadu kekuatan!
        </p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
          ${DUEL_MOVES.map(m => `
            <button class="gbtn gbtn-gold gbtn-sm gbtn-full" onclick="pickSnakesDuelMove('${m.id}')">
              ${m.icon} ${m.name}
            </button>`).join('')}
        </div>`;
    } else if (ch.phase === 'answer') {
      const q = ch.q;
      duelBody = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <b style="color:#0f3f59;font-size:0.9rem">Jurus: ${ch.chosenMove.icon} ${ch.chosenMove.name} · Giliran ${esc(fighterName)}</b>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮 Kalkulator</button>
            <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Duel Ular Tangga')">✏️ Kertas Hitung</button>
          </div>
        </div>
        <div class="q-box">${formatMathHTML(q.text)}</div>
        <div class="opts-grid">
          ${q.options.map((opt, i) => `
            <button class="opt-btn" onclick="submitSnakesDuelAnswer(${i})">
              <span class="opt-key">${LABELS[i]}</span>
              <span>${formatMathHTML(opt)}</span>
            </button>`).join('')}
        </div>`;
    } else {
      duelBody = `
        <div class="explain-box ${ch.resultOk ? '' : 'wrong'}" style="text-align:center;font-weight:700">
          ${esc(ch.resultNote || '⚔️ Pertarungan berlangsung!')}
        </div>`;
    }
    return `
      <div class="modal-backdrop">
        <div class="panel modal-card" style="max-width:620px;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <h2 style="font-family:var(--f-display);color:#b91c1c;font-size:1.42rem">
              ⚔️ ${ch.clashCollision ? 'Tabrakan Duel!' : 'Duel Ular Tangga!'} (Petak ${ch.from})
            </h2>
            <span class="badge-pill" style="font-size:0.75rem">${esc(fighterName)} vs ${esc(oppName)}</span>
          </div>
          <div class="sl-duel-stage">
            <canvas id="snakesDuelCanvas" width="800" height="265"></canvas>
          </div>
          ${duelBody}
        </div>
      </div>`;
  }

  const q = ch.q;
  const isLadder = ch.type === 'ladder';
  const whoName = snakesActorLabel(ch.who || 'player');
  return `
    <div class="modal-backdrop">
      <div class="panel modal-card" style="gap:12px">
        <h2 style="font-family:var(--f-display);color:${isLadder ? '#15803d' : '#b91c1c'};font-size:1.5rem">
          ${isLadder ? `🪜 ${esc(whoName)}: Tangga Menuju Petak ${ch.to}!` : `🐍 ${esc(whoName)}: Serangan Ular di Petak ${ch.from}!`}
        </h2>
        <p style="font-size:0.94rem">
          ${isLadder
            ? 'Jawab soal ini dengan BENAR untuk langsung memanjat tangga!'
            : `Jawab dengan BENAR untuk bertahan, atau meluncur turun ke Petak ${ch.to}!`}
        </p>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="font-size:0.84rem;color:var(--ink-soft);font-weight:600">Gunakan alat bantu jika perlu:</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮 Kalkulator</button>
            <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Ular Tangga')">✏️ Kertas Hitung</button>
          </div>
        </div>
        <div class="q-box">${formatMathHTML(q.text)}</div>
        <div class="opts-grid">
          ${q.options.map((opt, i) => `
            <button class="opt-btn" onclick="answerSnakesChallenge(${i})">
              <span class="opt-key">${LABELS[i]}</span>
              <span>${formatMathHTML(opt)}</span>
            </button>`).join('')}
        </div>
      </div>
    </div>`;
}

function hopSnakesToken(who, fromPos, toPos, runId, onDone) {
  const maxTile = SNAKES_MAX();
  const goal = Math.max(1, Math.min(maxTile, toPos));
  let cur = Math.max(1, Math.min(maxTile, fromPos));
  if (cur === goal) {
    snakesState.movingWho = null;
    snakesState.steppingTile = 0;
    onDone();
    return;
  }
  const step = goal > cur ? 1 : -1;
  const stepNext = () => {
    if (runId !== snakesState.runId || currentPage !== 'snakes') {
      snakesState.movingWho = null;
      snakesState.steppingTile = 0;
      return;
    }
    cur += step;
    snakesState.movingWho = who;
    snakesState.steppingTile = cur;
    if (who === 'player') snakesState.playerPos = cur;
    else snakesState.botPos = cur;
    audio.play('hop');
    render();
    if (cur !== goal && cur > 1 && cur < maxTile) {
      snakesWaitTo = setTimeout(stepNext, 165);
    } else {
      snakesWaitTo = setTimeout(() => {
        if (runId !== snakesState.runId || currentPage !== 'snakes') return;
        snakesState.movingWho = null;
        snakesState.steppingTile = 0;
        onDone();
      }, 200);
    }
  };
  snakesWaitTo = setTimeout(stepNext, 110);
}

function finishSnakesWin(who) {
  const ss = snakesState;
  const maxTile = SNAKES_MAX();
  const isP1 = who === 'player';
  ss.winner = who;
  if (isP1) {
    ss.log = `🎉 ${esc(state.name)} mencapai Petak ${maxTile} dan MENANG! (+150 Koin)`;
    state.recordModePlay('snakesWins');
    state.addCoins(150);
    audio.play('victory');
    createConfetti(42);
  } else if (ss.mode === 'pvp2') {
    ss.log = `🏆 ${esc(snakesActorLabel('bot'))} mencapai Petak ${maxTile} lebih dulu & MENANG! (+30 Koin partisipasi untuk ${esc(state.name)})`;
    state.addCoins(30);
    audio.play('victory');
    createConfetti(36);
  } else {
    ss.log += `<br>🤖 Bot mencapai Petak ${maxTile} lebih dulu! Ayo balas di ronde berikutnya!`;
    audio.play('wrong');
  }
  render();
}

function resolveSnakesLanding(who, target, roll, runId) {
  const ss = snakesState;
  const maxTile = SNAKES_MAX();
  const cfg = GAME_DATA.snakesBoard;
  const duelTiles = cfg.duels || [];
  const actor = snakesActorLabel(who);
  const otherPos = who === 'player' ? ss.botPos : ss.playerPos;

  if (target === maxTile) return finishSnakesWin(who);

  if (cfg.treasures.includes(target)) {
    if (who === 'player') state.addCoins(25);
    audio.play('coin');
    ss.log = `🎲 ${esc(actor)} lempar ${roll} → Petak Harta Karun ${target}${who === 'player' ? ' (+25 Koin)' : ''}!`;
  } else {
    ss.log = `🎲 ${esc(actor)} lempar ${roll} → tiba di Petak ${target}.`;
  }

  if (cfg.ladders[target]) {
    if (who === 'player' || ss.mode === 'pvp2') {
      ss.pendingChallenge = { type: 'ladder', who, from: target, to: cfg.ladders[target], q: window.generateQuestion(rand(islands).id) };
      render();
      return;
    }
    const climbTo = Math.random() < 0.65 ? cfg.ladders[target] : target;
    if (climbTo !== target) {
      ss.log += `<br>🤖 Bot memanjat tangga ke Petak ${climbTo}!`;
      return hopSnakesToken('bot', target, climbTo, runId, () => advanceSnakesTurn('bot', runId));
    }
    return advanceSnakesTurn('bot', runId);
  }

  if (cfg.snakes[target]) {
    if (who === 'player' || ss.mode === 'pvp2') {
      ss.pendingChallenge = { type: 'snake', who, from: target, to: cfg.snakes[target], q: window.generateQuestion(rand(islands).id) };
      render();
      return;
    }
    if (Math.random() < 0.55) {
      const slipTo = cfg.snakes[target];
      ss.log += `<br>🤖 Bot tergelincir ular ke Petak ${slipTo}!`;
      return hopSnakesToken('bot', target, slipTo, runId, () => advanceSnakesTurn('bot', runId));
    }
    return advanceSnakesTurn('bot', runId);
  }

  const isCollision = ss.mode !== 'solo' && target === otherPos && target > 1 && target < maxTile;
  const isDuelTile = ss.mode !== 'solo' && duelTiles.includes(target);
  if (isCollision || isDuelTile) {
    const botInit = ss.mode === 'bot' && who === 'bot';
    const fighterWho = botInit ? 'player' : who;
    const nextTurn = botInit ? 'player' : (ss.mode === 'solo' ? 'player' : (who === 'player' ? 'bot' : 'player'));
    ss.pendingChallenge = {
      type: 'duel',
      who: fighterWho,
      botInitiated: botInit,
      nextTurn,
      from: target,
      clashCollision: isCollision,
      phase: 'pick',
      q: window.generateQuestion(rand(islands).id),
      chosenMove: null,
      oppMove: rand(DUEL_MOVES),
      resultOk: false,
      resultNote: ''
    };
    audio.play('slash');
    render();
    return;
  }

  advanceSnakesTurn(who, runId);
}

function rollSnakesDice() {
  const ss = snakesState;
  if (ss.mode === 'pvp') return rollSnakesPvpDice();
  const maxTile = SNAKES_MAX();
  if (ss.rolling || ss.movingWho || ss.winner || ss.pendingChallenge) return;
  if (ss.turn !== 'player') return;
  const activeWho = 'player';
  if (ss.playerPos === 1 && ss.botPos === 1 && ss.turn === 'player') {
    state.recordModePlay('snakes');
    state.save('Ular Tangga 100');
  }
  const runId = ss.runId;
  if (snakesSpinIv) { clearInterval(snakesSpinIv); snakesSpinIv = null; }
  ss.rolling = true;
  audio.play('click');
  render();

  snakesSpinIv = setInterval(() => {
    if (runId !== snakesState.runId || currentPage !== 'snakes') {
      clearInterval(snakesSpinIv);
      snakesSpinIv = null;
      return;
    }
    audio.play('hop');
  }, 210);

  snakesWaitTo = setTimeout(() => {
    clearInterval(snakesSpinIv);
    snakesSpinIv = null;
    if (runId !== snakesState.runId || currentPage !== 'snakes') {
      snakesState.rolling = false;
      return;
    }
    const roll = Math.floor(Math.random() * 6) + 1;
    snakesState.rolling = false;
    snakesState.dice = roll;
    const startPos = activeWho === 'player' ? snakesState.playerPos : snakesState.botPos;
    const target = Math.min(maxTile, startPos + roll);
    snakesState.log = `🎲 ${esc(snakesActorLabel(activeWho))} melempar dadu 3D → angka <b>${roll}</b>! Melompat ke Petak ${target}…`;
    audio.play('coin');
    render();

    snakesWaitTo = setTimeout(() => {
      if (runId !== snakesState.runId || currentPage !== 'snakes') return;
      hopSnakesToken(activeWho, startPos, target, runId, () => {
        if (runId !== snakesState.runId || currentPage !== 'snakes') return;
        resolveSnakesLanding(activeWho, target, roll, runId);
      });
    }, 420);
  }, 850);
}

function pickSnakesDuelMove(moveId) {
  const ch = snakesState.pendingChallenge;
  if (!ch || ch.type !== 'duel' || ch.phase !== 'pick') return;
  ch.chosenMove = DUEL_MOVES.find(m => m.id === moveId) || DUEL_MOVES[0];
  ch.oppMove = rand(DUEL_MOVES);
  ch.phase = 'answer';
  audio.play('click');
  render();
}

function submitSnakesDuelAnswer(idx) {
  const ss = snakesState;
  const maxTile = SNAKES_MAX();
  const ch = ss.pendingChallenge;
  if (!ch || ch.type !== 'duel' || ch.phase !== 'answer' || ss.movingWho || ss.winner) return;
  const runId = ss.runId;
  const fighterWho = ch.who || 'player';
  const oppWho = fighterWho === 'player' ? 'bot' : 'player';
  const ok = idx === ch.q.correct;

  if (fighterWho === 'player') {
    state.totalAnswered++;
    state.recordTopicAnswer(ch.q?.topic, ok);
    if (ok) state.totalCorrect++;
  }

  const winMove = ch.chosenMove && ch.chosenMove.beats === ch.oppMove.id;
  const sameMove = ch.chosenMove && ch.chosenMove.id === ch.oppMove.id;
  const pDmg = ok ? (winMove ? 12 : (sameMove ? 7 : 5)) : 0;
  const bDmg = ok ? 0 : 10;
  const selfStep = ok ? (winMove ? 3 : 2) : -2;
  const oppStep = ok ? (winMove ? -3 : -1) : 0;
  const coinsWon = ok && fighterWho === 'player' ? (winMove ? 35 : 25) : 0;
  if (coinsWon > 0) state.addCoins(coinsWon);

  ch.phase = 'clash';
  ch.resultOk = ok;
  ch.resultNote = ok
    ? `⚡ MENANG DUEL! ${esc(snakesActorLabel(fighterWho))} maju +${selfStep} petak & ${esc(snakesActorLabel(oppWho))} mundur ${oppStep} petak!${coinsWon ? ` (+${coinsWon} Koin)` : ''}`
    : `💥 KALAH DUEL! (${ch.q.explanation}) ${esc(snakesActorLabel(fighterWho))} terdorong mundur 2 petak!`;

  triggerDuelClash(pDmg, bDmg, ch.chosenMove.id, ch.oppMove.id);
  audio.play(ok ? 'slash' : 'shield');
  setTimeout(() => audio.play(ok ? 'clash' : 'wrong'), 360);
  if (ok) createConfetti(18);
  state.save('Duel Ular Tangga');
  render();

  snakesWaitTo = setTimeout(() => {
    if (runId !== ss.runId || currentPage !== 'snakes') return;
    stopDuelCanvas();
    ss.pendingChallenge = null;
    ss.log = `⚔️ ${ch.resultNote}`;

    const curSelf = fighterWho === 'player' ? ss.playerPos : ss.botPos;
    const curOpp = oppWho === 'player' ? ss.playerPos : ss.botPos;
    const nextSelf = Math.max(1, Math.min(maxTile, curSelf + selfStep));
    const nextOpp = Math.max(1, Math.min(maxTile, curOpp + oppStep));

    if (oppWho === 'player') ss.playerPos = nextOpp;
    else ss.botPos = nextOpp;

    hopSnakesToken(fighterWho, curSelf, nextSelf, runId, () => {
      if (runId !== ss.runId || currentPage !== 'snakes') return;
      if (nextSelf === maxTile) return finishSnakesWin(fighterWho);
      advanceSnakesTurn(fighterWho, runId, ch.nextTurn);
    });
  }, 1350);
}

function answerSnakesChallenge(idx) {
  const ss = snakesState;
  const ch = ss.pendingChallenge;
  if (!ch || ch.type === 'duel' || ss.movingWho || ss.winner) return;
  const runId = ss.runId;
  const who = ch.who || 'player';
  const actor = snakesActorLabel(who);
  const ok = idx === ch.q.correct;
  ss.pendingChallenge = null;

  if (who === 'player') {
    state.totalAnswered++;
    state.recordTopicAnswer(ch.q?.topic, ok);
    if (ok) state.totalCorrect++;
  }
  if (ok) {
    audio.play('correct');
    createConfetti(18);
    if (ch.type === 'ladder') {
      if (who === 'player') ss.playerPos = ch.to;
      else ss.botPos = ch.to;
      if (who === 'player') state.addCoins(30);
      ss.log = `✅ Benar! ${esc(actor)} memanjat tangga ke Petak ${ch.to}!${who === 'player' ? ' (+30 Koin)' : ''}`;
    } else {
      if (who === 'player') state.addCoins(20);
      ss.log = `✅ Tangkisan sukses! ${esc(actor)} tetap aman di Petak ${ch.from}!${who === 'player' ? ' (+20 Koin)' : ''}`;
    }
  } else {
    audio.play('wrong');
    if (ch.type === 'ladder') {
      ss.log = `❌ Kurang tepat (${ch.q.explanation}). ${esc(actor)} gagal memanjat, tetap di Petak ${ch.from}.`;
    } else {
      if (who === 'player') ss.playerPos = ch.to;
      else ss.botPos = ch.to;
      ss.log = `❌ Meleset (${ch.q.explanation}). ${esc(actor)} meluncur ke Petak ${ch.to}!`;
    }
  }
  state.save();
  advanceSnakesTurn(who, runId);
}

function advanceSnakesTurn(justMovedWho, runId = snakesState.runId, forcedNextTurn = '') {
  const ss = snakesState;
  const maxTile = SNAKES_MAX();
  if (ss.mode === 'solo' || ss.winner) {
    ss.turn = 'player';
    render();
    return;
  }
  if (ss.mode === 'pvp2') {
    ss.turn = forcedNextTurn || (justMovedWho === 'player' ? 'bot' : 'player');
    render();
    return;
  }
  // mode === 'bot'
  if (forcedNextTurn === 'player' || justMovedWho === 'bot') {
    ss.turn = 'player';
    render();
    return;
  }
  ss.turn = 'bot';
  ss.rolling = true;
  render();

  snakesWaitTo = setTimeout(() => {
    if (runId !== ss.runId || currentPage !== 'snakes') {
      ss.rolling = false;
      return;
    }
    const bRoll = Math.floor(Math.random() * 6) + 1;
    ss.rolling = false;
    ss.dice = bRoll;
    render();
    snakesWaitTo = setTimeout(() => {
      if (runId !== ss.runId || currentPage !== 'snakes') return;
      const bStart = ss.botPos;
      const bLand = Math.min(maxTile, bStart + bRoll);
      hopSnakesToken('bot', bStart, bLand, runId, () => {
        if (runId !== ss.runId || currentPage !== 'snakes') return;
        resolveSnakesLanding('bot', bLand, bRoll, runId);
      });
    }, 340);
  }, 620);
}

// ── Online 1v1 Multiplayer Ular Tangga (Siswa vs Siswa) ─────────
function startSnakesPvpPolling() {
  if (snakesPollTimer) clearInterval(snakesPollTimer);
  if (snakesPvp.roomCode) refreshSnakesPvpState();
  snakesPollTimer = setInterval(() => {
    if (currentPage === 'snakes' && snakesState.mode === 'pvp' && snakesPvp.roomCode) {
      refreshSnakesPvpState();
    }
  }, 900);
}

function applySnakesPvpSnapshot(md, forceRender = false) {
  const prev = snakesPvp.myDuel;
  snakesPvp.myDuel = md || null;
  if (!md) {
    if (forceRender && currentPage === 'snakes') renderSnakesLadders();
    return;
  }
  const myKey = String(state.name || '').trim().toLowerCase();
  const amP1 = md.p1?.key === myKey;
  const mySlot = amP1 ? 'p1' : 'p2';
  const oppObj = amP1 ? md.p2 : md.p1;
  const serverMyPos = Number(amP1 ? md.p1Pos : md.p2Pos) || 1;
  const serverOppPos = Number(amP1 ? md.p2Pos : md.p1Pos) || 1;

  if (md.lastTreasure && md.lastTreasure.seq > snakesPvp.lastTreasureSeq) {
    snakesPvp.lastTreasureSeq = md.lastTreasure.seq;
    if (md.lastTreasure.slot === mySlot) {
      state.addCoins(25);
      state.save();
      audio.play('coin');
    }
  }

  if (md.lastClash && md.lastClash.seq > snakesPvp.lastClashSeq) {
    snakesPvp.lastClashSeq = md.lastClash.seq;
    const lc = md.lastClash;
    const myOk = amP1 ? lc.p1Ok : lc.p2Ok;
    const myDmg = amP1 ? lc.p1Dmg : lc.p2Dmg;
    const oppDmg = amP1 ? lc.p2Dmg : lc.p1Dmg;
    const myMove = amP1 ? lc.p1Move : lc.p2Move;
    const oppMove = amP1 ? lc.p2Move : lc.p1Move;
    if (lc.winnerSlot === mySlot) {
      state.addCoins(35);
      state.save();
      createConfetti(18);
    }
    snakesPvp.clashReplay = lc;
    if (snakesPvp.clashTo) clearTimeout(snakesPvp.clashTo);
    triggerDuelClash(myDmg, oppDmg, myMove, oppMove);
    audio.setBgmTheme('battle');
    audio.play(myOk ? 'slash' : 'shield');
    setTimeout(() => audio.play(myOk ? 'clash' : 'wrong'), 340);
    if (currentPage === 'snakes') renderSnakesLadders();
    snakesPvp.clashTo = setTimeout(() => {
      snakesPvp.clashReplay = null;
      stopDuelCanvas();
      if (currentPage === 'snakes') { audio.setBgmTheme('game'); renderSnakesLadders(); }
    }, 1500);
  }

  if (md.status === 'done' && snakesPvp.rewardedId !== md.id) {
    snakesPvp.rewardedId = md.id;
    if (md.winner === myKey) {
      state.recordModePlay('snakesWins');
      state.addCoins(150);
      audio.play('victory');
      createConfetti(42);
    } else {
      state.addCoins(30);
      audio.play('coin');
    }
    state.save('Ular Tangga 1v1');
  }

  if (md.rollSeq > snakesPvp.lastRollSeq) {
    snakesPvp.lastRollSeq = md.rollSeq;
    const moverWho = md.lastMover === mySlot ? 'player' : 'bot';
    const fromTile = Number(md.lastFrom || 1);
    const toTile = Number(md.lastLand || 1);
    snakesState.dice = Number(md.dice || 1);
    snakesState.log = md.log || snakesState.log;
    if (toTile !== fromTile) {
      const runId = snakesState.runId;
      hopSnakesToken(moverWho, fromTile, toTile, runId, () => {
        if (runId !== snakesState.runId || currentPage !== 'snakes') return;
        const cur = snakesPvp.myDuel || md;
        const nowAmP1 = cur.p1?.key === myKey;
        snakesState.playerPos = Number(nowAmP1 ? cur.p1Pos : cur.p2Pos) || 1;
        snakesState.botPos = Number(nowAmP1 ? cur.p2Pos : cur.p1Pos) || 1;
        snakesState.dice = Number(cur.dice || 1);
        renderSnakesLadders();
      });
      return;
    }
  }

  if (!snakesState.movingWho) {
    snakesState.playerPos = serverMyPos;
    snakesState.botPos = serverOppPos;
    snakesState.dice = Number(md.dice || 1);
    snakesState.log = md.log || snakesState.log;
  }

  const prevPe = prev?.pendingEvent;
  const curPe = md.pendingEvent;
  const changed = forceRender
    || !prev
    || prev.status !== md.status
    || prev.turn !== md.turn
    || prev.rollSeq !== md.rollSeq
    || prev.p1Pos !== md.p1Pos
    || prev.p2Pos !== md.p2Pos
    || prev.clashSeq !== md.clashSeq
    || Boolean(prevPe) !== Boolean(curPe)
    || prevPe?.type !== curPe?.type
    || prevPe?.mySubmitted !== curPe?.mySubmitted
    || (oppObj && prev.p2?.key !== md.p2?.key);

  if (changed && currentPage === 'snakes' && !snakesState.movingWho) {
    renderSnakesLadders();
  }
}

async function refreshSnakesPvpState(explicitCode = '') {
  const hasExplicit = typeof explicitCode === 'string' && explicitCode.trim().length > 0;
  const typed = (hasExplicit ? explicitCode : (snakesPvp.roomCode || '')).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  if (!typed) {
    snakesPvp.roomCode = '';
    snakesPvp.openDuels = [];
    if ($('#slPvpRoomInput') !== null && !snakesPvp.myDuel) {
      snakesPvp.error = 'Masukkan Kode Meja terlebih dahulu atau klik Buat Meja!';
      if (currentPage === 'snakes') renderSnakesLadders();
    }
    return;
  }
  const rc = typed;
  snakesPvp.roomCode = rc;
  try {
    const data = await mqApi.snakesState(rc, state.name);
    if (!data || !data.ok) {
      snakesPvp.error = (data && data.error) || 'Gagal memuat meja duel.';
      if (currentPage === 'snakes' && document.activeElement?.id !== 'slPvpRoomInput') renderSnakesLadders();
      return;
    }
    snakesPvp.error = '';
    const prevOpenSig = (snakesPvp.openDuels || []).map(d => d.id).join(',');
    const nextOpen = data.openDuels || [];
    const nextOpenSig = nextOpen.map(d => d.id).join(',');
    snakesPvp.openDuels = nextOpen;

    const prevExist = Boolean(snakesPvp.myDuel);
    const nextExist = Boolean(data.myDuel);
    const forceListUpdate = (prevOpenSig !== nextOpenSig || prevExist !== nextExist)
      && document.activeElement?.id !== 'slPvpRoomInput';
    applySnakesPvpSnapshot(data.myDuel || null, forceListUpdate);
  } catch {
    snakesPvp.error = 'Server Ular Tangga 1v1 belum merespons.';
    if (currentPage === 'snakes' && document.activeElement?.id !== 'slPvpRoomInput') renderSnakesLadders();
  }
}

async function createSnakesPvpTable() {
  const inp = $('#slPvpRoomInput');
  const rawCode = (inp?.value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  const rc = rawCode || `UT-${Math.floor(100 + Math.random() * 900)}`;
  snakesPvp.roomCode = rc;
  snakesPvp.error = '';
  const qs = Array.from({ length: 36 }, () => window.generateQuestion(rand(islands).id));
  audio.play('click');
  try {
    const d = await mqApi.snakesChallenge({ roomCode: rc, name: state.name, avatar: state.avatar, equipped: state.equipped, questions: qs });
    if (!d || !d.ok) { snakesPvp.error = (d && d.error) || 'Gagal membuat meja.'; return renderSnakesLadders(); }
    snakesPvp.lastRollSeq = 0;
    snakesPvp.lastClashSeq = 0;
    snakesPvp.lastTreasureSeq = 0;
    snakesPvp.rewardedId = '';
    snakesPvp.myDuel = d.duel;
    startSnakesPvpPolling();
    renderSnakesLadders();
  } catch {
    snakesPvp.error = 'Tidak terhubung ke server Duel 1v1.';
    renderSnakesLadders();
  }
}

async function acceptSnakesPvpTable(duelId) {
  audio.play('click');
  try {
    const d = await mqApi.snakesAccept({ duelId, name: state.name, avatar: state.avatar, equipped: state.equipped });
    if (!d || !d.ok) { snakesPvp.error = (d && d.error) || 'Gagal bergabung ke meja.'; return renderSnakesLadders(); }
    snakesPvp.lastRollSeq = d.duel?.rollSeq || 0;
    snakesPvp.lastClashSeq = d.duel?.clashSeq || 0;
    snakesPvp.lastTreasureSeq = 0;
    snakesPvp.rewardedId = '';
    state.recordModePlay('snakes');
    state.save('Ular Tangga 1v1');
    startSnakesPvpPolling();
    applySnakesPvpSnapshot(d.duel, true);
  } catch {
    snakesPvp.error = 'Gagal bergabung ke meja duel.';
    renderSnakesLadders();
  }
}

async function rollSnakesPvpDice() {
  const md = snakesPvp.myDuel;
  if (!md || md.status !== 'active' || md.pendingEvent || snakesState.rolling || snakesState.movingWho) return;
  const runId = snakesState.runId;
  snakesState.rolling = true;
  audio.play('click');
  renderSnakesLadders();
  try {
    await new Promise(res => setTimeout(res, 560));
    if (runId !== snakesState.runId || currentPage !== 'snakes') { snakesState.rolling = false; return; }
    const d = await mqApi.snakesRoll({ duelId: md.id, name: state.name });
    snakesState.rolling = false;
    if (d && d.ok && d.duel) {
      audio.play('coin');
      applySnakesPvpSnapshot(d.duel, true);
    } else {
      snakesPvp.error = (d && d.error) || 'Gagal melempar dadu.';
      renderSnakesLadders();
    }
  } catch {
    snakesState.rolling = false;
    renderSnakesLadders();
  }
}

async function answerSnakesPvpChallenge(idx) {
  const md = snakesPvp.myDuel;
  const pe = md?.pendingEvent;
  if (!md || !pe || pe.type === 'clash') return;
  const ok = idx === Number(pe.q?.correct);
  state.totalAnswered++;
  state.recordTopicAnswer(pe.q?.topic, ok);
  if (ok) {
    state.totalCorrect++;
    state.addCoins(pe.type === 'ladder' ? 30 : 20);
    audio.play('correct');
    createConfetti(18);
  } else {
    audio.play('wrong');
  }
  state.save('Ular Tangga 1v1');
  try {
    const d = await mqApi.snakesAnswer({ duelId: md.id, name: state.name, answerIdx: idx });
    if (d && d.ok && d.duel) applySnakesPvpSnapshot(d.duel, true);
  } catch {}
}

async function submitSnakesPvpClashAnswer(idx) {
  const md = snakesPvp.myDuel;
  const pe = md?.pendingEvent;
  if (!md || !pe || pe.type !== 'clash' || pe.mySubmitted) return;
  const ok = idx === Number(pe.q?.correct);
  state.totalAnswered++;
  state.recordTopicAnswer(pe.q?.topic, ok);
  if (ok) state.totalCorrect++;
  state.save('Duel Ular Tangga 1v1');
  audio.play('click');
  try {
    const d = await mqApi.snakesAnswer({ duelId: md.id, name: state.name, answerIdx: idx, moveId: snakesPvp.chosenMove });
    if (d && d.ok && d.duel) applySnakesPvpSnapshot(d.duel, true);
  } catch {}
}

async function cancelOrLeaveSnakesPvp() {
  const md = snakesPvp.myDuel;
  snakesPvp.myDuel = null;
  snakesPvp.roomCode = '';
  snakesPvp.openDuels = [];
  snakesPvp.clashReplay = null;
  snakesPvp.lastRollSeq = 0;
  snakesPvp.lastClashSeq = 0;
  snakesPvp.error = '';
  stopDuelCanvas();
  if (md && md.id) {
    try { await mqApi.snakesCancel({ duelId: md.id }); } catch {}
  }
  renderSnakesLadders();
}

// ── 2. ARENA DUEL STRATEGI (Bot Guru & Duel Cepat 1v1 Room) ───────
let duelState = { active: false };
let duelModeTab = 'bot'; // 'bot' | 'pvp'
let duelPollTimer = null;
let pvpState = {
  roomCode: '', openDuels: [], myDuel: null, lastClashRound: 0,
  chosenMove: 'lurus', clashActive: false, clashCache: null, rewardedId: '', error: ''
};
const DUEL_MOVES = [
  { id: 'lurus', name: 'Tebasan Lurus', icon: '🗡️', beats: 'tackle' },
  { id: 'tackle', name: 'Tackle Perisai', icon: '🛡️', beats: 'silang' },
  { id: 'silang', name: 'Tebasan Silang', icon: '⚔️', beats: 'lurus' }
];

const duelImgCache = {};
function getDuelSprite(src) {
  if (!duelImgCache[src]) {
    const im = new Image();
    im.src = src;
    duelImgCache[src] = im;
  }
  return duelImgCache[src];
}
getDuelSprite('assets/bg-arena.jpg');
getDuelSprite('assets/fighter-hero.png');

let duelAnim = {
  rafId: null, clashing: false, startMs: 0, dur: 1350,
  pDmg: 0, bDmg: 0, pMove: 'lurus', bMove: 'lurus',
  leftSrc: 'assets/fighter-hero.png', rightSrc: 'assets/fighter-bulat.png',
  leftName: '', rightName: '', leftEq: {}, rightEq: {}, doneState: '',
  sparks: []
};

function stopDuelCanvas() {
  if (duelAnim.rafId) { cancelAnimationFrame(duelAnim.rafId); duelAnim.rafId = null; }
}

function stopDuelPolling() {
  if (duelPollTimer) { clearInterval(duelPollTimer); duelPollTimer = null; }
  stopDuelCanvas();
  if (duelState.active && duelState.phase === 'done') {
    duelState.active = false;
  }
}

function triggerDuelClash(pDmg, bDmg, pMove = 'lurus', bMove = 'lurus') {
  duelAnim.clashing = true;
  duelAnim.startMs = performance.now();
  duelAnim.pDmg = pDmg;
  duelAnim.bDmg = bDmg;
  duelAnim.pMove = pMove;
  duelAnim.bMove = bMove;
  duelAnim.sparks = Array.from({ length: 28 }, (_, i) => ({
    x: 410 + (Math.random() - 0.5) * 40,
    y: 120 + (Math.random() - 0.5) * 50,
    vx: (Math.random() - 0.5) * 460,
    vy: -60 - Math.random() * 240,
    life: 1,
    color: i % 2 === 0 ? '#fde047' : '#38bdf8',
    delay: i < 14 ? 0.23 : 0.58
  }));
}

function syncDuelStageCanvas(cfg) {
  Object.assign(duelAnim, cfg);
  const cvId = cfg.canvasId || 'duelCanvas';
  const reqPage = cfg.page || 'duel';
  const canvas = document.getElementById(cvId);
  if (!canvas) return;
  stopDuelCanvas();
  let lastTs = performance.now();
  const loop = now => {
    const cv = document.getElementById(cvId);
    if (!cv || currentPage !== reqPage) { duelAnim.rafId = null; return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    drawDuelStage(cv, now, dt);
    duelAnim.rafId = requestAnimationFrame(loop);
  };
  duelAnim.rafId = requestAnimationFrame(loop);
}

function drawDuelSlashFx(ctx, cx, cy, moveId, prog, isEnemy) {
  if (prog <= 0 || prog >= 1) return;
  const col = isEnemy ? '#ef4444' : (moveId === 'tackle' ? '#38bdf8' : '#fde047');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.sin(prog * Math.PI);
  ctx.translate(cx, cy);
  if (isEnemy) ctx.scale(-1, 1);

  if (moveId === 'tackle') {
    const r = 34 + prog * 68;
    ctx.strokeStyle = col;
    ctx.lineWidth = 8 * (1 - prog * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  } else if (moveId === 'silang') {
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.lineWidth = 10 * (1 - prog * 0.45);
    const len = 72 * Math.min(1, prog * 2.1);
    ctx.beginPath();
    ctx.moveTo(-len, -len * 0.75); ctx.lineTo(len, len * 0.75);
    ctx.moveTo(-len, len * 0.75); ctx.lineTo(len, -len * 0.75);
    ctx.stroke();
  } else {
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.lineWidth = 12 * (1 - prog * 0.45);
    ctx.beginPath();
    ctx.arc(-18, 0, 82, -Math.PI * 0.42, -Math.PI * 0.42 + prog * Math.PI * 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDuelFighterSprite(ctx, img, x, floorY, height, facing, opts) {
  const { rot = 0, scX = 1, scY = 1, alpha = 1, flash = false, eq = {} } = opts || {};
  ctx.save();
  ctx.translate(x, floorY);
  ctx.globalAlpha = alpha;

  // Ground contact shadow
  ctx.fillStyle = 'rgba(6, 12, 22, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 48 * scX, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Optional equipped Starlight Cape aura
  if (eq && eq.cape === 'cape-star') {
    ctx.save();
    const gr = ctx.createRadialGradient(0, -height * 0.48, 12, 0, -height * 0.48, 95);
    gr.addColorStop(0, 'rgba(56, 189, 248, 0.48)');
    gr.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, -height * 0.48, 95, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.rotate(rot);
  ctx.scale(facing * scX, scY);

  if (img && img.complete && img.naturalWidth > 0) {
    const w = (img.naturalWidth / img.naturalHeight) * height;
    ctx.drawImage(img, -w / 2, -height, w, height);
    if (flash) {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, -height * 0.5, w * 0.35, height * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Hat crest / Pet companion floating alongside full-body fighter
  if (eq && eq.hat === 'hat-gold') {
    ctx.save();
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨', x + facing * 14, floorY - height - 4);
    ctx.restore();
  }
  const pet = petIconFromEq(eq);
  if (pet) {
    const px = x - facing * 64;
    const py = floorY - height * 0.65 + Math.sin(performance.now() * 0.0045) * 6;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 253, 247, 0.92)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pet, px, py + 1);
    ctx.restore();
  }
}

function drawDuelStage(canvas, nowMs, dt) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const floorY = 246, figH = 196;
  const tSec = nowMs / 1000;

  let tNorm = 0;
  if (duelAnim.clashing) {
    tNorm = Math.min(1, (nowMs - duelAnim.startMs) / duelAnim.dur);
    if (tNorm >= 1) duelAnim.clashing = false;
  }

  // Camera impact shake on strikes
  let shakeX = 0, shakeY = 0;
  const hit1 = duelAnim.clashing && tNorm >= 0.22 && tNorm <= 0.36 && duelAnim.pDmg > 0;
  const hit2 = duelAnim.clashing && tNorm >= 0.56 && tNorm <= 0.70 && duelAnim.bDmg > 0;
  if (hit1 || hit2) {
    shakeX = (Math.random() - 0.5) * 10;
    shakeY = (Math.random() - 0.5) * 7;
  }

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Arena Backdrop + Atmospheric Floor
  const bg = getDuelSprite('assets/bg-arena.jpg');
  if (bg.complete && bg.naturalWidth > 0) {
    ctx.drawImage(bg, -12, -8, W + 24, H + 16);
  } else {
    ctx.fillStyle = '#0c2738';
    ctx.fillRect(0, 0, W, H);
  }
  const vig = ctx.createLinearGradient(0, 0, 0, H);
  vig.addColorStop(0, 'rgba(6, 18, 28, 0.35)');
  vig.addColorStop(0.65, 'rgba(6, 18, 28, 0.08)');
  vig.addColorStop(1, 'rgba(6, 18, 28, 0.72)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Compute Fighter Choreography (Idle vs 2-Beat Shadow Fight Clash!)
  let lx = 210, rx = 590;
  let lRot = Math.sin(tSec * 2.2) * 0.025, rRot = -Math.sin(tSec * 2.2 + 1) * 0.025;
  let lScX = 1, lScY = 1 + Math.sin(tSec * 3.1) * 0.018;
  let rScX = 1, rScY = 1 + Math.sin(tSec * 3.1 + 1.4) * 0.018;
  let lAlpha = 1, rAlpha = 1, lFlash = false, rFlash = false;
  let popLeft = '', popRight = '', popLeftY = 0, popRightY = 0;

  if (duelAnim.clashing) {
    if (tNorm < 0.48) {
      const p = tNorm / 0.48;
      if (p < 0.45) {
        const dash = p / 0.45;
        lx = 210 + 165 * dash;
        rx = 590 - 75 * dash;
        lRot = 0.16 * dash;
      } else {
        const rec = (p - 0.45) / 0.55;
        lx = 375 - 155 * rec;
        lRot = 0.16 * (1 - rec);
        if (duelAnim.pDmg > 0) {
          rx = 515 + Math.sin(rec * Math.PI) * 55;
          rRot = Math.sin(rec * Math.PI) * 0.22;
          rFlash = rec < 0.45;
          popRight = `-${duelAnim.pDmg} HP!`;
          popRightY = rec * 34;
        } else {
          rx = 515 + rec * 55;
          popRight = '🛡️ TANGKIS!';
          popRightY = rec * 28;
        }
      }
    } else if (tNorm < 0.90) {
      const p = (tNorm - 0.48) / 0.42;
      if (p < 0.42) {
        const dash = p / 0.42;
        rx = 590 - 175 * dash;
        lx = 220 + 45 * dash;
        rRot = -0.16 * dash;
      } else {
        const rec = (p - 0.42) / 0.58;
        rx = 415 + 175 * rec;
        rRot = -0.16 * (1 - rec);
        if (duelAnim.bDmg > 0) {
          lx = 265 - Math.sin(rec * Math.PI) * 55;
          lRot = -Math.sin(rec * Math.PI) * 0.22;
          lFlash = rec < 0.45;
          popLeft = `-${duelAnim.bDmg} HP!`;
          popLeftY = rec * 34;
        } else {
          lx = 265 - rec * 55;
          popLeft = '🛡️ TANGKIS!';
          popLeftY = rec * 28;
        }
      }
    } else {
      const p = (tNorm - 0.90) / 0.10;
      lx = 210 + (1 - p) * 5;
      rx = 590 - (1 - p) * 5;
    }
  } else if (duelAnim.doneState === 'win') {
    rAlpha = 0.55; rScY = 0.86; rRot = 0.22;
  } else if (duelAnim.doneState === 'lose') {
    lAlpha = 0.55; lScY = 0.86; lRot = -0.22;
  }

  const leftImg = getDuelSprite(duelAnim.leftSrc);
  const rightImg = getDuelSprite(duelAnim.rightSrc);

  // Dash speed afterimages
  if (duelAnim.clashing && tNorm < 0.24) {
    drawDuelFighterSprite(ctx, leftImg, lx - 38, floorY, figH, 1, { rot: lRot, alpha: 0.25 });
    drawDuelFighterSprite(ctx, leftImg, lx - 72, floorY, figH, 1, { rot: lRot, alpha: 0.12 });
  }
  if (duelAnim.clashing && tNorm >= 0.48 && tNorm < 0.68) {
    drawDuelFighterSprite(ctx, rightImg, rx + 38, floorY, figH, -1, { rot: rRot, alpha: 0.25 });
  }

  // Draw Left Hero & Right Opponent Full-Body 3D Sprites
  drawDuelFighterSprite(ctx, leftImg, lx, floorY, figH, 1, { rot: lRot, scX: lScX, scY: lScY, alpha: lAlpha, flash: lFlash, eq: duelAnim.leftEq });
  drawDuelFighterSprite(ctx, rightImg, rx, floorY, figH, -1, { rot: rRot, scX: rScX, scY: rScY, alpha: rAlpha, flash: rFlash, eq: duelAnim.rightEq });

  // Draw Slash / Shield FX Burst
  if (duelAnim.clashing) {
    if (tNorm >= 0.20 && tNorm <= 0.46) {
      drawDuelSlashFx(ctx, 435, 130, duelAnim.pMove, (tNorm - 0.20) / 0.26, false);
    }
    if (tNorm >= 0.54 && tNorm <= 0.80) {
      drawDuelSlashFx(ctx, 355, 130, duelAnim.bMove, (tNorm - 0.54) / 0.26, true);
    }
  }

  // Draw Flying Combat Sparks
  duelAnim.sparks.forEach(sp => {
    if (!duelAnim.clashing || tNorm < sp.delay) return;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 520 * dt;
    sp.life = Math.max(0, sp.life - dt * 1.9);
    if (sp.life <= 0) return;
    ctx.fillStyle = sp.color;
    ctx.globalAlpha = sp.life;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 3.5 * sp.life + 1, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // Floating Damage Callouts
  const drawCallout = (txt, cx, cy, col) => {
    if (!txt) return;
    ctx.save();
    ctx.font = '700 24px "Lilita One", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1e1b18';
    ctx.strokeText(txt, cx, cy);
    ctx.fillStyle = col;
    ctx.fillText(txt, cx, cy);
    ctx.restore();
  };
  if (popRight) drawCallout(popRight, rx - 15, 58 - popRightY, duelAnim.pDmg > 0 ? '#fca5a5' : '#fde68a');
  if (popLeft) drawCallout(popLeft, lx + 15, 58 - popLeftY, duelAnim.bDmg > 0 ? '#fca5a5' : '#86efac');

  // Crisp Arena Bottom Fighter Tags
  const drawTag = (lbl, tx, isRight) => {
    ctx.font = '700 12.5px "Fredoka", sans-serif';
    const w = Math.max(82, ctx.measureText(lbl).width + 18);
    ctx.fillStyle = 'rgba(10, 22, 36, 0.85)';
    ctx.strokeStyle = isRight ? '#ef4444' : '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(tx - w / 2, H - 28, w, 22, 99);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl, tx, H - 17);
  };
  drawTag(duelAnim.leftName || 'Penjelajah', 110, false);
  drawTag(duelAnim.rightName || 'Lawan', W - 110, true);

  ctx.restore();
}

function petIconFromEq(eq) {
  if (!eq || !eq.pet) return '';
  return (shopItems.find(x => x.id === eq.pet) || {}).icon || '';
}

function switchDuelTab(tab) {
  duelModeTab = tab;
  audio.play('click');
  if (tab === 'pvp') {
    if (!pvpState.roomCode && typeof worldState !== 'undefined' && worldState.roomCode) {
      pvpState.roomCode = worldState.roomCode;
    }
    startPvpPolling();
  } else {
    stopDuelPolling();
  }
  renderDuel();
}

function startPvpPolling() {
  stopDuelPolling();
  if (pvpState.roomCode) refreshPvpState();
  duelPollTimer = setInterval(() => {
    if (currentPage === 'duel' && duelModeTab === 'pvp' && pvpState.roomCode) refreshPvpState();
  }, 900);
}

async function refreshPvpState(explicitCode = '') {
  const rc = (explicitCode || pvpState.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  if (!rc) return;
  pvpState.roomCode = rc;
  try {
    const data = await mqApi.duelState(rc, state.name);
    if (!data || !data.ok) {
      pvpState.error = (data && data.error) || 'Room tidak ditemukan.';
      pvpState.openDuels = [];
      pvpState.myDuel = null;
      if (currentPage === 'duel') renderDuel();
      return;
    }
    pvpState.error = '';
    pvpState.openDuels = data.openDuels || [];
    const prev = pvpState.myDuel;
    pvpState.myDuel = data.myDuel || null;

    // Detect newly resolved round clash!
    const lc = pvpState.myDuel?.lastClash;
    if (lc && lc.round > pvpState.lastClashRound) {
      pvpState.lastClashRound = lc.round;
      pvpState.clashCache = lc;
      pvpState.clashActive = true;
      const myKey = state.name.toLowerCase();
      const amP1 = pvpState.myDuel.p1.key === myKey;
      const myOk = amP1 ? lc.p1Ok : lc.p2Ok;
      triggerDuelClash(amP1 ? lc.p1Dmg : lc.p2Dmg, amP1 ? lc.p2Dmg : lc.p1Dmg, amP1 ? lc.p1Move : lc.p2Move, amP1 ? lc.p2Move : lc.p1Move);
      audio.play(myOk ? 'slash' : 'shield');
      setTimeout(() => audio.play('clash'), 360);
      setTimeout(() => {
        pvpState.clashActive = false;
        if (currentPage === 'duel') renderDuel();
      }, 1350);
    }

    if (pvpState.myDuel?.status === 'done' && pvpState.myDuel.winner === state.name.toLowerCase() && pvpState.rewardedId !== pvpState.myDuel.id) {
      pvpState.rewardedId = pvpState.myDuel.id;
      state.addCoins(50);
      createConfetti(32);
      audio.play('victory');
    }

    if (currentPage === 'duel' && (!prev || prev.status !== pvpState.myDuel?.status || prev.round !== pvpState.myDuel?.round || prev.mySubmitted !== pvpState.myDuel?.mySubmitted || pvpState.openDuels.length !== (data.openDuels || []).length || !pvpState.myDuel)) {
      renderDuel();
    }
  } catch {
    pvpState.error = 'Duel 1v1 membutuhkan server Python (server.py) aktif.';
    if (currentPage === 'duel') renderDuel();
  }
}

async function createPvpChallenge() {
  const inp = $('#pvpRoomInput');
  const rc = (inp?.value || pvpState.roomCode || '').trim().toUpperCase();
  if (!rc) { pvpState.error = 'Masukkan Kode Room Guru dulu!'; return renderDuel(); }
  pvpState.roomCode = rc;
  const qs = Array.from({ length: 6 }, () => window.generateQuestion(rand(islands).id));
  audio.play('click');
  try {
    const d = await mqApi.duelChallenge({ roomCode: rc, name: state.name, avatar: state.avatar, equipped: state.equipped, questions: qs });
    if (!d || !d.ok) { pvpState.error = (d && d.error) || 'Gagal membuat tantangan.'; return renderDuel(); }
    pvpState.lastClashRound = 0;
    pvpState.rewardedId = '';
    pvpState.myDuel = d.duel;
    startPvpPolling();
    renderDuel();
  } catch {
    pvpState.error = 'Tidak terhubung ke server Duel 1v1.';
    renderDuel();
  }
}

async function acceptPvpChallenge(duelId) {
  audio.play('click');
  try {
    const d = await mqApi.duelAccept({ roomCode: pvpState.roomCode, duelId, name: state.name, avatar: state.avatar, equipped: state.equipped });
    if (!d || !d.ok) { pvpState.error = (d && d.error) || 'Gagal menerima tantangan.'; return renderDuel(); }
    pvpState.lastClashRound = 0;
    pvpState.rewardedId = '';
    pvpState.myDuel = d.duel;
    startPvpPolling();
    renderDuel();
  } catch {}
}

async function submitPvpRoundAnswer(answerIdx) {
  const md = pvpState.myDuel;
  if (!md || md.mySubmitted) return;
  audio.play('click');
  try {
    const d = await mqApi.duelSubmit({ roomCode: md.roomCode, duelId: md.id, name: state.name, round: md.round, moveId: pvpState.chosenMove, answerIdx });
    if (d && d.ok && d.duel) {
      pvpState.myDuel = d.duel;
      refreshPvpState(md.roomCode);
      renderDuel();
    }
  } catch {}
}

async function cancelOrLeavePvpDuel() {
  const md = pvpState.myDuel;
  if (md) {
    mqApi.duelCancel({ roomCode: md.roomCode, duelId: md.id }).catch(() => {});
  }
  pvpState.myDuel = null;
  pvpState.clashActive = false;
  pvpState.lastClashRound = 0;
  audio.play('click');
  renderDuel();
}

function startDuel(botId) {
  const bot = GAME_DATA.duelBots.find(b => b.id === botId) || GAME_DATA.duelBots[0];
  duelState = {
    active: true,
    bot,
    round: 1,
    maxRounds: 8,
    pHP: 40,
    bHP: bot.hp,
    phase: 'pick', // 'pick' | 'answer' | 'summary' | 'done'
    chosenMove: null,
    botMove: null,
    q: null,
    roundMsg: 'Pilih jurus seranganmu terlebih dahulu!'
  };
  audio.play('click');
  navigate('duel');
}

function renderDuel() {
  if (!duelState.active) {
    const isPvp = duelModeTab === 'pvp';
    const md = pvpState.myDuel;
    if (isPvp && md && (md.status === 'active' || md.status === 'done' || pvpState.clashActive)) {
      return renderPvpDuelArena(md);
    }

    const tabsBar = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button class="gbtn gbtn-sm ${!isPvp ? 'gbtn-gold' : 'gbtn-wood'}" onclick="switchDuelTab('bot')">🤖 Lawan Bot Guru</button>
        <button class="gbtn gbtn-sm ${isPvp ? 'gbtn-gold' : 'gbtn-wood'}" onclick="switchDuelTab('pvp')">⚔️ Duel Cepat 1v1 Kelas</button>
      </div>`;

    if (isPvp) {
      const others = (pvpState.openDuels || []).filter(d => d.p1Key !== state.name.toLowerCase());
      app().innerHTML = `
        <div class="wrap">
          ${navBar()}
          <h1 class="gh white" style="font-size:clamp(1.7rem,4vw,2.4rem);margin-bottom:10px">⚔️ Duel Cepat 1v1 Teman Sekelas</h1>
          ${tabsBar}
          <div class="duel-lobby-grid">
            <div class="panel" style="display:grid;gap:12px">
              <h2 style="font-family:var(--f-display);color:#543211">🏠 Lobi Tantangan Room</h2>
              <form style="display:flex;gap:6px" onsubmit="event.preventDefault();refreshPvpState($('#pvpRoomInput')?.value)">
                <input class="input-journal" id="pvpRoomInput" maxlength="12" value="${esc(pvpState.roomCode)}"
                  placeholder="Kode Room Guru (Contoh: KLS-482)" style="padding:8px 10px;text-transform:uppercase">
                <button class="gbtn gbtn-gold gbtn-sm" type="submit">🔍 Cari</button>
              </form>
              ${pvpState.error ? `<p style="color:#b91c1c;font-weight:700;font-size:0.88rem">${esc(pvpState.error)}</p>` : ''}
              ${md && md.status === 'waiting' ? `
                <div style="padding:12px;border-radius:10px;background:#fef3c7;border:2px solid #d97706;display:grid;gap:8px;text-align:center">
                  <b>⏳ Menunggu teman di Room ${esc(md.roomCode)} menerima tantanganmu…</b>
                  <button class="gbtn gbtn-red gbtn-sm" onclick="cancelOrLeavePvpDuel()">❌ Batalkan Tantangan</button>
                </div>` : `
                <button class="gbtn gbtn-green gbtn-full" onclick="createPvpChallenge()">⚔️ Buat Meja Tantangan 1v1 (+50 🪙)</button>`}

              <div style="border-top:2px solid #dec394;padding-top:10px;display:grid;gap:8px">
                <b style="color:#543211">📋 Penantang Siap Bertarung (${others.length})</b>
                ${others.map(d => {
                  const pet = petIconFromEq(d.p1Equipped);
                  return `
                    <div class="duel-bot-row">
                      <img class="portrait-medallion" style="width:48px;height:48px" src="assets/explorer-hero.jpg" alt="${esc(d.p1Name)}">
                      <div style="flex:1"><b>${esc(d.p1Name)} ${pet}</b><div style="font-size:0.82rem;color:var(--ink-soft)">Duel 5 Ronde Cepat</div></div>
                      <button class="gbtn gbtn-red gbtn-sm" onclick="acceptPvpChallenge('${esc(d.id)}')">⚔️ Terima!</button>
                    </div>`;
                }).join('') || '<p style="font-size:0.88rem;color:var(--ink-soft)">Belum ada tantangan terbuka. Buat tantangan baru atau minta temanmu membuat meja!</p>'}
              </div>
            </div>

            <div class="panel" style="display:grid;gap:10px">
              <h2 style="font-family:var(--f-display);color:#543211">Aturan Duel 1v1 Kelas</h2>
              <ul style="padding-left:20px;display:grid;gap:6px;font-size:0.93rem">
                <li>Kedua siswa masuk ke <b>Kode Room</b> yang sama.</li>
                <li>Setiap ronde (5 ronde cepat), pilih jurus lalu jawab soal matematika yang sama secara bersamaan!</li>
                <li>Jika jawabanmu <b>BENAR</b>, serangan jurusmu langsung menghantam lawan (menang jurus = 10 dmg).</li>
                <li>Pemenang Duel mendapat bonus <b>+50 Koin</b> &amp; panggung clash animasi langsung!</li>
              </ul>
            </div>
          </div>
        </div>`;
      return;
    }

    app().innerHTML = `
      <div class="wrap">
        ${navBar()}
        <h1 class="gh white" style="font-size:clamp(1.7rem,4vw,2.4rem);margin-bottom:10px">⚔️ Arena Duel Ksatria</h1>
        ${tabsBar}
        <div class="duel-lobby-grid">
          <div class="panel" style="display:grid;gap:12px">
            <h2 style="font-family:var(--f-display);color:#543211">Pilih Lawan Latih Tanding</h2>
            ${GAME_DATA.duelBots.map(b => `
              <div class="duel-bot-row">
                <img class="portrait-medallion" src="${b.portrait}" alt="${b.name}">
                <div style="flex:1">
                  <b style="font-size:1.1rem;color:#543211">${b.name}</b>
                  <div style="font-size:0.86rem;color:var(--ink-soft)">${b.title} · HP ${b.hp} · Hadiah 🪙 ${b.reward}</div>
                </div>
                <button class="gbtn gbtn-red gbtn-sm" onclick="startDuel('${b.id}')">⚔️ Tantang</button>
              </div>`).join('')}
          </div>

          <div class="panel" style="display:grid;gap:10px">
            <h2 style="font-family:var(--f-display);color:#543211">Aturan Duel Taktis</h2>
            <ul style="padding-left:20px;display:grid;gap:6px;font-size:0.93rem">
              <li><b>Tebasan Lurus 🗡️</b> mengalahkan <b>Tackle Perisai 🛡️</b>.</li>
              <li><b>Tackle Perisai 🛡️</b> mengalahkan <b>Tebasan Silang ⚔️</b>.</li>
              <li><b>Tebasan Silang ⚔️</b> mengalahkan <b>Tebasan Lurus 🗡️</b>.</li>
              <li>Setiap ronde, pilih jurus lalu jawab soal matematika. Jawaban <b>BENAR</b> membuat seranganmu masuk (<b>12 dmg</b> jika jurus menang, <b>6 dmg</b> jika seri, <b>4 dmg</b> jika kalah jurus).</li>
              <li>Maksimal <b>8 ronde</b> — HP terbanyak atau mengalahkan lawan lebih dulu keluar sebagai pemenang!</li>
            </ul>
          </div>
        </div>
      </div>`;
    return;
  }

  const ds = duelState;
  const pPct = Math.max(0, (ds.pHP / 40) * 100);
  const bPct = Math.max(0, (ds.bHP / ds.bot.hp) * 100);

  let bodyHtml = '';
  if (ds.phase === 'clash') {
    const cd = ds.clashData || {};
    bodyHtml = `
      <div style="text-align:center;padding:8px 0">
        <b style="font-family:var(--f-display);font-size:1.35rem;color:#b91c1c">
          ${cd.pOk ? `⚡ SERANGAN SUKSES! ${cd.moveIcon} Menghantam Lawan!` : `🛡️ PERTAHANAN TERBUKA! Lawan Menyerang Balik!`}
        </b>
      </div>`;
  } else if (ds.phase === 'pick') {
    bodyHtml = `
      <h3 style="font-family:var(--f-display);color:#543211">Ronde ${ds.round}/${ds.maxRounds} — Pilih Jurus Serangan</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
        ${DUEL_MOVES.map(m => `
          <button class="gbtn gbtn-gold gbtn-full" onclick="pickDuelMove('${m.id}')">
            ${m.icon} ${m.name}
          </button>`).join('')}
      </div>`;
  } else if (ds.phase === 'answer') {
    const q = ds.q;
    bodyHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div style="font-weight:700;color:#0f3f59">Jurus Dipilih: ${ds.chosenMove.icon} ${ds.chosenMove.name} — Jawab soal untuk menyerang!</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮 Kalkulator</button>
          <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Arena Duel')">✏️ Kertas Hitung</button>
        </div>
      </div>
      <div class="q-box">${formatMathHTML(q.text)}</div>
      <div class="opts-grid">
        ${q.options.map((opt, i) => `
          <button class="opt-btn" onclick="submitDuelAnswer(${i})">
            <span class="opt-key">${LABELS[i]}</span>
            <span>${formatMathHTML(opt)}</span>
          </button>`).join('')}
      </div>`;
  } else if (ds.phase === 'done') {
    const won = ds.bHP <= 0 || (ds.round > ds.maxRounds && ds.pHP >= ds.bHP);
    bodyHtml = `
      <div style="text-align:center;display:grid;gap:12px">
        <h2 class="gh wood" style="font-size:2rem">${won ? '🏆 KEMENANGAN DUEL!' : '🛡️ KALAH TIPIS!'}</h2>
        <p>${ds.roundMsg}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button class="gbtn gbtn-gold" onclick="duelState.active=false;renderDuel()">🔄 Pilih Lawan Lain</button>
          <button class="gbtn" onclick="navigate('hub')">🗺️ Kembali ke Peta</button>
        </div>
      </div>`;
  }

  const cd = ds.clashData || {};
  const isClash = ds.phase === 'clash';
  const pCls = isClash ? (cd.pDmg > 0 ? 'lunge-r' : (cd.bDmg > 0 ? 'hit' : '')) : '';
  const bCls = isClash ? (cd.bDmg > 0 && cd.pDmg === 0 ? 'lunge-l' : (cd.pDmg > 0 ? 'hit' : 'lunge-l')) : '';

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="encounter-wrap">
        <div class="sea-card vs-deck">
          <div class="duel-side">
            <img class="portrait-medallion" src="assets/explorer-hero.jpg" alt="${esc(state.name)}">
            <div style="flex:1">
              <b>${esc(state.name)}</b>
              <div class="hp-bar"><div class="hp-fill player" style="width:${pPct}%"></div><div class="hp-txt">HP ${ds.pHP}/40</div></div>
            </div>
          </div>
          <div style="text-align:center">
            <b style="font-family:var(--f-display);font-size:1.6rem;color:#ffd754">VS</b>
            <div style="font-size:0.82rem;color:#d2edf5">Ronde ${Math.min(ds.round, ds.maxRounds)}/${ds.maxRounds}</div>
          </div>
          <div class="duel-side right">
            <img class="portrait-medallion" src="${ds.bot.portrait}" alt="${ds.bot.name}">
            <div style="flex:1">
              <b>${ds.bot.name}</b>
              <div class="hp-bar"><div class="hp-fill" style="width:${bPct}%"></div><div class="hp-txt">HP ${ds.bHP}/${ds.bot.hp}</div></div>
            </div>
          </div>
        </div>

        <!-- Live Shadow Fight 3D Combat Canvas -->
        <div class="duel-arena-stage">
          <canvas id="duelCanvas" width="800" height="265"></canvas>
          ${isClash && cd.pDmg > 0 ? `<div class="duel-dmg-pop" style="left:72%">-${cd.pDmg} HP!</div>` : ''}
          ${isClash && cd.bDmg > 0 ? `<div class="duel-dmg-pop" style="left:28%">-${cd.bDmg} HP!</div>` : ''}
        </div>

        <div class="panel" style="display:grid;gap:14px">
          ${ds.roundMsg && ds.phase !== 'done' && ds.phase !== 'clash' ? `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:#fffdf6;border:2px solid #dec394;font-weight:600">
              <span>${ds.roundMsg}</span>
              <button class="gbtn gbtn-wood gbtn-sm" onclick="duelState.active=false;renderDuel()" title="Kembali ke pilihan lawan">↩️ Ganti Lawan</button>
            </div>` : ''}
          ${bodyHtml}
        </div>
      </div>
    </div>`;

  const doneSt = ds.phase === 'done'
    ? ((ds.bHP <= 0 || (ds.round > ds.maxRounds && ds.pHP >= ds.bHP)) ? 'win' : 'lose')
    : '';
  syncDuelStageCanvas({
    leftSrc: 'assets/fighter-hero.png',
    rightSrc: ds.bot.fighter || 'assets/fighter-bulat.png',
    leftName: `${state.equipped?.hat ? '🤠' : '⚔️'} ${state.name}`,
    rightName: ds.bot.name,
    leftEq: state.equipped || {},
    rightEq: {},
    doneState: doneSt
  });
}

function pickDuelMove(moveId) {
  duelState.chosenMove = DUEL_MOVES.find(m => m.id === moveId);
  duelState.botMove = rand(DUEL_MOVES);
  duelState.q = window.generateQuestion(rand(islands).id);
  duelState.phase = 'answer';
  audio.play('click');
  renderDuel();
}

function submitDuelAnswer(idx) {
  const ds = duelState;
  if (!ds.active || ds.phase !== 'answer' || !ds.q) return;
  const pOk = idx === ds.q.correct;
  const bOk = Math.random() < ds.bot.accuracy;

  state.totalAnswered++;
  state.recordTopicAnswer(ds.q?.topic, pOk);
  if (pOk) state.totalCorrect++;
  state.save();

  let pDmg = 0;
  let bDmg = 0;
  if (pOk) {
    if (ds.chosenMove.beats === ds.botMove.id) pDmg = 12;
    else if (ds.chosenMove.id === ds.botMove.id) pDmg = 6;
    else pDmg = 4;
  }
  if (bOk) {
    if (ds.botMove.beats === ds.chosenMove.id) bDmg = 10;
    else if (ds.botMove.id === ds.chosenMove.id) bDmg = 5;
    else bDmg = 3;
  }

  ds.bHP = Math.max(0, ds.bHP - pDmg);
  ds.pHP = Math.max(0, ds.pHP - bDmg);
  ds.round++;
  ds.clashData = { pOk, bOk, pDmg, bDmg, moveIcon: ds.chosenMove.icon, botIcon: ds.botMove.icon };
  ds.phase = 'clash';
  triggerDuelClash(pDmg, bDmg, ds.chosenMove.id, ds.botMove.id);

  audio.play(pOk ? 'slash' : 'shield');
  setTimeout(() => audio.play(pDmg > 0 ? 'clash' : 'wrong'), 380);

  const explainNote = pOk ? 'Jawabanmu BENAR!' : `Jawabanmu salah (${ds.q.explanation})`;
  ds.roundMsg = `${explainNote} Kamu pakai ${ds.chosenMove.name} (-${pDmg} HP lawan), ${ds.bot.name} pakai ${ds.botMove.name} (-${bDmg} HP kamu).`;

  renderDuel();

  setTimeout(() => {
    if (!duelState.active) return;
    if (ds.bHP <= 0 || ds.pHP <= 0 || ds.round > ds.maxRounds) {
      ds.phase = 'done';
      const won = ds.bHP <= 0 || (ds.round > ds.maxRounds && ds.pHP >= ds.bHP);
      if (won) {
        state.recordModePlay('duelWins');
        state.addCoins(ds.bot.reward);
        ds.roundMsg += ` Kamu menang duel & mendapat +${ds.bot.reward} Koin!`;
        if (currentPage === 'duel') {
          audio.play('victory');
          createConfetti(36);
        }
      }
    } else {
      ds.phase = 'pick';
    }
    if (currentPage === 'duel') renderDuel();
  }, 1350);
}

function renderPvpDuelArena(md) {
  const myKey = state.name.toLowerCase();
  const amP1 = md.p1.key === myKey;
  const me = amP1 ? md.p1 : md.p2;
  const opp = amP1 ? md.p2 : md.p1;
  const myHP = amP1 ? md.p1HP : md.p2HP;
  const oppHP = amP1 ? md.p2HP : md.p1HP;
  const isClash = pvpState.clashActive && pvpState.clashCache;
  const lc = pvpState.clashCache || {};
  const myDmgTaken = amP1 ? lc.p2Dmg : lc.p1Dmg;
  const oppDmgTaken = amP1 ? lc.p1Dmg : lc.p2Dmg;
  const myMoveIcon = (DUEL_MOVES.find(m => m.id === (amP1 ? lc.p1Move : lc.p2Move)) || DUEL_MOVES[0]).icon;
  const oppMoveIcon = (DUEL_MOVES.find(m => m.id === (amP1 ? lc.p2Move : lc.p1Move)) || DUEL_MOVES[0]).icon;
  const pCls = isClash ? (oppDmgTaken > 0 ? 'lunge-r' : (myDmgTaken > 0 ? 'hit' : '')) : '';
  const bCls = isClash ? (myDmgTaken > 0 && oppDmgTaken === 0 ? 'lunge-l' : (oppDmgTaken > 0 ? 'hit' : 'lunge-l')) : '';

  let bodyHtml = '';
  if (isClash) {
    bodyHtml = `<div style="text-align:center;padding:8px 0"><b style="font-family:var(--f-display);font-size:1.35rem;color:#b91c1c">⚡ PERTARUNGAN RONDE ${lc.round}!</b></div>`;
  } else if (md.status === 'done') {
    const won = md.winner === myKey;
    const draw = md.winner === 'draw';
    bodyHtml = `
      <div style="text-align:center;display:grid;gap:12px">
        <h2 class="gh wood" style="font-size:2rem">${draw ? '🤝 SERI SENGIT!' : (won ? '🏆 KAMU MENANG DUEL 1v1!' : '🛡️ KALAH TIPIS!')}</h2>
        <p>${won ? 'Hebat! Bonus +50 Koin ditambahkan ke ekspedisimu!' : 'Ayo berlatih di Lab dan tantang temanmu lagi!'}</p>
        <button class="gbtn gbtn-gold" onclick="cancelOrLeavePvpDuel()">← Kembali ke Lobi Duel</button>
      </div>`;
  } else if (md.mySubmitted) {
    bodyHtml = `<div style="text-align:center;padding:12px;font-weight:700;color:#0f5f7d">⏳ Jawaban Ronde ${md.round} terkirim! Menunggu ${esc(opp?.name || 'Lawan')} menyelesaikan gilirannya…</div>`;
  } else if (md.question) {
    bodyHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <b>Ronde ${md.round}/${md.maxRounds} · Pilih Jurus lalu Jawab!</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${DUEL_MOVES.map(m => `
            <button class="gbtn gbtn-sm ${pvpState.chosenMove === m.id ? 'gbtn-gold' : 'gbtn-wood'}" onclick="pvpState.chosenMove='${m.id}';audio.play('click');renderDuel()">
              ${m.icon} ${m.name}
            </button>`).join('')}
          <button class="gbtn gbtn-wood gbtn-sm" onclick="openCalcModal()">🧮</button>
          <button class="gbtn gbtn-wood gbtn-sm" onclick="openScratchpadModal('Duel 1v1')">✏️ Hitung</button>
        </div>
      </div>
      <div class="q-box">${formatMathHTML(md.question.text)}</div>
      <div class="opts-grid">
        ${md.question.options.map((opt, i) => `
          <button class="opt-btn" onclick="submitPvpRoundAnswer(${i})">
            <span class="opt-key">${LABELS[i]}</span>
            <span>${formatMathHTML(opt)}</span>
          </button>`).join('')}
      </div>`;
  }

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="encounter-wrap">
        <div class="sea-card vs-deck">
          <div class="duel-side">
            <img class="portrait-medallion" src="assets/explorer-hero.jpg" alt="${esc(me.name)}">
            <div style="flex:1">
              <b>${esc(me.name)}</b>
              <div class="hp-bar"><div class="hp-fill player" style="width:${(myHP / 30) * 100}%"></div><div class="hp-txt">HP ${myHP}/30</div></div>
            </div>
          </div>
          <div style="text-align:center">
            <b style="font-family:var(--f-display);font-size:1.5rem;color:#ffd754">1v1</b>
            <div style="font-size:0.8rem;color:#d2edf5">Room ${esc(md.roomCode)} · Ronde ${Math.min(md.round, md.maxRounds)}/${md.maxRounds}</div>
          </div>
          <div class="duel-side right">
            <img class="portrait-medallion" src="assets/explorer-hero.jpg" alt="${esc(opp?.name || 'Lawan')}">
            <div style="flex:1">
              <b>${esc(opp?.name || 'Lawan')}</b>
              <div class="hp-bar"><div class="hp-fill" style="width:${(oppHP / 30) * 100}%"></div><div class="hp-txt">HP ${oppHP}/30</div></div>
            </div>
          </div>
        </div>

        <!-- Live Shadow Fight 1v1 Combat Canvas -->
        <div class="duel-arena-stage">
          <canvas id="duelCanvas" width="800" height="265"></canvas>
          ${isClash && oppDmgTaken > 0 ? `<div class="duel-dmg-pop" style="left:72%">-${oppDmgTaken} HP!</div>` : ''}
          ${isClash && myDmgTaken > 0 ? `<div class="duel-dmg-pop" style="left:28%">-${myDmgTaken} HP!</div>` : ''}
        </div>

        <div class="panel" style="display:grid;gap:12px">${bodyHtml}</div>
      </div>
    </div>`;

  const pvpDone = md.status === 'done'
    ? (md.winner === myKey ? 'win' : (md.winner === 'draw' ? '' : 'lose'))
    : '';
  syncDuelStageCanvas({
    leftSrc: 'assets/fighter-hero.png',
    rightSrc: 'assets/fighter-hero.png',
    leftName: `${me.equipped?.hat ? '🤠' : '⚔️'} ${me.name}`,
    rightName: `${opp?.equipped?.hat ? '🤠' : '🔥'} ${opp?.name || 'Lawan'}`,
    leftEq: me.equipped || {},
    rightEq: opp?.equipped || {},
    doneState: pvpDone
  });
}

// ── 3. OPEN WORLD RUANG TUNGGU KUIS AKHIR (Walkable 2D Canvas + Sync) ──
const PLAZA_BOUNDS = { minX: 11, maxX: 89, minY: 23, maxY: 87 };
const FOUNTAIN_OBS = { cx: 50, cy: 36, rx: 15, ry: 15.5 };
const QUIZ_TOPIC_LABELS = {
  all: 'Semua Materi (9 Pulau)',
  'bilangan-bulat': 'Bilangan Bulat',
  pecahan: 'Pecahan & Desimal',
  himpunan: 'Himpunan',
  aljabar: 'Aljabar',
  'persamaan-linear': 'PLSV & PtLSV',
  pythagoras: 'Teorema Pythagoras',
  statistika: 'Statistika',
  peluang: 'Peluang',
  aritmetika: 'Skala & Niaga'
};
const STUDENT_PALETTES = [
  { coat: '#0284c7', trim: '#7dd3fc' },
  { coat: '#16a34a', trim: '#86efac' },
  { coat: '#9333ea', trim: '#d8b4fe' },
  { coat: '#d97706', trim: '#fde68a' },
  { coat: '#0d9488', trim: '#5eead4' },
  { coat: '#e11d48', trim: '#fda4af' }
];
const PLAZA_LAMPS = [
  { x: 23.2, y: 17 }, { x: 76.2, y: 17 },
  { x: 12, y: 70 }, { x: 36, y: 78.5 }, { x: 63, y: 78.5 }, { x: 89.5, y: 70 }
];

let townPos = { x: 46 + Math.random() * 8, y: 66 + Math.random() * 7 };
let worldState = {
  roomCode: '',
  hostName: '',
  teacherRooms: [],
  joined: false,
  blockedReason: '',
  players: [],
  studentCount: 0,
  chat: [],
  settings: { maxCapacity: 25, locked: false, announcement: 'Berkumpul di Plaza! Kuis Materi Akhir dimulai setelah semua siswa siap.' },
  quiz: { status: 'waiting', topic: 'all', countdownLeft: 0, startedAt: 0, questions: [], results: {} },
  offlineMode: false
};
let owInput = { target: null, pointerDown: false, keys: {} };
let owActors = {};
let owDust = [];
let owRipples = [];
let owLastChatId = 0;
let owCountdownEndMs = 0;
let owCdInterval = null;
let owLastCdNum = 0;
let owRafId = null;
let owLastFrameTs = 0;
let owLastMoveSync = 0;
let owMoveDirty = false;
let owKeyBound = false;
let renderedOwMode = '';
let owTopicChoice = 'all';
let owQuizCount = 10;
let owQuizDiff = 'mixed';
let worldPollTimer = null;
let worldQuizClient = {
  startedAt: 0, topic: 'all', questions: [], idx: 0,
  answered: false, chosenIdx: -1, correctCount: 0, score: 0,
  streak: 0, answers: [], finished: false, savedReward: false
};

const owPlazaImg = new Image();
owPlazaImg.src = 'assets/openworld-plaza.jpg';
const owHeroImg = new Image();
owHeroImg.src = 'assets/explorer-hero.jpg';

const worldBC = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mq_openworld_v1') : null;
if (worldBC) {
  worldBC.onmessage = ev => {
    const msg = ev.data;
    if (!msg || !worldState.offlineMode || currentPage !== 'town') return;
    if (msg.roomCode && worldState.roomCode && msg.roomCode !== worldState.roomCode) return;
    if (msg.type === 'move' && msg.player) {
      const idx = worldState.players.findIndex(p => p.usernameKey === msg.player.usernameKey);
      if (idx >= 0) worldState.players[idx] = msg.player;
      else worldState.players.push(msg.player);
      updateOpenWorldDOM();
    } else if (msg.type === 'leave') {
      worldState.players = worldState.players.filter(p => p.usernameKey !== msg.usernameKey);
      updateOpenWorldDOM();
    } else if (msg.type === 'chat' && msg.entry) {
      worldState.chat.push(msg.entry);
      updateOpenWorldDOM();
    } else if (msg.type === 'admin' && msg.settings) {
      worldState.settings = msg.settings;
      updateOpenWorldDOM();
    } else if (msg.type === 'quiz' && msg.quiz) {
      applyWorldSnapshot({ players: worldState.players, studentCount: worldState.studentCount, chat: worldState.chat, settings: worldState.settings, quiz: msg.quiz });
      updateOpenWorldDOM();
    } else if (msg.type === 'quiz_prog' && msg.entry && msg.key) {
      worldState.quiz.results = worldState.quiz.results || {};
      worldState.quiz.results[msg.key] = msg.entry;
      updateOpenWorldDOM();
    }
  };
}

function stopWorldSync() {
  if (worldPollTimer) { clearInterval(worldPollTimer); worldPollTimer = null; }
  if (owCdInterval) { clearInterval(owCdInterval); owCdInterval = null; }
  if (owRafId) { cancelAnimationFrame(owRafId); owRafId = null; }
  owInput.target = null;
  owInput.pointerDown = false;
  owInput.keys = {};
}

function broadcastWorldLeave() {
  const key = state.name ? state.name.toLowerCase() : '';
  if (worldBC && key) worldBC.postMessage({ type: 'leave', roomCode: worldState.roomCode, usernameKey: key });
}

function clampPlazaPos(x, y) {
  let nx = Math.max(PLAZA_BOUNDS.minX, Math.min(PLAZA_BOUNDS.maxX, x));
  let ny = Math.max(PLAZA_BOUNDS.minY, Math.min(PLAZA_BOUNDS.maxY, y));
  const dx = (nx - FOUNTAIN_OBS.cx) / FOUNTAIN_OBS.rx;
  const dy = (ny - FOUNTAIN_OBS.cy) / FOUNTAIN_OBS.ry;
  const distSq = dx * dx + dy * dy;
  if (distSq < 1) {
    const len = Math.sqrt(distSq) || 0.01;
    nx = FOUNTAIN_OBS.cx + (dx / len) * (FOUNTAIN_OBS.rx + 0.6);
    ny = FOUNTAIN_OBS.cy + (dy / len) * (FOUNTAIN_OBS.ry + 0.6);
    nx = Math.max(PLAZA_BOUNDS.minX, Math.min(PLAZA_BOUNDS.maxX, nx));
    ny = Math.max(PLAZA_BOUNDS.minY, Math.min(PLAZA_BOUNDS.maxY, ny));
  }
  return { x: nx, y: ny };
}

function buildLocalPlayerObj(emote = '') {
  const ans = state.totalAnswered || 0;
  const cor = state.totalCorrect || 0;
  return {
    usernameKey: state.name.toLowerCase(),
    name: state.name,
    role: state.role,
    avatar: state.avatar,
    equipped: state.equipped || {},
    x: townPos.x,
    y: townPos.y,
    activity: worldState.quiz?.status === 'active' ? 'Mengikuti Kuis' : 'Menunggu di Plaza',
    stars: state.getTotalStars(),
    coins: state.coins,
    accuracy: ans > 0 ? Math.round((cor / ans) * 100) : 0,
    emote,
    emoteAt: emote ? Date.now() / 1000 : 0
  };
}

async function joinOpenWorld(explicitCode = '') {
  const rc = (explicitCode || worldState.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  if (!rc) {
    worldState.joined = false;
    worldState.blockedReason = 'Masukkan Kode Room terlebih dahulu!';
    renderTownRoomGate();
    return;
  }
  worldState.roomCode = rc;
  worldState.blockedReason = '';
  const startSafe = clampPlazaPos(44 + Math.random() * 12, 66 + Math.random() * 10);
  townPos = startSafe;
  try {
    const data = await mqApi.worldJoin({
      roomCode: rc,
      name: state.name,
      role: state.role,
      avatar: state.avatar,
      activity: 'Menunggu di Plaza',
      progress: state.snapshot()
    });
    if (!data || !data.ok) {
      worldState.joined = false;
      worldState.blockedReason = (data && data.error) || 'Kode Room tidak valid, penuh, atau dikunci Guru.';
      renderTownRoomGate();
      return;
    }
    worldState.offlineMode = false;
    worldState.joined = true;
    worldState.roomCode = data.roomCode || rc;
    worldState.hostName = data.hostName || '';
    applyWorldSnapshot(data, true);
    renderTownShell();
    startWorldPolling();
  } catch {
    worldState.offlineMode = true;
    worldState.joined = true;
    const me = buildLocalPlayerObj();
    worldState.players = [me];
    worldState.studentCount = state.role === 'teacher' ? 0 : 1;
    if (worldBC) worldBC.postMessage({ type: 'move', roomCode: rc, player: me });
    renderTownShell();
  }
}

async function teacherCreateRoom(customCode = '') {
  if (state.role !== 'teacher') return;
  const rc = (customCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  worldState.blockedReason = '';
  const startSafe = clampPlazaPos(46 + Math.random() * 8, 60 + Math.random() * 8);
  townPos = startSafe;
  try {
    const data = await mqApi.worldCreateRoom({
      roomCode: rc,
      name: state.name,
      role: state.role,
      avatar: state.avatar,
      progress: state.snapshot()
    });
    if (!data || !data.ok) {
      worldState.blockedReason = (data && data.error) || 'Gagal membuat Room Kelas.';
      renderTownRoomGate();
      return;
    }
    worldState.offlineMode = false;
    worldState.joined = true;
    worldState.roomCode = data.roomCode;
    worldState.hostName = data.hostName || state.name;
    applyWorldSnapshot(data, true);
    renderTownShell();
    startWorldPolling();
  } catch {
    const gen = rc || `KLS-${Math.floor(100 + Math.random() * 900)}`;
    joinOpenWorld(gen);
  }
}

function submitRoomGateJoin() {
  const inp = $('#owRoomInput');
  const code = (inp?.value || '').trim().toUpperCase();
  if (state.role === 'teacher') teacherCreateRoom(code);
  else joinOpenWorld(code);
}

function leaveOpenWorldRoom() {
  const rc = worldState.roomCode;
  if (rc && state.name) {
    mqApi.worldLeave({ name: state.name, roomCode: rc }).catch(() => {});
    broadcastWorldLeave();
  }
  stopWorldSync();
  worldState.roomCode = '';
  worldState.joined = false;
  worldState.blockedReason = '';
  renderTown();
}

function copyRoomCode() {
  if (!worldState.roomCode) return;
  navigator.clipboard?.writeText(worldState.roomCode).catch(() => {});
  audio.play('coin');
  const btn = $('#owCopyBtn');
  if (btn) {
    btn.textContent = '✅ Tersalin!';
    setTimeout(() => { if ($('#owCopyBtn')) $('#owCopyBtn').textContent = '📋 Salin'; }, 1400);
  }
}

function applyWorldSnapshot(data, isInitialJoin = false) {
  worldState.players = data.players || [];
  worldState.studentCount = data.studentCount || 0;
  worldState.chat = data.chat || [];
  worldState.settings = data.settings || worldState.settings;
  if (data.quiz) worldState.quiz = data.quiz;

  const myKey = state.name.toLowerCase();
  const me = worldState.players.find(p => p.usernameKey === myKey);
  if (me) {
    if (isInitialJoin) {
      const safe = clampPlazaPos(me.x || townPos.x, me.y || townPos.y);
      townPos.x = safe.x;
      townPos.y = safe.y;
    }
  } else if (state.role !== 'teacher' && worldState.joined) {
    worldState.joined = false;
    worldState.blockedReason = 'Sesi Ruang Tunggu diakhiri atau dikeluarkan oleh Guru.';
    stopWorldSync();
    return;
  }

  // Trigger overhead speech bubbles for new chat messages
  if (worldState.chat.length) {
    const lastId = worldState.chat[worldState.chat.length - 1].id || 0;
    if (owLastChatId === 0) {
      owLastChatId = lastId;
    } else if (lastId > owLastChatId) {
      worldState.chat.filter(c => (c.id || 0) > owLastChatId).forEach(c => {
        const senderKey = (c.sender || '').toLowerCase();
        if (!owActors[senderKey]) {
          owActors[senderKey] = { rx: 50, ry: 68, dirX: 1, walkPhase: 0, walking: false, lastStride: 0 };
        }
        owActors[senderKey].chatMsg = c.text;
        owActors[senderKey].chatUntil = Date.now() + 5500;
      });
      owLastChatId = lastId;
    }
  }

  // Synchronize Kuis Materi Akhir state
  const qz = worldState.quiz;
  if (qz && qz.status === 'active') {
    const cdLeftMs = Math.max(0, (qz.countdownLeft || 0) * 1000);
    if (qz.startedAt && qz.startedAt !== worldQuizClient.startedAt) {
      worldQuizClient = {
        startedAt: qz.startedAt,
        topic: qz.topic || 'all',
        questions: qz.questions || [],
        idx: 0,
        answered: false,
        chosenIdx: -1,
        correctCount: 0,
        score: 0,
        streak: 0,
        answers: [],
        finished: false,
        savedReward: false
      };
      owCountdownEndMs = Date.now() + cdLeftMs;
      owLastCdNum = 0;
      audio.play('chest');
      startCountdownWatcher();
    } else if (cdLeftMs > 0) {
      owCountdownEndMs = Date.now() + cdLeftMs;
    }
  } else if (worldQuizClient.startedAt !== 0) {
    worldQuizClient.startedAt = 0;
    owCountdownEndMs = 0;
    if (owCdInterval) { clearInterval(owCdInterval); owCdInterval = null; }
  }
}

function startCountdownWatcher() {
  if (owCdInterval) clearInterval(owCdInterval);
  owCdInterval = setInterval(() => {
    if (currentPage !== 'town' || !worldState.joined) {
      clearInterval(owCdInterval);
      owCdInterval = null;
      return;
    }
    const leftMs = owCountdownEndMs - Date.now();
    const numEl = $('#owCdNum');
    if (leftMs <= 0) {
      clearInterval(owCdInterval);
      owCdInterval = null;
      audio.play('win');
      updateOpenWorldDOM();
      return;
    }
    const sec = Math.ceil(leftMs / 1000);
    if (sec !== owLastCdNum) {
      owLastCdNum = sec;
      audio.play('click');
    }
    if (numEl) numEl.textContent = String(sec);
  }, 150);
}

function startWorldPolling() {
  if (worldPollTimer) clearInterval(worldPollTimer);
  worldPollTimer = setInterval(async () => {
    if (currentPage !== 'town' || !worldState.joined || !worldState.roomCode) return;
    try {
      const data = await mqApi.worldState(worldState.roomCode, state.name);
      if (data && data.ok) {
        applyWorldSnapshot(data, false);
        if (!worldState.joined) renderTownShell();
        else updateOpenWorldDOM();
      }
    } catch {}
  }, 900);
}

function getOwMode() {
  if (!worldState.joined) return 'blocked';
  if (worldState.quiz?.status === 'active') {
    if (owCountdownEndMs > Date.now()) return 'countdown';
    return state.role === 'teacher' ? 'quiz_teacher' : 'quiz_student';
  }
  return 'waiting';
}

async function renderTown() {
  worldState.joined = false;
  renderedOwMode = '';
  owActors = {};
  owDust = [];
  owRipples = [];
  owLastChatId = 0;

  if (worldState.roomCode) {
    app().innerHTML = `
      <div class="wrap">
        ${navBar()}
        <div class="panel" style="text-align:center;padding:24px">
          <h2 class="gh wood" style="font-size:1.7rem">🌍 Menghubungkan ke Room ${esc(worldState.roomCode)}…</h2>
        </div>
      </div>`;
    joinOpenWorld(worldState.roomCode);
    return;
  }

  if (state.role === 'teacher') {
    try {
      const d = await mqApi.worldRooms(state.name);
      if (d && d.ok) {
        worldState.teacherRooms = d.rooms || [];
        worldState.autoCleaned = d.autoCleaned || [];
      }
    } catch {
      worldState.teacherRooms = [];
      worldState.autoCleaned = [];
    }
  }
  renderTownRoomGate();
}

function renderTownRoomGate() {
  stopWorldSync();
  const isTeacher = state.role === 'teacher';
  const prevRooms = worldState.teacherRooms || [];
  const autoCleaned = worldState.autoCleaned || [];

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="panel" style="max-width:560px;margin:16px auto;text-align:center;display:grid;gap:14px">
        <h2 class="gh wood" style="font-size:1.75rem">
          ${isTeacher ? '👑 Ruang Tunggu Kelas Guru' : '🔑 Gabung Ruang Tunggu Guru'}
        </h2>
        <p style="font-size:0.94rem;color:var(--ink-soft)">
          ${isTeacher
            ? 'Buat Kode Room khusus kelasmu agar siswa hanya masuk ke ruangan Anda dan tidak bercampur dengan kelas lain.'
            : 'Masukkan <b>Kode Room</b> yang dibagikan oleh Gurumu untuk bergabung bersama teman sekelas.'}
        </p>

        ${isTeacher && autoCleaned.length ? `<div style="padding:8px 12px;border-radius:10px;background:#ecfdf5;border:2px solid #86efac;color:#166534;font-weight:700;font-size:0.84rem">🧹 ${autoCleaned.length} room lama (&gt;24 jam tidak aktif) dibersihkan otomatis agar database tetap ringan.</div>` : ''}
        ${worldState.blockedReason ? `<div style="padding:9px 12px;border-radius:10px;background:#fee2e2;border:2px solid #dc2626;color:#991b1b;font-weight:700">${esc(worldState.blockedReason)}</div>` : ''}

        <form style="display:grid;gap:10px" onsubmit="event.preventDefault();submitRoomGateJoin()">
          <input class="input-journal" id="owRoomInput" maxlength="12"
            placeholder="${isTeacher ? 'Kode Room Khusus (kosongkan = acak otomatis)' : 'Masukkan Kode Room (Contoh: KLS-482)'}"
            style="text-transform:uppercase;letter-spacing:0.08em">
          ${isTeacher ? `
            <button class="gbtn gbtn-green gbtn-lg gbtn-full" type="submit">
              🏠 Buat &amp; Buka Room Kelas
            </button>` : `
            <button class="gbtn gbtn-gold gbtn-lg gbtn-full" type="submit">
              🌍 Masuk ke Plaza Room
            </button>`}
        </form>

        ${isTeacher && prevRooms.length ? `
          <div style="border-top:2px solid #dec394;padding-top:10px;text-align:left;display:grid;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
              <b style="color:#543211;font-size:0.9rem">📋 Room Sebelumnya Milik Anda (${prevRooms.length}):</b>
              ${prevRooms.length >= 2 ? `<button class="gbtn gbtn-red gbtn-sm" style="--h:30px;--cap:10px;font-size:0.76rem" onclick="teacherCleanEmptyRooms()">🧹 Hapus Room Kosong</button>` : ''}
            </div>
            ${prevRooms.slice(0, 6).map(r => `
              <div style="display:flex;gap:6px;align-items:center">
                <button class="gbtn gbtn-wood gbtn-sm" style="flex:1" onclick="joinOpenWorld('${esc(r.roomCode)}')">
                  🔑 Masuk: ${esc(r.roomCode)} (${r.studentCount}/${r.maxCapacity} Siswa)
                </button>
                <button class="gbtn gbtn-red gbtn-sm" style="--h:34px;--cap:10px;font-size:0.78rem" title="Hapus room ini permanen" onclick="teacherDeleteRoom('${esc(r.roomCode)}')">🗑️</button>
              </div>`).join('')}
          </div>` : ''}
      </div>
    </div>`;
}

let owConfirmDeleteCode = '';

async function teacherDeleteRoom(code, confirmed = false) {
  if (state.role !== 'teacher' || !code) return;
  if (!confirmed && owConfirmDeleteCode !== code) {
    owConfirmDeleteCode = code;
    if (worldState.joined) renderTownShell();
    return;
  }
  owConfirmDeleteCode = '';
  try {
    await mqApi.worldDeleteRoom({ roomCode: code, name: state.name, role: state.role, cleanEmpty: false });
  } catch {}
  try {
    const rooms = JSON.parse(localStorage.getItem('mq_offline_rooms') || '{}');
    delete rooms[code];
    localStorage.setItem('mq_offline_rooms', JSON.stringify(rooms));
  } catch {}
  if (worldState.joined && worldState.roomCode === code) {
    stopWorldSync();
    worldState.joined = false;
    worldState.roomCode = '';
    worldState.players = {};
    worldState.blockedReason = '';
    try { localStorage.removeItem('mq_ow_room'); } catch {}
    renderTown();
  } else {
    renderTown();
  }
}

async function teacherCleanEmptyRooms() {
  if (state.role !== 'teacher') return;
  try {
    await mqApi.worldDeleteRoom({ name: state.name, role: state.role, cleanEmpty: true });
  } catch {}
  renderTown();
}

function renderTownShell() {
  if (!worldState.joined && worldState.blockedReason) {
    renderTownRoomGate();
    return;
  }

  const isTeacher = state.role === 'teacher';
  renderedOwMode = '';

  app().innerHTML = `
    <div class="wrap">
      ${navBar()}
      <div class="ow-layout">
        <!-- Left: Walkable Plaza / Synchronized Kuis Materi Akhir Stage -->
        <section class="panel" style="display:grid;gap:12px">
          <div class="ow-header-top">
            <div style="flex:1;min-width:240px">
              <h2 class="gh wood" style="font-size:1.45rem;margin-bottom:10px">🌍 Open World: Ruang Tunggu Kuis</h2>
              <div class="ow-room-actions">
                <span class="ow-room-badge tnum" id="owRoomBadge">🔑 Kode Room: ${esc(worldState.roomCode)}</span>
                <button class="gbtn gbtn-gold gbtn-sm" id="owCopyBtn" style="--h:34px;--cap:11px;font-size:0.8rem" onclick="copyRoomCode()">📋 Salin</button>
                <button class="gbtn gbtn-wood gbtn-sm" style="--h:34px;--cap:11px;font-size:0.8rem" onclick="owConfirmDeleteCode='';leaveOpenWorldRoom()">🚪 Ganti Room</button>
                ${isTeacher ? (owConfirmDeleteCode === worldState.roomCode
                  ? `<button class="gbtn gbtn-red gbtn-sm" style="--h:34px;--cap:11px;font-size:0.78rem" onclick="teacherDeleteRoom('${esc(worldState.roomCode)}',true)">⚠️ Konfirmasi Hapus</button>
                     <button class="gbtn gbtn-wood gbtn-sm" style="--h:34px;--cap:11px;font-size:0.78rem" onclick="owConfirmDeleteCode='';renderTownShell()">Batal</button>`
                  : `<button class="gbtn gbtn-red gbtn-sm" style="--h:34px;--cap:11px;font-size:0.8rem" onclick="owConfirmDeleteCode='${esc(worldState.roomCode)}';renderTownShell()">🗑️ Hapus Room</button>`) : ''}
              </div>
            </div>
            <span class="hud-plate tnum" id="owCapBadge" style="margin-top:4px">
              👥 ${worldState.studentCount}/${worldState.settings.maxCapacity} Siswa ${worldState.settings.locked ? '🔒' : '🟢'}
            </span>
          </div>

          <div class="ow-pin-banner" id="owAnnouncement">
            📌 ${esc(worldState.settings.announcement || 'Berkumpul di Plaza!')}
          </div>

          <div id="owStageWrap"></div>
        </section>

        <!-- Right: Chat, Waiting Roster & Teacher Quiz Launch Controls -->
        <aside class="panel" style="display:grid;gap:12px">
          <h3 style="font-family:var(--f-display);color:#543211;font-size:1.3rem">
            ${isTeacher ? '👑 Kendali Guru & Chat Kelas' : '💬 Obrolan Ruang Tunggu'}
          </h3>

          <ul class="ow-chat-log" id="owChatLog" aria-live="polite"></ul>

          <form style="display:flex;gap:6px" onsubmit="event.preventDefault();sendWorldChat()">
            <input class="input-journal" id="owChatInput" maxlength="100" autocomplete="off" placeholder="Kirim pesan ke teman…"
              style="padding:8px 10px;font-size:0.92rem;text-align:left">
            <button class="gbtn gbtn-gold gbtn-sm" type="submit">Kirim</button>
          </form>
          <div id="owChatWarn" style="display:none;color:#b91c1c;background:#fee2e2;border:1.5px solid #fca5a5;border-radius:8px;padding:6px 8px;font-size:0.78rem;font-weight:700"></div>

          ${isTeacher ? `
            <div style="border-top:2px solid #dec394;padding-top:10px;display:grid;gap:8px;background:rgba(255,250,235,0.6);padding:10px;border-radius:10px">
              <b style="color:#9a3412">🚀 Mulai Kuis Materi Akhir</b>
              <select class="input-journal" id="owQuizTopic" onchange="owTopicChoice=this.value" style="padding:7px 10px;font-size:0.88rem;text-align:left">
                ${Object.entries(QUIZ_TOPIC_LABELS).map(([k, lbl]) => `
                  <option value="${k}" ${owTopicChoice === k ? 'selected' : ''}>${lbl}</option>`).join('')}
              </select>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                <select class="input-journal" id="owQuizCount" onchange="owQuizCount=Number(this.value)||10" style="padding:6px 8px;font-size:0.82rem;text-align:left">
                  <option value="8" ${owQuizCount === 8 ? 'selected' : ''}>8 Soal</option>
                  <option value="10" ${owQuizCount === 10 ? 'selected' : ''}>10 Soal (Acak)</option>
                  <option value="15" ${owQuizCount === 15 ? 'selected' : ''}>15 Soal</option>
                  <option value="20" ${owQuizCount === 20 ? 'selected' : ''}>20 Soal</option>
                </select>
                <select class="input-journal" id="owQuizDiff" onchange="owQuizDiff=this.value" style="padding:6px 8px;font-size:0.82rem;text-align:left">
                  <option value="mixed" ${owQuizDiff === 'mixed' ? 'selected' : ''}>Campuran Lv 1–5</option>
                  <option value="easy" ${owQuizDiff === 'easy' ? 'selected' : ''}>Dasar Lv 1–2</option>
                  <option value="mid" ${owQuizDiff === 'mid' ? 'selected' : ''}>Menengah Lv 3–4</option>
                  <option value="hard" ${owQuizDiff === 'hard' ? 'selected' : ''}>HOTS Lv 4–5</option>
                </select>
              </div>
              <button class="gbtn gbtn-green gbtn-full" id="owStartQuizBtn" onclick="teacherStartFinalQuiz()">
                <span>🚀 Mulai Kuis Materi Akhir (<b id="owReadyCount">${worldState.studentCount}</b> Siswa)!</span>
              </button>
              <button class="gbtn gbtn-red gbtn-sm" id="owResetQuizBtn" style="display:none" onclick="teacherResetQuiz()">
                🔄 Akhiri Kuis &amp; Kembali ke Plaza
              </button>
            </div>

            <div style="border-top:2px solid #dec394;padding-top:10px;display:grid;gap:8px">
              <b style="color:#543211;font-size:0.9rem">⚙️ Pengaturan Ruang Terbatas</b>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="gbtn gbtn-sm ${worldState.settings.locked ? 'gbtn-green' : 'gbtn-red'}" id="owLockBtn" onclick="teacherToggleLock()">
                  ${worldState.settings.locked ? '🔓 Buka Akses' : '🔒 Kunci Ruang'}
                </button>
                <button class="gbtn gbtn-sm gbtn-wood" onclick="teacherCycleCap()">👥 Batas: <span id="owCapVal">${worldState.settings.maxCapacity}</span></button>
                <button class="gbtn gbtn-sm" onclick="openTeacherDashboard()">📊 Database</button>
              </div>
              <form style="display:flex;gap:6px" onsubmit="event.preventDefault();teacherAnnounce()">
                <input class="input-journal" id="owAnnInput" maxlength="140" placeholder="Tulis pengumuman papan…"
                  style="padding:7px 10px;font-size:0.86rem;text-align:left">
                <button class="gbtn gbtn-gold gbtn-sm" type="submit">📌 Pasang</button>
              </form>
            </div>` : ''}

          <div style="border-top:2px solid #dec394;padding-top:8px">
            <b style="color:#543211;font-size:0.9rem">📋 Peserta di Plaza (<span id="owRosterCount">0</span>)</b>
            <div id="owRoster" style="display:grid;gap:5px;margin-top:6px;max-height:210px;overflow-y:auto"></div>
          </div>
        </aside>
      </div>
    </div>`;

  updateOpenWorldDOM();
}

function renderOwStage(mode) {
  const wrap = $('#owStageWrap');
  if (!wrap) return;
  renderedOwMode = mode;
  audio.setBgmTheme(mode === 'quiz_student' || mode === 'quiz_teacher' ? 'quiz' : 'adventure');

  if (owRafId && mode !== 'waiting' && mode !== 'countdown') {
    cancelAnimationFrame(owRafId);
    owRafId = null;
  }

  if (mode === 'waiting' || mode === 'countdown') {
    const cdSec = Math.max(1, Math.ceil((owCountdownEndMs - Date.now()) / 1000));
    const hasCanvas = !!$('#owCanvas');
    if (!hasCanvas) {
      wrap.innerHTML = `
        <div style="display:grid;gap:9px">
          <div class="ow-wait-ribbon" id="owWaitRibbon">
            <span><i class="ow-pulse-dot"></i>${state.role === 'teacher'
              ? 'Semua siswa menunggu di Plaza. Klik "Mulai Kuis Materi Akhir" jika sudah lengkap!'
              : 'Menunggu Guru memulai Kuis Materi Akhir… Gerak-gerakkan karaktermu!'}</span>
          </div>
          <div class="town-plaza" id="owPlazaBox">
            <canvas id="owCanvas" width="800" height="600"></canvas>
            <div class="ow-countdown-overlay" id="owCdOverlay" ${mode === 'countdown' ? '' : 'hidden'}>
              <div>
                <div style="font-family:var(--f-display);font-size:1.5rem;color:#fef3c7">BERSIAP KUIS MATERI AKHIR!</div>
                <div class="ow-cd-num" id="owCdNum">${cdSec}</div>
                <p style="font-weight:700;color:#e0f2fe">Topik: ${esc(QUIZ_TOPIC_LABELS[worldState.quiz?.topic || 'all'] || 'Campuran')}</p>
              </div>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <small style="color:var(--ink-soft);font-weight:600">👆 Tap/seret di Plaza (HP) atau klik/tekan <b>WASD</b> (PC)</small>
            <div style="display:flex;gap:5px">
              ${['👋', '🔥', '💡', '🎉'].map(e => `
                <button class="gbtn gbtn-sm gbtn-wood" style="--cap:10px;padding:3px 4px 5px" onclick="sendWorldEmote('${e}')">${e}</button>`).join('')}
            </div>
          </div>
        </div>`;
      bindOwPlazaEvents();
      startOwCanvasLoop();
    } else {
      const ov = $('#owCdOverlay');
      if (ov) ov.hidden = mode !== 'countdown';
      const numEl = $('#owCdNum');
      if (numEl && mode === 'countdown') numEl.textContent = String(cdSec);
    }
    return;
  }

  if (mode === 'quiz_student') {
    renderQuizStudentStage();
    return;
  }

  if (mode === 'quiz_teacher') {
    wrap.innerHTML = `<div class="ow-quiz-stage" id="owLiveMonitor"></div>`;
    updateTeacherMonitorDOM();
  }
}

function updateOpenWorldDOM() {
  const capBadge = $('#owCapBadge');
  if (capBadge) {
    capBadge.textContent = `👥 ${worldState.studentCount}/${worldState.settings.maxCapacity} Siswa ${worldState.settings.locked ? '🔒' : '🟢'}`;
  }
  const readyCount = $('#owReadyCount');
  if (readyCount) readyCount.textContent = String(worldState.studentCount);

  const ann = $('#owAnnouncement');
  if (ann) ann.textContent = `📌 ${worldState.settings.announcement || 'Berkumpul di Plaza!'}`;

  const lockBtn = $('#owLockBtn');
  if (lockBtn) {
    lockBtn.textContent = worldState.settings.locked ? '🔓 Buka Akses' : '🔒 Kunci Ruang';
    lockBtn.className = `gbtn gbtn-sm ${worldState.settings.locked ? 'gbtn-green' : 'gbtn-red'}`;
  }
  const capVal = $('#owCapVal');
  if (capVal) capVal.textContent = String(worldState.settings.maxCapacity);

  const isActive = worldState.quiz?.status === 'active';
  const startBtn = $('#owStartQuizBtn');
  const resetBtn = $('#owResetQuizBtn');
  const topicSel = $('#owQuizTopic');
  if (startBtn) startBtn.style.display = isActive ? 'none' : '';
  if (resetBtn) resetBtn.style.display = isActive ? '' : 'none';
  if (topicSel) topicSel.disabled = isActive;

  const mode = getOwMode();
  if (mode !== renderedOwMode || mode === 'countdown') {
    renderOwStage(mode);
  } else if (mode === 'quiz_teacher') {
    updateTeacherMonitorDOM();
  } else if (mode === 'quiz_student' && worldQuizClient.finished) {
    renderQuizStudentStage();
  }

  const chatLog = $('#owChatLog');
  if (chatLog) {
    const canDel = state.role === 'teacher' || (typeof adminSession !== 'undefined' && adminSession.verified);
    chatLog.innerHTML = worldState.chat.map(c => `
      <li style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
        <span style="flex:1;min-width:0">
          <b style="color:${c.role === 'teacher' ? '#b91c1c' : '#0f5f7d'}">${c.role === 'teacher' ? '👑 ' : ''}${esc(c.sender)}</b>
          <small style="color:#64748b">[${esc(c.time)}]</small>: ${esc(c.text)}
          ${c.flagged ? '<span class="gchat-flag-tag">⚠️ Disensor</span>' : ''}
        </span>
        ${canDel ? `<button class="gbtn gbtn-red gbtn-sm" style="--h:24px;--cap:8px;font-size:0.7rem;padding:2px 2px 3px" onclick="deleteWorldChatMsg('${esc(String(c.id || ''))}')">🗑️</button>` : ''}
      </li>`).join('') || '<li style="color:var(--ink-soft)">Belum ada pesan. Sapa temanmu sambil menunggu!</li>';
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  const rosterCount = $('#owRosterCount');
  if (rosterCount) rosterCount.textContent = String(worldState.players.length);

  const roster = $('#owRoster');
  if (roster) {
    const isTeacher = state.role === 'teacher';
    roster.innerHTML = worldState.players.map(p => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 8px;border-radius:8px;background:#fffdf7;border:1.5px solid #dec394;font-size:0.82rem">
        <div>
          <b>${p.role === 'teacher' ? '👑 ' : ''}${esc(p.name)}</b>
          <div style="color:var(--ink-soft)">${esc(p.activity)} · ⭐${p.stars || 0}</div>
        </div>
        ${isTeacher && p.role !== 'teacher'
          ? `<button class="gbtn gbtn-red gbtn-sm" style="--h:28px;--cap:10px;font-size:0.74rem;padding:2px 4px 4px" onclick="teacherKick('${esc(p.name)}')">Keluarkan</button>`
          : ''}
      </div>`).join('');
  }
}

// ── Realistic Walkable Plaza Canvas & Controls ────────────────────
function bindOwPlazaEvents() {
  const canvas = $('#owCanvas');
  if (!canvas) return;

  const setFromPtr = (e, showRipple) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    const safe = clampPlazaPos(px, py);
    owInput.target = safe;
    if (showRipple) {
      owRipples.push({ x: safe.x, y: safe.y, t: 1.0 });
      audio.play('click');
    }
  };

  canvas.addEventListener('pointerdown', e => {
    owInput.pointerDown = true;
    canvas.setPointerCapture?.(e.pointerId);
    setFromPtr(e, true);
  });
  canvas.addEventListener('pointermove', e => {
    if (owInput.pointerDown) setFromPtr(e, false);
  });
  canvas.addEventListener('pointerup', () => { owInput.pointerDown = false; });
  canvas.addEventListener('pointercancel', () => { owInput.pointerDown = false; });

  if (!owKeyBound) {
    owKeyBound = true;
    const keyMap = {
      ArrowUp: 'up', KeyW: 'up', w: 'up', W: 'up',
      ArrowDown: 'down', KeyS: 'down', s: 'down', S: 'down',
      ArrowLeft: 'left', KeyA: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', KeyD: 'right', d: 'right', D: 'right'
    };
    window.addEventListener('keydown', e => {
      if (currentPage !== 'town' || renderedOwMode !== 'waiting') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = keyMap[e.code] || keyMap[e.key];
      if (k) {
        e.preventDefault();
        owInput.keys[k] = true;
        owInput.target = null;
      }
    });
    window.addEventListener('keyup', e => {
      const k = keyMap[e.code] || keyMap[e.key];
      if (k) delete owInput.keys[k];
    });
  }
}

function startOwCanvasLoop() {
  if (owRafId) cancelAnimationFrame(owRafId);
  owLastFrameTs = performance.now();

  const loop = now => {
    const canvas = $('#owCanvas');
    if (!canvas || currentPage !== 'town' || !worldState.joined) {
      owRafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - owLastFrameTs) / 1000));
    owLastFrameTs = now;

    if (renderedOwMode === 'waiting' || renderedOwMode === 'countdown') {
      stepOpenWorld(dt, now);
      drawOpenWorldCanvas(canvas, now / 1000);
    }
    owRafId = requestAnimationFrame(loop);
  };
  owRafId = requestAnimationFrame(loop);
}

function stepOpenWorld(dt, nowMs) {
  const myKey = state.name.toLowerCase();
  if (!owActors[myKey]) {
    owActors[myKey] = { rx: townPos.x, ry: townPos.y, dirX: 1, walkPhase: 0, walking: false, lastStride: 0 };
  }

  let vx = 0, vy = 0;
  if (owInput.keys.left) vx -= 1;
  if (owInput.keys.right) vx += 1;
  if (owInput.keys.up) vy -= 1;
  if (owInput.keys.down) vy += 1;

  let moved = false;
  if (vx !== 0 || vy !== 0) {
    const len = Math.hypot(vx, vy);
    vx /= len;
    vy /= len;
    const next = clampPlazaPos(townPos.x + vx * 21 * dt, townPos.y + vy * 26 * dt);
    if (Math.hypot(next.x - townPos.x, next.y - townPos.y) > 0.01) {
      townPos = next;
      moved = true;
      owMoveDirty = true;
    }
    if (Math.abs(vx) > 0.05) owActors[myKey].dirX = vx > 0 ? 1 : -1;
  } else if (owInput.target) {
    let dx = owInput.target.x - townPos.x;
    let dy = owInput.target.y - townPos.y;
    const dist = Math.hypot(dx * 0.8, dy * 0.6);
    if (dist < 0.75) {
      townPos.x = owInput.target.x;
      townPos.y = owInput.target.y;
      owInput.target = null;
      syncWalkToServer(true);
    } else {
      // Gentle tangential nudge if blocked directly opposite fountain center
      const fdx = (townPos.x - FOUNTAIN_OBS.cx) / FOUNTAIN_OBS.rx;
      const fdy = (townPos.y - FOUNTAIN_OBS.cy) / FOUNTAIN_OBS.ry;
      if (Math.hypot(fdx, fdy) < 1.12 && (dx * fdx + dy * fdy) < 0) {
        const tx = -fdy, ty = fdx;
        const side = (dx * tx + dy * ty) >= 0 ? 1 : -1;
        dx += tx * side * 12;
        dy += ty * side * 12;
      }
      const stepLen = Math.hypot(dx, dy) || 1;
      const nx = townPos.x + (dx / stepLen) * 21 * dt;
      const ny = townPos.y + (dy / stepLen) * 25 * dt;
      const safe = clampPlazaPos(nx, ny);
      if (Math.hypot(safe.x - townPos.x, safe.y - townPos.y) < 0.02) {
        owInput.target = null;
        syncWalkToServer(true);
      } else {
        if (Math.abs(dx) > 0.1) owActors[myKey].dirX = dx > 0 ? 1 : -1;
        townPos = safe;
        moved = true;
        owMoveDirty = true;
      }
    }
  }

  // Animate my actor
  const meAct = owActors[myKey];
  meAct.rx = townPos.x;
  meAct.ry = townPos.y;
  meAct.walking = moved;
  if (moved) {
    meAct.walkPhase += dt * 13.5;
    const strideTick = Math.floor(meAct.walkPhase / Math.PI);
    if (strideTick !== meAct.lastStride) {
      meAct.lastStride = strideTick;
      owDust.push({ x: meAct.rx, y: meAct.ry + 0.5, r: 2.5, a: 0.5 });
    }
  }

  if (owMoveDirty && (nowMs - owLastMoveSync > 220 || !moved)) {
    syncWalkToServer(!moved);
  }

  // Smooth 60fps interpolation for remote classmates
  const activeKeys = new Set([myKey]);
  worldState.players.forEach(p => {
    const k = p.usernameKey;
    activeKeys.add(k);
    if (k === myKey) return;
    if (!owActors[k]) {
      owActors[k] = { rx: p.x || 50, ry: p.y || 68, dirX: 1, walkPhase: 0, walking: false, lastStride: 0 };
    }
    const act = owActors[k];
    const tx = p.x ?? act.rx;
    const ty = p.y ?? act.ry;
    const dx = tx - act.rx;
    const dy = ty - act.ry;
    const d = Math.hypot(dx, dy);
    if (d > 0.12) {
      const kLerp = Math.min(1, dt * 8.5);
      act.rx += dx * kLerp;
      act.ry += dy * kLerp;
      act.walking = true;
      act.walkPhase += dt * 13;
      if (Math.abs(dx) > 0.05) act.dirX = dx > 0 ? 1 : -1;
      const strideTick = Math.floor(act.walkPhase / Math.PI);
      if (strideTick !== act.lastStride) {
        act.lastStride = strideTick;
        owDust.push({ x: act.rx, y: act.ry + 0.5, r: 2.2, a: 0.42 });
      }
    } else {
      act.walking = false;
    }
  });
  Object.keys(owActors).forEach(k => { if (!activeKeys.has(k)) delete owActors[k]; });

  // Decay dust puffs & click ripples
  for (let i = owDust.length - 1; i >= 0; i--) {
    owDust[i].r += dt * 12;
    owDust[i].a -= dt * 1.1;
    if (owDust[i].a <= 0) owDust.splice(i, 1);
  }
  for (let i = owRipples.length - 1; i >= 0; i--) {
    owRipples[i].t -= dt * 1.8;
    if (owRipples[i].t <= 0) owRipples.splice(i, 1);
  }
}

async function syncWalkToServer(forceFinal = false) {
  owMoveDirty = false;
  owLastMoveSync = performance.now();
  if (!worldState.roomCode) return;
  if (worldState.offlineMode) {
    const me = buildLocalPlayerObj();
    const idx = worldState.players.findIndex(p => p.usernameKey === me.usernameKey);
    if (idx >= 0) worldState.players[idx] = me;
    if (worldBC) worldBC.postMessage({ type: 'move', roomCode: worldState.roomCode, player: me });
    return;
  }
  try {
    const data = await mqApi.worldMove({ roomCode: worldState.roomCode, name: state.name, x: townPos.x, y: townPos.y, activity: 'Menunggu di Plaza', equipped: state.equipped });
    if (forceFinal && data && data.ok) applyWorldSnapshot(data, false);
  } catch {}
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h) + s.charCodeAt(i);
  return Math.abs(h);
}

function drawOpenWorldCanvas(canvas, t) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // 1. Background cobblestone plaza
  if (owPlazaImg.complete && owPlazaImg.naturalWidth > 0) {
    ctx.drawImage(owPlazaImg, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#d6c3a1';
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Animated fountain crystal sparkle & water ripples
  ctx.save();
  for (let r = 0; r < 2; r++) {
    const p = ((t * 0.45 + r * 0.5) % 1);
    ctx.strokeStyle = `rgba(125, 211, 252, ${(1 - p) * 0.45})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(400, 232, 34 + p * 48, 17 + p * 24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Crystal top shimmer
  const sparkA = 0.25 + 0.2 * Math.sin(t * 3.5);
  const gFnt = ctx.createRadialGradient(400, 120, 2, 400, 120, 44);
  gFnt.addColorStop(0, `rgba(125, 211, 252, ${sparkA})`);
  gFnt.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = gFnt;
  ctx.beginPath();
  ctx.arc(400, 120, 44, 0, Math.PI * 2);
  ctx.fill();

  // 3. Soft warm street lamp flicker glow
  ctx.globalCompositeOperation = 'screen';
  PLAZA_LAMPS.forEach((lp, i) => {
    const px = lp.x * 8, py = lp.y * 6;
    const flick = 0.14 + 0.04 * Math.sin(t * 4.2 + i * 1.7);
    const gl = ctx.createRadialGradient(px, py, 2, px, py, 32);
    gl.addColorStop(0, `rgba(253, 224, 71, ${flick})`);
    gl.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(px, py, 32, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // 4. Target destination waypoint + click ripples
  if (owInput.target) {
    const tx = owInput.target.x * 8, ty = owInput.target.y * 6;
    const pulse = 1 + 0.14 * Math.sin(t * 7);
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(tx, ty, 13 * pulse, 7 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.fill();
    ctx.restore();
  }
  owRipples.forEach(rp => {
    const px = rp.x * 8, py = rp.y * 6;
    const rad = (1 - rp.t) * 24 + 6;
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${rp.t * 0.85})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(px, py, rad, rad * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  // 5. Footstep dust puffs
  owDust.forEach(d => {
    ctx.fillStyle = `rgba(245, 235, 215, ${Math.max(0, d.a)})`;
    ctx.beginPath();
    ctx.arc(d.x * 8, d.y * 6, d.r, 0, Math.PI * 2);
    ctx.fill();
  });

  // 6. Y-Sorted Players
  const myKey = state.name.toLowerCase();
  const list = worldState.players.map(p => {
    const act = owActors[p.usernameKey] || { rx: p.x || townPos.x, ry: p.y || townPos.y, dirX: 1, walkPhase: 0, walking: false };
    return { p, act, isMe: p.usernameKey === myKey };
  });
  if (!list.some(it => it.isMe)) {
    const act = owActors[myKey] || { rx: townPos.x, ry: townPos.y, dirX: 1, walkPhase: 0, walking: false };
    list.push({ p: buildLocalPlayerObj(), act, isMe: true });
  }
  list.sort((a, b) => a.act.ry - b.act.ry);
  list.forEach(item => drawPlazaCharacter(ctx, item.p, item.act, item.isMe, t));
}

function drawPlazaCharacter(ctx, p, act, isMe, t) {
  const x = act.rx * 8;
  const y = act.ry * 6;
  const sc = 0.9 + (act.ry / 100) * 0.25;
  const isT = p.role === 'teacher';
  const h = hashStr(p.usernameKey || p.name || 'a');
  const pal = isT ? { coat: '#dc2626', trim: '#fbbf24' } : STUDENT_PALETTES[h % STUDENT_PALETTES.length];
  const stride = act.walking ? Math.sin(act.walkPhase) : 0;
  const bob = act.walking ? Math.abs(Math.sin(act.walkPhase)) * 4.5 : Math.sin(t * 2.4 + (h % 7)) * 1.4;
  const face = act.dirX >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  // Highlight selection ring under local player
  if (isMe) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 2, 22, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 16 - bob * 0.2, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated stepping boots peeking under the 3D portrait crest
  ctx.fillStyle = '#451a03';
  ctx.strokeStyle = '#1e1b18';
  ctx.lineWidth = 1.6;
  const lBootY = -1 + stride * 4.2;
  const rBootY = -1 - stride * 4.2;
  ctx.beginPath();
  ctx.ellipse(-6.5 - stride * 2.2, lBootY, 5.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(6.5 + stride * 2.2, rBootY, 5.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Flowing cloak / starlight cape behind portrait crest
  const eq = (isMe ? state.equipped : p.equipped) || {};
  const headCenterY = -26 - bob;
  if (isT || eq.cape === 'cape-star') {
    ctx.fillStyle = isT ? '#991b1b' : '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(-14, headCenterY + 6);
    ctx.lineTo(14, headCenterY + 6);
    ctx.lineTo(19 - stride * 2.2, -3);
    ctx.lineTo(-19 - stride * 2.2, -3);
    ctx.closePath();
    ctx.fill();
    if (!isT && eq.cape === 'cape-star') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-stride * 1.4, -10, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3D AI Hero Portrait Crest Medallion (matches Explorer art, zero boxy shapes!)
  ctx.save();
  ctx.translate(0, headCenterY);
  ctx.rotate(stride * 0.08);
  const rad = isT ? 20 : 18;

  // Outer golden/palette ring
  ctx.fillStyle = eq.hat === 'hat-gold' && !isT ? '#f59e0b' : pal.coat;
  ctx.beginPath();
  ctx.arc(0, 0, rad + 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isT || eq.hat === 'hat-gold' ? '#fde047' : '#fffdf7';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Clipped 3D AI Hero portrait inside crest (mirrored smoothly by facing direction)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, rad, 0, Math.PI * 2);
  ctx.clip();
  ctx.scale(face, 1);
  if (owHeroImg.complete && owHeroImg.naturalWidth > 0) {
    ctx.drawImage(owHeroImg, -rad, -rad, rad * 2, rad * 2);
  } else {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
  }
  ctx.restore();

  // Subtle top glossy highlight rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, rad - 1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Royal Golden Crown atop Teacher medallion or Golden Cowboy Crest from Shop
  if (isT) {
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, -rad - 1);
    ctx.lineTo(-11, -rad - 11);
    ctx.lineTo(-4, -rad - 5);
    ctx.lineTo(0, -rad - 14);
    ctx.lineTo(4, -rad - 5);
    ctx.lineTo(11, -rad - 11);
    ctx.lineTo(9, -rad - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (eq.hat === 'hat-gold') {
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, -rad - 2, 13, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🤠', 0, -rad - 8);
  }
  ctx.restore();

  // Floating Pet Companion (🦊 Rubah Angka / 🦉 Burung Hantu Bijak)
  const petIco = petIconFromEq(eq);
  if (petIco) {
    const px = -face * 24;
    const py = headCenterY + 5 + Math.sin(t * 4.2 + h) * 3.5;
    ctx.save();
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(petIco, px, py + 1);
    ctx.restore();
  }

  // Nameplate pill
  const label = (isT ? '👑 ' : '') + p.name + (isMe ? ' (Anda)' : '');
  ctx.font = '700 11.5px "Fredoka", sans-serif';
  const tw = Math.max(44, ctx.measureText(label).width + 14);
  const pillY = 12;
  ctx.fillStyle = isT ? '#dc2626' : (isMe ? '#fbbf24' : 'rgba(15, 23, 42, 0.88)');
  ctx.strokeStyle = isT ? '#fff' : (isMe ? '#543211' : '#cbd5e1');
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-tw / 2, pillY, tw, 18, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isMe && !isT ? '#3d2109' : '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, pillY + 9.5);

  const headY = headCenterY - (isT ? 24 : 18);

  // Floating Emote
  const nowSec = Date.now() / 1000;
  if (p.emote && nowSec - (p.emoteAt || 0) < 4.2) {
    const eBob = Math.sin(t * 7) * 2.5;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#94622b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, headY - 26 + eBob, 28, 22, 9);
    ctx.fill();
    ctx.stroke();
    ctx.font = '14px sans-serif';
    ctx.fillText(p.emote, 0, headY - 14 + eBob);
  }

  // Floating Speech Bubble
  if (act.chatMsg && Date.now() < (act.chatUntil || 0)) {
    const txt = act.chatMsg.length > 26 ? `${act.chatMsg.slice(0, 25)}…` : act.chatMsg;
    ctx.font = '600 11px "Fredoka", sans-serif';
    const bw = Math.max(48, ctx.measureText(txt).width + 16);
    const by = headY - 30;
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = '#543211';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, by, bw, 22, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.fillText(txt, 0, by + 11.5);
  }

  ctx.restore();
}

// ── Synchronized Kuis Materi Akhir (Student & Teacher Live Monitor) ─
function renderQuizStudentStage() {
  const wrap = $('#owStageWrap');
  if (!wrap) return;
  const qz = worldQuizClient;
  const total = qz.questions.length || 1;
  const topicName = QUIZ_TOPIC_LABELS[qz.topic] || 'Kuis Materi Akhir';

  if (qz.finished || qz.idx >= total) {
    if (!qz.savedReward) {
      qz.savedReward = true;
      const coinBonus = 25 + qz.correctCount * 15;
      state.recordModePlay('owQuiz');
      state.addCoins(coinBonus);
      if (qz.correctCount === total) state.unlockBadge('perfect-mission');
      state.save('Selesai Kuis Materi Akhir');
      createConfetti(30);
      audio.play('win');
    }
    const acc = Math.round((qz.correctCount / total) * 100);
    const results = Object.values(worldState.quiz?.results || {})
      .filter(r => r.role !== 'teacher')
      .sort((a, b) => (b.score - a.score) || (b.correct - a.correct));

    wrap.innerHTML = `
      <div class="ow-quiz-stage" style="text-align:center">
        <h3 class="gh wood" style="font-size:1.7rem">🏆 Kuis Materi Akhir Selesai!</h3>
        <div class="stat-tiles">
          <div class="stat-tile"><b>${qz.score}</b><span>Total Skor</span></div>
          <div class="stat-tile"><b>${qz.correctCount}/${total} (${acc}%)</b><span>Jawaban Benar</span></div>
          <div class="stat-tile"><b>+${25 + qz.correctCount * 15}</b><span>Koin Bonus</span></div>
        </div>
        ${results.length ? `
          <div style="text-align:left;display:grid;gap:8px;margin-top:4px">
            <b style="color:#543211;font-size:0.95rem">🥇 Podium Juara Kuis Kelas:</b>
            <div class="podium-row" style="margin-top:0">
              ${[results[1], results[0], results[2]].map((r, i) => {
                if (!r) return '<div></div>';
                const cls = ['silver', 'gold', 'bronze'][i];
                const med = ['🥈', '🥇', '🥉'][i];
                return `
                  <div class="podium-col">
                    <b style="font-size:0.86rem;color:#543211">${med} ${esc(r.name)}</b>
                    <div class="podium-step ${cls} tnum" style="min-height:${[64, 84, 54][i]}px">
                      <span>#${[2, 1, 3][i]}</span>
                      <small>${r.score} pts</small>
                    </div>
                  </div>`;
              }).join('')}
            </div>
            ${results.slice(3, 8).map((r, i) => `
              <div class="ow-live-row">
                <span><b>#${i + 4} ${esc(r.name)}</b> ${r.finished ? '✅' : `⏳ (${r.answered}/${r.total})`}</span>
                <b class="tnum" style="color:#0f5f7d">${r.score} pts · ${r.correct} benar</b>
              </div>`).join('')}
          </div>` : ''}
        <p style="font-size:0.86rem;color:var(--ink-soft);font-weight:600">
          Menunggu Guru menutup sesi kuis, atau kembali ke Lobby kapan saja.
        </p>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
          <button class="gbtn gbtn-gold" onclick="navigate('lobby')">🏠 Kembali ke Lobby</button>
        </div>
      </div>`;
    return;
  }

  const q = qz.questions[qz.idx];
  wrap.innerHTML = `
    <div class="ow-quiz-stage">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <span class="badge-pill">📘 ${esc(topicName)} · Soal ${qz.idx + 1}/${total}</span>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <button class="gbtn gbtn-wood gbtn-sm" style="--h:32px;--cap:10px;font-size:0.78rem" onclick="openCalcModal()">🧮</button>
          <button class="gbtn gbtn-wood gbtn-sm" style="--h:32px;--cap:10px;font-size:0.78rem" onclick="openScratchpadModal('Kuis Materi Akhir')">✏️ Hitung</button>
          <span class="hud-plate tnum">⭐ Skor: ${qz.score} · 🔥 Streak: ${qz.streak}</span>
        </div>
      </div>
      <div class="q-box">${formatMathHTML(q.text)}</div>
      <div class="opts-grid">
        ${q.options.map((opt, oi) => {
          let cls = 'opt-btn';
          if (qz.answered) {
            if (oi === q.correct) cls += ' correct';
            else if (oi === qz.chosenIdx) cls += ' wrong';
          }
          return `
            <button class="${cls}" ${qz.answered ? 'disabled' : ''} onclick="submitOwQuizAnswer(${oi})">
              <span class="opt-key">${LABELS[oi]}</span>
              <span>${formatMathHTML(opt)}</span>
            </button>`;
        }).join('')}
      </div>
      ${qz.answered ? `
        <div class="explain-box ${qz.chosenIdx === q.correct ? '' : 'wrong'}">
          <strong>${qz.chosenIdx === q.correct ? '🎉 Benar!' : '💡 Kurang Tepat!'}</strong>
          ${formatMathHTML(q.explanation || '')}
        </div>
        <button class="gbtn gbtn-gold gbtn-full" onclick="nextOwQuizQuestion()">
          ${qz.idx + 1 >= total ? '🏁 Lihat Hasil & Peringkat Kelas' : 'Lanjut ke Soal Berikutnya →'}
        </button>` : ''}
    </div>`;
}

async function submitOwQuizAnswer(optIdx) {
  const qz = worldQuizClient;
  if (qz.answered) return;
  const q = qz.questions[qz.idx];
  qz.answered = true;
  qz.chosenIdx = optIdx;
  const isRight = optIdx === q.correct;

  state.totalAnswered++;
  state.recordTopicAnswer(q?.topic, isRight);
  if (isRight) {
    state.totalCorrect++;
    state.currentStreak++;
    state.bestStreak = Math.max(state.bestStreak, state.currentStreak);
    qz.streak++;
    qz.correctCount++;
    qz.score += 100 + Math.min(50, (qz.streak - 1) * 15);
    audio.play('correct');
  } else {
    state.currentStreak = 0;
    qz.streak = 0;
    audio.play('wrong');
  }

  const total = qz.questions.length || 1;
  const answeredCount = qz.idx + 1;
  const isFinishedNow = answeredCount >= total;
  if (isFinishedNow) qz.finished = true;

  renderQuizStudentStage();
  await reportOwQuizProgress(answeredCount, qz.correctCount, total, qz.score, isFinishedNow);
}

function nextOwQuizQuestion() {
  const qz = worldQuizClient;
  qz.idx++;
  qz.answered = false;
  qz.chosenIdx = -1;
  if (qz.idx >= qz.questions.length) qz.finished = true;
  audio.play('click');
  renderQuizStudentStage();
}

async function reportOwQuizProgress(answered, correct, total, score, finished) {
  const entry = {
    roomCode: worldState.roomCode,
    name: state.name,
    role: state.role,
    avatar: state.avatar,
    answered,
    correct,
    total,
    score,
    finished,
    updatedAt: Date.now() / 1000
  };
  if (worldState.offlineMode) {
    worldState.quiz.results = worldState.quiz.results || {};
    worldState.quiz.results[state.name.toLowerCase()] = entry;
    if (worldBC) worldBC.postMessage({ type: 'quiz_prog', roomCode: worldState.roomCode, key: state.name.toLowerCase(), entry });
    return;
  }
  try {
    const data = await mqApi.worldQuizProgress(entry);
    if (data && data.ok) applyWorldSnapshot(data, false);
  } catch {}
}

function updateTeacherMonitorDOM() {
  const box = $('#owLiveMonitor');
  if (!box) return;
  const qz = worldState.quiz || {};
  const totalQ = (qz.questions || []).length || 8;
  const students = worldState.players.filter(p => p.role !== 'teacher');
  const resultsMap = qz.results || {};

  // Merge waiting students + submitted quiz results
  const rowsMap = new Map();
  students.forEach(s => {
    rowsMap.set(s.usernameKey, {
      name: s.name,
      answered: 0,
      correct: 0,
      total: totalQ,
      score: 0,
      finished: false
    });
  });
  Object.entries(resultsMap).forEach(([k, r]) => {
    if (r.role !== 'teacher') rowsMap.set(k, r);
  });

  const rows = [...rowsMap.values()].sort((a, b) => (b.score - a.score) || (b.answered - a.answered));
  const finishedCount = rows.filter(r => r.finished).length;

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:4px">
      <h3 class="gh wood" style="font-size:1.5rem">📊 Monitor Live: Kuis Materi Akhir</h3>
      <span class="badge-pill tnum">${finishedCount}/${rows.length} Siswa Selesai</span>
    </div>
    <p class="heading-sub" style="font-size:0.9rem;color:var(--ink-soft);font-weight:600;margin-bottom:4px">
      Topik: <b>${esc(QUIZ_TOPIC_LABELS[qz.topic || 'all'] || 'Campuran')}</b> · Total Soal: <b>${totalQ}</b>
    </p>
    <div style="display:grid;gap:8px;max-height:360px;overflow-y:auto">
      ${rows.map((r, i) => {
        const pct = Math.min(100, Math.round(((r.answered || 0) / (r.total || totalQ)) * 100));
        return `
          <div class="ow-live-row" style="display:grid;gap:6px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <b>#${i + 1} ${esc(r.name)}</b>
              <span class="tnum" style="font-weight:700;color:${r.finished ? '#15803d' : '#0f5f7d'}">
                ${r.finished ? '✅ Selesai' : `⏳ Soal ${Math.min((r.answered || 0) + 1, r.total || totalQ)}/${r.total || totalQ}`}
                · ${r.score} pts (${r.correct} benar)
              </span>
            </div>
            <div class="ow-live-bar"><i style="width:${pct}%"></i></div>
          </div>`;
      }).join('') || '<p style="color:var(--ink-soft)">Belum ada siswa dalam sesi kuis ini.</p>'}
    </div>
    <button class="gbtn gbtn-red gbtn-full" onclick="teacherResetQuiz()">
      🔄 Akhiri Kuis &amp; Kembali ke Ruang Tunggu Plaza
    </button>`;
}

// ── Chat, Emotes & Teacher Admin Actions ──────────────────────────
async function sendWorldEmote(emote) {
  audio.play('coin');
  if (worldState.offlineMode) {
    const me = buildLocalPlayerObj(emote);
    const idx = worldState.players.findIndex(p => p.usernameKey === me.usernameKey);
    if (idx >= 0) worldState.players[idx] = me;
    if (worldBC) worldBC.postMessage({ type: 'move', roomCode: worldState.roomCode, player: me });
    updateOpenWorldDOM();
    return;
  }
  try {
    const data = await mqApi.worldMove({ roomCode: worldState.roomCode, name: state.name, emote });
    if (data && data.ok) applyWorldSnapshot(data, false);
  } catch {}
}

async function sendWorldChat() {
  const inp = $('#owChatInput');
  const raw = (inp?.value || '').trim();
  if (!raw) return;
  inp.value = '';
  audio.play('click');
  const filtered = typeof window.filterProfanityChat === 'function'
    ? window.filterProfanityChat(raw)
    : { text: raw, flagged: false };
  const text = filtered.text;
  const warnBox = $('#owChatWarn');
  if (warnBox) {
    if (filtered.flagged) {
      warnBox.style.display = 'block';
      warnBox.textContent = '⚠️ Pesan terdeteksi kata tidak pantas & disensor otomatis! Gunakan bahasa sopan.';
    } else {
      warnBox.style.display = 'none';
    }
  }

  if (worldState.offlineMode) {
    const entry = { id: Date.now(), sender: state.name, role: state.role, text, flagged: !!filtered.flagged, time: new Date().toTimeString().slice(0, 5) };
    worldState.chat.push(entry);
    const myKey = state.name.toLowerCase();
    if (owActors[myKey]) {
      owActors[myKey].chatMsg = text;
      owActors[myKey].chatUntil = Date.now() + 5500;
    }
    if (worldBC) worldBC.postMessage({ type: 'chat', roomCode: worldState.roomCode, entry });
    updateOpenWorldDOM();
    return;
  }
  try {
    const data = await mqApi.worldChat({ roomCode: worldState.roomCode, name: state.name, role: state.role, text: raw });
    if (data && data.ok) {
      if (data.flagged && warnBox) {
        warnBox.style.display = 'block';
        warnBox.textContent = '⚠️ Pesan terdeteksi kata tidak pantas & disensor otomatis! Gunakan bahasa sopan.';
      }
      applyWorldSnapshot(data, false);
      updateOpenWorldDOM();
    }
  } catch {}
}

async function deleteWorldChatMsg(msgId) {
  if (!msgId) return;
  audio.play('click');
  if (worldState.offlineMode) {
    worldState.chat = worldState.chat.filter(c => String(c.id || '') !== String(msgId));
    updateOpenWorldDOM();
    return;
  }
  try {
    const adminCode = (typeof adminSession !== 'undefined' && adminSession.verified) ? adminSession.code : '';
    const data = await mqApi.worldDeleteChat({
      roomCode: worldState.roomCode, msgId,
      requesterName: state.name, requesterRole: state.role, adminCode
    });
    if (data && data.ok) { applyWorldSnapshot(data, false); updateOpenWorldDOM(); }
  } catch {}
}

async function teacherWorldAction(action, value) {
  if (state.role !== 'teacher') return;
  audio.play('click');
  if (worldState.offlineMode) {
    if (action === 'announce') worldState.settings.announcement = value;
    else if (action === 'lock') worldState.settings.locked = !!value;
    else if (action === 'capacity') worldState.settings.maxCapacity = value;
    else if (action === 'start_quiz') {
      const qObj = {
        status: 'active',
        topic: value.topic || 'all',
        countdownLeft: value.countdownSec || 3,
        startedAt: Date.now() / 1000,
        questions: value.questions || [],
        results: {}
      };
      applyWorldSnapshot({ players: worldState.players, studentCount: worldState.studentCount, chat: worldState.chat, settings: worldState.settings, quiz: qObj }, false);
      if (worldBC) worldBC.postMessage({ type: 'quiz', roomCode: worldState.roomCode, quiz: qObj });
      updateOpenWorldDOM();
      return;
    } else if (action === 'reset_quiz') {
      const qObj = { status: 'waiting', topic: 'all', countdownLeft: 0, startedAt: 0, questions: [], results: {} };
      applyWorldSnapshot({ players: worldState.players, studentCount: worldState.studentCount, chat: worldState.chat, settings: worldState.settings, quiz: qObj }, false);
      if (worldBC) worldBC.postMessage({ type: 'quiz', roomCode: worldState.roomCode, quiz: qObj });
      updateOpenWorldDOM();
      return;
    }
    if (worldBC) worldBC.postMessage({ type: 'admin', roomCode: worldState.roomCode, settings: worldState.settings });
    updateOpenWorldDOM();
    return;
  }
  try {
    const data = await mqApi.worldAdmin({ roomCode: worldState.roomCode, name: state.name, role: state.role, action, value });
    if (data && data.ok) { applyWorldSnapshot(data, false); updateOpenWorldDOM(); }
  } catch {}
}

function teacherStartFinalQuiz() {
  if (state.role !== 'teacher') return;
  const topic = $('#owQuizTopic')?.value || owTopicChoice || 'all';
  const count = Math.max(5, Math.min(20, Number($('#owQuizCount')?.value || owQuizCount || 10)));
  const diff = $('#owQuizDiff')?.value || owQuizDiff || 'mixed';
  const diffLevels = diff === 'easy' ? [1, 2] : (diff === 'mid' ? [3, 4] : (diff === 'hard' ? [4, 5] : [1, 2, 3, 4, 5]));
  const islandIds = (window.MATH_DATA && window.MATH_DATA.islands)
    ? window.MATH_DATA.islands.map(i => i.id)
    : ['bilangan-bulat', 'pecahan', 'himpunan', 'aljabar', 'persamaan-linear', 'pythagoras', 'statistika', 'peluang', 'aritmetika'];
  const targetIds = topic === 'all' ? shuffle(islandIds) : [topic];

  const questions = [];
  const seenTexts = new Set();
  const tryPush = q => {
    if (!q || !q.text || !Array.isArray(q.options) || q.options.length < 4) return false;
    const norm = String(q.text).replace(/\s+/g, ' ').trim();
    if (seenTexts.has(norm)) return false;
    seenTexts.add(norm);
    questions.push(q);
    return true;
  };

  // Mix in curated story questions when using Campuran Lv 1-5 so conceptual variety stays high
  if (diff === 'mixed') {
    const curatedPool = [];
    targetIds.forEach(id => {
      const list = (window.MATH_DATA && window.MATH_DATA.curatedQuestions && window.MATH_DATA.curatedQuestions[id]) || [];
      list.forEach(item => curatedPool.push({
        text: item.text,
        options: [...item.options],
        correct: Number(item.correct) || 0,
        explanation: item.explanation
      }));
    });
    const maxCurated = Math.max(1, Math.floor(count * 0.3));
    shuffle(curatedPool).slice(0, maxCurated).forEach(tryPush);
  }

  // Mix in teacher's custom class bank questions for selected topic(s)
  const bankPool = [];
  targetIds.forEach(id => {
    const bList = (window.CUSTOM_CLASS_BANK && window.CUSTOM_CLASS_BANK[id]) || [];
    bList.forEach(item => {
      if (item && item.text && Array.isArray(item.options) && item.options.length === 4) {
        bankPool.push({ text: item.text, options: [...item.options], correct: Number(item.correct) || 0, explanation: item.explanation });
      }
    });
  });
  shuffle(bankPool).slice(0, Math.max(1, Math.floor(count * 0.25))).forEach(tryPush);

  // Fill remaining slots with fresh procedural questions across all allowed levels (anti-duplicate)
  let guard = 0;
  while (questions.length < count && guard < count * 15) {
    const id = targetIds[guard % targetIds.length];
    const lvl = diffLevels[guard % diffLevels.length];
    tryPush(window.generateQuestion(id, lvl));
    guard++;
  }
  while (questions.length < count) {
    const id = targetIds[questions.length % targetIds.length];
    const lvl = diffLevels[questions.length % diffLevels.length];
    questions.push(window.generateQuestion(id, lvl));
  }

  teacherWorldAction('start_quiz', { topic, questions: shuffle(questions).slice(0, count), countdownSec: 3 });
}

function teacherResetQuiz() {
  if (state.role !== 'teacher') return;
  teacherWorldAction('reset_quiz', true);
}

function teacherToggleLock() { teacherWorldAction('lock', !worldState.settings.locked); }
function teacherCycleCap() {
  const opts = [10, 20, 25, 30];
  const cur = opts.indexOf(worldState.settings.maxCapacity);
  teacherWorldAction('capacity', opts[(cur + 1) % opts.length]);
}
function teacherAnnounce() {
  const inp = $('#owAnnInput');
  const msg = (inp?.value || '').trim();
  if (!msg) return;
  inp.value = '';
  teacherWorldAction('announce', msg);
}
function teacherKick(name) {
  if (confirm(`Keluarkan ${name} dari Ruang Tunggu Open World?`)) {
    teacherWorldAction('kick', name);
  }
}

// ── 4. MINI KALKULATOR PERTEMPURAN (with History) ─────────────────
let calcExpr = '';
let calcHistory = [];

function openCalcModal() {
  audio.play('click');
  if (typeof closeScratchpadModal === 'function') closeScratchpadModal();
  if ($('#calc-modal')) return;
  const m = document.createElement('div');
  m.id = 'calc-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `<div class="panel modal-card" style="max-width:380px" id="calcBox"></div>`;
  m.addEventListener('click', e => { if (e.target === m) closeCalcModal(); });
  document.body.appendChild(m);
  renderCalcContent();
}

function closeCalcModal() { $('#calc-modal')?.remove(); }

function renderCalcContent() {
  const box = $('#calcBox');
  if (!box) return;
  const keys = ['7','8','9','/','4','5','6','*','1','2','3','-','0','.','(',')','+'];
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
      <h3 style="font-family:var(--f-display);color:#543211;font-size:1.35rem">🧮 Kalkulator Saku</h3>
      <div style="display:flex;gap:6px;align-items:center">
        <button class="gbtn gbtn-wood gbtn-sm" style="--h:32px;--cap:10px;font-size:0.76rem" onclick="openScratchpadModal()">✏️ Hitung</button>
        <button class="gbtn gbtn-red gbtn-round" style="width:38px;height:38px" onclick="closeCalcModal()">×</button>
      </div>
    </div>
    <input class="input-journal tnum" id="calcDisp" value="${esc(calcExpr || '0')}" readonly style="text-align:right;font-size:1.4rem">
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">
      ${keys.map(k => `<button class="gbtn gbtn-wood gbtn-sm" onclick="calcPress('${k}')">${k === '*' ? '×' : (k === '/' ? '÷' : k)}</button>`).join('')}
      <button class="gbtn gbtn-red gbtn-sm" onclick="calcClear()">C</button>
      <button class="gbtn gbtn-wood gbtn-sm" onclick="calcBackspace()">⌫</button>
      <button class="gbtn gbtn-gold gbtn-sm" onclick="calcEval()">=</button>
    </div>
    ${calcHistory.length ? `
      <div style="border-top:2px solid #dec394;padding-top:8px">
        <small style="font-weight:700;color:var(--ink-soft)">Riwayat (klik untuk pakai ulang):</small>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">
          ${calcHistory.slice(0, 5).map(h => `
            <button class="gbtn gbtn-blue gbtn-sm" onclick="calcExpr='${h.res}';renderCalcContent()">${h.expr} = ${h.res}</button>
          `).join('')}
        </div>
      </div>` : ''}`;
}

function calcPress(ch) { if (calcExpr === 'Error') calcExpr = ''; calcExpr += ch; audio.play('click'); renderCalcContent(); }
function calcBackspace() { if (calcExpr === 'Error') calcExpr = ''; else calcExpr = calcExpr.slice(0, -1); audio.play('click'); renderCalcContent(); }
function calcClear() { calcExpr = ''; audio.play('click'); renderCalcContent(); }
function calcEval() {
  if (!calcExpr) return;
  try {
    if (!/^[0-9+\-*/().\s]+$/.test(calcExpr)) throw new Error('bad');
    const val = Function(`"use strict";return (${calcExpr})`)();
    if (typeof val === 'number' && Number.isFinite(val)) {
      const rounded = Math.round(val * 10000) / 10000;
      calcHistory.unshift({ expr: calcExpr, res: String(rounded) });
      calcExpr = String(rounded);
      audio.play('coin');
    }
  } catch {
    calcExpr = 'Error';
    audio.play('wrong');
  }
  renderCalcContent();
}

// ── Papan Coret-Coretan (Kertas Hitung Interaktif) ────────────────
const scratchState = {
  color: '#0f3f59',
  eraser: false,
  strokes: [],
  active: null
};

function openScratchpadModal(note = '') {
  audio.play('click');
  closeCalcModal();
  if ($('#scratch-modal')) return;
  const m = document.createElement('div');
  m.id = 'scratch-modal';
  m.className = 'modal-backdrop';
  m.innerHTML = `<div class="panel modal-card" style="max-width:580px;display:grid;gap:10px" id="scratchBox" data-note="${esc(note)}"></div>`;
  m.addEventListener('click', e => { if (e.target === m) closeScratchpadModal(); });
  document.body.appendChild(m);
  renderScratchpadContent();
}

function closeScratchpadModal() { $('#scratch-modal')?.remove(); }

function renderScratchpadContent() {
  const box = $('#scratchBox');
  if (!box) return;
  const note = box.dataset.note || '';
  const colors = [
    { c: '#0f3f59', lbl: 'Biru Laut' },
    { c: '#1e293b', lbl: 'Hitam' },
    { c: '#b91c1c', lbl: 'Merah' },
    { c: '#15803d', lbl: 'Hijau' }
  ];
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div>
        <h3 style="font-family:var(--f-display);color:#543211;font-size:1.32rem">✏️ Kertas Hitung (Coret-Coretan)</h3>
        ${note ? `<small style="color:var(--ink-soft);font-weight:600">Mode: ${esc(note)} · Tulis langkah dengan mouse atau jari</small>` : ''}
      </div>
      <button class="gbtn gbtn-red gbtn-round" style="width:38px;height:38px" onclick="closeScratchpadModal()">×</button>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        ${colors.map(x => `
          <button class="gbtn gbtn-sm ${!scratchState.eraser && scratchState.color === x.c ? 'gbtn-gold' : 'gbtn-wood'}"
            style="--h:32px;--cap:10px;padding:3px 8px" title="${x.lbl}"
            onclick="scratchState.eraser=false;scratchState.color='${x.c}';renderScratchpadContent()">
            <span class="scratch-dot" style="background:${x.c}"></span>
          </button>`).join('')}
        <button class="gbtn gbtn-sm ${scratchState.eraser ? 'gbtn-gold' : 'gbtn-wood'}"
          style="--h:32px;--cap:10px;font-size:0.78rem"
          onclick="scratchState.eraser=!scratchState.eraser;renderScratchpadContent()">🧹 Hapus</button>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        <button class="gbtn gbtn-wood gbtn-sm" style="--h:32px;--cap:10px;font-size:0.78rem" onclick="undoScratchpad()">↩️ Undo</button>
        <button class="gbtn gbtn-red gbtn-sm" style="--h:32px;--cap:10px;font-size:0.78rem" onclick="clearScratchpad()">🗑️ Bersihkan</button>
        <button class="gbtn gbtn-sm" style="--h:32px;--cap:10px;font-size:0.78rem" onclick="closeScratchpadModal();openCalcModal()">🧮 Kalkulator</button>
      </div>
    </div>
    <canvas id="scratchCanvas" class="scratch-canvas" width="520" height="330"></canvas>`;
  bindScratchCanvas();
  redrawScratchpad();
}

function redrawScratchpad() {
  const cv = $('#scratchCanvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  scratchState.strokes.forEach(st => {
    if (!st.pts || st.pts.length < 1) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = st.eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = st.eraser ? '#000' : (st.color || '#0f3f59');
    ctx.lineWidth = st.eraser ? 16 : 3.2;
    ctx.beginPath();
    ctx.moveTo(st.pts[0][0], st.pts[0][1]);
    if (st.pts.length === 1) ctx.lineTo(st.pts[0][0] + 0.1, st.pts[0][1] + 0.1);
    for (let i = 1; i < st.pts.length; i++) ctx.lineTo(st.pts[i][0], st.pts[i][1]);
    ctx.stroke();
    ctx.restore();
  });
}

function bindScratchCanvas() {
  const cv = $('#scratchCanvas');
  if (!cv) return;
  const getPt = e => {
    const r = cv.getBoundingClientRect();
    return [
      Math.max(0, Math.min(cv.width, ((e.clientX - r.left) / Math.max(1, r.width)) * cv.width)),
      Math.max(0, Math.min(cv.height, ((e.clientY - r.top) / Math.max(1, r.height)) * cv.height))
    ];
  };
  cv.onpointerdown = e => {
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch {}
    const st = { color: scratchState.color, eraser: scratchState.eraser, pts: [getPt(e)] };
    scratchState.active = st;
    scratchState.strokes.push(st);
    if (scratchState.strokes.length > 40) scratchState.strokes.shift();
    redrawScratchpad();
  };
  cv.onpointermove = e => {
    if (!scratchState.active) return;
    e.preventDefault();
    scratchState.active.pts.push(getPt(e));
    redrawScratchpad();
  };
  const endDraw = () => { scratchState.active = null; };
  cv.onpointerup = endDraw;
  cv.onpointercancel = endDraw;
}

function undoScratchpad() {
  if (!scratchState.strokes.length) return;
  scratchState.strokes.pop();
  audio.play('click');
  redrawScratchpad();
}

function clearScratchpad() {
  scratchState.strokes = [];
  audio.play('click');
  redrawScratchpad();
}
