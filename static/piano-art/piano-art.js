'use strict';

/*
 * piano art: the whole page is a quiet instrument.
 *
 * One octave and a little more lies on the home row: a to l are the white
 * notes from C up to the D above the next C, and their sharps are on the row
 * above them (w e, t y u, o p), as a piano's black keys sit above the white.
 * The number keys 1 to 7 choose the octave; 4 puts middle C under a. The
 * keys can sound three ways: z makes them a piano, x a drum kit (beats), and
 * c an ocarina, whose notes sing for as long as a key is held. With the
 * ocarina the keyboard becomes an ocarina, lily pads float on the water,
 * and the notes are fairies and frogs that make for them. Holding shift
 * also turns them into the drum kit for as long as it is held, and caps lock
 * keeps it that way.
 * While the mouse is moving, typed notes land (and sound) where it is.
 * Each mark carries its note in pen (f5, c#4), and each note has its own
 * colour. Touch and mouse on the water play the white notes: left to right
 * going up, the top half an octave higher, and the mark lands under your
 * finger. A keyboard along the bottom shows all of this and can be played.
 *
 * The picture is the koi pond seen from above. A white key is an ivory koi
 * marked in the note's colour that darts off and swims away; a black key floats a lily pad,
 * now and then with a white lily on it; every note sends one ring of pen dots
 * across the water, and a beat is only its ring, with the drum's name.
 * The koi and lilies are painted the way js/pond.js paints them: flat washes
 * first, then pen work in characters. Everything fades, and the water goes
 * back to being empty.
 * Nothing is kept: one canvas is repainted each frame from the list of
 * living marks, and the loop stops when the list is empty.
 */
(function () {
  var doc = document, win = window;
  var canvas = doc.getElementById('paper');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  /* Two sheets. `canvas` is the water: what is in it or on its floor, with
     the moving light laid over it (`startWater`). `air` lies over that light
     and holds what floats on the water or flies above it: the ocarina's lily
     pads, its fairies and its frogs. The drawing below is done through
     `ctx`, which is pointed at one sheet or the other. */
  var water = ctx, air = doc.createElement('canvas'), sky = air.getContext('2d'), aired = false;
  air.className = 'paper-air';
  air.setAttribute('aria-hidden', 'true');
  var hint = doc.getElementById('hint');
  var grain = doc.querySelector('.grain');

  var FONT = "'DM Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
  var WATER = '#d6e5df';
  var INK = '60,58,57';
  var PALE = '244,241,234';
  var TAU = Math.PI * 2;

  /* one pigment per note name, the same in every octave. a sharp takes its
     note's colour, a little deeper */
  var NOTE_PIG = {
    c: [238, 196, 66],     // yellow
    d: [112, 170, 220],    // light blue
    e: [236, 142, 172],    // pink
    f: [216, 66, 58],      // red
    g: [92, 152, 90],      // green
    a: [140, 38, 50],      // dark red
    b: [38, 60, 124]       // dark blue
  };
  var NAMES = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
  var PIGMENTS = NAMES.map(function (n) {
    var c = NOTE_PIG[n.charAt(0)], k = n.length > 1 ? 0.8 : 1;
    return [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)];
  });
  /* dark washes get their note name in pale ink so it can still be read */
  var DARK = PIGMENTS.map(function (c) { return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] < 95; });

  /* The keys: nine white notes on the home row, the sharps on the row above
     each sitting after the white key it follows, and a drum for each when
     shift is held. */
  var WHITE_KEYS = 'asdfghjkl';                     // c d e f g a b c d
  var STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14];       // semitones above the octave's c
  var SHARP_KEYS = { w: 0, e: 1, t: 3, y: 4, u: 5, o: 7, p: 8 };   // letter -> the white key it follows
  var WHITE_KIT = ['kick', 'snare', 'hat', 'open', 'tomlow', 'tommid', 'tomhigh', 'clap', 'crash'];
  var SHARP_KIT = { w: 'rim', e: 'shaker', t: 'bell', y: 'wood', u: 'congalow', o: 'congahigh', p: 'tamb' };
  var OCT_MIN = 1, OCT_MAX = 7;
  var octave = 4;        // the octave the home row plays: 4 is middle C under a
  var onOctave = null;   // the keyboard on screen asks to be told when it changes

  /* what the keys sound: the piano, the drum kit, or an ocarina. z, x and c
     choose, and so do the three words above the keyboard */
  var MODES = [['piano', 'z'], ['beats', 'x'], ['ocarina', 'c']];
  var mode = 'piano';
  var onMode = null;     // the keyboard on screen asks to be told when it changes

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    if (onMode) onMode();
    kick();                // the ocarina's lily pads come and go
  }
  var MAX_MARKS = 70;

  var byCode = {};       // KeyboardEvent.code -> key
  var whiteKeys = [];    // the white keys, low to high, for pointing
  var allKeys = [];
  (function () {
    var i, ch, def;
    for (i = 0; i < WHITE_KEYS.length; i++) {
      ch = WHITE_KEYS.charAt(i);
      def = { ch: ch, white: true, col: i, semi: STEPS[i], drum: WHITE_KIT[i] };
      byCode['Key' + ch.toUpperCase()] = def;
      whiteKeys.push(def);
      allKeys.push(def);
    }
    for (ch in SHARP_KEYS) {
      if (!SHARP_KEYS.hasOwnProperty(ch)) continue;
      def = { ch: ch, white: false, col: SHARP_KEYS[ch] + 0.5, semi: STEPS[SHARP_KEYS[ch]] + 1, drum: SHARP_KIT[ch] };
      byCode['Key' + ch.toUpperCase()] = def;
      allKeys.push(def);
    }
  })();

  /* a key in an octave is a note: what it sounds, what is penned beside its
     mark, and what it looks like on the water */
  function noteOf(def, oct) {
    var midi = 12 * (oct + 1) + def.semi, o = Math.floor(midi / 12) - 1;
    return {
      def: def, ch: def.ch, col: def.col, midi: midi, oct: o,
      name: NAMES[midi % 12], label: NAMES[midi % 12] + o,
      pig: midi % 12,
      /* white keys are koi, black keys float pads; low notes are larger */
      kind: def.white ? 'koi' : 'pad',
      size: clamp(0.92 - 0.085 * (o - 2), 0.5, 0.92)
    };
  }

  function setOctave(n) {
    n = clamp(Math.round(n), OCT_MIN, OCT_MAX);
    if (n === octave) return;
    octave = n;
    if (onOctave) onOctave();
  }

  var DPR = 1, W = 0, H = 0, S = 1;
  var ground = null;     // the empty water, painted once per size
  var marks = [];
  var running = false;
  var played = false;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(u) { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function sq(v) { return v * v; }
  /* noise, for paint that does not lie evenly (the ocarina) */
  function hash(x, y) {
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) {
    var s = 0, a = 0.5, i;
    for (i = 0; i < 4; i++) { s += a * vnoise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; }
    return s / 0.9375;
  }

  /* in over `inT` seconds, hold, then out over the last `outFrac` of the life */
  function fade(t, life, inT, outFrac) {
    if (t <= 0 || t >= life) return 0;
    var a = smooth(t / inT);
    var o = life * (1 - outFrac);
    if (t > o) a *= 1 - smooth((t - o) / (life - o));
    return a;
  }

  /* ─── washes ───────────────────────────────────────────────────── */

  /* a wobbly closed shape: a circle pushed about by a few slow waves */
  function blobPath(g, x, y, r, p, jit) {
    var n = 26, pts = [], i, th, rr, a, b;
    for (i = 0; i < n; i++) {
      th = i / n * TAU;
      rr = r * (1 + 0.14 * Math.sin(th * 2 + p[0]) + 0.09 * Math.sin(th * 3 + p[1]) +
                0.05 * Math.sin(th * 5 + p[2]) + rnd(-jit, jit));
      pts.push([x + Math.cos(th) * rr, y + Math.sin(th) * rr]);
    }
    g.beginPath();
    a = pts[n - 1]; b = pts[0];
    g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    for (i = 0; i < n; i++) {
      a = pts[i]; b = pts[(i + 1) % n];
      g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    g.closePath();
  }

  /* one wash, painted once into its own small canvas: many thin layers of
     the same wobbly shape so the edge feathers, a few darker pools inside,
     and pigment gathered at the rim the way a wet edge dries */
  var BLOB_R = 110;
  var blobs = {};

  function makeBlob(col) {
    var half = BLOB_R * 1.3;
    var c = doc.createElement('canvas');
    c.width = c.height = Math.ceil(half * 2 * DPR);
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    var p = [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)];
    var i, r, a, d, gr;
    for (i = 0; i < 12; i++) {
      r = BLOB_R * rnd(0.8, 1);
      blobPath(g, half + rnd(-3, 3), half + rnd(-3, 3), r, p, 0.05);
      g.fillStyle = rgba(col, 0.05);
      g.fill();
    }
    for (i = 0; i < 5; i++) {
      a = rnd(0, TAU); d = rnd(0, 0.45) * BLOB_R;
      blobPath(g, half + Math.cos(a) * d, half + Math.sin(a) * d, BLOB_R * rnd(0.25, 0.5),
               [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], 0.06);
      g.fillStyle = rgba(col, 0.045);
      g.fill();
    }
    blobPath(g, half, half, BLOB_R * 0.97, p, 0);
    gr = g.createRadialGradient(half, half, BLOB_R * 0.6, half, half, BLOB_R * 1.15);
    gr.addColorStop(0, rgba(col, 0));
    gr.addColorStop(0.8, rgba(col, 0.13));
    gr.addColorStop(1, rgba(col, 0.2));
    g.fillStyle = gr;
    g.fill();
    return { c: c, half: half };
  }

  function blobFor(pig) {
    var list = blobs[pig] || (blobs[pig] = []);
    if (list.length < 3) { list.push(makeBlob(PIGMENTS[pig])); return list[list.length - 1]; }
    return list[(Math.random() * list.length) | 0];
  }

  /* stamp a wash: size 1 is BLOB_R css px across the radius */
  function stamp(m, b, x, y, sx, sy, rot, alpha, over) {
    if (alpha <= 0.004) return;
    ctx.globalCompositeOperation = over ? 'source-over' : 'multiply';   // laid on top, or soaked in
    ctx.globalAlpha = alpha;
    ctx.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(b.c, -b.half * sx, -b.half * sy, b.half * 2 * sx, b.half * 2 * sy);
  }

  /* one pen character */
  function pen(ch, x, y, alpha, size, pale) {
    if (alpha <= 0.004) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.font = (size || 11) + 'px ' + FONT;
    ctx.fillStyle = 'rgba(' + (pale ? PALE : INK) + ',' + alpha.toFixed(3) + ')';
    ctx.fillText(ch, x, y);
  }

  /* ─── a koi from above ─────────────────────────────────────────── */

  /* the same fish the pond has. all measures are fractions of its length:
     x runs from the nose (0) to the tip of the tail (1), y is sideways */
  var XT = 0.72;                                   // where the tail fin begins
  var BW = 0.086;                                  // half-width at the shoulders
  var BODY = [[0, 0], [0.012, 0.3], [0.04, 0.56], [0.09, 0.8], [0.15, 0.94], [0.23, 1],
              [0.34, 0.94], [0.46, 0.78], [0.58, 0.55], [0.67, 0.37], [XT, 0.29]];
  var FINS = [
    { x: 0.2, a: 0.74, len: 0.18, wid: 0.052, rays: 7 },     // pectoral
    { x: 0.52, a: 0.5, len: 0.085, wid: 0.03, rays: 4 }      // pelvic
  ];
  var IVORY = [251, 246, 236], SUMI = [38, 37, 36];
  var KOI_L = 150;                                 // the length a koi is painted at
  var kois = {}, pads = {}, lilies = {};

  function mix(a, b, t) {
    return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
  }
  function bodyW(x) {
    if (x <= 0) return 0;
    for (var i = 1; i < BODY.length; i++) {
      if (x <= BODY[i][0]) {
        var a = BODY[i - 1], b = BODY[i];
        return (a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])) * BW;
      }
    }
    return BODY[BODY.length - 1][1] * BW;
  }
  function tailOuter(x) {
    var t = (x - XT) / (1 - XT);
    var o = bodyW(XT) + 0.125 * Math.pow(Math.max(t, 0), 0.75);
    if (t > 0.8) o *= 1 - 0.6 * Math.pow((t - 0.8) / 0.2, 2);
    return o;
  }
  function tailInner(x) {                           // the notch of the fork
    var t = (x - XT) / (1 - XT);
    return t > 0.45 ? 0.1 * Math.pow((t - 0.45) / 0.55, 1.2) : 0;
  }
  function finW(f, s) {                             // half-width of a fin, root (0) to tip (1)
    return f.wid * (0.1 + 0.9 * Math.pow(s, 0.7)) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 3.2)));
  }

  /* one side of a symmetric outline, mirrored into a closed path */
  function mirrored(g, half, L) {
    var i;
    g.beginPath();
    for (i = 0; i < half.length; i++) g.lineTo(half[i][0] * L, half[i][1] * L);
    for (i = half.length - 1; i >= 0; i--) if (half[i][1] > 0) g.lineTo(half[i][0] * L, -half[i][1] * L);
    g.closePath();
  }
  function bodyHalf() {
    var half = [[0, 0]], x;
    [0.006, 0.012, 0.025, 0.04, 0.065, 0.09, 0.125, 0.16, 0.205, 0.25].forEach(function (v) { half.push([v, bodyW(v)]); });
    for (x = 0.3; x < XT; x += 0.04) half.push([x, bodyW(x)]);
    half.push([XT + 0.015, bodyW(XT)]);
    return half;
  }
  function tailHalf() {
    var half = [[XT - 0.04, bodyW(XT - 0.04) * 0.9]], n = 12, i, t, x, te = 1;
    for (t = 0.5; t <= 1; t += 0.005) {
      x = XT + t * (1 - XT);
      if (tailInner(x) >= tailOuter(x)) { te = t; break; }
    }
    for (i = 0; i <= n; i++) { x = XT + te * i / n * (1 - XT); half.push([x, tailOuter(x)]); }
    for (i = n - 1; i >= 0; i--) { x = XT + (0.45 + (te - 0.45) * i / n) * (1 - XT); half.push([x, tailInner(x)]); }
    return half;
  }
  function finHalf(f) {                             // in the fin's own frame: along it, across it
    return [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.97, 1].map(function (v) { return [v * f.len, finW(f, v)]; });
  }

  /* every koi is the same ivory fish; only its markings carry the note's
     colour. three ways the markings can fall, as loose ellipses in the same
     units as the body (whatever spills past the outline is trimmed by it) */
  var MARKINGS = [
    [ { x: 0.082, y: 0.004, rx: 0.046, ry: 0.044 }, { x: 0.27, y: -0.02, rx: 0.08, ry: 0.085 },     // saddles, nose to tail
      { x: 0.47, y: 0.06, rx: 0.075, ry: 0.05 }, { x: 0.645, y: -0.012, rx: 0.044, ry: 0.05 } ],
    [ { x: 0.2, y: 0.045, rx: 0.07, ry: 0.06 }, { x: 0.42, y: -0.035, rx: 0.085, ry: 0.07 },        // three along the back
      { x: 0.62, y: 0.02, rx: 0.05, ry: 0.05 } ],
    [ { x: 0.1, y: 0, rx: 0.05, ry: 0.052 }, { x: 0.36, y: 0.03, rx: 0.06, ry: 0.05 },              // a crown and two spots
      { x: 0.6, y: -0.015, rx: 0.048, ry: 0.045 } ]
  ];
  var INK_LINE = '#6b645c', INK_IVORY = '#8b8378';

  function wobble(p, th) {                          // a marking's edge is never a clean ellipse
    return 1 + 0.2 * Math.sin(th * 2 + p.x * 40) + 0.12 * Math.sin(th * 3 + p.y * 90 + 1) +
           0.07 * Math.sin(th * 5 + p.x * 17);
  }
  function inMarking(spots, x, y) {
    for (var i = spots.length - 1; i >= 0; i--) {
      var p = spots[i], u = (x - p.x) / p.rx, v = (y - p.y) / p.ry;
      if (Math.sqrt(u * u + v * v) < wobble(p, Math.atan2(v, u))) return true;
    }
    return false;
  }
  /* grow > 1 spreads the shape past the marking, turn skews its wobble, so
     one marking can be laid down as several glazes that do not line up */
  function markingPath(g, p, L, grow, turn) {
    var n = 18, i, th, k;
    g.beginPath();
    for (i = 0; i < n; i++) {
      th = i / n * TAU; k = wobble(p, th + turn) * grow;
      g.lineTo((p.x + Math.cos(th) * p.rx * k) * L, (p.y + Math.sin(th) * p.ry * k) * L);
    }
    g.closePath();
  }

  /* a koi, nose at the left, painted once: thin ivory washes for the tail
     and fins, a fuller one for the body, the note's colour as markings on
     its back, and then the pen work: outline, scales, eyes, barbels, rays */
  function makeKoi(col) {
    var L = KOI_L, pad = 14, hh = Math.ceil(L * 0.27) + pad;
    var c = doc.createElement('canvas');
    var w = L + pad * 2, h = hh * 2;
    c.width = Math.ceil(w * DPR);
    c.height = Math.ceil(h * DPR);
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    g.translate(pad, hh);
    g.lineJoin = 'round';

    var spots = MARKINGS[(Math.random() * MARKINGS.length) | 0];
    var spotInk = 'rgb(' + mix(col, SUMI, 0.42).join(',') + ')';     // pen work over a marking
    var ink = INK_LINE;
    var fs = 7.5, dx = fs * 0.6, dy = fs * 0.96, step = 0.68 * fs / L;
    var i, k, r, cc, x, y, s, th, rr, n, a, e;

    function put(px, py, ch, alpha, turn) {
      g.save();
      g.translate(px, py);
      if (turn) g.rotate(turn);
      g.globalAlpha = alpha;
      g.fillText(ch, 0, 0);
      g.restore();
    }

    /* washes */
    g.fillStyle = rgba(IVORY, 0.36);
    g.strokeStyle = rgba(IVORY, 0.12);
    g.lineWidth = 4;
    mirrored(g, tailHalf(), L); g.stroke(); g.fill();
    FINS.forEach(function (f) {
      [1, -1].forEach(function (side) {
        g.save();
        g.translate(f.x * L, side * bodyW(f.x) * 0.72 * L);
        g.rotate(side * f.a);
        mirrored(g, finHalf(f), L); g.stroke(); g.fill();
        g.restore();
      });
    });

    mirrored(g, bodyHalf(), L);
    g.strokeStyle = rgba(IVORY, 0.22);
    g.lineWidth = 5;
    g.stroke();
    g.fillStyle = rgba(IVORY, 0.82);
    g.fill();

    g.save();
    g.clip();
    spots.forEach(function (p) {                     // the markings: a bleed, the wash, its wet edge, a pool
      g.fillStyle = rgba(col, 0.17);
      markingPath(g, p, L, 1.1, 0.5); g.fill();
      g.fillStyle = rgba(col, 0.46);
      markingPath(g, p, L, 1, 0); g.fill();
      g.strokeStyle = rgba(col, 0.3);
      g.lineWidth = 1.4;
      g.stroke();
      g.fillStyle = rgba(col, 0.22);
      markingPath(g, p, L, 0.62, 1.4); g.fill();
    });
    mirrored(g, bodyHalf(), L);                      // the sides fall away into shade
    g.strokeStyle = 'rgba(96, 110, 104, 0.12)';
    g.lineWidth = L * 0.036;
    g.stroke();
    g.restore();

    /* pen work */
    g.font = '400 ' + fs + 'px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = ink;

    var cols = Math.ceil(XT * L / dx), R = Math.ceil(BW * L / dy) + 1, used = {};
    function cell(col2, row, ch, alpha) {
      used[col2 + ',' + row] = 1;
      put((col2 + 0.5) * dx, row * dy, ch, alpha);
    }
    var eyeC = Math.round(0.082 * L / dx - 0.5);
    var eyeR = Math.max(1, Math.floor(bodyW((eyeC + 0.5) * dx / L) * L / dy - 0.62));
    var gillC = Math.round(0.162 * L / dx - 0.5);

    cell(-1, 0, ')', 0.85);                          // the nose
    cell(-2, -1, '~', 0.45);                         // barbels
    cell(-2, 1, '~', 0.45);

    for (cc = 0; cc < cols; cc++) {
      var xm = (cc + 0.5) * dx / L;
      if (xm >= XT) break;
      var wa = bodyW(cc * dx / L) * L, wb = bodyW((cc + 1) * dx / L) * L, wm = bodyW(xm) * L;
      var ra = Math.round(wa / dy), rb = Math.round(wb / dy), rm = Math.round(wm / dy);
      /* the edge: the stroke that sits where the outline crosses the cell */
      if (Math.abs(wb - wa) < dy * 0.75) {
        if (rm > 0) {
          var f2 = wm / dy - rm;
          cell(cc, rm, f2 < -0.17 ? '¯' : f2 > 0.17 ? '_' : '-', 0.62);
          cell(cc, -rm, f2 > 0.17 ? '¯' : f2 < -0.17 ? '_' : '-', 0.62);
        }
      } else {
        var wide = wb > wa;
        for (r = Math.min(ra, rb) + 1; r <= Math.max(ra, rb); r++) {
          cell(cc, r, wide ? '/' : '\\', 0.62);
          cell(cc, -r, wide ? '\\' : '/', 0.62);
        }
      }
      for (r = -R; r <= R; r++) {
        if (used[cc + ',' + r]) continue;
        var odd = (cc + Math.abs(r)) % 2;
        if (Math.abs(r) * dy >= wm - 0.55 * dy) continue;
        var on = inMarking(spots, xm, r * dy / L);
        if (cc === gillC && r !== 0) {               // gill covers
          g.fillStyle = on ? spotInk : INK_LINE;
          cell(cc, r, '(', 0.62);
        } else if (xm < 0.15) {                      // the head is smooth, but for the eyes
          if (cc === eyeC && Math.abs(r) === eyeR) {
            g.fillStyle = 'rgb(' + SUMI.join(',') + ')';
            cell(cc, r, 'o', 0.95);
          } else if (on && !odd) {
            g.fillStyle = spotInk;
            cell(cc, r, ':', 0.6);
          }
        } else if (r === 0) {                        // dorsal ridge
          g.fillStyle = on ? spotInk : INK_LINE;
          if (cc % 2 === 0) cell(cc, 0, '-', 0.5);
        } else if (!odd) {                           // scales
          g.fillStyle = on ? spotInk : INK_IVORY;
          cell(cc, r, '(', on ? 0.8 : 0.58);
        }
        g.fillStyle = ink;
      }
    }

    /* tail rays: dashes fanning out from the root of the tail */
    var ox = XT - 0.07, dth = 0.05;
    for (k = 0; k < 10; k++) {
      th = 0.035 + k * dth;
      for (i = 0, rr = 0.075 + (k % 2) * step * 0.5; rr < 0.42; rr += step, i++) {
        x = ox + rr * Math.cos(th); y = rr * Math.sin(th);
        if (x < XT - 0.005 || x >= 1) continue;
        if (y > tailOuter(x) - 0.007 || y < tailInner(x) + 0.005) continue;
        if (k % 2 && rr * dth * L < 3.4) continue;   // rays merge near the root
        s = (x - XT) / (1 - XT);
        put(x * L, y * L, '-', (0.74 - 0.46 * s) * (i % 4 === 3 ? 0.45 : 1), th);
        put(x * L, -y * L, '-', (0.74 - 0.46 * s) * (i % 4 === 1 ? 0.45 : 1), -th);
      }
    }

    /* fin rays, in each fin's own frame */
    FINS.forEach(function (f) {
      [1, -1].forEach(function (side) {
        g.save();
        g.translate(f.x * L, side * bodyW(f.x) * 0.72 * L);
        g.rotate(side * f.a);
        for (k = 0; k < f.rays; k++) {
          e = -0.78 + 1.56 * k / (f.rays - 1);
          for (i = 0, s = 0.2 + (k % 2) * 0.03; s < 0.95; s += step / f.len, i++) {
            if (k % 2 && finW(f, s) * 1.56 / (f.rays - 1) * L < 3.2) continue;
            put(s * f.len * L, e * finW(f, s) * L, '-', (0.7 - 0.42 * s) * (i % 4 === 2 ? 0.5 : 1),
                Math.atan2(e * (finW(f, s + 0.02) - finW(f, s - 0.02)), 0.04 * f.len));
          }
        }
        g.restore();
      });
    });

    return { c: c, w: w, h: h, pad: pad, L: L };
  }

  /* a koi is drawn in thin slices across its length, each pushed sideways by
     a wave that runs from head to tail, so the one painting can swim */
  var SLICES = 20;
  function swim(m, alpha) {
    if (alpha <= 0.004) return;
    var b = m.b, k = m.len / b.L;
    var cs = Math.cos(m.th + Math.PI) * k * DPR, sn = Math.sin(m.th + Math.PI) * k * DPR;
    var pw = Math.ceil(b.c.width / SLICES), i, sx, u, off;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.setTransform(cs, sn, -sn, cs, m.px * DPR, m.py * DPR);
    for (i = 0; i < SLICES; i++) {
      sx = i * pw;
      if (sx >= b.c.width) break;
      u = clamp(((sx + pw / 2) / DPR - b.pad) / b.L, 0, 1);
      off = b.L * (0.006 + 0.07 * u * u) * Math.sin(m.phase - u * 5);
      ctx.drawImage(b.c, sx, 0, Math.min(pw, b.c.width - sx), b.c.height,
                    sx / DPR - b.pad - b.L / 2, -b.h / 2 + off, Math.min(pw, b.c.width - sx) / DPR + 0.4, b.h);
    }
  }

  /* ─── lily pads, and the lily some of them carry ───────────────── */

  var FLOWER_R = 100;

  function sheet(half) {
    var c = doc.createElement('canvas');
    c.width = c.height = Math.ceil(half * 2 * DPR);
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    return { c: c, g: g, half: half };
  }

  /* a lily pad: a round leaf with one narrow slit, a wet rim, and veins
     lifted out of the wash with a damp brush */
  function makePad(col) {
    var R = FLOWER_R * 0.8;
    var s = sheet(FLOWER_R), g = s.g, h = s.half;
    var p = [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)];
    var notch = rnd(0.13, 0.22), at = rnd(0, TAU);
    var n = 32, i, j, th, rr, gr;

    function leaf(scale, jit) {
      g.beginPath();
      g.moveTo(h + Math.cos(at) * R * 0.1, h + Math.sin(at) * R * 0.1);
      for (j = 0; j <= n; j++) {
        th = at + notch / 2 + (TAU - notch) * j / n;
        rr = R * scale * (1 + 0.05 * Math.sin(th * 2 + p[0]) + 0.035 * Math.sin(th * 3 + p[1]) +
                          0.02 * Math.sin(th * 5 + p[2]) + rnd(-jit, jit));
        g.lineTo(h + Math.cos(th) * rr, h + Math.sin(th) * rr);
      }
      g.closePath();
    }

    for (i = 0; i < 9; i++) {
      leaf(rnd(0.9, 1), 0.018);
      g.fillStyle = rgba(col, 0.055);
      g.fill();
    }
    leaf(0.98, 0);
    gr = g.createRadialGradient(h, h, R * 0.5, h, h, R * 1.05);
    gr.addColorStop(0, rgba(col, 0));
    gr.addColorStop(0.85, rgba(col, 0.14));
    gr.addColorStop(1, rgba(col, 0.2));
    g.fillStyle = gr;
    g.fill();

    g.globalCompositeOperation = 'destination-out';
    g.lineCap = 'round';
    g.lineWidth = 1.3;
    g.strokeStyle = 'rgba(0,0,0,0.28)';
    for (i = 0; i < 7; i++) {
      th = at + notch / 2 + (TAU - notch) * (i + 0.5) / 7 + rnd(-0.07, 0.07);
      g.beginPath();
      g.moveTo(h + Math.cos(th) * R * 0.16, h + Math.sin(th) * R * 0.16);
      g.lineTo(h + Math.cos(th) * R * 0.8, h + Math.sin(th) * R * 0.8);
      g.stroke();
    }
    return s;
  }

  /* the pond's white water lily: two rings of narrow pointed petals, each a
     white wash with a wet edge, a cool shade down one side and a little of
     the heart's yellow at its base; edges and ribs in pen dashes; the heart
     a pool of yellow ringed with stamens */
  var LILY = {
    white: [254, 252, 247], cool: [240, 242, 248], shade: [176, 186, 208], throat: [226, 226, 150],
    heart: [242, 196, 78], pool: [224, 132, 52], ink: '#857f7a', stamen: '#a9602c', star: '#96481f'
  };
  var LILY_R = 44;

  /* `bold`: with larger pen marks, for a lily that will be drawn small */
  function makeLily(bold) {
    var r = LILY_R, sh = sheet(r * 1.25), x = sh.g, seed = rnd(0, 10);
    var rings = [[10, 1, 0.21, 0.14], [8, 0.68, 0.18, 0.08]], fs = bold === true ? 14 : 8.5;
    var n, i, k, s, len, wid, base, turn, tone, pts, px, py, g;
    function hash(a, b) { var v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }
    function mark(ch, mx, my, th, a) {
      x.save(); x.translate(mx, my); x.rotate(th); x.globalAlpha = a; x.fillText(ch, 0, 0); x.restore();
    }
    /* a petal, base to tip along +x: widest a third of the way out, then a long point */
    function edge(v) { return wid * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.72)), 0.85); }
    function petal() {
      x.beginPath();
      for (s = 0; s <= 1.001; s += 1 / 14) x.lineTo(base + (len - base) * s, edge(s));
      for (s = 1; s >= -0.001; s -= 1 / 14) x.lineTo(base + (len - base) * s, -edge(s));
      x.closePath();
    }

    x.translate(sh.half, sh.half);
    x.lineJoin = 'round';
    x.font = '400 ' + fs + 'px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';

    /* the shade it throws on the pad */
    x.fillStyle = 'rgba(58, 92, 84, 0.1)';
    x.beginPath(); x.ellipse(-r * 0.1, r * 0.14, r * 0.92, r * 0.86, 0, 0, TAU); x.fill();
    x.beginPath(); x.ellipse(-r * 0.07, r * 0.1, r * 0.7, r * 0.64, 0, 0, TAU); x.fill();

    for (k = 0; k < rings.length; k++) {
      n = rings[k][0];
      for (i = 0; i < n; i++) {
        len = r * rings[k][1] * (0.88 + 0.16 * hash(i * 1.7 + k * 9, seed * 31));
        wid = r * rings[k][2] * (0.9 + 0.2 * hash(i * 2.3 + k * 5, seed * 17));
        base = r * rings[k][3];
        turn = (i + k * 0.5) / n * TAU + seed * 5 + (hash(i * 3.1, k + seed * 7) - 0.5) * 0.22;
        tone = hash(i * 5.3 + k, seed * 11);
        x.save();
        x.rotate(turn);
        x.globalAlpha = 1;

        petal();
        x.strokeStyle = rgba(LILY.white, 0.3);        // a wet edge
        x.lineWidth = 3;
        x.stroke();
        x.fillStyle = rgba(tone < 0.4 ? LILY.cool : LILY.white, 0.9);
        x.fill();

        x.save();
        x.clip();
        g = x.createLinearGradient(base, 0, len, 0);  // the side turned from the sun
        g.addColorStop(0, rgba(LILY.shade, 0.5));
        g.addColorStop(1, rgba(LILY.shade, 0.12));
        x.fillStyle = g;
        x.fillRect(base, Math.sin(turn) > 0 ? -wid * 1.2 : wid * 0.06, len - base, wid * 1.14);
        g = x.createLinearGradient(base, 0, base + (len - base) * 0.5, 0);   // the heart's yellow, run a little way up
        g.addColorStop(0, rgba(LILY.throat, 0.5));
        g.addColorStop(1, rgba(LILY.throat, 0));
        x.fillStyle = g;
        x.fillRect(base, -wid, (len - base) * 0.5, wid * 2);
        x.restore();

        /* pen work: dashes along both edges, turned to follow them, and down the rib */
        x.fillStyle = LILY.ink;
        pts = Math.max(3, Math.round((len - base) / (fs * 0.66)));
        for (s = 0; s < pts; s++) {
          px = (s + 0.6) / (pts + 0.2);
          py = Math.atan2(edge(px + 0.04) - edge(px - 0.04), (len - base) * 0.08);
          mark('-', base + (len - base) * px, edge(px), py, 0.62 - 0.2 * tone);
          mark('-', base + (len - base) * px, -edge(px), -py, 0.62 - 0.2 * tone);
        }
        for (s = 0.42; s < 0.85; s += fs * 0.9 / (len - base)) mark('-', base + (len - base) * s, 0, 0, 0.26);
        x.restore();
      }
    }

    /* the heart */
    x.globalAlpha = 1;
    x.fillStyle = rgba(LILY.heart, 0.3);
    x.beginPath(); x.arc(0, 0, r * 0.27, 0, TAU); x.fill();
    x.fillStyle = rgba(LILY.heart, 0.94);
    x.beginPath();
    for (i = 0; i <= 24; i++) {
      s = r * 0.2 * (1 + 0.1 * Math.sin(i / 24 * TAU * 3 + seed * 20));
      x.lineTo(Math.cos(i / 24 * TAU) * s, Math.sin(i / 24 * TAU) * s);
    }
    x.closePath(); x.fill();
    x.fillStyle = rgba(LILY.pool, 0.55);
    x.beginPath(); x.ellipse(r * 0.04, r * 0.05, r * 0.11, r * 0.09, seed * 6, 0, TAU); x.fill();
    x.fillStyle = LILY.stamen;
    n = 9;
    for (i = 0; i < n; i++) {
      s = (i + 0.5) / n * TAU + seed * 9;
      mark("'", Math.cos(s) * r * 0.2, Math.sin(s) * r * 0.2, s + Math.PI / 2, 0.85);
    }
    x.fillStyle = LILY.star;
    mark('*', 0, r * 0.03, seed * 3, 0.8);
    return sh;
  }

  /* a couple of paintings of each thing are kept and reused */
  function pick(cache, id, make, arg) {
    var list = cache[id] || (cache[id] = []);
    if (list.length < 2) { list.push(make(arg)); return list[list.length - 1]; }
    return list[(Math.random() * list.length) | 0];
  }

  /* ─── the ocarina's pond: lily pads, fairies and frogs ─────────── */

  /* While the ocarina is the sound, lily pads lie on the water and drift, as
     they do on the home page, and the notes are other creatures. A white
     note is a fairy, a plain watercolour butterfly in the note's colour with
     a soft light about it: it flies to a lily pad, settles there a while with
     its wings slowly opening and closing, then lifts off and is gone. A
     sharp is a frog in the note's colour, and a frog is only ever on a lily
     pad: it appears on the one nearest where the note was played, leaps to
     another, sits there a while, and fades. */
  var PAD_GREEN = [128, 178, 132];
  var shade = null;                // the soft shadow under a lily pad
  var rafts = [];                  // the lily pads on the water
  var scene = 0;                   // how much of them is showing, 0 to 1
  var lastT = 0;
  var glows = {};

  /* a pad for the top sheet: the same painting as a note's pad, laid over
     itself until it is solid enough to lie over the water's light */
  function makeRaft() {
    var thin = makePad(PAD_GREEN), s = sheet(thin.half), g = s.g, h = s.half, R = FLOWER_R * 0.8;
    var i, k, n, th, low = 9, at = 0, a, px, d;
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (i = 0; i < 5; i++) g.drawImage(thin.c, 0, 0);
    /* the pen: where the slit is has to be found first, since the pad was painted elsewhere */
    px = g.getImageData(0, 0, s.c.width, s.c.height); d = px.data;
    function there(th, r) {
      var x = Math.round((h + Math.cos(th) * r) * DPR), y = Math.round((h + Math.sin(th) * r) * DPR);
      return d[(y * px.width + x) * 4 + 3] / 255;
    }
    for (i = 0; i < 90; i++) {
      th = i / 90 * TAU; a = there(th, R * 0.6);
      if (a < low) { low = a; at = th; }
    }
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.font = '400 15px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgb(58, 104, 76)';
    n = 30;
    for (i = 0; i < n; i++) {                        // dashes round the rim
      th = i / n * TAU + rnd(-0.03, 0.03);
      if (there(th, R * 0.86) > 0.5) ink(g, '-', h + Math.cos(th) * R * 0.95, h + Math.sin(th) * R * 0.95, th + Math.PI / 2, 0.62);
    }
    for (i = 0; i < 7; i++) {                        // and along the veins, out from the middle
      th = at + 0.09 + (TAU - 0.18) * (i + 0.5) / 7;
      for (k = 0; k < 3; k++) ink(g, '-', h + Math.cos(th) * R * (0.3 + 0.2 * k), h + Math.sin(th) * R * (0.3 + 0.2 * k), th, 0.42 - 0.07 * k);
    }
    ink(g, '*', h + Math.cos(at) * R * 0.08, h + Math.sin(at) * R * 0.08, at, 0.5);
    return s;
  }

  function layRafts() {
    var n = Math.round(clamp(W * H / 95000, 5, 10)), top = 100, bottom = Math.max(top + 180, H - 370);
    var tries = 0, x, y, r;
    function clear(o) { return Math.hypot(o.x - x, o.y - y) > (o.r + r) * 1.2; }
    rafts = [];
    while (rafts.length < n && tries++ < 400) {
      r = rnd(34, 52) * S; x = rnd(0.07, 0.93) * W; y = rnd(top + r, bottom - r);
      if (!rafts.every(clear)) continue;
      rafts.push({
        x: x, y: y, r: r, rot: rnd(0, TAU), spin: rnd(-0.05, 0.05), vx: rnd(-4, 4), vy: rnd(-2.5, 2.5), ph: rnd(0, TAU),
        b: makeRaft(), top: top, bottom: bottom,
        lily: Math.random() < 0.3 ? { b: pick(lilies, 'bold', makeLily, true), at: rnd(0, TAU), rot: rnd(0, TAU) } : null
      });
    }
  }

  /* they drift, turn back at the edges, and nudge each other apart */
  function stepRafts(dt) {
    var i, j, a, b, dx, dy, d, push;
    for (i = 0; i < rafts.length; i++) {
      a = rafts[i];
      a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.spin * dt;
      if (a.x < W * 0.05 + a.r) a.vx = Math.abs(a.vx); else if (a.x > W * 0.95 - a.r) a.vx = -Math.abs(a.vx);
      if (a.y < a.top + a.r) a.vy = Math.abs(a.vy); else if (a.y > a.bottom - a.r) a.vy = -Math.abs(a.vy);
      for (j = i + 1; j < rafts.length; j++) {
        b = rafts[j];
        dx = b.x - a.x; dy = b.y - a.y; d = Math.hypot(dx, dy) || 1;
        push = (a.r + b.r) * 1.05 - d;
        if (push > 0) { dx /= d; dy /= d; a.x -= dx * push * 0.5; a.y -= dy * push * 0.5; b.x += dx * push * 0.5; b.y += dy * push * 0.5; }
      }
    }
  }

  /* the shade each pad throws on the floor of the pond: soft, and a little way off down the light */
  function drawShades(alpha) {
    var i, a, s;
    if (!shade) {
      shade = sheet(64);
      s = shade.g.createRadialGradient(64, 64, 0, 64, 64, 64);
      s.addColorStop(0, 'rgba(40, 84, 92, 0.62)');
      s.addColorStop(0.62, 'rgba(40, 84, 92, 0.5)');
      s.addColorStop(1, 'rgba(40, 84, 92, 0)');
      shade.g.fillStyle = s;
      shade.g.fillRect(0, 0, 128, 128);
    }
    for (i = 0; i < rafts.length; i++) {
      a = rafts[i];
      s = a.r * 1.22 / 64;
      stamp(null, shade, a.x + a.r * 0.2, a.y + a.r * 0.3, s, s, 0, 0.62 * alpha);
    }
  }

  function drawRafts(alpha) {
    var i, a, s, r, t = now();
    for (i = 0; i < rafts.length; i++) {
      a = rafts[i];
      s = a.r / (FLOWER_R * 0.8) * (0.9 + 0.1 * alpha);
      r = a.rot + Math.sin(t * 0.4 + a.ph) * 0.05;
      stamp(null, a.b, a.x, a.y, s, s, r, alpha, true);
      if (a.lily) {
        s = a.r * 0.62 / LILY_R;
        stamp(null, a.lily.b, a.x + Math.cos(a.lily.at + r) * a.r * 0.36, a.y + Math.sin(a.lily.at + r) * a.r * 0.36, s, s, a.lily.rot + r, alpha, true);
      }
    }
  }

  /* the pad a creature makes for: a near one, but not one that is already
     crowded (nor `skip`, the one it is leaving) */
  function nearRaft(x, y, skip) {
    function cost(a) {
      var n = 0, i;
      for (i = 0; i < marks.length; i++) if (marks[i].raft === a) n++;
      return Math.hypot(a.x - x, a.y - y) + n * 150 * S + Math.random() * 60 * S;
    }
    var best = null, low = Infinity, i, c;
    for (i = 0; i < rafts.length; i++) {
      if (rafts[i] === skip && rafts.length > 1) continue;
      c = cost(rafts[i]);
      if (c < low) { low = c; best = rafts[i]; }
    }
    return best || { x: x, y: y, r: 0 };
  }

  /* a fairy's light: white at the heart, the note's colour around it */
  function glowFor(pig) {
    if (glows[pig]) return glows[pig];
    var R = 64, s = sheet(R), g = s.g, col = PIGMENTS[pig], gr = g.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, 'rgba(255,255,246,1)');
    gr.addColorStop(0.07, 'rgba(255,253,232,0.96)');
    gr.addColorStop(0.2, rgba(mix(col, [255, 255, 255], 0.45), 0.62));
    gr.addColorStop(0.5, rgba(col, 0.22));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, R * 2, R * 2);
    return (glows[pig] = s);
  }

  /* one pen character on a painting in the making: at a place, turned, at a strength */
  function ink(g, ch, x, y, turn, a) {
    g.save(); g.translate(x, y); g.rotate(turn); g.globalAlpha = a; g.fillText(ch, 0, 0); g.restore();
  }
  function bez(p, t) {                              // a point on a curve: [start, pull, pull, end]
    var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]];
  }

  /* A fairy's wings, one side of them: a butterfly's, and as plain as a
     brush can make them. Each wing is one round wash of the note's colour
     and nothing else: laid on a little off itself each time so its edge
     feathers, thin and pale where the brush was wet, the pigment pooled
     deeper toward the tip and in a blot or two and gathered a little toward
     the rim, with an edge that bleeds. No veins, no spots, no pen. Each wing is a list of curves,
     [start, pull, pull, end]. */
  var WING = 40;
  var FORE = [[[1, -1], [1, -19], [14, -32], [25, -26]], [[25, -26], [34, -20], [24, -4], [1, 1]]];
  var HIND = [[[1, 1], [14, 0], [21, 7], [17, 14]], [[17, 14], [13, 19], [3, 12], [1, 2]]];
  var wings = {}, frogs = {};

  function makeWings(pig) {
    var col = PIGMENTS[pig], light = mix(col, [255, 255, 255], 0.3), deep = mix(col, [30, 32, 60], 0.3);
    var s = sheet(WING), g = s.g;
    function shape(w) {
      g.beginPath();
      g.moveTo(w[0][0][0], w[0][0][1]);
      w.forEach(function (c) { g.bezierCurveTo(c[1][0], c[1][1], c[2][0], c[2][1], c[3][0], c[3][1]); });
      g.closePath();
    }
    function paint(w, tip, reach, thin) {
      var i, p, gr, k;
      for (i = 0; i < 14; i++) {                     // the wash: many thin coats, each a little off and a little larger or smaller, so the edge is soft
        g.save();
        k = rnd(0.9, 1.07);
        g.translate(rnd(-1.5, 1.5), rnd(-1.5, 1.5));
        g.scale(k, k);
        shape(w);
        g.fillStyle = rgba(light, thin ? 0.075 : 0.095);
        g.fill();
        g.restore();
      }
      g.save();
      g.globalCompositeOperation = 'source-atop';    // what follows only tints the wash: it keeps the wash's soft edge
      gr = g.createRadialGradient(tip[0], tip[1], 1, tip[0], tip[1], reach);   // pooled toward the tip, thin at the root
      gr.addColorStop(0, rgba(deep, thin ? 0.4 : 0.6));
      gr.addColorStop(0.5, rgba(col, thin ? 0.3 : 0.45));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(-WING, -WING, WING * 2, WING * 2);
      for (i = 0; i < 3; i++) {                      // a blot or two where it was wetter
        p = bez(w[0], rnd(0.3, 0.95));
        g.fillStyle = rgba(deep, 0.13);
        g.beginPath(); g.arc(p[0] * rnd(0.5, 0.8), p[1] * rnd(0.5, 0.8), rnd(3, 6.5), 0, TAU); g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.2)';         // and a bloom where water ran back into it
      g.beginPath(); g.arc(tip[0] * 0.3 + rnd(-2, 2), tip[1] * 0.3 + rnd(-2, 2), rnd(3, 5), 0, TAU); g.fill();
      for (i = 0; i < 3; i++) {                      // pigment gathers toward the edge as it dries: a soft band, not a line
        g.save();
        g.translate(rnd(-0.5, 0.5), rnd(-0.5, 0.5));
        shape(w);
        g.strokeStyle = rgba(deep, 0.1);
        g.lineWidth = 2.6 - i * 0.7;
        g.stroke();
        g.restore();
      }
      g.restore();
    }
    g.translate(WING, WING);
    g.lineJoin = 'round';
    paint(HIND, [16, 13], 20, true);
    paint(FORE, [26, -24], 34, false);
    /* and it bleeds: the painting, softened, with only a little of the sharp one left in it */
    (function () {
      var w = s.c.width, k = Math.max(2, Math.round(2.4 * DPR));
      var keep = doc.createElement('canvas'), small = doc.createElement('canvas');
      keep.width = keep.height = w;
      keep.getContext('2d').drawImage(s.c, 0, 0);
      small.width = small.height = Math.ceil(w / k);
      small.getContext('2d').drawImage(s.c, 0, 0, small.width, small.height);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, w);
      g.imageSmoothingEnabled = true;
      g.globalAlpha = 0.85;
      g.drawImage(small, 0, 0, w, w);
      g.globalAlpha = 0.5;
      g.drawImage(keep, 0, 0);
      g.globalAlpha = 1;
    })();
    return s;
  }

  /* A fairy, seen from above: a butterfly, with a soft light about it in its
     note's colour and a bright point of it where the wings meet. Its wings are drawn at `open` of their full width (0
     shut, 1 spread), which is how a beating wing looks from over it. Between
     them one stroke of dark ink for a body, and two long feelers, each ending
     in a drop. `turn` is the way it faces. */
  function fairy(x, y, k, turn, open, pig, alpha, light) {
    var b = wings[pig] || (wings[pig] = makeWings(pig)), side, w = 0.22 + 0.78 * open;
    var dark = rgba(mix(PIGMENTS[pig], [28, 30, 60], 0.72), 1);
    stamp(null, light, x, y, 0.55 * k, 0.55 * k, 0, 0.42 * alpha, true);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    for (side = -1; side <= 1; side += 2) {
      ctx.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR);
      ctx.rotate(turn);
      ctx.scale(side * w * k, k);
      ctx.drawImage(b.c, -b.half, -b.half, b.half * 2, b.half * 2);
    }
    ctx.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR);
    ctx.rotate(turn);
    ctx.scale(k, k);
    ctx.globalAlpha = 0.88 * alpha;
    ctx.fillStyle = dark;
    ctx.strokeStyle = dark;
    ctx.lineCap = 'round';
    ctx.beginPath();                                 // the body: a stroke, fullest near the head
    ctx.moveTo(0, -5.5);
    ctx.quadraticCurveTo(1.5, -1, 0.3, 11);
    ctx.quadraticCurveTo(-1.5, -1, 0, -5.5);
    ctx.fill();
    ctx.lineWidth = 0.5;
    for (side = -1; side <= 1; side += 2) {          // feelers
      ctx.beginPath();
      ctx.moveTo(side * 0.3, -5);
      ctx.quadraticCurveTo(side * 1.5, -13, side * 7.5, -18.5);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(side * 7.5, -18.5, 0.95, 0, TAU); ctx.fill();
    }
    /* the bright point at its heart */
    stamp(null, light, x, y, 0.3 * k, 0.3 * k, 0, alpha, true);
    ctx.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fffef6';
    ctx.beginPath();
    ctx.arc(0, 0, 1.9 * k, 0, TAU);
    ctx.fill();
  }

  /* A frog, seen from above, in the note's colour, and as plain as the
     butterflies: what a loaded brush leaves. One round wash for the body,
     thin in places and pooled deeper in others; each limb a single bent
     stroke, with three short touches set a little apart from its end for
     toes; and two blots of black ink for eyes. No outline, no pen. Sitting,
     its limbs are splayed and bent; in the air (`leap`) they are stretched
     out before and behind. */
  var FROG = 62, FROG_K = 2.2;
  var TORSO = [[8.2, 0], [6.8, 3.7], [2.6, 5.9], [-2.6, 6.3], [-6.5, 4.5], [-7.9, 0], [-6.5, -4.5], [-2.6, -6.3], [2.6, -5.9], [6.8, -3.7]];

  function makeFrog(pig, leap) {
    var col = PIGMENTS[pig], light = mix(col, [255, 255, 236], 0.32), deep = mix(col, [24, 40, 44], 0.34);
    var s = sheet(FROG), g = s.g, i, k, side, a, b, th, gr;
    function loop(P) {
      g.beginPath();
      a = P[P.length - 1]; b = P[0];
      g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      for (i = 0; i < P.length; i++) {
        a = P[i]; b = P[(i + 1) % P.length];
        g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      g.closePath();
    }
    /* a limb is a run of joints, [x, y, half-width]: one soft stroke through them */
    function limb(J) {
      var L = [], R = [], dx, dy, d, n;
      for (i = 0; i < J.length; i++) {
        a = J[Math.max(0, i - 1)]; b = J[Math.min(J.length - 1, i + 1)];
        dx = b[0] - a[0]; dy = b[1] - a[1]; d = Math.hypot(dx, dy) || 1;
        L.push([J[i][0] - dy / d * J[i][2], J[i][1] + dx / d * J[i][2]]);
        R.push([J[i][0] + dy / d * J[i][2], J[i][1] - dx / d * J[i][2]]);
      }
      a = J[J.length - 1]; b = J[J.length - 2];
      d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      L.push([a[0] - (b[0] - a[0]) / d * a[2], a[1] - (b[1] - a[1]) / d * a[2]]);
      L = L.concat(R.reverse());
      for (n = 0; n < 3; n++) {
        g.save();
        g.translate(rnd(-0.25, 0.25), rnd(-0.25, 0.25));
        loop(L);
        g.fillStyle = rgba(mix(light, col, 0.45), 0.36);
        g.fill();
        g.restore();
      }
    }
    /* toes: three touches of the brush, fanned, a little way off the end of the limb */
    function toes(x, y, way, len) {
      for (k = -1; k <= 1; k++) {
        th = way + k * 0.42;
        g.fillStyle = rgba(mix(light, col, 0.5), 0.8);
        g.beginPath();
        g.ellipse(x + Math.cos(th) * (0.9 + len / 2), y + Math.sin(th) * (0.9 + len / 2), len / 2, 0.42, th, 0, TAU);
        g.fill();
      }
    }

    g.translate(FROG, FROG);
    g.scale(FROG_K, FROG_K);
    g.lineJoin = 'round';
    for (side = -1; side <= 1; side += 2) {
      if (leap) {
        limb([[4.4, side * 4.2, 1.5], [8.6, side * 6.2, 1.1], [11.8, side * 5.8, 0.85]]);
        toes(11.8, side * 5.8, side * 0.2, 2.6);
        limb([[-5.4, side * 3.8, 2.3], [-11, side * 5.4, 1.7], [-17, side * 4.7, 1.2], [-21, side * 5.7, 0.9]]);
        toes(-21, side * 5.7, Math.PI - side * 0.15, 3.4);
      } else {
        limb([[4.4, side * 4.6, 1.5], [6.6, side * 8.8, 1.15], [9.8, side * 9.9, 0.85]]);
        toes(9.8, side * 9.9, side * 0.55, 2.6);
        limb([[-4.8, side * 4.6, 2.3], [-3, side * 10.4, 1.7], [-8.6, side * 10.9, 1.2], [-10.8, side * 13.4, 0.9]]);
        toes(-10.8, side * 13.4, side * 2.05, 3.4);
      }
    }

    /* the body: the wash, a little off itself each time, then what happened in it as it dried */
    for (k = 0; k < 7; k++) {
      g.save();
      g.translate(rnd(-0.4, 0.4), rnd(-0.4, 0.4));
      loop(TORSO);
      g.fillStyle = rgba(light, 0.2);
      g.fill();
      g.restore();
    }
    loop(TORSO);
    g.save();
    g.clip();
    gr = g.createLinearGradient(4, -6, -5, 6.5);     // thin and warm on one shoulder, pooled at the other hip
    gr.addColorStop(0, 'rgba(255,250,200,0.3)');
    gr.addColorStop(0.45, rgba(col, 0.25));
    gr.addColorStop(1, rgba(deep, 0.62));
    g.fillStyle = gr;
    g.fillRect(-9, -7, 18, 14);
    for (k = 0; k < 4; k++) {
      g.fillStyle = rgba(deep, 0.13);
      g.beginPath(); g.arc(rnd(-5.5, 4), rnd(-4, 4.5), rnd(1.6, 3.4), 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(255,255,244,0.2)';           // a bloom where water ran back in
    g.beginPath(); g.arc(rnd(0, 3), rnd(-3, 0), rnd(1.8, 2.8), 0, TAU); g.fill();
    g.restore();
    loop(TORSO);
    g.strokeStyle = rgba(deep, 0.28);                // the line pigment dries to at the edge
    g.lineWidth = 0.45;
    g.stroke();

    /* the eyes: two blots of ink, standing a little out of the head */
    for (side = -1; side <= 1; side += 2) {
      g.fillStyle = 'rgba(22, 22, 30, 0.94)';
      g.beginPath(); g.ellipse(6.5, side * 4, 1.55, 1.15, side * 0.9, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      g.beginPath(); g.ellipse(6.9, side * 4 - 0.3, 0.42, 0.26, side * 0.9, 0, TAU); g.fill();
    }
    return s;
  }

  /* `lift` is how far off the ground it is, 0 to 1: it is drawn larger, and
     its shade falls further off. `breath` swells its sides a little. */
  function frog(x, y, k, turn, pig, alpha, lift, breath) {
    var id = pig + (lift > 0.05 ? 'L' : 'S');
    var b = frogs[id] || (frogs[id] = makeFrog(pig, lift > 0.05)), s = k * (1 + 0.3 * lift) / FROG_K;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(DPR, 0, 0, DPR, x * DPR, (y - lift * 5 * k) * DPR);
    ctx.rotate(turn);
    ctx.scale(s, s * (1 + 0.04 * breath));
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(46, 80, 70, 0.3)';
    ctx.shadowBlur = (3 + 6 * lift) * DPR; ctx.shadowOffsetX = (1 + 4 * lift) * DPR; ctx.shadowOffsetY = (2 + 8 * lift) * DPR;
    ctx.drawImage(b.c, -b.half, -b.half, b.half * 2, b.half * 2);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
  }

  /* ─── the marks ────────────────────────────────────────────────── */

  var RING_CHARS = ['·', '·', '·', '.', '.', "'", '°'];
  var LILY_ODDS = 0.35;            // how often a pad carries a lily
  var PAD = 0.85;                  // how large a pad is drawn

  function dots(n) {
    var a = [], i;
    for (i = 0; i < n; i++) {
      a.push({ th: (i + rnd(-0.3, 0.3)) / n * TAU, ch: RING_CHARS[(Math.random() * RING_CHARS.length) | 0], w: rnd(0.6, 1) });
    }
    return a;
  }

  function spawn(key, x, y, beat) {
    var k = S * key.size * rnd(0.92, 1.08);
    /* a beat leaves only a ring and the drum's name */
    var m = {
      kind: beat ? 'beat' : mode === 'ocarina' ? (key.def.white ? 'fairy' : 'frog') : key.kind, pig: key.pig, ch: beat ? beat.label : key.label,
      x: x, y: y, k: k, born: now(), rot: rnd(0, TAU), spin: rnd(-0.3, 0.3)
    };
    var i;

    m.pale = DARK[m.pig] && (m.kind === 'pad' || m.kind === 'stroke');
    if (m.kind === 'rest' || m.kind === 'beat') {
      m.life = 4.5;
      m.big = beat ? beat.size : 1;
      m.ring = dots(beat ? Math.round(14 * beat.size) : 12);
    } else if (m.kind === 'koi') {
      m.life = 11;
      m.b = pick(kois, m.pig, makeKoi, PIGMENTS[m.pig]);
      m.ring = dots(26);
      m.len = 200 * k;
      m.px = x; m.py = y; m.seen = 0;
      /* off to one side or the other, never straight up or down the page */
      m.th = (Math.random() < 0.5 ? 0 : Math.PI) + rnd(-0.7, 0.7);
      m.curve = rnd(-0.14, 0.14);
      m.phase = rnd(0, TAU);
    } else if (m.kind === 'fairy' || m.kind === 'frog') {
      m.ring = dots(22);
      m.phase = rnd(0, TAU);
      m.px = x; m.py = y; m.turn = rnd(0, TAU);
      if (m.kind === 'fairy') {
        /* it makes for a lily pad, and comes to rest a little off its middle */
        m.raft = nearRaft(x, y);
        m.off = [rnd(-0.38, 0.38) * m.raft.r, rnd(-0.38, 0.38) * m.raft.r];
        m.glow = glowFor(m.pig);
        m.fly = clamp(Math.hypot(m.raft.x + m.off[0] - x, m.raft.y + m.off[1] - y) / (230 * S), 0.9, 2.6);   // seconds in the air
        m.rest = 4.5;
        m.away = 1.8;
        m.life = m.fly + m.rest + m.away;
      } else {
        /* a frog starts on the lily pad nearest the note, and leaps to another */
        m.from = rafts.slice().sort(function (a, b) { return Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y); })[0] || { x: x, y: y, r: 0 };
        m.foff = [rnd(-0.3, 0.3) * m.from.r, rnd(-0.3, 0.3) * m.from.r];
        m.raft = nearRaft(m.from.x, m.from.y, m.from);
        m.off = [rnd(-0.3, 0.3) * m.raft.r, rnd(-0.3, 0.3) * m.raft.r];
        m.x = m.from.x + m.foff[0]; m.y = m.from.y + m.foff[1];     // its ring goes out from where it sits
        m.up = 0.5;                                    // a moment on the first pad
        m.leap = clamp(Math.hypot(m.raft.x - m.from.x, m.raft.y - m.from.y) / (420 * S), 0.42, 0.8);
        m.sit = 5;
        m.out = 0.8;
        m.life = m.up + m.leap + m.sit + m.out;
      }
    } else if (m.kind === 'pad') {
      m.life = 11;
      m.b = pick(pads, m.pig, makePad, PIGMENTS[m.pig]);
      m.ring = dots(26);
      if (Math.random() < LILY_ODDS) m.lily = { b: pick(lilies, 0, makeLily), at: rnd(0, TAU), rot: rnd(0, TAU) };
    } else {
      m.life = 12;
      k = m.k = k * 1.2;
      m.len = rnd(260, 400) * k;
      m.tilt = rnd(-0.22, 0.22);
      m.bow = rnd(-34, 34) * k;
      m.flip = Math.random() < 0.5 ? -1 : 1;
      m.stamps = [];
      for (i = 0; i < 15; i++) {
        m.stamps.push({ b: blobFor(m.pig), rot: rnd(-0.3, 0.3), w: rnd(0.85, 1.15), dy: rnd(-3, 3) * k });
      }
    }

    marks.push(m);
    if (marks.length > MAX_MARKS) marks.shift();
  }

  function draw(m, t) {
    var R = FLOWER_R * m.k;
    var lx = m.x, ly = m.y;            // where the note's name is penned
    var i, a, u, tt, s, r, cs, sn, px, py, g, open, dt, v, dart;

    if (m.kind === 'koi') {
      /* struck, it darts; then it settles into a slow, wandering swim */
      dt = clamp(t - m.seen, 0, 0.05);
      m.seen = t;
      dart = Math.exp(-t / 0.7);
      v = m.len * (0.2 + 0.85 * dart);
      m.th += (m.curve + 0.12 * Math.sin(t * 0.7 + m.phase)) * dt;
      m.px += Math.cos(m.th) * v * dt;
      m.py += Math.sin(m.th) * v * dt;
      m.phase += (3 + 10 * dart) * dt;
      swim(m, fade(t, m.life, 0.4, 0.4));
      /* its name swims beside it, on the side nearer the top of the page */
      cs = -Math.sin(m.th); sn = Math.cos(m.th);
      if (sn > 0) { cs = -cs; sn = -sn; }
      lx = m.px + cs * m.len * 0.2;
      ly = m.py + sn * m.len * 0.2;

    } else if (m.kind === 'fairy') {
      /* to the lily pad in a wavering arc, a rest there, then up and away */
      px = m.raft.x + m.off[0]; py = m.raft.y + m.off[1];
      if (t < m.fly) {
        u = t / m.fly; s = smooth(u);
        lx = m.x + (px - m.x) * s + Math.sin(u * Math.PI) * Math.sin(t * 5 + m.phase) * 22 * m.k;
        ly = m.y + (py - m.y) * s - Math.sin(u * Math.PI) * 34 * m.k;
        open = Math.abs(Math.sin(t * 16 + m.phase));
      } else if (t < m.fly + m.rest) {
        lx = px; ly = py;
        open = 0.6 + 0.38 * Math.sin((t - m.fly) * 1.8);
      } else {
        u = (t - m.fly - m.rest) / m.away;
        lx = px + Math.sin(u * 4 + m.phase) * 16 * m.k * u;
        ly = py - 110 * m.k * u * u;
        open = Math.abs(Math.sin(t * 16 + m.phase));
      }
      /* it faces the way it is going */
      if (Math.hypot(lx - m.px, ly - m.py) > 0.4) {
        r = Math.atan2(ly - m.py, lx - m.px) + Math.PI / 2;
        m.turn += Math.atan2(Math.sin(r - m.turn), Math.cos(r - m.turn)) * 0.2;
      }
      m.px = lx; m.py = ly;
      fairy(lx, ly, m.k * 1.7, m.turn, open, m.pig, fade(t, m.life, 0.25, m.away / m.life), m.glow);
      ly += 40 * m.k;

    } else if (m.kind === 'frog') {
      /* on one lily pad, one leap to another, a sit, and it fades: never in the water */
      cs = m.from.x + m.foff[0]; sn = m.from.y + m.foff[1];
      px = m.raft.x + m.off[0]; py = m.raft.y + m.off[1];
      a = smooth(t / 0.3);
      tt = t - m.up; s = 0;
      if (tt < 0) {
        lx = cs; ly = sn;
        m.turn = Math.atan2(py - sn, px - cs);
      } else if (tt < m.leap) {
        u = tt / m.leap; r = smooth(u);
        lx = cs + (px - cs) * r; ly = sn + (py - sn) * r;
        s = Math.sin(Math.PI * u);
        m.turn = Math.atan2(py - sn, px - cs);
      } else {
        lx = px; ly = py;
        if (t > m.life - m.out) a = 1 - smooth((t - (m.life - m.out)) / m.out);
      }
      frog(lx, ly - s * 16 * m.k, m.k * 2.3, m.turn, m.pig, a, s, Math.sin(t * 5 + m.phase));
      ly += 36 * m.k;

    } else if (m.kind === 'pad') {
      a = fade(t, m.life, 0.5, 0.55);
      open = easeOut(t / 2.4);
      s = m.k * PAD * (0.5 + 0.5 * open);
      stamp(m, m.b, m.x, m.y, s, s, m.rot + m.spin * 0.6 * open, 0.82 * a);
      if (m.lily) {
        /* the lily sits toward the rim and opens a moment after the pad */
        tt = t - 0.7;
        r = R * PAD * 0.8 * 0.42 * (0.5 + 0.5 * open);
        if (tt > 0) {
          u = easeOut(tt / 2.6);
          s = R * PAD * 0.8 * 0.5 / LILY_R * (0.35 + 0.65 * u);
          stamp(m, m.lily.b, m.x + Math.cos(m.lily.at) * r, m.y + Math.sin(m.lily.at) * r, s, s,
                m.lily.rot + m.spin * u, a * smooth(tt / 0.8), true);
        }
        lx = m.x - Math.cos(m.lily.at) * r * 0.85;
        ly = m.y - Math.sin(m.lily.at) * r * 0.85;
      }

    } else if (m.kind === 'stroke') {
      a = fade(t, m.life, 0.2, 0.6);
      cs = Math.cos(m.tilt); sn = Math.sin(m.tilt);
      for (i = 0; i < m.stamps.length; i++) {
        g = m.stamps[i];
        u = i / (m.stamps.length - 1);
        tt = t - u * 1.2;
        if (tt <= 0) break;
        px = (u - 0.5) * m.len * m.flip;
        py = Math.sin(u * Math.PI) * m.bow + g.dy;
        s = 0.3 * m.k * (0.55 + 0.45 * Math.sin(u * Math.PI)) * g.w;
        stamp(m, g.b, m.x + px * cs - py * sn, m.y + px * sn + py * cs, s * 1.25, s * 0.6,
              m.tilt + g.rot, 0.42 * a * smooth(tt / 0.45));
      }
    }

    /* one ring of pen dots going out across the water from where it landed */
    if (m.ring) {
      u = t / 4.5;
      if (u < 1) {
        r = m.kind === 'rest' || m.kind === 'beat' ? (8 + 44 * S * easeOut(u)) * (m.big || 1) : R * (0.4 + 1.2 * easeOut(u));
        a = 0.55 * Math.pow(1 - u, 1.6) * smooth(t / 0.25);
        for (i = 0; i < m.ring.length; i++) {
          g = m.ring[i];
          pen(g.ch, m.x + Math.cos(g.th) * r, m.y + Math.sin(g.th) * r * 0.94, a * g.w);
        }
      }
    }

    /* the name of the note, in pen */
    pen(m.ch, lx, ly, (m.pale ? 0.85 : 0.62) * fade(t, m.life, 0.15, 0.55), 12, m.pale);
  }

  /* ─── the water ────────────────────────────────────────────────── */

  function paintGround() {
    ground = doc.createElement('canvas');
    ground.width = canvas.width;
    ground.height = canvas.height;
    var g = ground.getContext('2d');
    g.fillStyle = WATER;
    g.fillRect(0, 0, ground.width, ground.height);
    /* a few very large, very pale washes so the water is not flat */
    var tones = [[150, 196, 190], [176, 206, 214], [196, 216, 196]];
    var i, b, s, x, y;
    g.globalCompositeOperation = 'multiply';
    for (i = 0; i < 6; i++) {
      b = makeBlob(tones[i % tones.length]);
      s = rnd(2.2, 4.2) * Math.max(W, H) / 1200;
      x = rnd(0, W); y = rnd(0, H);
      g.globalAlpha = 0.3;
      g.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR);
      g.rotate(rnd(0, TAU));
      g.drawImage(b.c, -b.half * s * 1.3, -b.half * s, b.half * 2 * s * 1.3, b.half * 2 * s);
    }
  }

  /* The water moves. Over the sheet lies a clear layer drawn by a small
     WebGL shader, the same one the pond uses (js/pond.js): a slow swell that
     lightens the slopes facing the sun and darkens the others, and a net of
     sunlight that shifts and reforms, brighter where the water is ruffled.
     Clouds of deeper and paler water drift through it, and every note sends
     a wave rolling out from where it landed.
     It only adds light and shade; the notes are painted underneath as before. */
  var LIGHT = [
    'precision highp float;',
    'uniform vec3 res;',                              /* css width, css height, device px per css px */
    'uniform float t;',
    'uniform vec4 rings[12];',                        /* a wave from each recent note: x, y, radius, strength */
    'vec2 grad(vec2 i) {',
    '  vec3 p = fract(vec3(i.xyx) * vec3(0.1031, 0.1030, 0.0973));',
    '  p += dot(p, p.yzx + 33.33);',
    '  return fract((p.xx + p.yz) * p.zy) * 2.0 - 1.0;',
    '}',
    'float noise(vec2 p) {',
    '  vec2 i = floor(p), f = fract(p);',
    '  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);',
    '  return mix(mix(dot(grad(i), f), dot(grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),',
    '             mix(dot(grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    'float height(vec2 p, vec2 w) {',
    '  vec2 a = vec2(dot(p, vec2(0.34, 0.94)), dot(p, vec2(0.94, -0.34))) + w;',
    '  vec2 b = vec2(dot(p, vec2(-0.5, 0.87)), dot(p, vec2(0.87, 0.5))) + w * 0.6;',
    '  return noise(vec2(a.x / 120.0 - t * 0.2, a.y / 230.0 + t * 0.05))',
    '       + 0.45 * noise(vec2(b.x / 52.0 - t * 0.34, b.y / 104.0 - t * 0.07) + 31.7);',
    '}',
    'float web(vec2 p, float s) {',
    '  vec2 q = mod(p, 6.2831853) - 250.0, i = q;',
    '  float c = 1.0;',
    '  for (int n = 0; n < 5; n++) {',
    '    float k = s * (1.0 - 3.5 / float(n + 1));',
    '    i = q + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));',
    '    c += 1.0 / length(vec2(q.x / (sin(i.x + k) / 0.005), q.y / (cos(i.y + k) / 0.005)));',
    '  }',
    '  c = 1.17 - pow(c / 5.0, 1.4);',
    '  return pow(abs(c), 8.0);',
    '}',
    'void main() {',
    '  vec2 p = vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z;',
    '  vec2 w = 60.0 * vec2(noise(p / 430.0 + vec2(0.0, t * 0.07)), noise(p / 430.0 + vec2(5.2, -t * 0.06)));',
    '  float h = height(p, w);',
    '  vec2 g = (vec2(height(p + vec2(2.0, 0.0), w), height(p + vec2(0.0, 2.0), w)) - h) * 25.0;',
    /* the waves the notes make: a crest and a trough rolling outward */
    '  float wave = 0.0;',
    '  for (int n = 0; n < 12; n++) {',
    '    vec4 o = rings[n];',
    '    if (o.w <= 0.0) continue;',
    '    float s = (length(p - o.xy) - o.z) / (10.0 + o.z * 0.1);',
    '    wave += sin(s * 2.0) * exp(-s * s * 0.45) * o.w;',
    '  }',
    '  float ruffle = 0.4 + 0.6 * smoothstep(-0.25, 0.3, noise(p / 380.0 + vec2(t * 0.05, 3.7)));',
    '  float net = (web((p + w * 1.4 + g * 9.0) * vec2(0.019, 0.025), t * 0.42 + 23.0) - 0.2) * ruffle * 0.24;',
    /* slow clouds of deeper and paler water, carried along and turning over */
    '  vec2 c = p / 340.0 + w / 300.0;',
    '  float cloud = noise(c + vec2(t * 0.05, -t * 0.035)) + 0.5 * noise(c * 2.1 + vec2(-t * 0.07, t * 0.05) + 9.0);',
    '  float shade = dot(g, vec2(0.7, -0.7)) * 0.06 + net + cloud * 0.13 + wave * 0.16;',   /* lighter above zero, deeper below */
    '  float a = clamp(abs(shade), 0.0, 0.55);',
    '  vec3 tint = shade > 0.0 ? vec3(1.0, 0.985, 0.93) : vec3(0.30, 0.52, 0.56);',
    '  gl_FragColor = vec4(tint * a, a);',
    '}'
  ].join('\n');

  /* returns true if the live water started; otherwise the still tiles below are used */
  function startWater() {
    var c = doc.createElement('canvas'), gl = null, prog, U = {}, px = 1, began = now();
    var still = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return false;
    function shader(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }
    function build() {
      var fine = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      var vs = shader(gl.VERTEX_SHADER, 'attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }');
      var fs = shader(gl.FRAGMENT_SHADER, LIGHT);
      if (!fine || !fine.precision || !vs || !fs) return false;
      prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs);
      gl.bindAttribLocation(prog, 0, 'at');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      U.res = gl.getUniformLocation(prog, 'res');
      U.t = gl.getUniformLocation(prog, 't');
      U.rings = gl.getUniformLocation(prog, 'rings');
      gl.clearColor(0, 0, 0, 0);
      return true;
    }
    if (!build()) return false;

    c.className = 'water-light';
    c.setAttribute('aria-hidden', 'true');
    canvas.parentNode.insertBefore(c, canvas.nextSibling);

    var ok = true;
    c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ok = false; });
    c.addEventListener('webglcontextrestored', function () { ok = build(); size(); });

    function size() {
      var w = win.innerWidth, h = win.innerHeight;
      if (!w || !h || !ok) return;
      px = Math.min(win.devicePixelRatio || 1, 1.5);
      c.width = Math.round(w * px); c.height = Math.round(h * px);
      gl.viewport(0, 0, c.width, c.height);
      gl.uniform3f(U.res, w, c.height / px, px);
    }
    var rings = new Float32Array(48);
    function paint() {
      var n = 0, i, m, age, t = now();
      if (ok) {
        /* the newest notes each send out a wave that widens and dies in three seconds */
        for (i = marks.length - 1; i >= 0 && n < 12 && !still; i--) {
          m = marks[i]; age = t - m.born;
          if (age > 3) continue;
          rings[n * 4] = m.x; rings[n * 4 + 1] = m.y;
          rings[n * 4 + 2] = 16 + 150 * age;
          rings[n * 4 + 3] = Math.pow(1 - age / 3, 1.5) * Math.min(1, age / 0.08) * (m.big || 1);
          n++;
        }
        for (; n < 12; n++) rings[n * 4 + 3] = 0;
        gl.uniform4fv(U.rings, rings);
        gl.uniform1f(U.t, still ? 0 : t - began);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!still) win.requestAnimationFrame(paint);
    }
    win.addEventListener('resize', function () { size(); if (still) paint(); });
    size();
    win.requestAnimationFrame(paint);
    return true;
  }

  /* Without WebGL the water still moves a little: a net of light lies over the
     sheet and drifts. It is painted once onto a small tile that repeats, and
     two copies of it slide slowly past each other (piano-art.css moves them),
     so nothing has to be redrawn while the page is idle. */
  function paintShimmer() {
    var n = 256, c = doc.createElement('canvas'), k, layer;
    if (doc.querySelector('.shimmer')) return;
    c.width = c.height = n;
    var g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data, x, y, i, px, py, ix, iy, v, t = 23;
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) {
        /* the same pattern as the pond's surface (js/pond.js, `web`): it repeats every tile */
        px = x / n * TAU - 250; py = y / n * TAU - 250;
        ix = px; iy = py; v = 1;
        for (i = 0; i < 5; i++) {
          k = t * (1 - 3.5 / (i + 1));
          var nx = px + Math.cos(k - ix) + Math.sin(k + iy);
          iy = py + Math.sin(k - iy) + Math.cos(k + ix);
          ix = nx;
          v += 1 / Math.hypot(px / (Math.sin(ix + k) / 0.005), py / (Math.cos(iy + k) / 0.005));
        }
        v = Math.pow(Math.abs(1.17 - Math.pow(v / 5, 1.4)), 8);
        i = (y * n + x) * 4;
        d[i] = 255; d[i + 1] = 252; d[i + 2] = 240;
        d[i + 3] = clamp((v - 0.2) * 150, 0, 255);
      }
    }
    g.putImageData(img, 0, 0);
    for (k = 0; k < 2; k++) {
      layer = doc.createElement('div');
      layer.className = 'shimmer shimmer-' + (k ? 'b' : 'a');
      layer.setAttribute('aria-hidden', 'true');
      layer.style.backgroundImage = 'url(' + c.toDataURL() + ')';
      canvas.parentNode.insertBefore(layer, canvas.nextSibling);
    }
  }

  function paintGrain() {
    if (!grain) return;
    var n = 110, c = doc.createElement('canvas');
    c.width = c.height = n;
    var g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data, i, v;
    for (i = 0; i < d.length; i += 4) {
      v = Math.random();
      d[i] = d[i + 1] = d[i + 2] = v < 0.5 ? 40 : 255;
      d[i + 3] = Math.random() * 11;
    }
    g.putImageData(img, 0, 0);
    grain.style.backgroundImage = 'url(' + c.toDataURL() + ')';
  }

  function clear() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (ground && ground.width && ground.height) ctx.drawImage(ground, 0, 0);
  }

  function resize() {
    var w = win.innerWidth, h = win.innerHeight;
    var dpr = Math.min(win.devicePixelRatio || 1, 2);
    if (!w || !h) return;                       // not laid out yet (a hidden tab)
    if (w === W && h === H && dpr === DPR) return;
    if (dpr !== DPR) { blobs = {}; kois = {}; pads = {}; lilies = {}; glows = {}; wings = {}; frogs = {}; shade = null; }
    rafts = [];                                 // laid again for the new size
    W = w; H = h; DPR = dpr;
    S = clamp(Math.min(W, H) / 700, 0.78, 1.2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    air.width = canvas.width;
    air.height = canvas.height;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    paintGround();
    clear();
    kick();
  }

  /* ─── the loop: only runs while something is on the water ──────── */

  function now() { return (win.performance && performance.now ? performance.now() : Date.now()) / 1000; }

  function frame() {
    var t = now(), dt = clamp(t - lastT, 0, 0.05), i, m, alive = [];
    lastT = t;
    clear();
    /* the ocarina's lily pads come up onto the water, and sink away when it is put down */
    scene = clamp(scene + (mode === 'ocarina' ? dt : -dt) / 1.4, 0, 1);
    if (aired) {
      sky.setTransform(1, 0, 0, 1, 0, 0);
      sky.clearRect(0, 0, air.width, air.height);
      aired = false;
    }
    if (scene > 0) {
      if (!rafts.length) layRafts();
      stepRafts(dt);
      drawShades(smooth(scene));                 // on the pond's floor, under the moving light
      ctx = sky; aired = true;
      drawRafts(smooth(scene));                  // and the pads themselves over it
      ctx = water;
    }
    for (i = 0; i < marks.length; i++) {
      m = marks[i];
      if (t - m.born < m.life) {
        /* fairies and frogs are over the water; everything else is in it */
        if (m.kind === 'fairy' || m.kind === 'frog') { ctx = sky; aired = true; } else ctx = water;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        draw(m, t - m.born);
        alive.push(m);
      }
    }
    marks = alive;
    [sky, water].forEach(function (c) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    });
    ctx = water;
    if (marks.length || scene > 0 || mode === 'ocarina') win.requestAnimationFrame(frame);
    else running = false;
  }

  function kick() {
    if (running || !(marks.length || scene > 0 || mode === 'ocarina')) return;
    running = true;
    win.requestAnimationFrame(frame);
  }

  /* ─── the sound: a soft, felted piano with the pedal down ──────── */

  var ac = null, bus = null, dry = null, wave = null, reed = null;

  function audio() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume();
      return ac;
    }
    var AC = win.AudioContext || win.webkitAudioContext;
    if (!AC) return null;
    try { ac = new AC(); } catch (e) { return null; }
    /* an iPhone with its ringer switched to silent mutes web audio unless the
       page says it is playing music */
    try { if (win.navigator.audioSession) win.navigator.audioSession.type = 'playback'; } catch (e) { /* older browsers */ }

    var out = ac.createDynamicsCompressor();
    out.threshold.value = -20;
    out.ratio.value = 4;
    out.connect(ac.destination);

    bus = ac.createGain();
    bus.gain.value = 0.55;
    bus.connect(out);

    /* a long, dark room made from fading noise */
    var len = Math.floor(ac.sampleRate * 3.6);
    var buf = ac.createBuffer(2, len, ac.sampleRate), ch, d, i, lp;
    for (ch = 0; ch < 2; ch++) {
      d = buf.getChannelData(ch);
      lp = 0;
      for (i = 0; i < len; i++) {
        lp += ((Math.random() * 2 - 1) - lp) * 0.22;      // soften the hiss
        d[i] = lp * Math.pow(1 - i / len, 3) * 2.4;
      }
    }
    var room = ac.createConvolver();
    room.buffer = buf;
    var send = ac.createGain();
    send.gain.value = 0.5;
    bus.connect(send);
    send.connect(room);
    room.connect(out);

    /* the drums stand nearer: less of the room than the piano has */
    dry = ac.createGain();
    dry.gain.value = 0.5;
    dry.connect(out);
    var nearRoom = ac.createGain();
    nearRoom.gain.value = 0.14;
    dry.connect(nearRoom);
    nearRoom.connect(room);

    /* a few gentle overtones: more bell than hammer */
    var re = new Float32Array([0, 0, 0, 0, 0, 0, 0]);
    var im = new Float32Array([0, 1, 0.42, 0.16, 0.08, 0.035, 0.015]);
    wave = ac.createPeriodicWave(re, im);
    /* an ocarina is nearly a pure tone: the note itself and only a breath of the two above it */
    reed = ac.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.07, 0.13, 0.025, 0.02]));

    ac.onstatechange = flush;
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  /* Phones only let sound begin from a finished tap, not from the finger
     going down (which is when a note is played). So the sound is woken on
     every lift, click and key: it is asked to resume, and a moment of
     silence is played, which some phones need before they will let anything
     through. A phone also puts the sound back to sleep when the page has
     been in the background, or a call came in, so this is done every time
     and not only once.

     A note asked for while the sound is still asleep is not lost: it waits
     (`waiting`), and is played the moment the sound wakes, if that is soon. */
  var waiting = [];

  function flush() {
    var list = waiting, t = Date.now();
    if (!ac || ac.state !== 'running') return;
    waiting = [];
    list.forEach(function (w) { if (t - w.at < 1500) w.run(); });
  }

  /* true if the sound is awake; otherwise `run` is kept for when it is */
  function awake(run) {
    if (ac.state === 'running') return true;
    waiting.push({ at: Date.now(), run: run });
    if (waiting.length > 12) waiting.shift();
    return false;
  }

  function wake() {
    var src, p;
    if (!audio()) return;
    try {
      src = ac.createBufferSource();
      src.buffer = ac.createBuffer(1, 1, 22050);
      src.connect(ac.destination);
      src.start(0);
    } catch (e) { /* nothing to be done */ }
    if (ac.state !== 'running') {
      try { p = ac.resume(); } catch (e) { p = null; }
      if (p && p.then) p.then(flush, function () {});
    } else flush();
  }
  ['pointerup', 'touchend', 'mouseup', 'click', 'keydown'].forEach(function (type) {
    win.addEventListener(type, wake, true);
  });
  doc.addEventListener('visibilitychange', function () { if (doc.hidden) waiting = []; });

  /* A phone must not zoom this page: everything on it is fixed in place, so
     there would be no way to pinch back out. piano-art.css asks for that
     (touch-action); this is for the phones that do not listen. A second tap
     straight after a first, anywhere but on a control, is not allowed to
     zoom, and neither is a pinch. */
  var tapped = 0;
  doc.addEventListener('touchend', function (e) {
    var t = Date.now(), on = e.target && e.target.closest ? e.target.closest('button, a, input, label') : null;
    if (t - tapped < 350 && !on && e.cancelable) e.preventDefault();
    tapped = t;
  }, { passive: false });
  doc.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  /* a note sits left or right in the room, where its mark is on the page */
  function out(node, pan, to) {
    if (pan && ac.createStereoPanner) {
      var sp = ac.createStereoPanner();
      sp.pan.value = pan;
      node.connect(sp);
      sp.connect(to || bus);
    } else {
      node.connect(to || bus);
    }
  }

  function play(midi, pan) {
    if (!audio() || !awake(function () { play(midi, pan); })) return;
    var t = ac.currentTime;
    var f = 440 * Math.pow(2, (midi - 69) / 12);
    var u = clamp((midi - 42) / 45, 0, 1);           // 0 low, 1 high
    var peak = 0.3 - 0.12 * u;
    var tau = 1.5 - 0.9 * u;                         // low notes ring longer
    var end = t + tau * 6;

    var g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.014);
    g.gain.setTargetAtTime(0, t + 0.014, tau);

    var lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(Math.min(f * 5, 5200), t);
    lp.frequency.exponentialRampToValueAtTime(Math.min(f * 2, 2600), t + 1.2);

    var a = ac.createOscillator(), b = ac.createOscillator();
    a.setPeriodicWave(wave);
    b.setPeriodicWave(wave);
    a.frequency.value = f;
    b.frequency.value = f * 1.0028;                  // two strings, a hair apart
    var bg = ac.createGain();
    bg.gain.value = 0.45;

    a.connect(g);
    b.connect(bg);
    bg.connect(g);
    g.connect(lp);
    out(lp, pan);
    a.start(t); b.start(t);
    a.stop(end); b.stop(end);
    a.onended = function () { lp.disconnect(); };
  }

  /* The ocarina: one blown note. It starts with a puff of breath and a pitch
     that rises into tune, wavers a little once it has settled, and goes on
     until it is let go (`stop`), or the breath runs out. Even the shortest
     tap sings for a quarter of a second. */
  var BREATH = 7;        // seconds a held note lasts

  function blow(midi, pan) {
    if (!audio()) return null;
    if (ac.state !== 'running') {
      /* asleep: the note is blown when the sound wakes, and let go at once if its key already has been */
      var late = { stop: function () { late.over = true; hush(late.voice); } };
      awake(function () { late.voice = blow(midi, pan); if (late.over) hush(late.voice); });
      return late;
    }
    var t = ac.currentTime;
    var f = 440 * Math.pow(2, (midi - 69) / 12);
    var u = clamp((midi - 48) / 48, 0, 1);           // 0 low, 1 high
    var peak = 0.38 - 0.18 * u;
    var done = false;

    var body = ac.createGain();
    body.gain.setValueAtTime(0, t);
    body.gain.linearRampToValueAtTime(peak, t + 0.055);
    body.gain.setTargetAtTime(peak * 0.78, t + 0.055, 0.5);

    var o = ac.createOscillator();
    o.setPeriodicWave(reed);
    o.frequency.setValueAtTime(f * 0.982, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08);

    /* the waver comes in once the note has settled */
    var lfo = ac.createOscillator(), depth = ac.createGain();
    lfo.frequency.value = 4.8 + Math.random() * 0.8;
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + 0.28);
    depth.gain.linearRampToValueAtTime(9, t + 1);    // cents either way
    lfo.connect(depth);
    depth.connect(o.detune);

    /* breath: a puff as the note starts, then only a little air under it */
    var air = ac.createBufferSource();
    air.buffer = breath();
    air.loop = true;
    var band = ac.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = Math.min(f * 2, 9000);
    band.Q.value = 0.9;
    var puff = ac.createGain();
    puff.gain.setValueAtTime(0, t);
    puff.gain.linearRampToValueAtTime(peak * 0.3, t + 0.02);
    puff.gain.setTargetAtTime(peak * 0.045, t + 0.025, 0.07);

    var end = ac.createGain();
    end.gain.value = 1;
    o.connect(body);
    body.connect(end);
    air.connect(band);
    band.connect(puff);
    puff.connect(end);
    out(end, pan);
    o.start(t);
    lfo.start(t);
    air.start(t, Math.random() * 0.5);

    function stop() {
      if (done) return;
      done = true;
      win.clearTimeout(timer);
      var at = Math.max(ac.currentTime, t + 0.24);
      end.gain.setValueAtTime(1, at);
      end.gain.setTargetAtTime(0, at, 0.085);
      o.stop(at + 0.8);
      lfo.stop(at + 0.8);
      air.stop(at + 0.8);
      o.onended = function () { end.disconnect(); };
    }
    var timer = win.setTimeout(stop, BREATH * 1000);
    return { stop: stop };
  }

  function hush(voice) { if (voice && voice.stop) voice.stop(); }

  /* ─── beats: the keys as percussion ────────────────────────────── */

  /* which drum each key is: the kit along the home row, the hand percussion
     on the row above (WHITE_KIT and SHARP_KIT, by the keys) */
  var LABEL = {
    kick: 'kick', snare: 'snare', hat: 'hat', open: 'open hat', tomlow: 'tom', tommid: 'tom', tomhigh: 'tom',
    rim: 'rim', clap: 'clap', shaker: 'shaker', bell: 'bell', wood: 'wood', congalow: 'conga', congahigh: 'conga',
    tamb: 'tamb', crash: 'crash'
  };
  var WEIGHT = { kick: 1.6, tomlow: 1.35, tommid: 1.25, tomhigh: 1.15, crash: 1.7, snare: 1.2 };

  function beatOf(key) {
    var drum = key.def.drum;
    return { drum: drum, label: LABEL[drum], size: WEIGHT[drum] || 1 };
  }

  var hiss = null;       // a second of white noise, shared by everything that hisses
  function breath() {
    var n, d, i;
    if (!hiss) {
      n = ac.sampleRate;
      hiss = ac.createBuffer(1, n, n);
      d = hiss.getChannelData(0);
      for (i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    return hiss;
  }
  function noise(t, len) {
    var src = ac.createBufferSource();
    src.buffer = breath();
    src.loop = true;
    src.start(t, Math.random());
    src.stop(t + len + 0.05);
    return src;
  }
  function tone(type, t, len, f0, f1, glide) {
    var o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
    o.start(t);
    o.stop(t + len);
    return o;
  }
  function through(type, freq, q, src) {
    var f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f);
    return f;
  }
  /* shape a sound into a hit: up in `attack`, away in `decay` */
  function strike(node, pan, t, peak, attack, decay) {
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    node.connect(g);
    out(g, pan, dry);
    win.setTimeout(function () { g.disconnect(); }, (t - ac.currentTime + attack + decay + 0.4) * 1000);
  }

  function drum(name, midi, pan) {
    if (!audio() || !awake(function () { drum(name, midi, pan); })) return;
    var t = ac.currentTime, f, b;
    function tom(hz) { strike(tone('sine', t, 0.5, hz * 1.7, hz, 0.09), pan, t, 0.75, 0.003, 0.32); }
    function conga(hz) { strike(tone('sine', t, 0.3, hz * 1.25, hz, 0.03), pan, t, 0.6, 0.002, 0.2); }
    switch (name) {
      case 'kick':
        strike(tone('sine', t, 0.6, 150, 42, 0.11), pan, t, 0.95, 0.003, 0.42);
        strike(tone('triangle', t, 0.1, 320, 70, 0.03), pan, t, 0.3, 0.001, 0.05);
        break;
      case 'snare':
        strike(through('bandpass', 1900, 0.8, noise(t, 0.25)), pan, t, 0.55, 0.002, 0.17);
        strike(tone('triangle', t, 0.15, 200, 140, 0.06), pan, t, 0.35, 0.002, 0.09);
        break;
      case 'hat': strike(through('highpass', 7500, 0.7, noise(t, 0.08)), pan, t, 0.3, 0.001, 0.045); break;
      case 'open': strike(through('highpass', 6500, 0.7, noise(t, 0.4)), pan, t, 0.26, 0.002, 0.32); break;
      case 'tomlow': tom(82); break;
      case 'tommid': tom(110); break;
      case 'tomhigh': tom(147); break;
      case 'clap':
        [0, 0.012, 0.026].forEach(function (d, i) {
          strike(through('bandpass', 1300, 1.2, noise(t + d, 0.2)), pan, t + d, 0.42, 0.001, i < 2 ? 0.02 : 0.16);
        });
        break;
      case 'rim':
        strike(tone('triangle', t, 0.06, 820), pan, t, 0.42, 0.001, 0.035);
        strike(tone('square', t, 0.04, 1750), pan, t, 0.1, 0.001, 0.02);
        break;
      case 'shaker': strike(through('highpass', 5200, 0.7, noise(t, 0.12)), pan, t, 0.24, 0.018, 0.07); break;
      case 'bell':
        b = through('bandpass', 900, 2, tone('square', t, 0.4, 540));
        tone('square', t, 0.4, 805).connect(b);
        strike(b, pan, t, 0.22, 0.002, 0.26);
        break;
      case 'wood': strike(tone('sine', t, 0.1, 1050, 900, 0.03), pan, t, 0.5, 0.001, 0.06); break;
      case 'congalow': conga(196); break;
      case 'congahigh': conga(262); break;
      case 'tamb':
        strike(through('highpass', 8500, 0.7, noise(t, 0.2)), pan, t, 0.22, 0.001, 0.12);
        strike(through('highpass', 8500, 0.7, noise(t + 0.03, 0.15)), pan, t + 0.03, 0.14, 0.001, 0.09);
        break;
      case 'crash': strike(through('highpass', 4200, 0.5, noise(t, 1.3)), pan, t, 0.24, 0.003, 1.1); break;
      default:
        /* a mallet: the key's own note, struck on wood */
        f = 440 * Math.pow(2, (midi - 69) / 12);
        strike(tone('sine', t, 0.9, f), pan, t, 0.5, 0.002, 0.55 - 0.25 * clamp((midi - 42) / 45, 0, 1));
        strike(tone('sine', t, 0.2, f * 4), pan, t, 0.12, 0.001, 0.07);
    }
  }

  /* ─── playing ──────────────────────────────────────────────────── */

  /* shift, or caps lock, makes any key a beat for as long as it is on */
  function drums(e) {
    return mode === 'beats' || e.shiftKey || !!(e.getModifierState && e.getModifierState('CapsLock'));
  }

  /* `beats`: play the key as percussion instead of as a note (true, or the
     beat itself). An ocarina's note is handed back, so it can be let go. */
  function note(key, x, y, beats) {
    var beat = beats === true ? beatOf(key) : beats || null, voice = null;
    resize();                                   // no-op unless the size changed unnoticed
    var pan = clamp((x / W - 0.5) * 1.4, -0.7, 0.7);
    if (beat) drum(beat.drum, key.midi, pan);
    else if (key.midi == null) voice = null;
    else if (mode === 'ocarina') voice = blow(key.midi, pan);
    else play(key.midi, pan);
    spawn(key, x, y, beat);
    kick();
    if (!played) {
      played = true;
      if (hint) hint.classList.add('is-gone');
    }
    return voice;
  }

  /* Notes played together do not land on top of one another: a new one is
     moved off any mark made in the last moment, far enough that they only
     partly overlap. */
  function apart(p, key) {
    var room = 130 * S * key.size, t = now(), tries, i, m, d, near, best, a;
    for (tries = 0; tries < 6; tries++) {
      near = null; best = room;
      for (i = 0; i < marks.length; i++) {
        m = marks[i];
        if (t - m.born > 1.5) continue;
        d = Math.hypot(p[0] - m.x, p[1] - m.y);
        if (d < best) { best = d; near = m; }
      }
      if (!near) break;
      a = best < 1 ? rnd(0, TAU) : Math.atan2(p[1] - near.y, p[0] - near.x) + rnd(-0.5, 0.5);
      p = [clamp(near.x + Math.cos(a) * room * rnd(1, 1.15), 24, W - 24), clamp(near.y + Math.sin(a) * room * rnd(1, 1.15), 60, H - 40)];
    }
    return p;
  }

  /* typing: the keys run left to right across the page, higher octaves
     higher up it, and the sharps a little above their neighbours */
  function homeOf(key) {
    var x = W * (0.14 + 0.72 * key.col / 8);
    var y = H * clamp(0.5 - 0.075 * (key.oct - 4) - (key.def.white ? 0 : 0.06), 0.15, 0.64);
    return [clamp(x + rnd(-0.025, 0.025) * W, 24, W - 24), clamp(y + rnd(-0.04, 0.04) * H, 60, H - 40)];
  }

  /* pointing at the water: white notes only. left to right going up, and the top half an octave higher */
  function keyAt(x, y) {
    var def = whiteKeys[clamp(Math.floor(x / W * whiteKeys.length), 0, whiteKeys.length - 1)];
    return noteOf(def, Math.min(OCT_MAX, octave + (y < H * 0.5 ? 1 : 0)));
  }

  /* while the mouse is moving, typed notes land under it instead of on the
     keyboard's map of the page. a short while after it stops, they go back */
  var FOLLOW = 2.5;
  var mouse = null;    // { x, y, t } of the last mouse move over the page

  win.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    mouse = { x: e.clientX, y: e.clientY, t: now() };
  });
  doc.documentElement.addEventListener('pointerleave', function () { mouse = null; });

  function placeOf(key) {
    if (!mouse || now() - mouse.t > FOLLOW) return homeOf(key);
    var j = 14 * S;
    return [clamp(mouse.x + rnd(-j, j), 0, W), clamp(mouse.y + rnd(-j, j), 0, H)];
  }

  var held = {};       // key code -> the note it is holding (or true), while it is down
  var fingers = {};    // pointer id -> { midi, voice } of the note under it

  function release(code) {
    hush(held[code]);
    delete held[code];
  }

  win.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    /* a number chooses the octave */
    if (/^Digit[1-9]$/.test(e.code)) {
      setOctave(+e.code.charAt(5));
      return;
    }
    /* z, x and c choose what the keys sound */
    if (e.code === 'KeyZ' || e.code === 'KeyX' || e.code === 'KeyC') {
      setMode(e.code === 'KeyZ' ? 'piano' : e.code === 'KeyX' ? 'beats' : 'ocarina');
      return;
    }
    var def = byCode.hasOwnProperty(e.code) ? byCode[e.code] : null;
    if (!def || held[e.code]) return;
    var key = noteOf(def, octave);
    e.preventDefault();
    resize();
    var p = apart(placeOf(key), key);
    held[e.code] = note(key, p[0], p[1], drums(e)) || true;
  });

  win.addEventListener('keyup', function (e) { release(e.code); });

  win.addEventListener('blur', function () {
    Object.keys(held).forEach(release);
    Object.keys(fingers).forEach(function (id) { hush(fingers[id].voice); });
    fingers = {};
  });

  function pointerXY(e) {
    var r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var p = pointerXY(e), key = keyAt(p[0], p[1]);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    e.preventDefault();
    fingers[e.pointerId] = { midi: key.midi, voice: note(key, p[0], p[1], drums(e)) };
  });

  /* drag a finger through the water: each new note it reaches plays, taking over from the last */
  canvas.addEventListener('pointermove', function (e) {
    var f = fingers.hasOwnProperty(e.pointerId) ? fingers[e.pointerId] : null;
    if (!f) return;
    var p = pointerXY(e), key = keyAt(p[0], p[1]);
    if (key.midi === f.midi) return;
    hush(f.voice);
    f.midi = key.midi;
    f.voice = note(key, p[0], p[1], mode === 'beats');
  });

  function lift(e) {
    if (fingers.hasOwnProperty(e.pointerId)) hush(fingers[e.pointerId].voice);
    delete fingers[e.pointerId];
  }
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  /* ─── how to play: the "?" and the sheet it opens ──────────────── */

  var helpBtn = doc.getElementById('help-btn');
  var help = doc.getElementById('help');

  function setHelp(open) {
    if (!help || !helpBtn) return;
    help.hidden = !open;
    helpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    helpBtn.textContent = open ? '×' : '?';
  }

  if (help && helpBtn) {
    helpBtn.addEventListener('click', function () { setHelp(help.hidden); helpBtn.blur(); });
    win.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setHelp(false);
      else if (e.key === '?') setHelp(help.hidden);
    });
    /* playing on the water puts the sheet away; the keys still play while it is open */
    canvas.addEventListener('pointerdown', function () { setHelp(false); });
  }

  /* ─── the keyboard along the bottom ────────────────────────────── */

  /* A piano keyboard lies along the bottom of the page: the nine white keys
     and their sharps. On a computer each key carries the letter that plays
     it above its note, typing lights the key up, it can be clicked, and the
     octaves 1 to 7 are listed above it with the current one marked. On a
     phone or tablet the letters are left off, a finger can slide along the
     keys, and a slider chooses the octave. Beside the octaves (above them on
     a phone) are the three sounds, piano, beats and ocarina, with the one in
     use marked; on a computer each has its letter, z, x or c.
     piano-art.css lays out both. */
  function buildKeys() {
    var touch = win.matchMedia && win.matchMedia('(hover: none) and (pointer: coarse)');
    var SHORT = { snare: 'snr', tomlow: 'tom', tommid: 'tom', tomhigh: 'tom', crash: 'crsh', shaker: 'shk', congalow: 'cga', congahigh: 'cga' };
    var box = doc.createElement('div'), row = doc.createElement('div'), bar = doc.createElement('div');
    var sounds = doc.createElement('div'), nums = doc.createElement('div'), slide = doc.createElement('label');
    var range = doc.createElement('input'), readout = doc.createElement('span');
    var shift = false, down = {}, sung = {}, all = [], byCh = {}, i, b;

    /* the keys show drums while they would play them: in beats, or with shift held */
    function beats() { return mode === 'beats' || shift; }

    function isTouch() { return !!(touch && touch.matches); }

    /* The keys are painted, not drawn: each is a wash with an edge that
       wanders and pigment that took unevenly to the paper. Three filters
       (piano-art.css puts one on each key's wash) bend the outline and thin
       the colour in specks, each a little differently so no two neighbours
       match. */
    (function () {
      var NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.position = 'absolute';
      /* [seed of the edge, seed of the specks, how coarse the specks are, how much they thin the colour] */
      svg.innerHTML = [[3, 8, 0.55, 1.1], [11, 19, 0.55, 1.1], [27, 5, 0.55, 1.1], [41, 13, 0.16, 0.5], [7, 31, 0.16, 0.5]].map(function (f, i) {
        return '<filter id="key-wash-' + i + '" x="-12%" y="-8%" width="124%" height="116%" color-interpolation-filters="sRGB">' +
          '<feTurbulence type="fractalNoise" baseFrequency="0.028 0.05" numOctaves="2" seed="' + f[0] + '" result="warp"/>' +
          '<feDisplacementMap in="SourceGraphic" in2="warp" scale="6" xChannelSelector="R" yChannelSelector="G" result="shape"/>' +
          '<feTurbulence type="fractalNoise" baseFrequency="' + f[2] + '" numOctaves="2" seed="' + f[1] + '" result="grain"/>' +
          '<feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ' + (-f[3]) + ' ' + (1 + f[3] * 0.42).toFixed(2) + '" result="specks"/>' +
          '<feComposite in="shape" in2="specks" operator="in"/>' +
          '</filter>';
      }).join('');
      doc.body.appendChild(svg);
    })();

    /* The ocarina: what the keyboard turns into when the ocarina is the
       sound. The same keys, laid out as its finger holes (piano-art.css): a
       large hole for each white note, a small one above for each sharp.

       Its body is a plump sweet-potato ocarina, round and full at the low
       end and drawn out to a blunt point at the high one, with the
       mouthpiece a rounded hump on its back. It is painted the way the
       resume's river is, a pixel at a time: one wash of blue whose pigment
       lay unevenly, in clouds, gathered deeper toward the underside, and
       dried to a darker line just inside a ragged edge. `BODY` is its outline, in a box 620 wide and 170
       tall that is stretched to the keyboard's own; the hump stands above
       that box, so the painting is a little larger than it. */
    var BODY = 'M96,13 C84,13 70,15 58,19 C24,30 3,60 3,96 C3,142 44,168 108,169 C230,172 380,168 480,140 ' +
      'C560,118 608,100 611,74 C614,50 588,36 552,30 C440,13 340,10 300,12 C276,12 266,2 262,-12 ' +
      'C256,-36 236,-46 200,-46 C164,-46 144,-36 138,-14 C134,2 122,13 96,13 Z';
    var clay = doc.createElement('div'), wash = doc.createElement('canvas'), washed = '';
    clay.className = 'keys-ocarina';
    clay.appendChild(wash);
    box.appendChild(clay);

    function paintOcarina() {
      var bw = box.clientWidth, bh = box.clientHeight;
      var q = (win.devicePixelRatio || 1) > 1 ? 1.5 : 1;
      if (!bw || !bh || washed === bw + 'x' + bh + 'x' + q || !win.Path2D) return;
      washed = bw + 'x' + bh + 'x' + q;
      var sx = bw / 620 * q, sy = bh / 170 * q;             // the outline's units, in pixels of the painting
      var w = Math.ceil(640 * sx), h = Math.ceil(240 * sy);
      var PALE = [124, 152, 224], MID = [54, 78, 170], DEEP = [20, 32, 104];
      var mask = doc.createElement('canvas'), mg, g, img, d, A, B, x, y, dx, dy, p, e, cover, tide, pool, load, bloom, tone, c, n, a;

      /* the shape, and two softened copies of it: how near the edge a point is, closely and broadly */
      mask.width = w; mask.height = h;
      mg = mask.getContext('2d');
      mg.setTransform(sx, 0, 0, sy, 10 * sx, 60 * sy);
      mg.fillStyle = '#fff';
      mg.fill(new win.Path2D(BODY));
      function soft(by) {
        var from = mask, cw = w, ch = h, small, back;
        while (cw > w / by && cw > 8 && ch > 8) {
          cw = Math.ceil(cw / 2); ch = Math.ceil(ch / 2);
          small = doc.createElement('canvas'); small.width = cw; small.height = ch;
          small.getContext('2d').drawImage(from, 0, 0, cw, ch);
          from = small;
        }
        back = doc.createElement('canvas'); back.width = w; back.height = h;
        back.getContext('2d').drawImage(from, 0, 0, w, h);
        return back.getContext('2d').getImageData(0, 0, w, h).data;
      }
      A = soft(8 * q);
      B = soft(32 * q);

      wash.width = w; wash.height = h;
      g = wash.getContext('2d');
      img = g.createImageData(w, h); d = img.data;
      for (y = 0; y < h; y++) {
        dy = y / sy;
        for (x = 0; x < w; x++) {
          p = (y * w + x) * 4;
          if (A[p + 3] < 40) continue;
          dx = x / sx;
          /* a ragged edge: 0.5 is where the wash stops */
          e = A[p + 3] / 255 + (fbm(dx * 0.035 + 3, dy * 0.035 + 7) - 0.5) * 0.2 + (fbm(dx * 0.16 + 20, dy * 0.16 + 20) - 0.5) * 0.07;
          cover = smooth((e - 0.47) / 0.06);
          if (cover <= 0) {
            /* a little colour crept out into the wet paper past it */
            if (e > 0.38) { d[p] = PALE[0]; d[p + 1] = PALE[1]; d[p + 2] = PALE[2]; d[p + 3] = (e - 0.38) / 0.09 * 34; }
            continue;
          }
          tide = Math.exp(-sq((e - 0.575) / 0.045));         // the line pigment dries to at the edge
          pool = 1 - smooth((B[p + 3] / 255 - 0.5) / 0.45);   // and how it gathers toward the edges more widely
          load = fbm(dx * 0.011 + 11, dy * 0.011 * 2.2 + 2);  // clouds of it
          bloom = fbm(dx * 0.03 + 40, dy * 0.03 + 40);
          tone = clamp(0.36 + (load - 0.5) * 1.3 + (bloom - 0.5) * 0.5 + pool * 0.3 + ((dy - 60) / 170 - 0.45) * 0.42 +
                       tide * 0.3, 0, 1);
          c = tone < 0.5 ? mix(PALE, MID, tone * 2) : mix(MID, DEEP, tone * 2 - 1);
          n = (hash(x, y) - 0.5) * 16 + (vnoise(x * 0.6 / q, y * 0.6 / q) - 0.5) * 12;   // grain, and the tooth of the paper
          a = cover * (0.93 + 0.07 * load);
          d[p] = clamp(c[0] + n, 0, 255); d[p + 1] = clamp(c[1] + n, 0, 255); d[p + 2] = clamp(c[2] + n, 0, 255);
          d[p + 3] = a * 255;
        }
      }
      g.putImageData(img, 0, 0);
    }

    allKeys.forEach(function (def) {
      var el = doc.createElement('div'), hole = doc.createElement('span'), cap = doc.createElement('span'), name = doc.createElement('span');
      /* the last sharp has no white key after it: it hangs off the end (and is left off a phone) */
      el.className = 'key ' + (def.white ? 'key-white' : 'key-black') + (def.col > whiteKeys.length - 1 ? ' key-edge' : '');
      el.setAttribute('role', 'button');
      if (!def.white) el.style.left = (def.col + 0.5) / whiteKeys.length * 100 + '%';   // on the join after its white key
      /* its note's own colour, which pools at the foot of the key and floods it when it is played */
      el.style.setProperty('--pig', PIGMENTS[def.semi % 12].join(', '));
      /* the white keys speckle finely; the dark ones only cloud, as a heavy wash does */
      el.style.setProperty('--wash', 'url(#key-wash-' + (def.white ? all.length % 3 : 3 + all.length % 2) + ')');
      el.style.setProperty('--lean', (rnd(-0.5, 0.5)).toFixed(2) + 'deg');
      /* as a hole on the ocarina: its body narrows toward the high end, so the holes
         grow smaller along it, the large ones climb with its lower edge and the small
         ones sink a little with its upper */
      var along = def.col / (whiteKeys.length - 1);
      el.style.setProperty('--f', (def.white ? 0.8 - 0.26 * along : 0.74 - 0.16 * along).toFixed(3));
      if (def.white) el.style.setProperty('--rise', (0.076 + 0.254 * Math.pow(along, 1.6)).toFixed(3));
      else el.style.setProperty('--drop', (0.15 + 0.07 * along * along).toFixed(3));
      el.style.setProperty('--blot', ['47% 53% 50% 50% / 52% 48% 53% 47%', '53% 47% 46% 54% / 48% 54% 46% 52%', '50% 50% 54% 46% / 45% 52% 48% 55%'][all.length % 3]);
      hole.className = 'key-hole';                   // only the ocarina draws it
      cap.className = 'key-cap';
      cap.textContent = def.ch;                      // the computer key that plays it
      name.className = 'key-name';
      hole.appendChild(cap);
      el.appendChild(hole);
      el.appendChild(name);
      el.def = def;
      row.appendChild(el);
      all.push(el);
      byCh[def.ch] = el;
    });

    function label() {
      all.forEach(function (e) {
        var key = noteOf(e.def, octave);
        e.lastChild.textContent = beats() ? SHORT[e.def.drum] || e.def.drum : key.label;
        e.setAttribute('aria-label', (beats() ? LABEL[e.def.drum] : key.label) + ' (' + e.def.ch + ')');
      });
      for (i = 0; i < nums.children.length; i++) {
        nums.children[i].setAttribute('aria-pressed', nums.children[i].value === String(octave) ? 'true' : 'false');
      }
      range.value = octave;
      readout.textContent = 'octave ' + octave;
      for (i = 0; i < sounds.children.length; i++) {
        sounds.children[i].setAttribute('aria-pressed', sounds.children[i].value === mode ? 'true' : 'false');
      }
      box.classList.toggle('is-beats', beats());
      /* the keyboard is an ocarina while the ocarina is the sound */
      box.classList.toggle('is-ocarina', mode === 'ocarina');
      doc.documentElement.classList.toggle('sound-ocarina', mode === 'ocarina');
      if (mode === 'ocarina') paintOcarina();
    }
    function setShift(on) {
      if (on === shift) return;
      shift = on;
      label();
    }

    box.className = 'keys';
    box.setAttribute('aria-label', 'keys');
    row.className = 'keys-row';
    box.appendChild(row);

    /* above the keys: what they sound (piano, beats or ocarina), and the
       octaves (numbers on a computer, a slider on a phone) */
    bar.className = 'keys-bar';
    sounds.className = 'keys-sounds';
    sounds.setAttribute('role', 'group');
    sounds.setAttribute('aria-label', 'sound');
    MODES.forEach(function (m) {
      var word = doc.createElement('button'), letter = doc.createElement('span');
      word.type = 'button';
      word.value = m[0];
      letter.className = 'keys-letter';
      letter.textContent = m[1];                     // the computer key that chooses it
      word.appendChild(letter);
      word.appendChild(doc.createTextNode(m[0]));
      word.setAttribute('aria-label', m[0] + ' (' + m[1] + ')');
      sounds.appendChild(word);
    });
    sounds.addEventListener('click', function (e) {
      var word = e.target && e.target.closest ? e.target.closest('button') : null;
      if (word) { setMode(word.value); word.blur(); }
    });
    onMode = function () {
      /* a held ocarina note does not outlive the ocarina */
      Object.keys(sung).forEach(function (id) { hush(sung[id]); delete sung[id]; });
      label();
    };

    nums.className = 'keys-octaves';
    nums.setAttribute('role', 'group');
    nums.setAttribute('aria-label', 'octave');
    nums.appendChild(doc.createElement('span')).textContent = 'octave';
    for (i = OCT_MIN; i <= OCT_MAX; i++) {
      b = doc.createElement('button');
      b.type = 'button';
      b.value = String(i);
      b.textContent = String(i);
      nums.appendChild(b);
    }
    nums.addEventListener('click', function (e) {
      if (e.target && e.target.value) { setOctave(+e.target.value); e.target.blur(); }
    });

    slide.className = 'keys-slide';
    range.type = 'range';
    range.min = OCT_MIN; range.max = OCT_MAX; range.step = 1;
    range.setAttribute('aria-label', 'octave');
    range.addEventListener('input', function () { setOctave(+range.value); });
    slide.appendChild(readout);
    slide.appendChild(range);

    bar.appendChild(sounds);
    bar.appendChild(nums);
    bar.appendChild(slide);
    onOctave = label;
    label();

    function keyAtPoint(e) {
      var hit = doc.elementFromPoint(e.clientX, e.clientY);
      return hit && hit.closest ? hit.closest('.key') : null;
    }
    /* a key sounds once when it is pressed; an ocarina's note lasts while it is held */
    function press(id, target, e) {
      var was = down[id], key, p;
      if (was === target) return;
      if (was) was.classList.remove('is-down');
      hush(sung[id]);
      delete sung[id];
      down[id] = target;
      if (!target) return;
      target.classList.add('is-down');
      key = noteOf(target.def, octave);
      p = apart(homeOf(key), key);
      /* with a mouse, shift (or caps lock) makes it a beat, as it does when typing */
      if (!isTouch()) setShift(e.shiftKey || !!(e.getModifierState && e.getModifierState('CapsLock')));
      sung[id] = note(key, p[0], p[1], beats());
    }
    row.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { row.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      press(e.pointerId, keyAtPoint(e), e);
    });
    row.addEventListener('pointermove', function (e) {
      if (down.hasOwnProperty(e.pointerId)) press(e.pointerId, keyAtPoint(e), e);
    });
    function lift(e) {
      if (down[e.pointerId]) down[e.pointerId].classList.remove('is-down');
      hush(sung[e.pointerId]);
      delete down[e.pointerId];
      delete sung[e.pointerId];
    }
    row.addEventListener('pointerup', lift);
    row.addEventListener('pointercancel', lift);

    /* typing lights the key it plays, and holding shift shows the drums */
    function typed(e, on) {
      var def = byCode.hasOwnProperty(e.code) ? byCode[e.code] : null, el = def ? byCh[def.ch] : null;
      if (!isTouch()) setShift(e.shiftKey || !!(e.getModifierState && e.getModifierState('CapsLock')));
      if (el && !e.metaKey && !e.ctrlKey && !e.altKey) el.classList.toggle('is-down', on);
    }
    win.addEventListener('keydown', function (e) { typed(e, true); });
    win.addEventListener('keyup', function (e) { typed(e, false); });
    win.addEventListener('blur', function () {
      all.forEach(function (e) { e.classList.remove('is-down'); });
      Object.keys(sung).forEach(function (id) { hush(sung[id]); });
      sung = {}; down = {};
      if (!isTouch()) setShift(false);
    });

    doc.body.appendChild(box);
    doc.body.appendChild(bar);
    win.addEventListener('resize', function () { if (mode === 'ocarina') paintOcarina(); });
  }

  /* ─── start ────────────────────────────────────────────────────── */

  function start() {
    /* the top sheet goes over the water's light and under the paper's grain */
    if (grain && grain.parentNode) grain.parentNode.insertBefore(air, grain);
    else canvas.parentNode.appendChild(air);
    paintGrain();
    if (!startWater()) paintShimmer();
    buildKeys();
    resize();
    win.addEventListener('resize', resize);
    /* the koi and lilies carry pen work: repaint them once the pen's font is in */
    if (doc.fonts && doc.fonts.load) {
      doc.fonts.load("12px 'DM Mono'").then(function () { kois = {}; lilies = {}; wings = {}; frogs = {}; rafts = []; }, function () {});
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})();
