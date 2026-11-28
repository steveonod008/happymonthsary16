/* gifts.js — two extras for the ASCII Bouquet gift:
 *   1. Pet the cat (stroke it with the mouse, or drag a finger over it) and it brings a
 *      little heart or flower and says something in a speech bubble.
 *   2. A "together for N days" counter in the corner.
 * Hooks into bouquet.js through window.BouquetGifts. EDIT THE CONFIG BELOW. */
(function () {
  'use strict';

  // ───────────────────────── EDIT ME ─────────────────────────
  const CONFIG = {
    // The day you got together, as YYYY-MM-DD. Leave '' and the counter stays hidden.
    startDate: '2025-08-01',

    // What the cat says. {cat} becomes the cat's name. Put your real inside jokes here!
    messages: [
      '{cat} says you are very pettable.',
      'mew! (that means I love you)',
      'IIIIIIII??!! DOLOOO!!',
      'Now i know why Steve is so inlove with you',
      '{cat} thinks you are gorgeous.',
      'psst... he thinks about you all the time(secret lang natin).',
      'happy monthsary!'
    ],

    // What the cat brings (one is picked at random).
    gifts: [
      { glyph: '♥', color: '#ff8fb1' },
      { glyph: '✿', color: '#ffc2d9' },
      { glyph: '❀', color: '#a9d4ff' },
      { glyph: '♡', color: '#ffd9e6' }
    ],

    // Hidden messages: tapping the moon shows one (in order, then it starts over).
    // Write whatever you want her to find. {cat} is not used here.
    moonMessages: [
      'a reminder babyy NO ONE COULD EVER REPLACE YOU, YOU ARE NOT JUST SOMEONE I LOVE, YOU ARE THE ONLY PERSON IN THIS WORLD I WANT TO LOVEEE😉',
      'sobrang ganda mooo',
      'sakin ka lang ha',
      'I love you. Happy monthsary!'
    ],

    strokeLength: 60,      // how much petting earns a gift (bigger = more petting needed)
    cooldownSeconds: 8     // pause between gifts
  };
  // ───────────────────────────────────────────────────────────

  const FONT_FAMILY = 'ui-monospace, Menlo, Consolas, monospace';
  const COUNT_KEY = 'asciiBouquet.giftCount';
  const cat = () => window.BouquetCat;

  // ---------------------------------------------------------------- counter
  const counter = document.createElement('div');
  counter.style.cssText =
    'position:fixed;left:14px;bottom:34px;z-index:10;pointer-events:none;user-select:none;' +
    'font:12px/1.6 ' + FONT_FAMILY + ';color:#a79fbd;text-shadow:0 0 8px rgba(13,11,18,.9)';
  document.body.appendChild(counter);

  function loadCount() {
    try { return parseInt(localStorage.getItem(COUNT_KEY), 10) || 0; } catch (e) { return 0; }
  }
  function saveCount(n) {
    try { localStorage.setItem(COUNT_KEY, String(n)); } catch (e) { /* storage blocked: lasts this visit */ }
  }
  let giftCount = loadCount();

  function parseStart() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(CONFIG.startDate.trim());
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }

  // Monthsary day: the same day of the month as the start (or the last day of a short month).
  function isMonthsary() {
    const start = parseStart();
    if (!start) return false;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let months = (today.getFullYear() - start.getFullYear()) * 12 + today.getMonth() - start.getMonth();
    if (today.getDate() < start.getDate()) months--;
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    return months > 0 && today.getDate() === Math.min(start.getDate(), lastDay);
  }

  function loadHugs() {
    try { return parseInt(localStorage.getItem('asciiBouquet.hugCount'), 10) || 0; } catch (e) { return 0; }
  }

  function updateCounter() {
    const lines = [];
    const start = parseStart();
    if (start) {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const days = Math.round((today - start) / 86400000);
      if (days >= 0) {
        let months = (today.getFullYear() - start.getFullYear()) * 12 + today.getMonth() - start.getMonth();
        if (today.getDate() < start.getDate()) months--;
        let line = days + (days === 1 ? ' day' : ' days') + ' together';
        if (months > 0) line += ' · ' + months + (months === 1 ? ' month' : ' months');
        lines.push('♥ ' + line);
        if (isMonthsary()) lines.push('<span style="color:#ffd9e6">today is our monthsary ♥</span>');
      }
    }
    if (giftCount > 0) {
      const name = cat() && cat().getName ? cat().getName() : 'the cat';
      lines.push(giftCount + (giftCount === 1 ? ' gift' : ' gifts') + ' from ' + name.replace(/</g, '&lt;'));
    }
    const hugs = loadHugs();
    if (hugs > 0) lines.push(hugs + (hugs === 1 ? ' hug' : ' hugs'));
    counter.innerHTML = lines.join('<br>');
  }
  updateCounter();
  setInterval(updateCounter, 60 * 1000); // so it rolls over at midnight if the page stays open

  // ---------------------------------------------------------------- petting
  const pet = {
    meter: 0,            // 0..1, fills while you stroke the cat
    pressed: false,      // a pointer is down on the cat's body
    moved: 0,            // how far it has moved while down (a tiny movement is a tap)
    lastX: null, lastY: null,
    idle: 0,             // seconds since the last stroke
    cool: 0,             // cooldown after a gift
    holding: false,      // we asked the cat to sit still
    nextHeart: 0.2       // meter level of the next little ♡
  };
  const hearts = [];     // tiny hearts that float up from the pointer while you pet
  let gift = null;       // { glyph, color, age }
  let bubble = null;     // { lines, age }
  let lastMsg = -1;

  function press(x, y, e) {
    pet.pressed = true;
    pet.moved = 0;
    pet.lastX = x; pet.lastY = y;
  }

  function move(x, y, e, U) {
    const c = cat();
    const over = c && !c.isHeld() && c.hitBody(x, y);
    if (!over) { pet.lastX = null; return; }
    if (pet.lastX !== null && pet.cool <= 0) {
      let d = Math.hypot(x - pet.lastX, y - pet.lastY);
      d = Math.min(d, 6 * U);               // a big jump is not a stroke
      if (pet.pressed) pet.moved += d;
      pet.meter = Math.min(1, pet.meter + d / (CONFIG.strokeLength * U));
      if (d > 0.4 * U) { pet.idle = 0; }
    }
    pet.lastX = x; pet.lastY = y;
    if (pet.cool <= 0 && pet.meter > 0.02) {
      c.showTag(0.3);                        // show its name and mood while you pet it
      if (!pet.holding) { c.stay(true); pet.holding = true; }
      while (pet.meter >= pet.nextHeart && pet.nextHeart < 1) {
        hearts.push({ x: x + (Math.random() - 0.5) * 3 * U, y: y - 2 * U, age: 0 });
        pet.nextHeart += 0.2;
      }
    }
  }

  function up(e) {
    if (!pet.pressed) return;
    pet.pressed = false;
    const c = cat();
    // A quick tap without much movement still startles the cat, like before.
    if (c && e.type === 'pointerup' && pet.moved < 2 * (pet.unit || 6)) c.poke();
  }

  function pick(list, last) {
    if (list.length < 2) return 0;
    let i;
    do { i = Math.floor(Math.random() * list.length); } while (i === last);
    return i;
  }

  function giveGift() {
    const c = cat();
    if (!c) return;
    pet.cool = CONFIG.cooldownSeconds;
    pet.meter = 0;
    pet.nextHeart = 0.2;
    if (window.BouquetAudio) window.BouquetAudio.meow('chirp');
    c.setMood('affectionate');

    const g = CONFIG.gifts[Math.floor(Math.random() * CONFIG.gifts.length)];
    gift = { glyph: g.glyph, color: g.color, age: 0 };

    lastMsg = pick(CONFIG.messages, lastMsg);
    const text = CONFIG.messages[lastMsg].replace(/\{cat\}/g, c.getName());
    bubble = { lines: wrap(text, 26), age: 0 };

    giftCount++;
    saveCount(giftCount);
    updateCounter();
  }

  // ---------------------------------------------------------------- the moon's hidden message
  let moonMsg = null;    // { lines, age, x, y, r }  (x, y, r: the moon, in world pixels)
  let moonIdx = 0;
  const sparkles = [];   // little stars that drift out of the moon when you tap it

  function moonTap(moon) {
    const list = CONFIG.moonMessages;
    if (!list || !list.length) return;
    moonMsg = { lines: wrap(list[moonIdx % list.length], 30), age: 0, x: moon.x, y: moon.y, r: moon.r };
    moonIdx++;
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 10;
      sparkles.push({ x: moon.x, y: moon.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: -i * 0.05, g: Math.random() < 0.6 ? '✦' : '✧' });
    }
  }

  function drawMoon(ctx, m) {
    if (sparkles.length) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = Math.round(m.cellH * 1.4) + 'px ' + FONT_FAMILY;
      for (const s of sparkles) {
        if (s.age < 0) continue;
        const k = s.age / 1.6;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.fillStyle = '#fff1b8';
        ctx.fillText(s.g, m.gridX + s.x, m.gridY + s.y);
      }
      ctx.restore();
    }
    if (!moonMsg) return;
    const a = moonMsg.age, life = 10;
    const alpha = Math.min(1, a / 0.5) * Math.min(1, Math.max(0, (life - a) / 0.8));
    const fs = Math.max(11, Math.round(m.cellH * 1.05));
    ctx.save();
    ctx.font = fs + 'px ' + FONT_FAMILY;
    const lh = fs * 1.4, padX = 12, padY = 9;
    const w = Math.max.apply(null, moonMsg.lines.map(l => ctx.measureText(l).width)) + padX * 2;
    const h = moonMsg.lines.length * lh + padY * 2 - (lh - fs);
    const cx = m.gridX + moonMsg.x, below = m.gridY + moonMsg.y + moonMsg.r * 1.9;
    const bx = Math.max(6, Math.min(m.viewW - w - 6, cx - w / 2)), by = below + 8;
    ctx.globalAlpha = alpha * 0.95;
    ctx.fillStyle = '#0d0b12'; ctx.strokeStyle = '#fff1b8'; ctx.lineWidth = 1;
    roundRect(ctx, bx, by, w, h, 6); ctx.fill(); ctx.stroke();
    const tx = Math.max(bx + 12, Math.min(bx + w - 12, cx));          // tail pointing up to the moon
    ctx.beginPath(); ctx.moveTo(tx - 5, by); ctx.lineTo(tx + 5, by); ctx.lineTo(tx, by - 7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0d0b12'; ctx.fillRect(tx - 4, by - 1, 8, 2);
    ctx.globalAlpha = alpha; ctx.fillStyle = '#ffe9c7'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    moonMsg.lines.forEach((l, i) => ctx.fillText(l, bx + padX, by + padY + fs * 0.85 + i * lh));
    ctx.restore();
  }

  function wrap(text, width) {
    const words = text.split(/\s+/), lines = [];
    let line = '';
    for (const w of words) {
      if (line && (line + ' ' + w).length > width) { lines.push(line); line = w; }
      else line = line ? line + ' ' + w : w;
    }
    if (line) lines.push(line);
    return lines;
  }

  function step(dt) {
    const c = cat();
    if (pet.cool > 0) pet.cool -= dt;
    pet.idle += dt;
    if (pet.pressed && pet.idle > 3) pet.pressed = false; // pointer was released off-canvas
    if (pet.meter >= 1 && pet.cool <= 0) giveGift();
    // Petting fades if you stop for a moment.
    if (pet.idle > 1 && pet.meter > 0) {
      pet.meter = Math.max(0, pet.meter - dt * 0.25);
      if (pet.meter < pet.nextHeart - 0.4) pet.nextHeart = Math.max(0.2, pet.nextHeart - 0.2);
    }
    // Let the cat go back to its day once the petting is over.
    if (pet.holding && pet.idle > 1.2 && !pet.pressed) {
      if (c) c.stay(false);
      pet.holding = false;
    }
    if (moonMsg) { moonMsg.age += dt; if (moonMsg.age > 10) moonMsg = null; }
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i]; s.age += dt;
      if (s.age > 0) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-1.5 * dt); s.vy *= Math.exp(-1.5 * dt); }
      if (s.age > 1.6) sparkles.splice(i, 1);
    }
    if (gift) { gift.age += dt; if (gift.age > 7) gift = null; }
    if (bubble) { bubble.age += dt; if (bubble.age > 7) bubble = null; }
    for (let i = hearts.length - 1; i >= 0; i--) {
      hearts[i].age += dt;
      if (hearts[i].age > 1.4) hearts.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- drawing
  // Called by bouquet.js after the ASCII pass. m = { gridX, gridY, cellW, cellH, viewW, viewH, U }.
  function draw(ctx, m) {
    pet.unit = m.U;
    drawMoon(ctx, m);
    const c = cat();
    if (!c) return;
    ctx.save();
    ctx.textBaseline = 'alphabetic';

    // tiny hearts that float up from where you're stroking
    ctx.font = Math.round(m.cellH * 1.1) + 'px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    for (const h of hearts) {
      const k = h.age / 1.4;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.fillStyle = '#ffc2d9';
      ctx.fillText('♡', m.gridX + h.x + Math.sin(h.age * 5) * 3, m.gridY + h.y - k * 7 * m.U);
    }

    const tag = c.tag();
    if (tag && (gift || bubble)) {
      const cx = m.gridX + tag.x, top = m.gridY + tag.y;

      if (gift) {
        const a = gift.age;
        const fadeIn = Math.min(1, a / 0.5), fadeOut = Math.min(1, Math.max(0, (7 - a) / 0.8));
        const rise = 1 - Math.pow(1 - Math.min(1, a / 0.9), 3);          // eased rise
        const y = top - m.cellH * (0.8 + 2.6 * rise) + Math.sin(a * 3) * 2;
        ctx.globalAlpha = fadeIn * fadeOut;
        ctx.font = Math.round(m.cellH * 2.3) + 'px ' + FONT_FAMILY;
        ctx.shadowColor = gift.color; ctx.shadowBlur = 14;
        ctx.fillStyle = gift.color;
        ctx.fillText(gift.glyph, cx, y);
        ctx.shadowBlur = 0;
      }

      if (bubble) {
        const a = bubble.age;
        const alpha = Math.min(1, a / 0.4) * Math.min(1, Math.max(0, (7 - a) / 0.6));
        const fs = Math.max(11, Math.round(m.cellH * 1.05));
        ctx.font = fs + 'px ' + FONT_FAMILY;
        const lh = fs * 1.4, padX = 10, padY = 7;
        const w = Math.max.apply(null, bubble.lines.map(l => ctx.measureText(l).width)) + padX * 2;
        const h = bubble.lines.length * lh + padY * 2 - (lh - fs);
        const bx = Math.max(6, Math.min(m.viewW - w - 6, cx - w / 2));
        const by = Math.max(6, top - m.cellH * 5.2 - h);
        ctx.globalAlpha = alpha * 0.95;
        ctx.fillStyle = '#0d0b12';
        ctx.strokeStyle = '#fff1b8';
        ctx.lineWidth = 1;
        roundRect(ctx, bx, by, w, h, 6);
        ctx.fill(); ctx.stroke();
        // the little tail towards the cat
        const tx = Math.max(bx + 12, Math.min(bx + w - 12, cx));
        ctx.beginPath();
        ctx.moveTo(tx - 5, by + h); ctx.lineTo(tx + 5, by + h); ctx.lineTo(tx, by + h + 7); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#0d0b12';
        ctx.fillRect(tx - 4, by + h - 1, 8, 2);   // hide the border where the tail joins
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffe9c7';
        ctx.textAlign = 'left';
        bubble.lines.forEach((l, i) => ctx.fillText(l, bx + padX, by + padY + fs * 0.85 + i * lh));
      }
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  window.BouquetGifts = { press, move, up, step, draw, refresh: updateCounter, isMonthsary, moonTap };
})();
