/* music.js — play your own song instead of the generated music.
 * Put the audio file next to index.html, set its name below. The cat, crickets, water and
 * breeze sounds stay; only the generated pad + music-box melody are switched off.
 * Set file to '' to go back to the generated music. M mutes/unmutes, like before. */
(function () {
  'use strict';

  // ───────────────────────── EDIT ME ─────────────────────────
  const CONFIG = {
    file: 'music.mp3',   // mp3 or m4a works everywhere
    volume: 0.5,         // 0 to 1
    loop: true
  };
  // ───────────────────────────────────────────────────────────

  if (!CONFIG.file) return;

  // audio.js checks this flag. If the file can't be loaded we turn it off again,
  // so the generated music plays instead.
  window.BOUQUET_CUSTOM_MUSIC = true;

  const song = new Audio(CONFIG.file);
  song.loop = CONFIG.loop;
  song.volume = CONFIG.volume;
  song.preload = 'auto';
  let ok = false, started = false, muted = false;

  song.addEventListener('canplay', function () { ok = true; });
  song.addEventListener('error', function () { window.BOUQUET_CUSTOM_MUSIC = false; ok = false; });

  function fade(to, ms) {
    const from = song.volume, t0 = performance.now();
    (function tick(now) {
      const k = Math.max(0, Math.min(1, ((now || performance.now()) - t0) / ms));
      song.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(tick);
    })();
  }

  function begin() {
    if (started || !ok) return;
    started = true;
    song.volume = 0;
    const p = song.play();
    if (p && p.catch) p.catch(function () { started = false; });   // blocked: try again on the next tap
    fade(CONFIG.volume, 2500);
  }

  ['pointerup', 'click', 'keydown'].forEach(function (t) { window.addEventListener(t, begin); });

  // M: the first press just starts the sound (like the rest of the app); later presses mute.
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'm' && e.key !== 'M') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!started) return;
    muted = !muted;
    fade(muted ? 0 : CONFIG.volume, 400);
  });

  document.addEventListener('visibilitychange', function () {
    if (!started) return;
    if (document.hidden) song.pause();
    else { const p = song.play(); if (p && p.catch) p.catch(function () {}); }
  });
})();
