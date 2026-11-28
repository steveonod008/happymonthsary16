// couple.js — the two of you, as little pixel-art characters like your reference picture.
//
// Each person is drawn from curves onto a tiny canvas (so every pose can be animated), then
// turned into chunky pixels with a dark outline, then into ASCII with the rest of the scene.
// They roam the water's edge on their own.
//   • Drag one of them next to the other and let go: they hug.
//   • Tap one of them: they come together and take a selfie.
//   • Hover to see their names.
//
// Used by bouquet.js through window.BouquetHer / window.BouquetHim (draw, drawReflection, glow,
// tag, all in world pixels) and window.BouquetCouple (step, overlay, hoverAt, grab, drag, release).
(() => {
  'use strict';

  // ───────────────────────── EDIT ME ─────────────────────────
  const CONFIG = {
    her: 'Talie',                  // her name (shown when you hover)
    him: 'Steve',                  // your name
    scale: 1.2,                  // how big they are
    walkSpeed: 4.2,              // how fast they stroll (the cat walks at 5.5)
    selfieEvery: [45, 80],       // seconds between selfies they take on their own
    hugSeconds: 5,               // how long a hug lasts
    // What appears above them during a hug. {her} and {him} become the names above.
    hugMessages: [
      '{him} + {her} = the best hugs in the whole garden.',
      'ang ganda mo talaga',
      'you are my favorite person.',
      'yung lamok naglalakad',
      'happy monthsary, {her}!',
    ],
    monthsaryMessage: 'happy monthsary, {her}! ♥',   // used when they hug on your monthsary
    start: { her: 0.6, him: 0.88 },                   // where they start (0 = far left, 1 = far right)

    // Your own sound clips, like the cat's meows. Put the files in the "sounds" folder.
    // pickUp = when they are lifted, letGo = when released, land = when they touch the ground.
    // A missing file (or '') just plays the built-in synthesized sound instead.
    sounds: {
      volume: 0.6,                                    // 0 to 1
      her: { pickUp: 'sounds/her-pickup.mp3', letGo: 'sounds/her-letgo.mp3', land: 'sounds/her-land.mp3' },
      him: { pickUp: 'sounds/him-pickup.mp3', letGo: 'sounds/him-letgo.mp3', land: 'sounds/him-land.mp3' }
    }
  };
  // ───────────────────────────────────────────────────────────

  // Vibrant colours, close to your reference but brighter (black clothes would vanish at night).
  const COL = {
    line: '#14101c',
    skin: '#ffe2c2', skinShade: '#f5b98f', blush: '#ff6f95', eye: '#0d0b12',
    herHair: '#b5532a', herBun: '#8f3d1d', herHairLight: '#e8855a',
    tee: '#ff5fa8', gold: '#ffe066',
    jeans: '#4cc3ff', jeansDark: '#25a0ee', belt: '#ffffff', shoeW: '#ffffff', shoeWShade: '#cfdcf0',
    bag: '#ffd23f',
    hisHair: '#7d5cff', hisHairLight: '#b09cff',
    hisTee: '#2fe0c8', hisPants: '#5470ff', hisShoe: '#ff8a5c', hisSole: '#ffffff',
    phone: '#59b8ff', phoneDark: '#2a7fd6', phoneLens: '#14264a',
    white: '#ffffff', reflHer: 'rgb(76, 195, 255)', reflHim: 'rgb(125, 92, 255)'
  };
  const LINE_RGB = [20, 16, 28];

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const rnd = (a, b) => a + (b - a) * Math.random();
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const HUG_KEY = 'asciiBouquet.hugCount';

  // ---------- Pixel sprites ----------
  // One sprite = SW x SH real pixels; 1 "unit" of the drawing code below = 2 sprite pixels.
  const SW = 64, SH = 76;

  function makeActor(kind, fx) {
    const cv = document.createElement('canvas');
    cv.width = SW; cv.height = SH;
    return {
      kind, fx, x: 0, footY: 0, ground: 0, state: 'ground', vy: 0, vx: 0,
      mode: 'idle', modeT: rnd(0.5, 2.5), target: 0, dir: 1, speed: 0, phase: rnd(0, 6), dirSm: 0,
      blinkIn: rnd(2, 4), blinkT: 0, glanceIn: rnd(5, 9), glanceT: 0, glance: 0,
      lean: 0, smile: 0, blush: 0.55, lift: 0, peace: 0, hug: 0, reach: 0, reachX: 10,
      squash: 0, dangle: 0, swing: 0, swingV: 0, pvx: 0, mirror: 1, gapU: 10,
      hover: false, tagTimer: 0, glow: 0, flashAge: 99, cv,
      cx: cv.getContext('2d', { willReadFrequently: true })
    };
  }
  const her = makeActor('her', CONFIG.start.her);
  const him = makeActor('him', CONFIG.start.him);
  const actors = [her, him];
  const partnerOf = a => (a === her ? him : her);

  let world = null, U = 1, S = CONFIG.scale, unit = 1, clockNow = 0;
  const pair = { mode: 'roam', kind: null, t: 0, shot: false, counted: false, msg: '', cool: rnd(25, 40),
    pendingHug: null, pendingT: 0, greeted: false };
  let grabbed = null;                     // { a, sx, sy, held, ox, oy, px, py, lastT }
  const hearts = [];
  const drops = [], rings = [];            // water splash when one of them lands

  // ---------- Drawing helpers (units; the sprite adds the outline) ----------
  function outline(ctx) { ctx.strokeStyle = COL.line; ctx.lineWidth = 0.5; ctx.lineJoin = 'round'; ctx.stroke(); }
  function ell(ctx, x, y, rx, ry, color, rot, ol) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rot || 0, 0, Math.PI * 2); ctx.fill();
    if (ol !== false) outline(ctx);
  }
  function rrect(ctx, x, y, w, h, r, color, ol) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath(); ctx.fill();
    if (ol !== false) outline(ctx);
  }
  function poly(ctx, pts, color, ol) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
    if (ol !== false) outline(ctx);
  }
  function limb(ctx, a, c, b, w, color) {              // an arm: dark underlay, then the skin
    ctx.lineCap = 'round';
    ctx.strokeStyle = COL.line; ctx.lineWidth = w + 0.9;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
  }
  function stroke(ctx, w) { ctx.strokeStyle = COL.eye; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke(); }

  // Each leg swings from the hip while walking, and dangles when the person is picked up.
  function legGroup(ctx, a, px, side, fn) {
    const off = side < 0 ? 0 : Math.PI;
    const rot = Math.sin(a.phase + off) * (0.34 * a.speed + 0.3 * a.dangle);
    const lift = Math.max(0, Math.cos(a.phase + off)) * 1.1 * Math.min(1, a.speed);
    ctx.save();
    ctx.translate(px, -9.7); ctx.rotate(rot); ctx.translate(0, -lift); ctx.translate(-px, 9.7);
    fn();
    ctx.restore();
  }

  // Faces: shared by both. s = what the face is doing right now.
  function eyes(ctx, a, hy, mode) {
    const ex = a.glance * 0.55 * (mode === 'her' ? 1 : -1) + a.dirSm * 0.45 * a.mirror;
    if (a.hug > 0.45) {                                   // happy closed eyes ^ ^
      for (const sx of [-2.0, 2.0]) {
        ctx.beginPath(); ctx.moveTo(sx - 1.1, hy + 1.3); ctx.quadraticCurveTo(sx, hy - 0.6, sx + 1.1, hy + 1.3);
        stroke(ctx, 0.55);
      }
      return;
    }
    const surprised = a.dangle > 0.5;
    const ry = a.blinkT > 0 ? 0.15 : surprised ? 1.6 : 1.35 - 0.6 * a.smile;
    ell(ctx, -2.0 + ex, hy + 0.5 + 0.3 * a.smile, surprised ? 1.1 : 0.95, ry, COL.eye, 0, false);
    ell(ctx, 2.0 + ex, hy + 0.5 + 0.3 * a.smile, surprised ? 1.1 : 0.95, ry, COL.eye, 0, false);
  }
  function mouth(ctx, a, y) {
    if (a.dangle > 0.5) { ell(ctx, 0, y + 0.3, 0.7, 0.9, COL.eye, 0, false); return; }
    ctx.beginPath(); ctx.moveTo(-0.7, y);
    ctx.quadraticCurveTo(0, y + 0.5 + 0.9 * Math.max(a.smile, a.hug), 0.7, y);
    stroke(ctx, 0.4);
  }
  function blush(ctx, a, y) {
    ctx.globalAlpha = clamp(a.blush + 0.3 * a.hug, 0, 1);
    ell(ctx, -3.3, y, 1.5, 0.9, COL.blush, 0, false);
    ell(ctx, 3.3, y, 1.5, 0.9, COL.blush, 0, false);
    ctx.globalAlpha = 1;
  }

  // ---------- Her (drawn as if her partner stands on her right; mirrored when not) ----------
  function herBody(ctx, a) {
    for (const side of [-1, 1]) {                         // jeans with rolled cuffs and knee rips, white sneakers
      legGroup(ctx, a, side * 1.9, side, () => {
        const x0 = side < 0 ? -3.6 : 0.25;
        rrect(ctx, x0, -9.9, 3.35, 8.6, 0.9, COL.jeans);
        rrect(ctx, x0 - 0.1, -3.1, 3.55, 1.7, 0.6, COL.jeansDark);
        ell(ctx, side * 1.9, -5.8, 0.95, 0.75, COL.skin, 0, false);
        ell(ctx, side * 2.0, -0.95, 2.4, 1.15, COL.shoeW);
        ell(ctx, side * 2.0, -0.35, 2.4, 0.4, COL.shoeWShade, 0, false);
      });
    }
    ctx.fillStyle = COL.tee;                              // tee
    ctx.beginPath();
    ctx.moveTo(-3.9, -15.5); ctx.quadraticCurveTo(0, -16.6, 3.9, -15.5);
    ctx.lineTo(4.2, -9.3); ctx.quadraticCurveTo(0, -8.7, -4.2, -9.3); ctx.closePath(); ctx.fill(); outline(ctx);
    rrect(ctx, -4.0, -10.1, 8.0, 1.0, 0.4, COL.belt);
    ctx.strokeStyle = COL.bag; ctx.lineWidth = 0.6; ctx.lineCap = 'round';   // crossbody strap and bag
    ctx.beginPath(); ctx.moveTo(2.9, -15.9); ctx.lineTo(-4.3, -9.4); ctx.stroke();
    rrect(ctx, -6.1, -10.4, 2.6, 3.4, 0.7, COL.bag);
    poly(ctx, [[-1.0, -13.4], [-0.6, -12.6], [-1.0, -11.8], [-1.4, -12.6]], COL.gold, false);   // sparkle on the tee
    ell(ctx, -4.4, -14.6, 2.0, 1.7, COL.tee, 0.5);        // sleeves
    ell(ctx, 4.4, -14.6, 2.0, 1.7, COL.tee, -0.5);
    rrect(ctx, -1.0, -16.9, 2.0, 1.6, 0.5, COL.skinShade);   // neck
  }

  function herArms(ctx, a) {
    const sw = Math.sin(a.phase + Math.PI) * 1.0 * a.speed;
    const d = a.dangle, p = a.peace;
    // outer arm (away from her partner): bag strap, swinging, or a peace sign for the selfie
    let hand = [lerp(-6.5, -8.0, p) + sw * (1 - p), lerp(-8.8, -18.0, p)];
    let ctl = [lerp(-6.9, -9.2, p) + sw * 0.5, lerp(-12.4, -14.0, p)];
    hand = [lerp(hand[0], -7.6, d), lerp(hand[1], -21.5, d)];
    ctl = [lerp(ctl[0], -8.4, d), lerp(ctl[1], -17.0, d)];
    limb(ctx, [-4.7, -14.0], ctl, hand, 1.5, COL.skin);
    ell(ctx, hand[0], hand[1], 0.95, 0.95, COL.skin);
    if (p > 0.4 && d < 0.5) {
      ctx.globalAlpha = clamp((p - 0.4) / 0.4, 0, 1);
      limb(ctx, [hand[0] - 0.2, hand[1] - 0.4], [hand[0] - 0.8, hand[1] - 1.4], [hand[0] - 1.1, hand[1] - 2.5], 0.6, COL.skin);
      limb(ctx, [hand[0] + 0.2, hand[1] - 0.4], [hand[0] + 0.8, hand[1] - 1.4], [hand[0] + 1.1, hand[1] - 2.5], 0.6, COL.skin);
      ctx.globalAlpha = 1;
    }
    // inner arm (towards her partner): hangs and swings, or reaches round for the hug
    const r = a.reach;
    let h2 = [lerp(6.5, a.reachX, r) - sw * (1 - r), lerp(-8.8, -10.8, r)];
    let c2 = [lerp(6.9, a.reachX * 0.55, r), lerp(-12.4, -13.6, r)];
    h2 = [lerp(h2[0], 7.6, d), lerp(h2[1], -21.5, d)];
    c2 = [lerp(c2[0], 8.4, d), lerp(c2[1], -17.0, d)];
    limb(ctx, [4.7, -14.0], c2, h2, 1.5, COL.skin);
    ell(ctx, h2[0], h2[1], 0.95, 0.95, COL.skin);
  }

  function herHead(ctx, a) {
    const hy = -4.5;
    ell(ctx, 0, hy - 0.4, 5.9, 5.5, COL.herHair);                  // hair behind the face
    ell(ctx, -4.9, hy - 5.2, 2.5, 2.4, COL.herBun);                // the bun, on the side away from him
    ell(ctx, -5.3, hy - 5.7, 1.0, 0.8, COL.herHairLight, 0, false);
    rrect(ctx, -6.1, hy, 1.3, 4.2, 0.6, COL.herHair);
    ell(ctx, 0, hy, 5.4, 5.0, COL.skin);                           // face and ears
    ell(ctx, -5.3, hy + 0.7, 1.0, 1.2, COL.skinShade, 0, false);
    ell(ctx, 5.3, hy + 0.7, 1.0, 1.2, COL.skinShade, 0, false);
    ctx.fillStyle = COL.herHair;                                   // fringe
    ctx.beginPath();
    ctx.moveTo(-5.7, hy - 0.6);
    ctx.quadraticCurveTo(-6.2, hy - 5.8, 0, hy - 5.9);
    ctx.quadraticCurveTo(6.2, hy - 5.8, 5.7, hy - 0.6);
    ctx.quadraticCurveTo(3.4, hy - 3.4, 0, hy - 2.4);
    ctx.quadraticCurveTo(-3.4, hy - 3.4, -5.7, hy - 0.6);
    ctx.fill();
    eyes(ctx, a, hy, 'her');
    blush(ctx, a, hy + 2.5);
    mouth(ctx, a, hy + 3.1);
  }

  // ---------- Him (drawn as if his partner stands on his left; mirrored when not) ----------
  function hisBody(ctx, a) {
    for (const side of [-1, 1]) {                                  // baggy pants and bright shoes
      legGroup(ctx, a, side * 2.2, side, () => {
        if (side < 0) poly(ctx, [[-4.1, -9.8], [-0.2, -9.8], [-0.3, -1.4], [-4.4, -1.4]], COL.hisPants);
        else poly(ctx, [[0.2, -9.8], [4.1, -9.8], [4.4, -1.4], [0.3, -1.4]], COL.hisPants);
        ell(ctx, side * 2.3, -0.95, 2.6, 1.2, COL.hisShoe);
        ell(ctx, side * 2.3, -0.3, 2.6, 0.38, COL.hisSole, 0, false);
      });
    }
    ctx.fillStyle = COL.hisTee;                                    // oversized tee
    ctx.beginPath();
    ctx.moveTo(-4.6, -15.7); ctx.quadraticCurveTo(0, -16.8, 4.6, -15.7);
    ctx.lineTo(5.3, -8.7); ctx.quadraticCurveTo(0, -8.0, -5.3, -8.7); ctx.closePath(); ctx.fill(); outline(ctx);
    ell(ctx, -5.1, -14.4, 2.3, 2.0, COL.hisTee, 0.5);
    ell(ctx, 5.1, -14.4, 2.3, 2.0, COL.hisTee, -0.5);
    rrect(ctx, -1.1, -17.0, 2.2, 1.7, 0.5, COL.skinShade);
  }

  function hisArms(ctx, a) {
    const sw = Math.sin(a.phase) * 1.0 * a.speed, d = a.dangle, l = a.lift, r = a.reach;
    // outer arm (away from his partner): hangs and swings
    let h1 = [6.3 + sw, -9.7], c1 = [7.2 + sw * 0.5, -12.0];
    h1 = [lerp(h1[0], 7.6, d), lerp(h1[1], -21.5, d)]; c1 = [lerp(c1[0], 8.4, d), lerp(c1[1], -17.0, d)];
    limb(ctx, [5.3, -14.0], c1, h1, 1.7, COL.skin);
    ell(ctx, h1[0], h1[1], 1.0, 1.0, COL.skin);
    // inner arm (towards his partner): hangs, reaches round for the hug, or holds up the phone
    const reach = a.reachX / 1.1;                                  // his drawing is scaled by 1.1
    const phoneX = -(a.gapU * 0.5) / 1.1;
    let h2 = [-6.3 - sw, -9.7], c2 = [-7.2 - sw * 0.5, -12.0];
    h2 = [lerp(h2[0], -reach, r), lerp(h2[1], -10.6, r)]; c2 = [lerp(c2[0], -reach * 0.5, r), lerp(c2[1], -13.2, r)];
    h2 = [lerp(h2[0], phoneX, l), lerp(h2[1], -16.8, l)]; c2 = [lerp(c2[0], phoneX - 3.5, l), lerp(c2[1], -12.8, l)];
    h2 = [lerp(h2[0], -7.6, d), lerp(h2[1], -21.5, d)]; c2 = [lerp(c2[0], -8.4, d), lerp(c2[1], -17.0, d)];
    limb(ctx, [-5.3, -14.0], c2, h2, 1.7, COL.skin);
    if (l > 0.05) {                                                // the phone
      ctx.globalAlpha = clamp((l - 0.05) / 0.3, 0, 1);
      ctx.save();
      ctx.translate(h2[0] - 0.2, h2[1] - 1.4); ctx.rotate(-0.12 - 0.08 * l);
      rrect(ctx, -1.3, -2.4, 2.6, 4.8, 0.55, COL.phone);
      rrect(ctx, -1.0, -2.1, 2.0, 4.2, 0.4, COL.phoneDark, false);
      ell(ctx, -0.5, -1.6, 0.38, 0.38, COL.phoneLens, 0, false);
      ell(ctx, 0.35, -1.6, 0.38, 0.38, COL.phoneLens, 0, false);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ell(ctx, h2[0] + (l > 0.05 ? 0.3 : 0), h2[1] + (l > 0.05 ? 0.1 : 0), 1.05, 1.0, COL.skin);
    if (a.flashAge < 0.35) {                                       // the camera flash
      const k = a.flashAge / 0.35, al = 1 - k, fx = h2[0] - 0.2, fy = h2[1] - 4.0;
      ctx.globalAlpha = al;
      ell(ctx, fx, fy, 1.2 + 4.5 * k, 1.2 + 4.5 * k, COL.white, 0, false);
      ctx.strokeStyle = COL.white; ctx.lineWidth = 0.6; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.3, r0 = 3 + 4 * k, r1 = r0 + 3 * al;
        ctx.beginPath(); ctx.moveTo(fx + Math.cos(ang) * r0, fy + Math.sin(ang) * r0);
        ctx.lineTo(fx + Math.cos(ang) * r1, fy + Math.sin(ang) * r1); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  function hisHead(ctx, a) {
    const hy = -4.6;
    ell(ctx, 0, hy - 0.3, 5.9, 5.4, COL.hisHair);
    const spikes = [[-4.8, -3.2, -6.0, -9.8], [-3.0, -4.6, -3.6, -10.8], [-1.0, -5.4, -0.6, -11.6],
      [1.2, -5.4, 2.2, -11.2], [3.2, -4.6, 4.6, -10.2], [4.8, -3.2, 6.4, -8.4]];
    for (const s of spikes) poly(ctx, [[s[0] - 1.1, hy + s[1] + 1.2], [s[0] + s[2] * 0.05 + s[0] * 0.05, hy + s[3] * 0.62], [s[0] + 1.3, hy + s[1] + 1.2]], COL.hisHair);
    ell(ctx, -2, hy - 5.2, 1.1, 0.7, COL.hisHairLight, -0.4, false);
    ell(ctx, 0, hy, 5.4, 5.0, COL.skin);
    ell(ctx, -5.3, hy + 0.9, 1.0, 1.2, COL.skinShade, 0, false);
    ell(ctx, 5.3, hy + 0.9, 1.0, 1.2, COL.skinShade, 0, false);
    poly(ctx, [[-5.9, hy - 0.8], [-5.6, hy - 5.3], [0, hy - 6.3], [5.6, hy - 5.3], [5.9, hy - 0.8],
      [4.9, hy + 0.8], [3.8, hy - 0.5], [2.6, hy + 1.0], [1.4, hy - 0.4], [0, hy + 0.9],
      [-1.4, hy - 0.4], [-2.6, hy + 0.9], [-3.8, hy - 0.5], [-4.9, hy + 0.8]], COL.hisHair, false);   // long fringe
    if (a.hug > 0.45) {                                            // happy closed eyes
      for (const sx of [-1.9, 1.9]) {
        ctx.beginPath(); ctx.moveTo(sx - 1.1, hy + 2.2); ctx.quadraticCurveTo(sx, hy + 0.7, sx + 1.1, hy + 2.2); stroke(ctx, 0.7);
      }
    } else if (a.dangle > 0.5) {                                   // surprised
      ell(ctx, -1.9, hy + 1.8, 0.9, 1.1, COL.eye, 0, false); ell(ctx, 1.9, hy + 1.8, 0.9, 1.1, COL.eye, 0, false);
    } else {                                                       // slit eyes peeking out under the fringe
      const squint = a.blinkT > 0 ? 0 : 0.6 + 0.4 * (1 - a.smile);
      for (const sx of [-1.9, 1.9]) {
        ctx.beginPath(); ctx.moveTo(sx - 1.2, hy + 1.8); ctx.lineTo(sx + 1.2, hy + 1.8 - 0.3 * squint); stroke(ctx, 1.0);
      }
    }
    blush(ctx, a, hy + 2.9);
    mouth(ctx, a, hy + 3.6);
  }

  // ---------- Rendering: curves -> tiny canvas -> pixels with an outline ----------
  function renderSprite(a) {
    const c = a.cx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, SW, SH);
    c.save();
    c.translate(SW / 2, SH - 3);
    c.scale(2 * a.mirror, 2);                                      // 1 unit = 2 pixels; mirrored to face the partner
    const bob = Math.abs(Math.sin(a.phase)) * 0.55 * Math.min(1, a.speed);
    const hugBounce = a.hug > 0.5 ? Math.abs(Math.sin(clockNow * 4)) * 0.25 : 0;
    c.rotate((Math.sin(a.phase) * 0.025 * a.speed + a.dirSm * 0.03) * a.mirror + a.swing);
    c.scale(1 + a.squash, 1 - a.squash);
    c.translate(0, -bob - hugBounce);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const him_ = a.kind === 'him';
    if (him_) c.scale(1.1, 1.1);                                   // he is a little taller
    // head tilts towards the partner, more so when leaning in
    const tilt = (him_ ? -1 : 1) * (0.04 + 0.16 * a.lean);
    (him_ ? hisBody : herBody)(c, a);
    (him_ ? hisArms : herArms)(c, a);
    c.save();
    c.translate((him_ ? -1 : 1) * a.lean * 0.9, him_ ? -16.7 : -16.4);
    c.rotate(tilt);
    c.scale(1.12, 1.12);                                           // a bigger head is cuter
    (him_ ? hisHead : herHead)(c, a);
    c.restore();
    c.restore();

    // pixel pass: hard edges, then a one-pixel dark outline around everything
    const img = c.getImageData(0, 0, SW, SH), d = img.data, m = new Uint8Array(SW * SH);
    for (let i = 0; i < SW * SH; i++) {
      if (d[i * 4 + 3] >= 120) { m[i] = 1; d[i * 4 + 3] = 255; } else d[i * 4 + 3] = 0;
    }
    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const i = y * SW + x;
        if (m[i]) continue;
        if ((x > 0 && m[i - 1]) || (x < SW - 1 && m[i + 1]) || (y > 0 && m[i - SW]) || (y < SH - 1 && m[i + SW])) {
          d[i * 4] = LINE_RGB[0]; d[i * 4 + 1] = LINE_RGB[1]; d[i * 4 + 2] = LINE_RGB[2]; d[i * 4 + 3] = 255;
        }
      }
    }
    c.putImageData(img, 0, 0);
  }

  function drawActor(a, ctx) {
    if (!world) return;
    renderSprite(a);
    const px = unit / 2;                                           // world pixels per sprite pixel
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(a.cv, a.x - (SW / 2) * px, a.footY - (SH - 3) * px, SW * px, SH * px);
    ctx.restore();
  }

  function drawReflection(a, ctx, clock) {
    if (!world) return;
    const air = Math.max(0, a.ground - a.footY);
    const strength = clamp(1 - (air - 3 * unit) / (25 * unit), 0, 1);
    if (strength <= 0) return;
    const { waterTop, worldH, cellH } = world, depth = worldH - waterTop;
    ctx.lineCap = 'round'; ctx.lineWidth = cellH * 0.45;
    ctx.strokeStyle = a.kind === 'her' ? COL.reflHer : COL.reflHim;
    for (let y = waterTop + cellH * 0.8; y < worldH; y += cellH) {
      const dd = (y - waterTop) / depth;
      const half = unit * 3.4 * (1 - dd * 0.5);
      const wob = Math.sin(y * 0.3 + clock * 2 + a.x * 0.01) * U * 1.2;
      ctx.globalAlpha = 0.3 * strength * (1 - dd * 0.7);
      ctx.beginPath(); ctx.moveTo(a.x - half + wob, y); ctx.lineTo(a.x + half + wob, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Hit tests, hover, grabbing ----------
  function hitActor(a, x, y) {
    if (!world) return false;
    const pad = world.cellH * 0.5;
    return x > a.x - 6 * unit - pad && x < a.x + 6 * unit + pad && y > a.footY - 31 * unit - pad && y < a.footY + pad;
  }
  function pick(x, y) {                                            // the one in front wins
    for (const a of [him, her]) if (hitActor(a, x, y)) return a;
    return null;
  }
  function hoverAt(x, y) {
    const a = pick(x, y);
    for (const b of actors) b.hover = b === a && !(grabbed && grabbed.held);
    return !!a || !!(grabbed && grabbed.held);
  }

  function grab(x, y) {
    const a = pick(x, y);
    if (!a) return false;
    wakeAudio();
    grabbed = { a, sx: x, sy: y, held: false, ox: 0, oy: 0, px: x, py: y, lastT: 0 };
    a.tagTimer = Math.max(a.tagTimer, 2.5);
    return true;
  }

  function drag(x, y, t) {
    if (!grabbed) return;
    const g = grabbed, a = g.a;
    if (!g.held) {
      if (Math.hypot(x - g.sx, y - g.sy) < 1.8 * unit) return;
      g.held = true;                                               // it's a drag, not a tap: pick them up
      g.ox = a.x - x; g.oy = a.footY - y - 1.5 * unit;
      a.state = 'held'; a.mode = 'idle'; a.speed = 0;
      pickUpSound(a);
      if (pair.mode !== 'roam' || pair.pendingHug) endPair();
    }
    if (g.lastT && t > g.lastT) {
      const dt = Math.max(0.008, (t - g.lastT) / 1000);
      a.pvx = lerp(a.pvx, (x - g.px) / dt, 0.4);
    }
    g.lastT = t; g.px = x; g.py = y;
  }

  function release() {
    if (!grabbed) return;
    const g = grabbed, a = g.a, b = partnerOf(a);
    grabbed = null;
    if (!g.held) {                                                 // a tap: selfie time
      if (pair.mode === 'roam' && a.state === 'ground' && b.state === 'ground') startGather('selfie', a);
      return;
    }
    letGoSound(a);
    a.state = 'fall'; a.vy = 0; a.vx = clamp(a.pvx * 0.35, -30 * U, 30 * U); a.pvx = 0;
    if (Math.abs(a.x - b.x) < 15 * unit && b.state !== 'held') { pair.pendingHug = a; pair.pendingT = 0; }
  }

  // ---------- Pair behaviour: roam, gather, selfie, hug ----------
  function endPair() {
    pair.mode = 'roam'; pair.kind = null; pair.t = 0; pair.pendingHug = null;
    for (const a of actors) { a.mode = 'idle'; a.modeT = rnd(0.6, 2); }
  }

  function startGather(kind, anchor, msg) {
    const other = partnerOf(anchor), half = 9 * unit, W = world.worldW;
    const gap = (kind === 'hug' ? 8 : 10.5) * unit;
    let side = other.x >= anchor.x ? 1 : -1;
    anchor.target = clamp(anchor.x, half + gap * (side < 0 ? 1 : 0), W - half - gap * (side > 0 ? 1 : 0));
    if (anchor.target + side * gap > W - half || anchor.target + side * gap < half) side = -side;
    other.target = anchor.target + side * gap;
    for (const a of actors) a.mode = 'goto';
    pair.mode = 'gather'; pair.kind = kind; pair.t = 0; pair.shot = false; pair.counted = false;
    pair.msg = msg || '';
  }

  function hugMessage() {
    const list = CONFIG.hugMessages;
    return list[Math.floor(Math.random() * list.length)];
  }

  function bumpHugs() {
    let n = 0;
    try { n = parseInt(localStorage.getItem(HUG_KEY), 10) || 0; } catch (e) { /* ignore */ }
    n++;
    try { localStorage.setItem(HUG_KEY, String(n)); } catch (e) { /* storage blocked */ }
    if (window.BouquetGifts && window.BouquetGifts.refresh) window.BouquetGifts.refresh();
  }

  // ---------- Step ----------
  function step(dt, clock, w) {
    world = w; U = w.U; S = CONFIG.scale; unit = S * U; clockNow = clock;
    const half = 9 * unit, W = w.worldW;

    // pair state machine
    if (pair.mode === 'roam') {
      pair.cool -= dt;
      const free = actors.every(a => a.state === 'ground');
      if (pair.pendingHug) {                                       // a dropped one hugs once it has landed
        pair.pendingT += dt;
        const a = pair.pendingHug, b = partnerOf(a);
        if (pair.pendingT > 8 || b.state === 'held') pair.pendingHug = null;
        else if (free) { pair.pendingHug = null; startGather('hug', a, hugMessage()); }
      } else if (!pair.greeted && clock > 4 && free && window.BouquetGifts && window.BouquetGifts.isMonthsary && window.BouquetGifts.isMonthsary()) {
        pair.greeted = true;                                       // on your monthsary they greet you with a hug
        startGather('hug', Math.random() < 0.5 ? her : him, CONFIG.monthsaryMessage);
      } else if (pair.cool <= 0 && free) {
        pair.cool = rnd(...CONFIG.selfieEvery);
        startGather('selfie', Math.random() < 0.5 ? her : him);
      }
    } else if (pair.mode === 'gather') {
      const arrived = a => a.state === 'ground' && Math.abs(a.x - a.target) < 1.6 * U && a.speed < 0.2;
      if (arrived(her) && arrived(him)) { pair.mode = pair.kind; pair.t = 0; pair.shot = false; }
    }

    // poses that the selfie / hug call for
    const tgt = { lift: 0, peace: 0, lean: 0, smile: 0, hug: 0, reach: 0 };
    const herT = Object.assign({}, tgt), himT = Object.assign({}, tgt);
    const gapU = Math.abs(her.x - him.x) / unit;
    her.gapU = him.gapU = gapU;
    if (pair.mode === 'selfie') {
      pair.t += dt;
      const T = pair.t;
      const l = T < 0.55 ? ease(T / 0.55) : T < 2.3 ? 1 : 1 - ease((T - 2.3) / 0.7);
      const sm = T > 0.5 && T < 2.8 ? 1 : 0;
      Object.assign(himT, { lift: l, lean: l, smile: sm });
      Object.assign(herT, { peace: T > 0.3 && T < 2.6 ? 1 : 0, lean: l, smile: sm, reach: l });
      her.reachX = gapU + 1.5;
      if (T >= 1.55 && !pair.shot) { pair.shot = true; him.flashAge = 0; flash(); }
      if (T > 3.1) endPair();
    } else if (pair.mode === 'hug') {
      pair.t += dt;
      const T = pair.t, dur = CONFIG.hugSeconds;
      const h = T < 0.6 ? ease(T / 0.6) : T < dur - 0.6 ? 1 : 1 - ease((T - (dur - 0.6)) / 0.6);
      Object.assign(herT, { hug: h, lean: h, reach: h });
      Object.assign(himT, { hug: h, lean: h, reach: h });
      her.reachX = gapU + 6.6; him.reachX = gapU + 2.8;
      if (T >= 0.7 && !pair.counted) { pair.counted = true; bumpHugs(); chime(); pair.msg = pair.msg || hugMessage(); }
      if (T > 0.8 && T < dur - 0.4 && Math.floor(T * 2.2) !== Math.floor((T - dt) * 2.2)) spawnHearts(2, 'mid');
      if (T > dur) endPair();
    }
    if (grabbed && grabbed.held) {                                 // cue: let go here to hug
      const a = grabbed.a, b = partnerOf(a);
      if (Math.abs(a.x - b.x) < 15 * unit && Math.floor(clock * 2.5) !== Math.floor((clock - dt) * 2.5)) spawnHearts(1, 'mid');
    }

    for (const a of actors) stepActor(a, a === her ? herT : himT, dt, w, half, W);

    // facing: each turns to face the other (with a little hysteresis so they don't flicker)
    if (Math.abs(her.x - him.x) > 3 * unit || pair.mode !== 'roam') {
      her.mirror = him.x >= her.x ? 1 : -1;
      him.mirror = her.x <= him.x ? 1 : -1;
    }

    stepSplash(dt);
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.age += dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vx *= Math.exp(-0.8 * dt);
      if (h.age > h.life) hearts.splice(i, 1);
    }
  }

  function stepActor(a, T, dt, w, half, W) {
    const b = partnerOf(a), k = 1 - Math.exp(-7 * dt);
    if (a.state !== 'held') a.x = a.fx * W;                        // follows window resizes
    a.ground = w.surfaceY(a.x) + 0.45 * unit;

    if (a.state === 'ground') {
      let want = 0;                                                // 0..1.3 walking speed
      if (pair.mode === 'roam') {
        if (a.mode === 'idle') {
          if ((a.modeT -= dt) <= 0) {
            let t, n = 0;
            do { t = rnd(0.1, 0.94) * W; } while (Math.abs(t - a.x) < 0.15 * W && ++n < 20);
            a.target = clamp(t, half, W - half); a.mode = 'walk';
          }
        } else if (a.mode === 'walk') {
          want = 1;
          if (Math.abs(a.target - a.x) < 1.5 * U) { a.mode = 'idle'; a.modeT = rnd(1.5, 5); }
        }
      } else if (pair.mode === 'gather') {
        want = Math.abs(a.target - a.x) < 1.6 * U ? 0 : 1.3;
      }
      if (want > 0) a.dir = Math.sign(a.target - a.x) || 1;
      a.speed += (want - a.speed) * (1 - Math.exp(-3 * dt));
      a.x = clamp(a.x + a.dir * a.speed * CONFIG.walkSpeed * U * dt, half, W - half);
      a.phase += dt * 5.2 * a.speed * (CONFIG.walkSpeed / 5);
      a.footY = a.ground;
      a.dangle += (0 - a.dangle) * (1 - Math.exp(-8 * dt));
    } else if (a.state === 'held') {
      a.x = clamp(grabbed.px + grabbed.ox, half, W - half);
      a.footY = grabbed.py + grabbed.oy;
      a.speed *= Math.exp(-6 * dt);
      a.dangle += (1 - a.dangle) * (1 - Math.exp(-10 * dt));
      a.phase += dt * 7;
    } else {                                                       // falling after being let go
      a.vy += 120 * U * dt;
      a.footY += a.vy * dt;
      a.x = clamp(a.x + a.vx * dt, half, W - half);
      a.vx *= Math.exp(-2.5 * dt);
      a.dangle += (0.6 - a.dangle) * (1 - Math.exp(-8 * dt));
      a.phase += dt * 7;
      if (a.footY >= a.ground) {                                   // landed: a little squash
        { const hard = clamp(a.vy / (260 * U), 0, 1); makeSplash(a.x, clamp(0.2 + 0.8 * hard, 0.2, 1)); landSound(a, hard); }
        a.footY = a.ground; a.squash = clamp(a.vy / (260 * U), 0.05, 0.22); a.vy = 0; a.state = 'ground';
        a.speed = 0; a.mode = 'idle'; a.modeT = rnd(0.8, 2);
      }
    }
    a.fx = a.x / W;

    // swinging while held, squash recovery
    const swingT = a.state === 'held' ? clamp(-a.pvx / (90 * U), -0.45, 0.45) : 0;
    a.swingV += (-26 * (a.swing - swingT) - 5 * a.swingV) * dt;
    a.swing += a.swingV * dt;
    a.pvx *= Math.exp(-3 * dt);
    a.squash *= Math.exp(-9 * dt);

    // eased pose parameters
    a.lift += (T.lift - a.lift) * k;   a.peace += (T.peace - a.peace) * k;
    a.lean += ((T.lean + (a.hover ? 0.15 : 0)) - a.lean) * k;
    a.smile += (T.smile - a.smile) * k; a.hug += (T.hug - a.hug) * k; a.reach += (T.reach - a.reach) * k;
    a.flashAge += dt;
    a.dirSm += ((a.state === 'ground' && a.speed > 0.2 ? a.dir * Math.min(1, a.speed) : 0) - a.dirSm) * (1 - Math.exp(-6 * dt));

    // blinking, and now and then a glance at the other (and a blush)
    if (a.blinkT > 0) a.blinkT -= dt;
    else if ((a.blinkIn -= dt) <= 0) { a.blinkT = 0.14; a.blinkIn = rnd(2.2, 5); }
    if (a.glanceT > 0) a.glanceT -= dt;
    else if ((a.glanceIn -= dt) <= 0) { a.glanceT = 1.5; a.glanceIn = rnd(6, 12); }
    a.glance += ((a.glanceT > 0 ? 1 : 0) - a.glance) * (1 - Math.exp(-9 * dt));
    const blushT = 0.5 + 0.2 * (a.hover ? 1 : 0) + 0.3 * Math.max(a.glance, a.smile, a.hug);
    a.blush += (blushT - a.blush) * (1 - Math.exp(-4 * dt));

    // glow + tag, like the cat
    a.tagTimer = Math.max(0, a.tagTimer - dt);
    const lit = a.hover || a.state === 'held' || a.tagTimer > 0 || a.flashAge < 0.6 ? 1 : 0;
    a.glow += (lit - a.glow) * (1 - Math.exp(-7 * dt));
  }

  function tagOf(a) {
    if (!world) return null;
    const name = a === her ? CONFIG.her : CONFIG.him;
    let mood = 'chilling';
    if (a.state !== 'ground') mood = 'wheee!';
    else if (pair.mode === 'hug') mood = 'hugging (^-^)<3';
    else if (pair.mode === 'selfie') mood = 'say cheese!';
    else if (pair.mode === 'gather') mood = 'on my way!';
    else if (a.glance > 0.5) mood = 'blushing';
    else if (a.speed > 0.3) mood = 'strolling';
    return { text: `${name} · ${mood}`, x: a.x, y: a.footY - 32 * unit, alpha: a.glow };
  }

  // ---------- Water splash (same look as the cat's) ----------
  function makeSplash(x, size) {
    const sy = world.surfaceY(x);
    const n = Math.round(10 + size * 30);
    for (let i = 0; i < n && drops.length < 150; i++) {
      drops.push({
        x: x + rnd(-6, 6) * U, y: sy - U * 0.5,
        vx: rnd(-1, 1) * (10 + 22 * size) * U, vy: -rnd(16, 30 + 30 * size) * U,
        r: rnd(0.5, 0.95) * U
      });
    }
    rings.push({ x, age: 0, life: 1.3, size: 7 + 10 * size }, { x, age: -0.2, life: 1.5, size: 4 + 7 * size });
  }
  function stepSplash(dt) {
    if (!world) return;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy += 140 * U * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      const fellIn = d.vy > 0 && d.y > world.surfaceY(d.x);
      if (fellIn || d.x < -10 * U || d.x > world.worldW + 10 * U) {
        drops.splice(i, 1);
        if (fellIn && Math.random() < 0.35) rings.push({ x: d.x, age: 0, life: 0.8, size: 2.5 });
      }
    }
    for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].age += dt) > rings[i].life) rings.splice(i, 1);
  }
  function drawSplash(ctx) {                                       // painted after the water, like the cat's
    if (!world || (!drops.length && !rings.length)) return;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = 'rgb(190, 225, 250)';
    ctx.lineWidth = U * 0.55;
    for (const ring of rings) {
      if (ring.age < 0) continue;
      const k = ring.age / ring.life, e = 1 - Math.pow(1 - k, 3), rx = U * (1.5 + ring.size * e);
      ctx.globalAlpha = 0.75 * (1 - k);
      ctx.beginPath(); ctx.ellipse(ring.x, world.surfaceY(ring.x), rx, rx * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const d of drops) { ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  // ---------- Sounds, hearts, flash, speech bubble ----------
  let actx = null;
  function wakeAudio() {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); } catch (e) { actx = null; }
  }
  ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, wakeAudio, { passive: true }));
  const soundOn = () => actx && actx.state === 'running' &&
    !(window.BouquetAudio && window.BouquetAudio.isMuted && window.BouquetAudio.isMuted());

  function shutter() {
    if (!soundOn()) return;
    try {
      const t = actx.currentTime, len = Math.floor(actx.sampleRate * 0.08);
      const buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const click = (when, type, freq, vol, dur) => {
        const src = actx.createBufferSource(); src.buffer = buf;
        const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.9;
        const g = actx.createGain();
        g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        src.connect(f); f.connect(g); g.connect(actx.destination); src.start(when); src.stop(when + dur + 0.02);
      };
      click(t, 'highpass', 2800, 0.16, 0.022);
      click(t + 0.075, 'bandpass', 1400, 0.12, 0.05);
    } catch (e) { /* no sound is fine */ }
  }
  function chime() {                                                // two soft notes when a hug begins
    if (!soundOn()) return;
    try {
      const t = actx.currentTime;
      [[880, 0], [1174.7, 0.12]].forEach(([f, dt]) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + dt);
        g.gain.exponentialRampToValueAtTime(0.07, t + dt + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.5);
        o.connect(g); g.connect(actx.destination); o.start(t + dt); o.stop(t + dt + 0.55);
      });
    } catch (e) { /* ignore */ }
  }

  // Little voice sounds when one of them is picked up, let go, and lands.
  // Her voice is a bit higher than his.
  function voice(a, from, to, dur, vol, type) {
    if (!soundOn()) return;
    try {
      const t = actx.currentTime, k = a.kind === 'her' ? 1.25 : 0.85;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(from * k, t);
      o.frequency.exponentialRampToValueAtTime(to * k, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.03);
    } catch (e) { /* no sound is fine */ }
  }
  const synthPickUp = a => { voice(a, 420, 780, 0.16, 0.12); setTimeout(() => voice(a, 520, 900, 0.14, 0.09), 110); };   // "oh!"
  const synthLetGo = a => voice(a, 800, 380, 0.28, 0.1);                                                                  // "wheee" going down

  // Play the clip you set in CONFIG.sounds (a little different in pitch each time).
  // No file set, or the file can't be loaded: the synthesized sound plays instead.
  const clips = [];
  for (const who of ['her', 'him']) for (const k in CONFIG.sounds[who]) {
    const f = CONFIG.sounds[who][k]; if (f) clips.push(Object.assign(new Audio(f), { preload: 'auto' }));
  }
  function say(a, key, synth) {
    if (!soundOn()) return;
    const f = CONFIG.sounds[a.kind] && CONFIG.sounds[a.kind][key];
    if (!f) { synth(); return; }
    const clip = new Audio(f);
    clip.preservesPitch = clip.mozPreservesPitch = clip.webkitPreservesPitch = false;
    clip.playbackRate = rnd(0.95, 1.05);
    clip.volume = clamp(CONFIG.sounds.volume, 0, 1);
    clip.play().catch(synth);
  }
  const pickUpSound = a => say(a, 'pickUp', () => synthPickUp(a));
  const letGoSound = a => say(a, 'letGo', () => synthLetGo(a));
  const landSound = (a, hard) => say(a, 'land', () => synthLand(a, hard));
  function synthLand(a, hard) {
    if (!soundOn()) return;
    // The same water splash the cat makes when it lands (from audio.js): bigger for a longer drop.
    if (window.BouquetAudio && window.BouquetAudio.splash) {
      const pan = world ? clamp((a.x / world.worldW) * 2 - 1, -1, 1) * 0.6 : 0;
      window.BouquetAudio.splash(clamp(0.2 + 0.8 * hard, 0.2, 1), pan);
      return;
    }
    // (no audio.js: a soft thump instead)
    try {
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.14);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.1 + 0.15 * hard, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.2);
    } catch (e) { /* ignore */ }
    voice(a, 600, 420, 0.1, 0.06);                                                                                      // tiny "oof"
  }

  let flashAt = 99;
  function flash() { flashAt = 0; shutter(); spawnHearts(7, 'mid'); }
  function spawnHearts(n, where) {
    const cx = where === 'mid' ? (her.x + him.x) / 2 : her.x;
    const top = Math.min(her.footY, him.footY) - 28 * unit;
    for (let i = 0; i < n; i++) {
      hearts.push({
        x: cx + rnd(-7, 7) * unit, y: top + rnd(-2, 3) * unit, vx: rnd(-6, 6) * U, vy: -rnd(8, 15) * U,
        age: -i * 0.07, life: rnd(1.6, 2.4), g: Math.random() < 0.75 ? '♥' : '✦'
      });
    }
  }

  function wrap(text, width) {
    const words = text.split(/\s+/), lines = [];
    let line = '';
    for (const w of words) {
      if (line && (line + ' ' + w).length > width) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w;
    }
    if (line) lines.push(line);
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // Camera flash, floating hearts and the hug message, drawn after the ASCII pass.
  function overlay(ctx, m) {
    flashAt += 1 / 60;
    if (flashAt < 0.4) {
      ctx.save();
      ctx.globalAlpha = 0.28 * Math.pow(1 - flashAt / 0.4, 2);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, m.viewW, m.viewH);
      ctx.restore();
    }
    const FF = 'ui-monospace, Menlo, Consolas, monospace';
    if (hearts.length) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = Math.round(m.cellH * 1.5) + 'px ' + FF;
      for (const h of hearts) {
        if (h.age < 0) continue;
        const k = h.age / h.life;
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
        ctx.fillStyle = h.g === '♥' ? '#ff9db8' : '#fff1b8';
        ctx.fillText(h.g, m.gridX + h.x + Math.sin(h.age * 4 + h.x) * 3, m.gridY + h.y);
      }
      ctx.restore();
    }
    if (pair.mode === 'hug' && pair.msg && pair.t > 0.8 && pair.t < CONFIG.hugSeconds - 0.2) {
      const a = Math.min(1, (pair.t - 0.8) / 0.4) * Math.min(1, (CONFIG.hugSeconds - 0.2 - pair.t) / 0.4);
      const text = pair.msg.replace(/\{her\}/g, CONFIG.her).replace(/\{him\}/g, CONFIG.him);
      const lines = wrap(text, 28), fs = Math.max(11, Math.round(m.cellH * 1.05));
      ctx.save();
      ctx.font = fs + 'px ' + FF;
      const lh = fs * 1.4, padX = 10, padY = 7;
      const w = Math.max.apply(null, lines.map(l => ctx.measureText(l).width)) + padX * 2;
      const h = lines.length * lh + padY * 2 - (lh - fs);
      const cx = m.gridX + (her.x + him.x) / 2, top = m.gridY + Math.min(her.footY, him.footY) - 34 * unit;
      const bx = clamp(cx - w / 2, 6, m.viewW - w - 6), by = Math.max(6, top - h - 8);
      ctx.globalAlpha = a * 0.95; ctx.fillStyle = '#0d0b12'; ctx.strokeStyle = '#fff1b8'; ctx.lineWidth = 1;
      roundRect(ctx, bx, by, w, h, 6); ctx.fill(); ctx.stroke();
      const tx = clamp(cx, bx + 12, bx + w - 12);
      ctx.beginPath(); ctx.moveTo(tx - 5, by + h); ctx.lineTo(tx + 5, by + h); ctx.lineTo(tx, by + h + 7); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0d0b12'; ctx.fillRect(tx - 4, by + h - 1, 8, 2);
      ctx.globalAlpha = a; ctx.fillStyle = '#ffe9c7'; ctx.textAlign = 'left';
      lines.forEach((l, i) => ctx.fillText(l, bx + padX, by + padY + fs * 0.85 + i * lh));
      ctx.restore();
    }
  }

  // ---------- Exports ----------
  const asActor = a => ({
    draw: ctx => drawActor(a, ctx),
    drawReflection: (ctx, clock) => drawReflection(a, ctx, clock),
    glow: () => a.glow,
    tag: () => tagOf(a)
  });
  window.BouquetHer = asActor(her);
  window.BouquetHim = asActor(him);
  window.BouquetCouple = {
    step, overlay, drawSplash, hoverAt, grab, drag, release,
    isHeld: () => !!(grabbed && grabbed.held),
    hug: () => { if (world && pair.mode === 'roam') startGather('hug', her, hugMessage()); },     // try it in the console
    selfie: () => { if (world && pair.mode === 'roam') startGather('selfie', him); },
    info: () => ({ mode: pair.mode, her: her.state + '/' + her.mode, him: him.state + '/' + him.mode })
  };
})();
