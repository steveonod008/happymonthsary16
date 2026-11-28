/* letter.js — a love letter that opens over the ASCII Bouquet.
 * Self-contained: no changes to bouquet.js / cat.js / audio.js needed.
 * EDIT THE CONFIG BELOW, that's the whole customization. */
(function () {
  'use strict';

  // ───────────────────────── EDIT ME ─────────────────────────
  const CONFIG = {  
    to: 'My Babyyy',                 // her name or nickname
    from: 'Future Husband',             // your name
    date: 'December 1, 2026',      // the monthsary date
    envelopeLabel: 'a letter for you',
    // Each string is one paragraph. Make them yours: real memories beat pretty words.
    paragraphs: [
      'Happy monthsary, asawa ko. I know we\'re not okay for the past few days. I know I made a mistake, and I\'m sorry for that. I just want to remind you that even though there\'s a day we\'re not okay, my love for you will never change. I made you a small garden that only blooms for you, because I wanted to give you something that grows the way we do and i hope you like it babyyy.',
      'You know the craziest thing i noticed to myself this month is hindi ko talaga kayang iwan yung pinakamamahal kong babae and ikaw yun, grabe napupunta pa tayo sa hiwalayan pero babyy kahit anong away, bati, tampohan, o kahit ano pang mangyare sa ating dalawa, sayo at sayo pa rin ako uuwi my love for you is insaneeee bruhhh.',
      'And syempre maraming maraming salamat, thankyou for waiting me babyy alam kong mahirap na malayo tayo sa isa\'t isa, pero kahit malayo tayo sa isa\'t isa hindi naging hadlang yun para mahalin ako. I\'m very very thankful sayo mahal ko ikaw yung taong tanggap na tanggap kung sino ako kaya mahal na mahal kita e. And alam mo bang namimiss ko na mga ngiti mo yung tipong pag nagtitinginan tayo parang may spark e matic mag ngingitian talaga I miss that baby it makes ordinary days feel like they matter. Please just wait a little longer for me🥺',
      'Bihira ko lang sabihin sayo to pero, sa tuwing tinitignan kita natatakot ako na kung gaano kita mamimiss pag nawala ka sakin.',
      'Ah yung pusa nga pala in the garden, I know gusto mo ng pusa kaya nagdagdag ako, you can name him/her pero dapat yan din yung magiging name ng magiging cat natin in the future okay?',
      'And that\'s it baby, long distance may keep me from kissing you, but It can\'t stop me from loving you. No matter how far apart we are, I will always loveyouuu. I don\'t know everything the future holds, but I know I want to keep showing up for you, one month at a time.',
    ],
    closing: 'Always yours,',
    ps: 'P.S. Try picking up the cat by the scruff. It has opinions.',
    // Your voice: record a short "happy monthsary" (phone voice memo is fine), save it as an
    // mp3 or m4a next to index.html and put its file name here. '' = no voice.
    voiceFile: 'voice.mp3',
    typeSound: true,               // a soft sound for each letter
    typeSoundStyle: 'gameboy',     // 'gameboy' (8-bit blip), 'toot', 'keyboard', 'chime', 'pop', 'typewriter', or 'none'
    // Want the exact sound you have in mind? Save a very short clip (under half a second) next to
    // index.html, e.g. 'text.wav', and put its name here. It plays for every letter instead of the styles.
    typeSoundFile: '',
    typeSoundVolume: 0.1,          // 0 to 1 (keep it low)
    typeSpeedMs: 45                // average time per letter (it varies a little, like real typing); click the letter to show everything at once
  };
  // ───────────────────────────────────────────────────────────

  const FONT = 'ui-monospace, Menlo, Consolas, monospace';
  let open = false;

  // ---- styles ----
  const css = document.createElement('style');
  css.textContent = `
    #lt-btn {
      position: fixed; right: 14px; bottom: 34px; z-index: 20; cursor: pointer;
      font: 13px ${FONT}; color: #ffe9c7; background: rgba(13,11,18,.85);
      border: 1px solid #fff1b8; border-radius: 4px; padding: 6px 10px;
      box-shadow: 0 0 10px rgba(255,241,184,.25); animation: lt-pulse 2.6s ease-in-out infinite;
    }
    #lt-btn:hover { box-shadow: 0 0 16px rgba(255,241,184,.55); }
    @keyframes lt-pulse { 50% { box-shadow: 0 0 18px rgba(255,241,184,.6); } }
    #lt-overlay {
      display: none; position: fixed; inset: 0; z-index: 30; align-items: center; justify-content: center;
      background: rgba(5,4,9,.78); backdrop-filter: blur(2px);
    }
    #lt-overlay.show { display: flex; animation: lt-fade .5s ease; }
    @keyframes lt-fade { from { opacity: 0; } to { opacity: 1; } }
    #lt-paper {
      position: relative; box-sizing: border-box; width: min(560px, 92vw); max-height: 86vh; overflow-y: auto;
      padding: 28px 30px 24px; background: #15111d; color: #ffe9c7; font: 14px/1.7 ${FONT};
      border: 1px solid #fff1b8; border-radius: 6px; box-shadow: 0 0 40px rgba(255,241,184,.25);
    }
    #lt-paper .lt-date { text-align: right; color: #8d84a3; font-size: 12px; }
    #lt-paper .lt-to { margin: 10px 0 14px; color: #ffd9e6; }
    #lt-paper p { margin: 0 0 14px; white-space: pre-wrap; }
    #lt-paper .lt-close { margin-top: 18px; }
    #lt-paper .lt-from { color: #ffd9e6; }
    #lt-paper .lt-ps { margin-top: 18px; color: #a79fbd; font-size: 13px; }
    #lt-x {
      position: sticky; float: right; top: 0; cursor: pointer; color: #8d84a3; font: 13px ${FONT};
      background: none; border: none; padding: 0; margin: -14px -14px 0 0;
    }
    #lt-x:hover { color: #ffe9c7; }
    #lt-voice { text-align: center; margin-top: 16px; font-size: 13px; color: #ffd9e6; cursor: pointer; }
    #lt-voice:hover { color: #ffe9c7; }
    #lt-skip { text-align: center; margin-top: 16px; font-size: 11px; color: #6e6680; }
  `;
  document.head.appendChild(css);

  // ---- your voice ----
  let voice = null, voiceOk = false;
  if (CONFIG.voiceFile) {
    voice = new Audio(CONFIG.voiceFile);
    voice.preload = 'auto';
    voice.addEventListener('canplay', function () { voiceOk = true; voiceBtn.style.display = 'block'; });
    voice.addEventListener('error', function () { voiceOk = false; voiceBtn.style.display = 'none'; });
  }
  function playVoice() {
    if (!voice || !voiceOk) return;
    try { voice.currentTime = 0; const p = voice.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function stopVoice() { if (voice) { try { voice.pause(); } catch (e) {} } }

  // ---- typing sound (synthesized, no file) ----
  let actx = null, noiseBuf = null;
  function ensureAudio() {
    if (actx || !CONFIG.typeSound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.03), actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    } catch (e) { actx = null; }
  }
  // optional: your own short clip, played once per letter
  let clipPool = null, clipIdx = 0;
  if (CONFIG.typeSoundFile) {
    clipPool = [];
    for (let i = 0; i < 4; i++) {
      const a = new Audio(CONFIG.typeSoundFile);
      a.preload = 'auto';
      a.addEventListener('error', function () { clipPool = null; });   // can't load: use the synthesized style
      clipPool.push(a);
    }
  }
  // 8-bit pulse wave (25% duty, like the Game Boy sound chip)
  let pulse = null;
  function pulseWave(duty) {
    const N = 40, re = new Float32Array(N), im = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      re[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
      im[n] = (2 / (n * Math.PI)) * (1 - Math.cos(n * Math.PI * duty));
    }
    return actx.createPeriodicWave(re, im);
  }
  const TOOT_NOTES = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99];   // G4 to G5
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  let tickN = 0, lastNote = 0;

  function env(t, peak, attack, decay) {
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(actx.destination);
    return g;
  }
  function osc(type, f0, f1, t, dur, dest) {
    const o = actx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, filterType, freq, dest) {
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const f = actx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = 0.8;
    src.connect(f); f.connect(dest); src.start(t);
  }

  function tick(kind) {
    if (!actx || !CONFIG.typeSound || CONFIG.typeSoundStyle === 'none') return;
    if (window.BouquetAudio && window.BouquetAudio.isMuted && window.BouquetAudio.isMuted()) return;
    if (clipPool && kind !== 'space' && kind !== 'enter') {
      try {
        const a = clipPool[clipIdx++ % clipPool.length];
        a.currentTime = 0;
        a.playbackRate = 0.96 + Math.random() * 0.08;
        a.volume = Math.min(1, CONFIG.typeSoundVolume * 6);
        const pr = a.play(); if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
      return;
    }
    try {
      if (actx.state === 'suspended') actx.resume();
      const t = actx.currentTime, v = CONFIG.typeSoundVolume, r = Math.random();
      tickN++;
      switch (CONFIG.typeSoundStyle) {
        case 'gameboy': {                   // short 8-bit text blip: quick, chunky, same pitch every letter
          if (kind === 'space' || kind === 'enter') return;
          if (!pulse) pulse = pulseWave(0.25);
          const f = 1046.5 * (1 + (r - 0.5) * 0.01);
          const o = actx.createOscillator(); o.setPeriodicWave(pulse);
          o.frequency.setValueAtTime(f, t);
          const g = actx.createGain();
          g.gain.setValueAtTime(v * 0.45, t);
          g.gain.setValueAtTime(v * 0.45, t + 0.022);          // hold, then drop: that blocky 8-bit shape
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          o.connect(g); g.connect(actx.destination);
          o.start(t); o.stop(t + 0.06);
          break;
        }
        case 'toot': {                      // little "toot toot" blips, a new pitch every letter
          if (kind === 'space' || kind === 'enter') return;
          const f = TOOT_NOTES[Math.floor(Math.random() * TOOT_NOTES.length)] * (1 + (r - 0.5) * 0.02);
          const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = 0.7;
          const g = env(t, v * 0.55, 0.005, 0.085);
          lp.connect(g);
          osc('square', f * 0.97, f, t, 0.09, lp);
          const g2 = env(t, v * 0.25, 0.005, 0.07);          // a softer octave below for body
          osc('triangle', f / 2, f / 2, t, 0.08, g2);
          break;
        }
        case 'chime': {                     // soft music-box note, every 2nd letter
          if (tickN % 2) return;
          let i; do { i = Math.floor(Math.random() * PENTA.length); } while (i === lastNote);
          lastNote = i;
          const f = PENTA[i], g = env(t, v * 1.3, 0.006, 0.45);
          osc('sine', f, f, t, 0.5, g);
          const g2 = env(t, v * 0.35, 0.004, 0.2);
          osc('sine', f * 2, f * 2, t, 0.25, g2);
          break;
        }
        case 'pop': {                       // tiny bubbly blip
          const g = env(t, v * 1.2, 0.004, 0.07);
          osc('sine', 520 + r * 160, 260 + r * 60, t, 0.08, g);
          break;
        }
        case 'keyboard': {                  // a real keyboard: sharp click + soft thock
          const big = kind === 'space' || kind === 'enter';
          const click = env(t, v * (0.9 + r * 0.5), 0.0008, 0.018);       // plastic click
          noise(t, 'highpass', 2600 + r * 1800, click);
          const thock = env(t + 0.004, v * (big ? 2.2 : 1.5), 0.002, big ? 0.11 : 0.07);   // body of the key
          noise(t + 0.004, 'lowpass', big ? 520 : 800 + r * 300, thock);
          osc('sine', (big ? 110 : 165) + r * 30, big ? 70 : 95, t + 0.004, big ? 0.12 : 0.08, thock);
          break;
        }
        default: {                          // 'typewriter'
          const g = env(t, v * (0.7 + r * 0.6), 0.001, 0.04);
          noise(t, 'bandpass', 1800 + r * 1400, g);
        }
      }
    } catch (e) {}
  }

  // ---- DOM ----
  const btn = document.createElement('div');
  btn.id = 'lt-btn';
  btn.setAttribute('role', 'button');
  btn.tabIndex = 0;
  btn.textContent = '✉ ' + CONFIG.envelopeLabel;

  const overlay = document.createElement('div');
  overlay.id = 'lt-overlay';
  overlay.innerHTML = '<div id="lt-paper"><button id="lt-x" aria-label="Close letter">[x]</button><div id="lt-body"></div><div id="lt-voice" style="display:none">♪ hear my voice</div><div id="lt-skip">click the letter to read it all · Esc to close</div></div>';
  document.body.appendChild(btn);
  document.body.appendChild(overlay);

  const voiceBtn = overlay.querySelector('#lt-voice');
  if (voiceOk) voiceBtn.style.display = 'block';
  const paper = overlay.querySelector('#lt-paper');
  const body = overlay.querySelector('#lt-body');

  // ---- handle clicks/keys in one capture handler, and keep the bouquet from replanting ----
  function swallow(e) {
    const t = e.target;
    const onBtn = btn.contains(t);
    const inOverlay = overlay.contains(t);

    if (e.type === 'keydown') {
      if (open) {
        if (e.key === 'Escape') close();
        e.stopPropagation(); e.preventDefault();
      } else if (onBtn && (e.key === 'Enter' || e.key === ' ')) {
        openLetter();
        e.stopPropagation(); e.preventDefault();
      }
      return;
    }

    if (!open && !onBtn) return;      // not ours: let the bouquet handle it
    e.stopPropagation();
    if (e.type !== 'click') return;

    if (onBtn) openLetter();
    else if (t.id === 'lt-x' || t === overlay) close();
    else if (t.id === 'lt-voice') playVoice();
    else if (inOverlay && finish) finish();
  }
  ['keydown', 'pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (t) {
    window.addEventListener(t, swallow, true);
  });

  // ---- typewriter ----
  let timer = null, finish = null;

  function build() {
    body.innerHTML = '';
    const mk = function (cls, tag) { const el = document.createElement(tag || 'div'); if (cls) el.className = cls; body.appendChild(el); return el; };
    const parts = [];
    const date = mk('lt-date'); parts.push([date, CONFIG.date]);
    const to = mk('lt-to'); parts.push([to, 'Dear ' + CONFIG.to + ',']);
    CONFIG.paragraphs.forEach(function (t) { parts.push([mk('', 'p'), t]); });
    const cl = mk('lt-close'); parts.push([cl, CONFIG.closing]);
    const fr = mk('lt-from'); parts.push([fr, CONFIG.from]);
    if (CONFIG.ps) { const ps = mk('lt-ps'); parts.push([ps, CONFIG.ps]); }
    return parts;
  }

  function openLetter() {
    if (open) return;
    open = true;
    overlay.classList.add('show');
    paper.scrollTop = 0;
    ensureAudio();
    playVoice();
    const parts = build();
    let pi = 0, ci = 0;
    clearTimeout(timer);
    finish = function () {
      clearTimeout(timer); timer = null;
      parts.forEach(function (p) { p[0].textContent = p[1]; });
      finish = null;
    };
    function nextDelay(ch) {
      let d = CONFIG.typeSpeedMs * (0.6 + Math.random() * 0.9);           // uneven, like a person typing
      if (ch === ',' ) d += CONFIG.typeSpeedMs * 3;
      else if (ch === '.' || ch === '!' || ch === '?') d += CONFIG.typeSpeedMs * 6;
      return d;
    }
    function typeNext() {
      if (pi >= parts.length) { finish(); return; }
      const p = parts[pi];
      ci++;
      const ch = p[1].charAt(ci - 1);
      p[0].textContent = p[1].slice(0, ci);
      tick(ch === ' ' ? 'space' : 'key');
      paper.scrollTop = paper.scrollHeight;
      let delay = nextDelay(ch);
      if (ci >= p[1].length) {
        pi++; ci = 0;
        delay = CONFIG.typeSpeedMs * 8;                                    // a pause between paragraphs
        setTimeout(function () { if (open && timer !== null) tick('enter'); }, CONFIG.typeSpeedMs * 2);
      }
      timer = setTimeout(typeNext, delay);
    }
    timer = setTimeout(typeNext, 400);
  }

  function close() {
    if (!open) return;
    open = false;
    clearTimeout(timer); timer = null; finish = null;
    overlay.classList.remove('show');
    stopVoice();
  }

})();
