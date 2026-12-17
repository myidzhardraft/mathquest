// ═══════════════════════════════════════════════════════════════════
// MathQuest: Video Opening Petualangan Sinematik (.mp4 + Voice-Over)
// ═══════════════════════════════════════════════════════════════════

let introVideoRAF = null;
let introBufTimer = null;

function isFastSkipIntro() {
  try { return localStorage.getItem('mq_fast_skip_intro') === '1'; } catch { return false; }
}

function setFastSkipIntro(flag) {
  try {
    if (flag) localStorage.setItem('mq_fast_skip_intro', '1');
    else localStorage.removeItem('mq_fast_skip_intro');
  } catch {}
}

function enableFastSkipIntro() {
  setFastSkipIntro(true);
  closeOpening3D();
}

function playOpening3D(onDone, forcePlay = false) {
  if (!forcePlay && isFastSkipIntro()) {
    window.prefetchRemainingAssets?.();
    return onDone && onDone();
  }
  const overlay = document.getElementById('intro3d');
  const vid = document.getElementById('introVideo');
  const progEl = document.getElementById('introProgFill');
  const unmuteBtn = document.getElementById('unmuteVideoBtn');
  const bufNote = document.getElementById('introBufNote');
  if (!overlay || !vid) return onDone && onDone();

  overlay.hidden = false;
  window._introDoneCb = onDone || null;
  if (typeof audio !== 'undefined') audio.pauseBgm?.();

  if (unmuteBtn) unmuteBtn.hidden = true;
  if (bufNote) bufNote.hidden = true;
  if (progEl) progEl.style.width = '0%';

  if (introBufTimer) clearTimeout(introBufTimer);
  introBufTimer = setTimeout(() => {
    if (!overlay.hidden && vid.readyState < 3 && bufNote) bufNote.hidden = false;
  }, 900);

  vid.onwaiting = () => { if (bufNote) bufNote.hidden = false; };
  vid.onstalled = () => { if (bufNote) bufNote.hidden = false; };
  vid.onplaying = () => {
    if (introBufTimer) { clearTimeout(introBufTimer); introBufTimer = null; }
    if (bufNote) bufNote.hidden = true;
  };
  vid.onerror = () => closeOpening3D();

  vid.currentTime = 0;
  vid.muted = typeof audio !== 'undefined' ? audio.muted : false;

  const updateProg = () => {
    if (overlay.hidden) return;
    if (vid.duration && isFinite(vid.duration) && progEl) {
      progEl.style.width = `${Math.min(100, Math.round((vid.currentTime / vid.duration) * 100))}%`;
    }
    introVideoRAF = requestAnimationFrame(updateProg);
  };
  if (introVideoRAF) cancelAnimationFrame(introVideoRAF);
  introVideoRAF = requestAnimationFrame(updateProg);

  vid.onended = () => closeOpening3D();

  const startPlay = () => {
    const p = vid.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        vid.muted = true;
        if (unmuteBtn) unmuteBtn.hidden = false;
        vid.play().catch(() => {});
      });
    }
  };
  startPlay();
}

function unmuteIntroVideo() {
  const vid = document.getElementById('introVideo');
  const unmuteBtn = document.getElementById('unmuteVideoBtn');
  if (!vid) return;
  vid.muted = false;
  vid.play().catch(() => {});
  if (unmuteBtn) unmuteBtn.hidden = true;
}

function closeOpening3D() {
  if (introVideoRAF) { cancelAnimationFrame(introVideoRAF); introVideoRAF = null; }
  if (introBufTimer) { clearTimeout(introBufTimer); introBufTimer = null; }
  const overlay = document.getElementById('intro3d');
  const vid = document.getElementById('introVideo');
  const bufNote = document.getElementById('introBufNote');
  if (bufNote) bufNote.hidden = true;
  if (vid) {
    vid.onended = null;
    vid.onwaiting = null;
    vid.onstalled = null;
    vid.onplaying = null;
    vid.onerror = null;
    try { vid.pause(); } catch {}
  }
  if (overlay) overlay.hidden = true;
  window.prefetchRemainingAssets?.();
  if (typeof audio !== 'undefined') {
    audio.unlock?.();
    audio.play('click');
    audio.tryStartBgm?.('adventure');
  }
  const cb = window._introDoneCb;
  window._introDoneCb = null;
  if (typeof cb === 'function') cb();
}
