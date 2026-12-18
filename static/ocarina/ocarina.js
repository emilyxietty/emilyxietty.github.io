'use strict';

/*
 * forest ocarina: the make music page again (static/piano-art/), played on an
 * ocarina in a wood instead of a piano over the pond.
 *
 * The keys are the same. One octave and a little more lies on the home row:
 * a to l are the white notes from C up to the D above the next C, and their
 * sharps are on the row above them (w e, t y u, o p). The number keys 1 to 7
 * choose the octave; 5 is where it starts. Holding shift turns the keys into
 * a drum kit, and caps lock keeps it that way. While the mouse is moving,
 * typed notes land (and sound) where it is. Touch and mouse on the wood play
 * the white notes: left to right going up, the top half an octave higher.
 * The ocarina along the bottom shows all of this and can be played: a large
 * hole for each white note, a small one above for each sharp.
 *
 * Unlike the piano, an ocarina is blown: a note sings for as long as its key
 * (or the finger on its hole) is held, and stops when it is let go.
 *
 * The picture is a clearing among trees. A white note is a fairy, a small
 * light in the note's colour with wings, that darts off and wanders upward
 * leaving dust; a sharp opens a blossom that turns as it sinks; every note
 * sends one ring of pen dots out from where it began, and a beat is only its
 * ring, with the drum's name. Everything fades and the wood is left as it was.
 * The wood itself is painted once per size (`paintGround`): washes for the
 * light, the trunks, the leaves overhead and the shrubs, then a little pen
 * work in characters, as the pond is. Over it a small WebGL shader (`LIGHT`)
 * moves shafts of light, mist and drifting motes; without WebGL the wood is
 * simply still.
 */
(function () {
  var doc = document, win = window;
  var canvas = doc.getElementById('paper');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var hint = doc.getElementById('hint');
  var grain = doc.querySelector('.grain');

  var FONT = "'DM Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
  var CREAM = '250,248,226';
  var DEEP = '24,46,36';
  var TAU = Math.PI * 2;

  /* one pigment per note name, the same in every octave and the same as the
     piano's. a sharp takes its note's colour, a little deeper */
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

  /* The keys: nine white notes on the home row, the sharps on the row above
     each sitting after the white key it follows, and a drum for each when
     shift is held. */
  var WHITE_KEYS = 'asdfghjkl';                     // c d e f g a b c d
  var STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14];       // semitones above the octave's c
  var SHARP_KEYS = { w: 0, e: 1, t: 3, y: 4, u: 5, o: 7, p: 8 };   // letter -> the white key it follows
  var WHITE_KIT = ['kick', 'snare', 'hat', 'open', 'tomlow', 'tommid', 'tomhigh', 'clap', 'crash'];
  var SHARP_KIT = { w: 'rim', e: 'shaker', t: 'bell', y: 'wood', u: 'congalow', o: 'congahigh', p: 'tamb' };
  var OCT_MIN = 1, OCT_MAX = 7;
  var octave = 5;        // the octave the home row plays: an ocarina sits high
  var onOctave = null;   // the ocarina on screen asks to be told when it changes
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
     mark, and what it looks like in the wood */
  function noteOf(def, oct) {
    var midi = 12 * (oct + 1) + def.semi, o = Math.floor(midi / 12) - 1;
    return {
      def: def, ch: def.ch, col: def.col, midi: midi, oct: o,
      name: NAMES[midi % 12], label: NAMES[midi % 12] + o,
      pig: midi % 12,
      /* white notes are fairies, sharps are blossoms; low notes are larger */
      kind: def.white ? 'fairy' : 'bloom',
      size: clamp(1 - 0.09 * (o - 3), 0.6, 1.1)
    };
  }

  function setOctave(n) {
    n = clamp(Math.round(n), OCT_MIN, OCT_MAX);
    if (n === octave) return;
    octave = n;
    if (onOctave) onOctave();
  }

  var DPR = 1, W = 0, H = 0, S = 1;
  var ground = null;     // the empty wood, painted once per size
  var marks = [];
  var running = false;
  var played = false;

  /* the wood is painted from a fixed seed, so it is the same wood each time
     the page is resized; everything else is left to chance */
  var rand = Math.random;
  function seeded(s) {
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rnd(a, b) { return a + rand() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(u) { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(a, b, t) {
    return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
  }
  /* an angle brought back to between a half turn either way */
  function turn(a) { return a - TAU * Math.round(a / TAU); }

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

  function makeBlob(col, soft) {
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
    if (soft === true) return { c: c, half: half };
    blobPath(g, half, half, BLOB_R * 0.97, p, 0);
    gr = g.createRadialGradient(half, half, BLOB_R * 0.6, half, half, BLOB_R * 1.15);
    gr.addColorStop(0, rgba(col, 0));
    gr.addColorStop(0.8, rgba(col, 0.13));
    gr.addColorStop(1, rgba(col, 0.2));
    g.fillStyle = gr;
    g.fill();
    return { c: c, half: half };
  }

  /* lay a small painted canvas onto the page: soaked in, laid on top, or as light */
  function stamp(b, x, y, sx, sy, rot, alpha, op) {
    if (alpha <= 0.004) return;
    ctx.globalCompositeOperation = op || 'source-over';
    ctx.globalAlpha = alpha;
    ctx.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(b.c, -b.half * sx, -b.half * sy, b.half * 2 * sx, b.half * 2 * sy);
  }

  /* one pen character, in pale ink. a name gets a dark edge under it so it
     reads over light and leaf alike; dust and rings are left bare */
  function pen(ch, x, y, alpha, size, bare) {
    if (alpha <= 0.004) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.font = (size || 11) + 'px ' + FONT;
    if (!bare) {
      ctx.fillStyle = 'rgba(' + DEEP + ',' + (alpha * 0.55).toFixed(3) + ')';
      ctx.fillText(ch, x + 0.8, y + 0.9);
    }
    ctx.fillStyle = 'rgba(' + CREAM + ',' + alpha.toFixed(3) + ')';
    ctx.fillText(ch, x, y);
  }

  /* ─── a fairy's light, and a blossom ───────────────────────────── */

  var GLOW_R = 64;
  var glows = {}, blooms = {};

  /* a point of light: white at the heart, the note's colour around it */
  function makeGlow(col) {
    var c = doc.createElement('canvas'), R = GLOW_R;
    c.width = c.height = Math.ceil(R * 2 * DPR);
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    var light = mix(col, [255, 255, 255], 0.5);
    var gr = g.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, 'rgba(255,255,246,1)');
    gr.addColorStop(0.06, 'rgba(255,253,232,0.96)');
    gr.addColorStop(0.17, rgba(light, 0.6));
    gr.addColorStop(0.45, rgba(col, 0.2));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, R * 2, R * 2);
    return { c: c, half: R };
  }

  function glowFor(pig) { return glows[pig] || (glows[pig] = makeGlow(PIGMENTS[pig])); }

  /* a five-petalled blossom in the note's colour, on three leaves */
  var BLOOM_R = 56;

  function makeBloom(col) {
    var R = BLOOM_R, half = R * 1.3;
    var c = doc.createElement('canvas');
    c.width = c.height = Math.ceil(half * 2 * DPR);
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    g.translate(half, half);
    var light = mix(col, [255, 252, 244], 0.5), deep = mix(col, [44, 30, 40], 0.3);
    var at = rnd(0, TAU), i, a, gr, layer;

    /* the leaves under it */
    for (i = 0; i < 3; i++) {
      a = at + 0.6 + i * TAU / 3 + rnd(-0.3, 0.3);
      g.save();
      g.rotate(a);
      g.beginPath();
      g.moveTo(R * 0.2, 0);
      g.quadraticCurveTo(R * 0.62, -R * 0.3, R * 1.16, 0);
      g.quadraticCurveTo(R * 0.62, R * 0.3, R * 0.2, 0);
      g.fillStyle = rgba([92, 140, 88], 0.82);
      g.fill();
      g.beginPath();
      g.moveTo(R * 0.3, 0);
      g.lineTo(R * 1.02, 0);
      g.strokeStyle = rgba([36, 70, 50], 0.45);
      g.lineWidth = 0.8;
      g.stroke();
      g.restore();
    }

    /* the petals: a pale wash first, then the colour gathered toward the heart */
    for (layer = 0; layer < 2; layer++) {
      for (i = 0; i < 5; i++) {
        a = at + i / 5 * TAU + rnd(-0.06, 0.06);
        g.save();
        g.rotate(a);
        g.beginPath();
        g.moveTo(R * 0.06, 0);
        g.bezierCurveTo(R * 0.3, -R * 0.4, R * 0.82, -R * 0.34, R * 0.88, 0);
        g.bezierCurveTo(R * 0.82, R * 0.34, R * 0.3, R * 0.4, R * 0.06, 0);
        if (!layer) {
          g.fillStyle = rgba(light, 0.94);
          g.fill();
          g.strokeStyle = rgba(deep, 0.3);
          g.lineWidth = 0.7;
          g.stroke();
        } else {
          gr = g.createLinearGradient(0, 0, R * 0.88, 0);
          gr.addColorStop(0, rgba(deep, 0.75));
          gr.addColorStop(0.4, rgba(col, 0.6));
          gr.addColorStop(1, rgba(col, 0.08));
          g.fillStyle = gr;
          g.fill();
        }
        g.restore();
      }
    }

    /* the heart, and a few pen dots on it */
    gr = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.2);
    gr.addColorStop(0, 'rgba(255,244,188,1)');
    gr.addColorStop(0.7, 'rgba(250,226,140,0.9)');
    gr.addColorStop(1, 'rgba(250,226,140,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, R * 0.2, 0, TAU);
    g.fill();
    g.font = '9px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(96,70,40,0.7)';
    for (i = 0; i < 5; i++) {
      a = i / 5 * TAU + at;
      g.fillText('·', Math.cos(a) * R * 0.09, Math.sin(a) * R * 0.09);
    }
    return { c: c, half: half };
  }

  function pick(cache, id, make, arg) {
    var list = cache[id] || (cache[id] = []);
    if (list.length < 2) { list.push(make(arg)); return list[list.length - 1]; }
    return list[(Math.random() * list.length) | 0];
  }

  /* ─── the marks ────────────────────────────────────────────────── */

  var RING_CHARS = ['·', '·', '·', '.', '.', "'", '°'];
  var DUST = ['·', '·', '.', '*', '+', "'", '°'];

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
      kind: beat ? 'beat' : key.kind, pig: key.pig, ch: beat ? beat.label : key.label,
      x: x, y: y, px: x, py: y, k: k, born: now(), rot: rnd(0, TAU), spin: rnd(-0.4, 0.4), phase: rnd(0, TAU)
    };

    if (m.kind === 'beat') {
      m.life = 4.5;
      m.big = beat.size;
      m.ring = dots(Math.round(14 * beat.size));
    } else if (m.kind === 'fairy') {
      m.life = 9;
      m.glow = glowFor(m.pig);
      m.ring = dots(22);
      m.seen = 0;
      m.drop = 0;
      m.trail = [];
      /* off upward, to one side or the other */
      m.th = -Math.PI / 2 + rnd(-1.25, 1.25);
      m.curve = rnd(-0.3, 0.3);
    } else {
      m.life = 10;
      m.glow = glowFor(m.pig);
      m.b = pick(blooms, m.pig, makeBloom, PIGMENTS[m.pig]);
      m.ring = dots(22);
    }

    marks.push(m);
    if (marks.length > MAX_MARKS) marks.shift();
  }

  /* two pairs of wings, beating: `flap` runs from -1 to 1 */
  function wings(x, y, k, flap, alpha) {
    var L = 21 * k, side;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgb(250,255,244)';
    ctx.strokeStyle = 'rgb(255,255,255)';
    ctx.lineWidth = 0.8;
    for (side = -1; side <= 1; side += 2) {
      ctx.setTransform(DPR * side, 0, 0, DPR, x * DPR, y * DPR);
      ctx.rotate(-0.6 - 0.42 * flap);
      ctx.beginPath();
      ctx.ellipse(L * 0.62, 0, L * 0.6, L * 0.25, 0, 0, TAU);
      ctx.globalAlpha = 0.5 * alpha;
      ctx.fill();
      ctx.globalAlpha = 0.9 * alpha;
      ctx.stroke();
      ctx.setTransform(DPR * side, 0, 0, DPR, x * DPR, y * DPR);
      ctx.rotate(0.5 + 0.3 * flap);
      ctx.beginPath();
      ctx.ellipse(L * 0.42, 0, L * 0.4, L * 0.17, 0, 0, TAU);
      ctx.globalAlpha = 0.4 * alpha;
      ctx.fill();
      ctx.globalAlpha = 0.75 * alpha;
      ctx.stroke();
    }
  }

  function draw(m, t) {
    var lx = m.x, ly = m.y;            // where the note's name is penned
    var i, a, u, s, r, g, dt, v, dart, age, open;

    if (m.kind === 'fairy') {
      /* struck, it darts; then it wanders, always drawn back toward the light above */
      dt = clamp(t - m.seen, 0, 0.05);
      m.seen = t;
      dart = Math.exp(-t / 0.55);
      v = (20 + 200 * dart) * m.k;
      m.th += (m.curve + 1.1 * Math.sin(t * 1.4 + m.phase)) * dt;
      m.th += turn(-Math.PI / 2 - m.th) * 0.5 * dt;
      m.px += Math.cos(m.th) * v * dt;
      m.py += Math.sin(m.th) * v * dt;
      a = fade(t, m.life, 0.25, 0.4);

      /* the dust it sheds hangs a moment and sinks */
      if (t - m.drop > 0.1) {
        m.drop = t;
        m.trail.push({ x: m.px + rnd(-5, 5) * m.k, y: m.py + rnd(-4, 6) * m.k, t: t, ch: DUST[(Math.random() * DUST.length) | 0] });
        if (m.trail.length > 16) m.trail.shift();
      }
      for (i = 0; i < m.trail.length; i++) {
        g = m.trail[i];
        age = t - g.t;
        if (age < 1.6) pen(g.ch, g.x, g.y + age * 9, 0.75 * a * (1 - age / 1.6), 11, true);
      }

      /* its light first, then the wings over it, then the bright body they meet at */
      s = m.k * 0.8 * (1 + 0.07 * Math.sin(t * 5 + m.phase));
      stamp(m.glow, m.px, m.py, s, s, 0, 0.3 * a);
      stamp(m.glow, m.px, m.py, s, s, 0, 0.7 * a, 'lighter');
      wings(m.px, m.py, m.k, Math.sin(t * 30 + m.phase), a);
      stamp(m.glow, m.px, m.py, m.k * 0.3, m.k * 0.3, 0, a);
      lx = m.px;
      ly = m.py + 26 * m.k;

    } else if (m.kind === 'bloom') {
      /* it opens where it was played, then sinks, turning and swaying */
      a = fade(t, m.life, 0.4, 0.5);
      open = easeOut(t / 2.2);
      m.px = m.x + Math.sin(t * 0.8 + m.phase) * 12 * m.k * smooth(t / 2.5);
      m.py = m.y + 7 * t * m.k;
      s = m.k * 0.5 * (0.35 + 0.65 * open);
      stamp(m.glow, m.px, m.py, m.k, m.k, 0, 0.6 * a, 'lighter');
      stamp(m.b, m.px, m.py, s, s, m.rot + m.spin * t * 0.4, a);
      lx = m.px;
      ly = m.py + BLOOM_R * s + 13;
    }

    /* one ring of pen dots going out from where it began */
    if (m.ring) {
      u = t / 4.5;
      if (u < 1) {
        r = m.kind === 'beat' ? (8 + 44 * S * easeOut(u)) * m.big : 62 * m.k * (0.4 + 1.2 * easeOut(u));
        a = 0.6 * Math.pow(1 - u, 1.6) * smooth(t / 0.25);
        for (i = 0; i < m.ring.length; i++) {
          g = m.ring[i];
          pen(g.ch, m.x + Math.cos(g.th) * r, m.y + Math.sin(g.th) * r * 0.94, a * g.w, 11, true);
        }
      }
    }

    /* the name of the note, in pen */
    pen(m.ch, lx, ly, 0.85 * fade(t, m.life, 0.15, 0.55), 12);
  }

  /* ─── the wood ─────────────────────────────────────────────────── */

  var LEAF_CHARS = ['"', "'", ',', 'v', '*', '`', '^'];
  var SUN = [0.47, 0.38];          // where the light comes down, as fractions of the page
  var falls = [];                  // where the brook drops over a stone: [x, y, reach], for the light on it

  /* lay one of the feathered washes (`makeBlob`) into the painting */
  function wash(g, b, x, y, sx, sy, rot, alpha, op) {
    g.globalCompositeOperation = op || 'multiply';
    g.globalAlpha = alpha;
    g.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR);
    if (rot) g.rotate(rot);
    g.drawImage(b.c, -b.half * sx, -b.half * sy, b.half * 2 * sx, b.half * 2 * sy);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.globalAlpha = 1;
  }

  /* mist has no edge at all: a pale breath that thins away to nothing */
  function makeMist(col) {
    var c = doc.createElement('canvas'), R = 96;
    c.width = c.height = R * 2;
    var g = c.getContext('2d'), gr = g.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, rgba(col, 0.6));
    gr.addColorStop(0.5, rgba(col, 0.28));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, R * 2, R * 2);
    return { c: c, half: R };
  }

  /* one side of a shape, drawn through its points as a soft curve */
  function along(g, P, back) {
    var n = P.length - 1, i, a, b;
    if (back) for (i = n - 1; i >= 0; i--) { a = P[i + 1]; b = P[i]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    else for (i = 1; i <= n; i++) { a = P[i - 1]; b = P[i]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    g.lineTo(P[back ? 0 : n][0], P[back ? 0 : n][1]);
  }

  /* a stroke that thins along a bent line, in a couple of coats: a limb, a root */
  function taper(g, pts, w0, w1, col, alpha) {
    var n = pts.length - 1, coat, i, a, b, dx, dy, d, hw, L, R;
    for (coat = 0; coat < 2; coat++) {
      L = []; R = [];
      for (i = 0; i <= n; i++) {
        a = pts[Math.max(0, i - 1)]; b = pts[Math.min(n, i + 1)];
        dx = b[0] - a[0]; dy = b[1] - a[1]; d = Math.hypot(dx, dy) || 1;
        hw = Math.max(0.5, (w0 + (w1 - w0) * i / n) * 0.5 * (1 + 0.12 * Math.sin(i * 2.3 + coat)) + rnd(-0.5, 0.5));
        L.push([pts[i][0] - dy / d * hw, pts[i][1] + dx / d * hw]);
        R.push([pts[i][0] + dy / d * hw, pts[i][1] - dx / d * hw]);
      }
      g.beginPath();
      g.moveTo(L[0][0], L[0][1]);
      along(g, L);
      g.lineTo(R[n][0], R[n][1]);
      along(g, R, true);
      g.closePath();
      g.fillStyle = rgba(col, alpha);
      g.fill();
    }
  }

  /* A limb of an old tree. It never runs straight: it wanders, its end lifts
     toward the light, it forks once or twice, and moss hangs from it. */
  function limb(g, x, y, ang, len, w, col, alpha, forks, moss) {
    var n = 9, pts = [[x, y]], angs = [ang], bend = rnd(-0.16, 0.16), a = ang, px = x, py = y, i, k;
    for (i = 1; i <= n; i++) {
      a += bend + rnd(-0.34, 0.34);
      a += turn(-Math.PI / 2 - a) * 0.12;
      px += Math.cos(a) * len / n; py += Math.sin(a) * len / n;
      pts.push([px, py]);
      angs.push(a);
    }
    taper(g, pts, w, w * 0.06, col, alpha);
    for (k = 0; k < forks * 2; k++) {
      i = 2 + ((rand() * 6) | 0);
      limb(g, pts[i][0], pts[i][1], angs[i] + (k % 2 ? 1 : -1) * rnd(0.5, 1), len * rnd(0.35, 0.6), w * (1 - i / n) * 0.7 + 1, col, alpha, forks - 1, moss);
    }
    if (moss) {
      g.fillStyle = rgba(moss, 0.5);
      for (k = 0; k < 4; k++) {
        i = 1 + ((rand() * n) | 0);
        g.fillRect(pts[i][0] + rnd(-3, 3), pts[i][1], rnd(1, 2.2), rnd(10, 40) * S);
      }
    }
  }

  /* An old tree: a trunk that wavers on its way up out of the page and
     spreads into roots at the foot, with limbs. Every part is laid on in thin
     coats that darken what is under them, as washes do. `rim` is the pale
     edge left on the side that faces the light. */
  function oldTree(g, x, foot, w, lean, col, alpha, limbs, rim, moss) {
    var n = 10, top = -30, h = foot - top, p0 = rnd(0, TAU), p1 = rnd(0, TAU);
    var coat, i, u, y, cx, hw, L, R, side, pts, reach;
    g.globalCompositeOperation = 'multiply';
    for (coat = 0; coat < 3; coat++) {
      L = []; R = [];
      for (i = 0; i <= n; i++) {
        u = i / n;                                   // 0 at the foot, 1 at the top
        y = foot - h * u;
        cx = x + lean * h * u + w * 0.24 * Math.sin(u * 3.1 + p0) + rnd(-1, 1);
        hw = w * 0.5 * (0.72 + 0.28 * (1 - u) + 1.1 * Math.pow(1 - u, 6)) * (1 + 0.1 * Math.sin(u * 9 + p1)) + rnd(-0.8, 0.8);
        L.push([cx - hw, y]);
        R.push([cx + hw, y]);
      }
      g.beginPath();
      g.moveTo(L[0][0], L[0][1]);
      along(g, L);
      g.lineTo(R[n][0], R[n][1]);
      along(g, R, true);
      g.closePath();
      g.fillStyle = rgba(col, alpha * 0.5);
      g.fill();
    }
    /* pigment gathers where a wash stops: a darker line at the edge */
    g.strokeStyle = rgba(col, alpha * 0.3);
    g.lineWidth = 1.4;
    g.stroke();
    /* roots, feeling their way out over the ground */
    for (i = 0; i < 4; i++) {
      side = i % 2 ? 1 : -1;
      reach = w * rnd(0.9, 1.9);
      pts = [[x + side * w * 0.25, foot - w * rnd(0.3, 0.6)], [x + side * (w * 0.5 + reach * 0.3), foot - w * 0.12],
             [x + side * (w * 0.5 + reach * 0.7), foot + rnd(0, 4)], [x + side * (w * 0.5 + reach), foot + rnd(3, 9)]];
      taper(g, pts, w * 0.32, w * 0.05, col, alpha * 0.5);
    }
    for (i = 0; i < limbs; i++) {
      u = rnd(0.36, 0.86);
      y = foot - h * u;
      side = (i + (x < SUN[0] * W ? 0 : 1)) % 2 ? -1 : 1;
      limb(g, x + lean * h * u + side * w * 0.2, y, side > 0 ? rnd(-0.9, -0.3) : Math.PI + rnd(0.3, 0.9),
           Math.min(w * rnd(2.6, 4.6), W * 0.26), Math.min(w * 0.3, 17 * S), col, alpha * 0.5, 1, moss);
    }
    /* the light left along one side */
    if (rim) {
      side = x < SUN[0] * W ? R : L;
      g.globalCompositeOperation = 'source-over';
      g.beginPath();
      g.moveTo(side[2][0], side[2][1]);
      for (i = 3; i <= n; i++) g.lineTo(side[i][0], side[i][1]);
      g.lineCap = 'round';
      g.strokeStyle = rgba(rim, 0.1);
      g.lineWidth = Math.max(3, w * 0.34);
      g.stroke();
      g.strokeStyle = rgba(rim, 0.16);
      g.lineWidth = Math.max(1.5, w * 0.12);
      g.stroke();
      g.globalCompositeOperation = 'multiply';
    }
  }

  /* loose leaves about a point: mostly dark touches, a few that catch the
     light, and some pen marks among them */
  function sprinkle(g, x, y, spread, n) {
    var i, a, d, lit;
    for (i = 0; i < n; i++) {
      a = rnd(0, TAU); d = Math.sqrt(rand()) * spread;
      lit = rand() < 0.22;
      g.globalCompositeOperation = lit ? 'source-over' : 'multiply';
      g.fillStyle = lit ? rgba([196, 224, 120], rnd(0.25, 0.5)) : rgba([22, 92, 80], rnd(0.3, 0.6));
      g.beginPath();
      g.ellipse(x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d * 0.8, rnd(3, 7) * S, rnd(1.4, 3) * S, rnd(0, TAU), 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.font = '11px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (i = 0; i < n * 0.3; i++) {
      a = rnd(0, TAU); d = Math.sqrt(rand()) * spread;
      g.fillStyle = rand() < 0.35 ? 'rgba(' + CREAM + ',' + rnd(0.18, 0.4).toFixed(2) + ')' : 'rgba(' + DEEP + ',' + rnd(0.3, 0.55).toFixed(2) + ')';
      g.fillText(LEAF_CHARS[(rand() * LEAF_CHARS.length) | 0], x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d * 0.8);
    }
  }

  /* a stone: grey-blue washes, deep shade gathered at its foot, and moss over
     the top that catches the light */
  function rock(g, x, y, r, moss) {
    var p = [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], i, gr;
    g.save();
    g.translate(x, y);
    g.scale(1, 0.76);
    g.globalCompositeOperation = 'source-over';
    for (i = 0; i < 3; i++) {
      blobPath(g, rnd(-1, 1), rnd(-1, 1), r * (1 - i * 0.05), p, 0.03);
      g.fillStyle = rgba([82, 124, 132], 0.6);
      g.fill();
    }
    g.globalCompositeOperation = 'multiply';
    blobPath(g, 0, 0, r, p, 0);
    gr = g.createLinearGradient(0, -r * 0.5, 0, r);
    gr.addColorStop(0, 'rgba(20,60,80,0)');
    gr.addColorStop(1, 'rgba(14,44,66,0.9)');
    g.fillStyle = gr;
    g.fill();
    g.globalCompositeOperation = 'source-over';
    blobPath(g, -r * 0.06, -r * 0.4, r * 0.68, [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], 0.05);
    g.fillStyle = rgba(moss, 0.7);
    g.fill();
    blobPath(g, -r * 0.2, -r * 0.62, r * 0.36, [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], 0.05);
    g.fillStyle = 'rgba(206,226,120,0.55)';             // where the sun lies on the moss
    g.fill();
    g.restore();
    g.font = '10px ' + FONT;
    g.fillStyle = 'rgba(' + DEEP + ',0.5)';
    g.fillText(rand() < 0.5 ? '.' : ',', x + rnd(-0.4, 0.4) * r, y + rnd(0, 0.3) * r);
  }

  /* a fern leaf at the very front, laid on dark */
  function frond(g, x, y, len, rot, col, alpha) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.5, -len * 0.26, len, 0);
    g.quadraticCurveTo(len * 0.5, len * 0.26, 0, 0);
    g.fillStyle = rgba(col, alpha);
    g.fill();
    g.restore();
  }

  /* points along a bowed line from a to b, wandering a little: `sag` is how
     far its middle drops (or, below zero, rises) */
  function arc(a, b, sag, n, wander) {
    var pts = [], i, u;
    for (i = 0; i <= n; i++) {
      u = i / n;
      pts.push([a[0] + (b[0] - a[0]) * u + rnd(-wander, wander),
                a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * sag + rnd(-wander, wander)]);
    }
    return pts;
  }

  /* moss, or sunlight, lying along the back of a limb: soft touches with no edge */
  function mossAlong(g, pts, up, size, sprite, alpha) {
    var i, p, q, k;
    for (i = 0; i < pts.length - 1; i++) {
      p = pts[i]; q = pts[i + 1];
      for (k = 0; k < 3; k++) {
        wash(g, sprite, p[0] + (q[0] - p[0]) * (k / 3) + rnd(-3, 3), p[1] + (q[1] - p[1]) * (k / 3) - up * rnd(0.8, 1.2),
             size * rnd(0.9, 1.5) / 96, size * rnd(0.45, 0.7) / 96, rnd(-0.2, 0.2), alpha * rnd(0.7, 1), 'source-over');
      }
    }
  }

  /* creepers hanging from a line of points: thin threads with a leaf here and there */
  function vines(g, pts, n, lo, hi, col) {
    var i, k, p, x, y, len, sway;
    for (i = 0; i < n; i++) {
      p = pts[1 + ((rand() * (pts.length - 2)) | 0)];
      x = p[0] + rnd(-8, 8); y = p[1]; len = rnd(lo, hi); sway = rnd(-10, 10);
      g.globalCompositeOperation = 'multiply';
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + sway, y + len * 0.5, x + sway * 0.4, y + len);
      g.strokeStyle = rgba(col, 0.75);
      g.lineWidth = rnd(0.9, 2);
      g.lineCap = 'round';
      g.stroke();
      for (k = 0; k < len / 14; k++) {
        g.fillStyle = rgba(col, rnd(0.45, 0.8));
        g.beginPath();
        g.ellipse(x + sway * 0.7 * Math.sin(k / (len / 14) * Math.PI) + rnd(-3, 3), y + rnd(0.1, 1) * len, rnd(2, 4.5) * S, rnd(1.2, 2.2) * S, rnd(0, TAU), 0, TAU);
        g.fill();
      }
    }
    g.globalCompositeOperation = 'source-over';
  }

  /* The wood is painted the way a watercolour is: the paper is left pale
     where the light comes in, and everything else is washes laid over one
     another until they are dark.

     It is seen from inside the dark, looking out. Far off, a gap in the
     trees is full of pale blue-green light, with a spire of rock standing in
     the haze. Round that gap the wood closes like the mouth of a cave: old
     trunks to either side, and one great bough reaching right across the
     top, hung with creepers. The shade is blue-green, never black; the sun
     touches only edges, a gold line down the side of a trunk and along the
     top of the bough, and the moss on the stones. A tree lies fallen across
     the middle distance, gone over to moss, and below it a brook comes down
     between boulders into still water that holds the light of the gap. */
  function paintGround() {
    ground = doc.createElement('canvas');
    ground.width = canvas.width;
    ground.height = canvas.height;
    var g = ground.getContext('2d');
    var keep = rand, i, n, u, edge, x, y, s, gr, b, a, L, R, hw, pts, k;
    rand = seeded(23);

    var wide = clamp(W / 900, 0.6, 1.5);
    var sx = SUN[0] * W, sy = SUN[1] * H;
    var GOLD = [240, 228, 150];
    var mossLit = makeMist([128, 190, 98]), sunLit = makeMist([226, 236, 140]);
    falls = [];

    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.fillStyle = '#b4e2d8';
    g.fillRect(0, 0, W, H);
    gr = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * 0.46);
    gr.addColorStop(0, 'rgba(240,255,250,0.98)');
    gr.addColorStop(0.35, 'rgba(196,242,232,0.6)');
    gr.addColorStop(1, 'rgba(170,230,222,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);

    /* in the gap, far off: a spire of rock, pale in the haze, creepers down its face */
    var mist = makeMist([226, 250, 244]);
    g.globalCompositeOperation = 'multiply';
    for (b = 0; b < 3; b++) {
      x = sx + W * 0.03; s = Math.min(W * 0.12, 120);
      g.beginPath();
      g.moveTo(x - s * 0.95 + rnd(-4, 4), H * 0.68);
      g.lineTo(x - s * 0.8 + rnd(-4, 4), H * 0.5);
      g.lineTo(x - s * 0.5 + rnd(-4, 4), H * 0.42);
      g.lineTo(x - s * 0.42 + rnd(-4, 4), H * 0.27);
      g.lineTo(x - s * 0.1 + rnd(-4, 4), H * 0.17);
      g.lineTo(x + s * 0.22 + rnd(-4, 4), H * 0.2);
      g.lineTo(x + s * 0.34 + rnd(-4, 4), H * 0.33);
      g.lineTo(x + s * 0.62 + rnd(-4, 4), H * 0.4);
      g.lineTo(x + s * 0.7 + rnd(-4, 4), H * 0.54);
      g.lineTo(x + s * 1.0 + rnd(-4, 4), H * 0.68);
      g.closePath();
      gr = g.createLinearGradient(0, H * 0.17, 0, H * 0.68);
      gr.addColorStop(0, 'rgba(96,176,186,0.26)');
      gr.addColorStop(0.6, 'rgba(90,170,178,0.42)');
      gr.addColorStop(1, 'rgba(90,170,178,0)');
      g.fillStyle = gr;
      g.fill();
    }
    for (i = 0; i < 9; i++) {                           // the seams in the rock
      x = sx + W * 0.03 + rnd(-0.7, 0.7) * s; y = H * rnd(0.24, 0.5);
      g.fillStyle = 'rgba(96,170,176,0.22)';
      g.fillRect(x, y, rnd(1.5, 4), H * rnd(0.04, 0.14));
    }
    vines(g, [[sx - s * 0.4, H * 0.24], [sx - s * 0.1, H * 0.2], [sx + s * 0.3, H * 0.24], [sx + s * 0.6, H * 0.36]], 7, 30 * S, 120 * S, [120, 190, 176]);
    wash(g, mist, sx, H * 0.6, 3.4 * Math.max(wide, 0.95), 1.1 * wide, 0, 0.6, 'source-over');

    /* the shade of the wood: deep blue-green washes all round, the gap left in their midst */
    var deep = [[30, 112, 110], [38, 126, 96], [34, 92, 124], [28, 106, 102]].map(function (c) { return makeBlob(c, true); });
    n = Math.round(clamp(W * H / 20000, 28, 76));
    for (i = 0; i < n; i++) {
      a = rnd(0, TAU); u = rnd(0.5, 1.15);
      x = sx + Math.cos(a) * u * W * 0.6; y = sy + Math.sin(a) * u * H * 0.6;
      s = rnd(1.3, 2.6) * wide;
      wash(g, deep[i % deep.length], x, y, s * 1.2, s, rnd(0, TAU), rnd(0.7, 1));
    }
    g.globalCompositeOperation = 'multiply';
    gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(24,100,100,0.5)');
    gr.addColorStop(0.38, 'rgba(60,150,140,0.06)');
    gr.addColorStop(0.62, 'rgba(40,134,112,0.25)');
    gr.addColorStop(1, 'rgba(18,84,92,0.7)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);

    /* thin trees standing in the light of the gap */
    n = Math.round(clamp(W / 90, 4, 14));
    for (i = 0; i < n; i++) {
      u = (i + rnd(0.1, 0.9)) / n;
      oldTree(g, u * W, H * rnd(0.6, 0.67), rnd(8, 16) * S, rnd(-0.04, 0.04), [104, 180, 170], 0.5, 1);
    }
    /* curtains of light coming down through it */
    for (i = 0; i < 5; i++) {
      x = sx + rnd(-0.16, 0.16) * W; s = rnd(10, 34) * wide;
      gr = g.createLinearGradient(0, 0, 0, H * 0.7);
      gr.addColorStop(0, 'rgba(236,255,248,0)');
      gr.addColorStop(0.35, 'rgba(236,255,248,0.2)');
      gr.addColorStop(1, 'rgba(236,255,248,0)');
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - s, 0); g.lineTo(x + s, 0); g.lineTo(x + s * 1.6 - W * 0.03, H * 0.7); g.lineTo(x - s * 1.6 - W * 0.03, H * 0.7);
      g.closePath();
      g.fill();
    }
    for (i = 0; i < 4; i++) {
      wash(g, mist, sx + rnd(-0.25, 0.25) * W, H * rnd(0.5, 0.66), rnd(2.6, 4) * Math.max(wide, 0.95), rnd(0.6, 1) * wide, 0, rnd(0.3, 0.5), 'source-over');
    }

    /* older trees nearer, to either side of the gap */
    n = Math.round(clamp(W / 150, 4, 10));
    for (i = 0; i < n; i++) {
      u = (i + rnd(0.15, 0.85)) / n;
      if (Math.abs(u - SUN[0]) < 0.15) continue;
      oldTree(g, u * W, H * rnd(0.66, 0.73), rnd(24, 40) * S, rnd(-0.04, 0.04), [48, 136, 122], 0.8, 2, GOLD, [70, 150, 110]);
    }

    /* the floor: moss, in blue shade toward the front */
    g.globalCompositeOperation = 'multiply';
    gr = g.createLinearGradient(0, H * 0.6, 0, H);
    gr.addColorStop(0, 'rgba(60,150,110,0)');
    gr.addColorStop(0.3, 'rgba(48,140,102,0.45)');
    gr.addColorStop(1, 'rgba(18,88,96,0.75)');
    g.fillStyle = gr;
    g.fillRect(0, H * 0.6, W, H * 0.4);
    var mossy = [[60, 152, 92], [44, 128, 96], [120, 184, 88]].map(makeBlob);
    for (i = 0; i < 14 * wide; i++) {
      wash(g, mossy[i % mossy.length], rnd(0, W), H * rnd(0.68, 0.96), rnd(0.7, 1.5) * wide, rnd(0.2, 0.42) * wide, rnd(-0.1, 0.1), rnd(0.4, 0.7));
    }

    var stone = [72, 150, 92];

    /* a tree that fell long ago, lying across the way: moss along its back, in the sun */
    pts = arc([W * 0.1, H * 0.69], [W * 0.66, H * 0.68], -H * 0.022, 9, 1.5);
    g.globalCompositeOperation = 'multiply';
    taper(g, pts, 40 * S, 9 * S, [30, 100, 100], 0.7);
    taper(g, pts, 40 * S, 9 * S, [30, 100, 100], 0.5);
    mossAlong(g, pts.slice(0, 9), 12 * S, 34 * S, mossLit, 0.75);
    mossAlong(g, pts.slice(2, 8), 17 * S, 22 * S, sunLit, 0.5);
    rock(g, pts[9][0] + 6 * S, pts[9][1] + 6 * S, 20 * S, stone);
    vines(g, pts, 7, 8 * S, 30 * S, [26, 96, 84]);
    for (b = 0; b < 6; b++) frond(g, pts[2][0] + rnd(-6, 6), pts[2][1] - 16 * S, rnd(22, 40) * S, -Math.PI / 2 + rnd(-1.1, 1.1), b % 3 ? [70, 150, 96] : [176, 214, 110], 0.8);

    /* a brook, coming down from under it between boulders */
    var bed = [[0.47, 0.7, 0.008], [0.5, 0.735, 0.014], [0.455, 0.775, 0.022], [0.49, 0.815, 0.05], [0.47, 0.87, 0.11], [0.46, 0.96, 0.17], [0.45, 1.06, 0.2]];
    L = []; R = [];
    for (i = 0; i < bed.length; i++) {
      L.push([(bed[i][0] - bed[i][2]) * W, bed[i][1] * H]);
      R.push([(bed[i][0] + bed[i][2]) * W, bed[i][1] * H]);
    }
    n = bed.length - 1;
    g.globalCompositeOperation = 'source-over';
    for (b = 0; b < 2; b++) {
      g.beginPath();
      g.moveTo(L[0][0], L[0][1]);
      along(g, L);
      g.lineTo(R[n][0], R[n][1]);
      along(g, R, true);
      g.closePath();
      /* still water at the front, holding the light of the gap */
      gr = g.createLinearGradient(0, H * 0.7, 0, H);
      gr.addColorStop(0, 'rgba(226,252,244,' + (b ? 0.4 : 0.8) + ')');
      gr.addColorStop(0.3, 'rgba(150,228,220,' + (b ? 0.45 : 0.85) + ')');
      gr.addColorStop(0.62, 'rgba(70,170,180,' + (b ? 0.45 : 0.85) + ')');
      gr.addColorStop(1, 'rgba(20,90,120,' + (b ? 0.5 : 0.9) + ')');
      g.fillStyle = gr;
      g.fill();
    }
    g.font = '11px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (i = 0; i < 26; i++) {                          // the light lying on the still water
      u = rnd(0.5, 1); k = Math.min(n - 1, Math.floor(u * n));
      g.fillStyle = 'rgba(' + CREAM + ',' + rnd(0.25, 0.6).toFixed(2) + ')';
      g.fillText(rand() < 0.7 ? '~' : '-', (bed[k][0] + rnd(-0.8, 0.8) * bed[k][2]) * W, (bed[k][1] + rnd(0, 0.05)) * H);
    }
    for (i = 1; i < 4; i++) {
      x = bed[i][0] * W; y = bed[i][1] * H; hw = bed[i][2] * W;
      s = (12 + hw) * (0.85 + 0.4 * rand());
      rock(g, x - hw - s * 0.7, y + rnd(-2, 6), s, stone);
      rock(g, x + hw + s * 0.75, y + rnd(-4, 4), s * rnd(0.75, 1.1), stone);
      g.globalCompositeOperation = 'source-over';
      for (b = 0; b < 5; b++) {
        g.fillStyle = 'rgba(244,255,250,' + rnd(0.5, 0.9).toFixed(2) + ')';
        g.fillRect(x + rnd(-0.8, 0.8) * hw, y - 4, rnd(1, 2), rnd(9, 20) * S);
      }
      for (b = 0; b < 4; b++) {
        g.fillStyle = 'rgba(' + CREAM + ',' + rnd(0.45, 0.85).toFixed(2) + ')';
        g.fillText(['~', "'", '°', '.', ':'][(rand() * 5) | 0], x + rnd(-1.1, 1.1) * hw, y + rnd(10, 24) * S);
      }
      falls.push([x, y + 8 * S, 16 + hw * 1.4]);
    }
    /* the great stones of the floor, rounded and mossed over, larger toward the front */
    for (i = 0; i < 12 * wide; i++) {
      u = rand();
      if (Math.abs(u - 0.47) < 0.13) continue;
      y = rnd(0.72, 0.93);
      rock(g, u * W, H * y, rnd(20, 44) * S * (0.5 + (y - 0.72) * 3.6), stone);
    }

    /* the trees that make the mouth of the cave: one to the left, vast, and one to
       the right whose great bough crosses the whole of the top */
    oldTree(g, W * 0.17, H * 0.9, clamp(W * 0.13, 70, 150), 0.02, [30, 100, 102], 0.9, 2, GOLD, [60, 140, 100]);
    oldTree(g, W * 0.86, H * 0.88, clamp(W * 0.1, 56, 120), -0.035, [30, 100, 102], 0.9, 1, GOLD, [60, 140, 100]);
    pts = arc([W * 1.04, H * 0.36], [W * 0.12, H * 0.15], -H * 0.17, 14, 4);
    g.globalCompositeOperation = 'multiply';
    taper(g, pts, 84 * S, 12 * S, [28, 98, 100], 0.75);
    taper(g, pts, 84 * S, 12 * S, [28, 98, 100], 0.55);
    limb(g, pts[5][0], pts[5][1], Math.PI + 0.5, W * 0.16, 20 * S, [28, 98, 100], 0.6, 1, [60, 140, 100]);
    limb(g, pts[9][0], pts[9][1], Math.PI * 0.72, W * 0.13, 14 * S, [28, 98, 100], 0.6, 1, [60, 140, 100]);
    g.globalCompositeOperation = 'source-over';
    mossAlong(g, pts.slice(1, 12), 22 * S, 54 * S, mossLit, 0.7);
    mossAlong(g, pts.slice(3, 10), 30 * S, 30 * S, sunLit, 0.5);
    vines(g, pts, Math.round(16 * wide), 30 * S, 170 * S, [18, 84, 80]);

    /* moss on the feet of the great trees, catching a little light */
    for (i = 0; i < 10 * wide; i++) {
      wash(g, mossy[i % mossy.length], rnd(0, W), H * rnd(0.8, 0.94), rnd(0.5, 1) * wide, rnd(0.14, 0.26) * wide, rnd(-0.1, 0.1), rnd(0.3, 0.5), 'source-over');
    }

    /* the leaves overhead: washes, thin over the gap and heavy in the corners */
    var leafy = [[20, 92, 80], [30, 116, 76], [20, 76, 96], [50, 136, 80]].map(makeBlob);
    n = Math.round(clamp(W / 24, 22, 64));
    for (i = 0; i < n; i++) {
      u = rand(); edge = Math.abs(u - SUN[0]) * 2;
      x = u * W; y = H * rnd(-0.08, 0.02 + 0.3 * edge * edge);
      s = rnd(0.7, 1.5) * wide;
      wash(g, leafy[i % leafy.length], x, y, s * 1.35, s, rnd(0, TAU), rnd(0.55, 0.85));
      sprinkle(g, x + rnd(-40, 40) * s, y + BLOB_R * s * rnd(0.3, 0.85), 80 * s, 20);
    }

    /* at the very front: the dark we are looking out of, and ferns along the bottom */
    for (i = 0; i < 2; i++) {
      x = i ? Math.max(W * 0.975, W - 26) : Math.min(W * 0.02, 20);
      oldTree(g, x, H + 30, clamp(W * 0.1, 64, 132), i ? -0.012 : 0.012, [26, 88, 98], 0.85, 1, null, [50, 124, 96]);
    }
    n = Math.round(clamp(W / 30, 12, 50));
    for (i = 0; i < n; i++) {
      u = (i + rnd(0, 1)) / n; edge = Math.abs(u - 0.5) * 2;
      x = u * W; s = rnd(46, 88) * S * (0.75 + 0.6 * edge);
      g.globalCompositeOperation = 'multiply';
      for (b = 0; b < 5; b++) frond(g, x + rnd(-14, 14), H + 8, s * rnd(0.7, 1.2), -Math.PI / 2 + rnd(-1, 1), [18, 76, 80], 0.7);
      if (rand() < 0.4) {
        g.globalCompositeOperation = 'source-over';
        frond(g, x + rnd(-14, 14), H + 8, s * rnd(0.6, 0.9), -Math.PI / 2 + rnd(-0.8, 0.8), [110, 186, 110], 0.45);
      }
    }
    sprinkle(g, W * 0.5, H * 0.97, W * 0.42, 30);

    /* the dark closes in at the edges */
    g.globalCompositeOperation = 'multiply';
    gr = g.createRadialGradient(sx, sy, Math.min(W, H) * 0.3, sx, sy, Math.max(W, H) * 0.8);
    gr.addColorStop(0, 'rgba(18,76,90,0)');
    gr.addColorStop(1, 'rgba(18,76,90,0.42)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';

    finish(g);
    rand = keep;
  }

  /* What makes it paint and not drawing. Back-runs, where wet colour crept
     into a drying wash and left a pale bloom with a hard rim; a few flicked
     spots; then every edge bleeds a little into its neighbour, as wet washes
     do; and last the pigment is made to lie unevenly, in clouds and in
     grain, the way it settles into paper. */
  function finish(g) {
    var w = ground.width, h = ground.height, i, k, c, q, img, d, n, v;
    var bloom = [[214, 240, 232], [196, 232, 214], [226, 240, 206]].map(function (col) { return makeBlob(col); });
    for (i = 0; i < 12; i++) {
      wash(g, bloom[i % bloom.length], rnd(0, W), rnd(0, H), rnd(0.3, 0.9), rnd(0.25, 0.7), rnd(0, TAU), rnd(0.1, 0.22), 'soft-light');
    }
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (i = 0; i < 70; i++) {
      g.globalCompositeOperation = i % 3 ? 'multiply' : 'source-over';
      g.fillStyle = i % 3 ? rgba([20, 84, 88], rnd(0.2, 0.5)) : rgba([222, 244, 226], rnd(0.2, 0.5));
      g.beginPath();
      g.arc(rnd(0, W), rnd(0, H), rnd(0.6, 2.4) * S, 0, TAU);
      g.fill();
    }

    /* bleed: the whole painting, softened, laid half over itself */
    k = Math.max(2, Math.round(3.5 * DPR));
    c = doc.createElement('canvas');
    c.width = Math.ceil(w / k); c.height = Math.ceil(h / k);
    q = c.getContext('2d');
    q.imageSmoothingEnabled = true;
    q.drawImage(ground, 0, 0, c.width, c.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true;
    g.globalAlpha = 0.5;
    g.drawImage(c, 0, 0, w, h);

    /* granulation: coarse clouds, then finer ones, lightening here and deepening there */
    [[90, 0.42], [24, 0.2]].forEach(function (lay) {
      c = doc.createElement('canvas');
      c.width = Math.ceil(W / lay[0]) + 2; c.height = Math.ceil(H / lay[0]) + 2;
      q = c.getContext('2d');
      img = q.createImageData(c.width, c.height); d = img.data;
      for (n = 0; n < d.length; n += 4) {
        v = 70 + rand() * 130;
        d[n] = d[n + 1] = d[n + 2] = v; d[n + 3] = 255;
      }
      q.putImageData(img, 0, 0);
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = lay[1];
      g.drawImage(c, 1, 1, c.width - 2, c.height - 2, 0, 0, w, h);
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /* The wood moves. Over the painting lies a clear layer drawn by a small
     WebGL shader: shafts of light that lean and shift as the leaves above
     them do, mist that drifts along the floor, the shade of leaves passing
     over, motes of light rising through the air, and a ring of light out
     from every note. It only adds light and shade; the notes are painted
     underneath as before. */
  var LIGHT = [
    'precision highp float;',
    'uniform vec3 res;',                              /* css width, css height, device px per css px */
    'uniform float t;',
    'uniform vec4 rings[12];',                        /* a ring from each recent note: x, y, radius, strength */
    'uniform vec3 falls[5];',                         /* where the brook drops over a stone: x, y, reach */
    'vec2 grad(vec2 i) {',
    '  vec3 p = fract(vec3(i.xyx) * vec3(0.1031, 0.1030, 0.0973));',
    '  p += dot(p, p.yzx + 33.33);',
    '  return fract((p.xx + p.yz) * p.zy) * 2.0 - 1.0;',
    '}',
    'float hash(vec2 i) {',
    '  vec3 p = fract(vec3(i.xyx) * 0.1031);',
    '  p += dot(p, p.yzx + 33.33);',
    '  return fract((p.x + p.y) * p.z);',
    '}',
    'float noise(vec2 p) {',
    '  vec2 i = floor(p), f = fract(p);',
    '  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);',
    '  return mix(mix(dot(grad(i), f), dot(grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),',
    '             mix(dot(grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    /* motes: one to a cell of a grid that slides upward, each twinkling at its own pace */
    'float motes(vec2 p, float cell, float rise, float seed) {',
    '  vec2 q = p + vec2(sin(t * 0.11 + seed) * 34.0, t * rise);',
    '  vec2 id = floor(q / cell), f = fract(q / cell);',
    '  float h = hash(id + seed);',
    '  vec2 o = 0.25 + 0.5 * vec2(hash(id + 3.1 + seed), hash(id + 7.7 + seed));',
    '  o += 0.07 * vec2(sin(t * 0.7 + h * 40.0), cos(t * 0.5 + h * 31.0));',
    '  float r = length((f - o) * cell);',
    '  float tw = 0.5 + 0.5 * sin(t * (0.7 + 1.6 * hash(id + 1.3 + seed)) + h * 60.0);',
    '  return step(h, 0.45) * tw * tw * (exp(-r * r / 2.6) + 0.3 * exp(-r * r / 55.0));',
    '}',
    'void main() {',
    '  vec2 p = vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z;',
    /* shafts of light from above the clearing, fanning down and fading before the floor */
    '  vec2 d = p - vec2(res.x * 0.5, -res.y * 0.55);',
    '  float ang = atan(d.x, d.y);',
    '  float ray = noise(vec2(ang * 8.0 + 3.0, t * 0.05)) + 0.6 * noise(vec2(ang * 21.0, 4.0 - t * 0.08));',
    '  ray = smoothstep(0.02, 0.7, ray) * exp(-ang * ang * 9.0);',
    '  ray *= 1.0 - smoothstep(res.y * 0.75, res.y * 1.45, length(d));',
    /* mist drifting along the floor */
    '  vec2 c = p / 300.0;',
    '  float mist = noise(c + vec2(t * 0.035, 0.0)) + 0.5 * noise(c * 2.3 + vec2(-t * 0.05, t * 0.02) + 9.0);',
    '  mist *= smoothstep(res.y * 0.3, res.y * 0.72, p.y) * (1.0 - smoothstep(res.y * 0.82, res.y, p.y));',
    /* the shade of leaves moving over everything */
    '  float dap = noise(p / 130.0 + vec2(t * 0.05, t * 0.03)) + 0.5 * noise(p / 52.0 - vec2(t * 0.06, 0.0) + 7.0);',
    /* the notes: a ring of light widening from each */
    '  float wave = 0.0;',
    '  for (int n = 0; n < 12; n++) {',
    '    vec4 o = rings[n];',
    '    if (o.w <= 0.0) continue;',
    '    float s = (length(p - o.xy) - o.z) / (11.0 + o.z * 0.1);',
    '    wave += exp(-s * s * 0.5) * o.w;',
    '  }',
    /* the brook: threads of light running down where it falls */
    '  float brook = 0.0;',
    '  for (int n = 0; n < 5; n++) {',
    '    vec3 f = falls[n];',
    '    if (f.z <= 0.0) continue;',
    '    vec2 q = (p - f.xy) / vec2(f.z, f.z * 1.5);',
    '    brook += exp(-dot(q, q) * 2.2) * smoothstep(0.1, 0.5, noise(vec2(p.x * 0.45, p.y * 0.09 - t * 2.4)));',
    '  }',
    '  float dust = motes(p, 118.0, 7.0, 0.0) + motes(p, 74.0, 12.0, 17.0) * 0.7;',
    '  float shade = ray * 0.34 + mist * 0.12 + dap * 0.1 + wave * 0.22;',   /* lighter above zero, deeper below */
    '  float lit = clamp(max(shade, 0.0) + dust * 0.9 + brook * 0.55, 0.0, 0.9);',
    '  float dim = clamp(-shade, 0.0, 0.4) * (1.0 - lit);',
    '  gl_FragColor = vec4(vec3(0.88, 1.0, 0.93) * lit + vec3(0.03, 0.17, 0.24) * dim, lit + dim);',
    '}'
  ].join('\n');

  /* returns true if the moving light started; otherwise the wood is left still */
  function startLight() {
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
      U.falls = gl.getUniformLocation(prog, 'falls');
      gl.clearColor(0, 0, 0, 0);
      return true;
    }
    if (!build()) return false;

    c.className = 'wood-light';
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
    var rings = new Float32Array(48), drops = new Float32Array(15);
    function paint() {
      var n = 0, i, m, age, t = now();
      if (ok) {
        /* the newest notes each send out a ring that widens and dies in three seconds */
        for (i = marks.length - 1; i >= 0 && n < 12 && !still; i--) {
          m = marks[i]; age = t - m.born;
          if (age > 3) continue;
          rings[n * 4] = m.x; rings[n * 4 + 1] = m.y;
          rings[n * 4 + 2] = 14 + 130 * age;
          rings[n * 4 + 3] = Math.pow(1 - age / 3, 1.5) * Math.min(1, age / 0.08) * (m.big || 1);
          n++;
        }
        for (; n < 12; n++) rings[n * 4 + 3] = 0;
        gl.uniform4fv(U.rings, rings);
        for (i = 0; i < 5; i++) {
          m = falls[i];
          drops[i * 3] = m ? m[0] : 0; drops[i * 3 + 1] = m ? m[1] : 0; drops[i * 3 + 2] = m && !still ? m[2] : 0;
        }
        gl.uniform3fv(U.falls, drops);
        gl.uniform1f(U.t, still ? 40 : 40 + t - began);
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

  function paintGrain() {
    if (!grain) return;
    var n = 110, c = doc.createElement('canvas');
    c.width = c.height = n;
    var g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data, i, v;
    for (i = 0; i < d.length; i += 4) {
      v = Math.random();
      d[i] = d[i + 1] = d[i + 2] = v < 0.5 ? 40 : 255;
      d[i + 3] = Math.random() * 15;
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

  function resize(again) {
    var w = win.innerWidth, h = win.innerHeight;
    var dpr = Math.min(win.devicePixelRatio || 1, 2);
    if (!w || !h) return;                       // not laid out yet (a hidden tab)
    if (again !== true && w === W && h === H && dpr === DPR) return;
    if (dpr !== DPR) { glows = {}; blooms = {}; }
    W = w; H = h; DPR = dpr;
    S = clamp(Math.min(W, H) / 700, 0.78, 1.2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    paintGround();
    clear();
    kick();
  }

  /* ─── the loop: only runs while something is in the air ────────── */

  function now() { return (win.performance && performance.now ? performance.now() : Date.now()) / 1000; }

  function frame() {
    var t = now(), i, m, alive = [];
    clear();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < marks.length; i++) {
      m = marks[i];
      if (t - m.born < m.life) { draw(m, t - m.born); alive.push(m); }
    }
    marks = alive;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (marks.length) win.requestAnimationFrame(frame);
    else { running = false; clear(); }
  }

  function kick() {
    if (running || !marks.length) return;
    running = true;
    win.requestAnimationFrame(frame);
  }

  /* ─── the sound: a clay ocarina, blown softly among trees ──────── */

  var ac = null, bus = null, dry = null, wave = null, hiss = null;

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
    bus.gain.value = 0.5;
    bus.connect(out);

    /* the air of the wood: a long, soft echo made from fading noise */
    var len = Math.floor(ac.sampleRate * 3.2);
    var buf = ac.createBuffer(2, len, ac.sampleRate), ch, d, i, lp;
    for (ch = 0; ch < 2; ch++) {
      d = buf.getChannelData(ch);
      lp = 0;
      for (i = 0; i < len; i++) {
        lp += ((Math.random() * 2 - 1) - lp) * 0.25;      // soften the hiss
        d[i] = lp * Math.pow(1 - i / len, 3) * 2.4;
      }
    }
    var room = ac.createConvolver();
    room.buffer = buf;
    var send = ac.createGain();
    send.gain.value = 0.42;
    bus.connect(send);
    send.connect(room);
    room.connect(out);

    /* the drums stand nearer: less of the echo than the ocarina has */
    dry = ac.createGain();
    dry.gain.value = 0.5;
    dry.connect(out);
    var nearRoom = ac.createGain();
    nearRoom.gain.value = 0.14;
    dry.connect(nearRoom);
    nearRoom.connect(room);

    /* an ocarina is nearly a pure tone: the note itself and only a breath of
       the two above it */
    var re = new Float32Array([0, 0, 0, 0, 0, 0]);
    var im = new Float32Array([0, 1, 0.07, 0.13, 0.025, 0.02]);
    wave = ac.createPeriodicWave(re, im);

    /* a second of white noise, shared by the breath and everything that hisses */
    var n = ac.sampleRate;
    hiss = ac.createBuffer(1, n, n);
    d = hiss.getChannelData(0);
    for (i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;

    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  /* Phones only let sound begin from a finished tap, not from the finger
     going down (which is when a note is played), so the first tap would
     otherwise wake nothing and every note after it would be silent. Wake the
     sound again on each lift, click and key: a phone also puts it back to
     sleep when the page has been in the background. */
  function wake() {
    if (audio() && ac.state !== 'running') ac.resume();
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (type) {
    win.addEventListener(type, wake, true);
  });

  /* a note sits left or right in the wood, where its mark is on the page */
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

  /* One blown note. It starts with a puff of breath and a pitch that rises
     into tune, wavers a little once it has settled, and goes on until it is
     let go (`stop`), or the breath runs out. Even the shortest tap sings for
     a quarter of a second. */
  var BREATH = 7;        // seconds a held note lasts

  function play(midi, pan) {
    if (!audio()) return null;
    var t = ac.currentTime;
    var f = 440 * Math.pow(2, (midi - 69) / 12);
    var u = clamp((midi - 48) / 48, 0, 1);           // 0 low, 1 high
    var peak = 0.38 - 0.18 * u;
    var done = false;

    var tone = ac.createGain();
    tone.gain.setValueAtTime(0, t);
    tone.gain.linearRampToValueAtTime(peak, t + 0.055);
    tone.gain.setTargetAtTime(peak * 0.78, t + 0.055, 0.5);

    var o = ac.createOscillator();
    o.setPeriodicWave(wave);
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
    air.buffer = hiss;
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
    o.connect(tone);
    tone.connect(end);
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

  /* ─── beats: with shift held the keys are percussion ───────────── */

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

  function noise(t, len) {
    var src = ac.createBufferSource();
    src.buffer = hiss;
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
    if (!audio()) return;
    var t = ac.currentTime, b;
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
    }
  }

  /* ─── playing ──────────────────────────────────────────────────── */

  /* `beats`: play the key as percussion instead of as a note (true, or the
     beat itself). A blown note is handed back so it can be let go. */
  function note(key, x, y, beats) {
    var beat = beats === true ? beatOf(key) : beats || null, voice = null;
    resize();                                   // no-op unless the size changed unnoticed
    var pan = clamp((x / W - 0.5) * 1.4, -0.7, 0.7);
    if (beat) drum(beat.drum, key.midi, pan);
    else if (key.midi != null) voice = play(key.midi, pan);
    spawn(key, x, y, beat);
    kick();
    if (!played) {
      played = true;
      if (hint) hint.classList.add('is-gone');
    }
    return voice;
  }

  function hush(voice) { if (voice && voice.stop) voice.stop(); }

  /* Notes played together do not land on top of one another: a new one is
     moved off any mark made in the last moment. */
  function apart(p, key) {
    var room = 84 * S * key.size, t = now(), tries, i, m, d, near, best, a;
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
      p = [clamp(near.x + Math.cos(a) * room * rnd(1, 1.15), 24, W - 24), clamp(near.y + Math.sin(a) * room * rnd(1, 1.15), 70, H - 40)];
    }
    return p;
  }

  /* typing: the keys run left to right across the page, higher octaves
     higher up it, and the sharps a little above their neighbours */
  function homeOf(key) {
    var x = W * (0.16 + 0.68 * key.col / 8);
    var y = H * clamp(0.52 - 0.075 * (key.oct - 5) - (key.def.white ? 0 : 0.06), 0.2, 0.62);
    return [clamp(x + rnd(-0.025, 0.025) * W, 24, W - 24), clamp(y + rnd(-0.04, 0.04) * H, 70, H - 40)];
  }

  /* pointing at the wood: white notes only. left to right going up, and the top half an octave higher */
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

  var held = {};       // key code -> the note it is sounding (or true, for a beat)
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
    var def = byCode.hasOwnProperty(e.code) ? byCode[e.code] : null;
    if (!def || held[e.code]) return;
    var key = noteOf(def, octave);
    e.preventDefault();
    resize();
    var p = apart(placeOf(key), key);
    /* shift makes it a beat; caps lock keeps the drums out until it is turned off */
    held[e.code] = note(key, p[0], p[1], e.shiftKey || !!(e.getModifierState && e.getModifierState('CapsLock'))) || true;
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
    fingers[e.pointerId] = {
      midi: key.midi,
      voice: note(key, p[0], p[1], e.shiftKey || !!(e.getModifierState && e.getModifierState('CapsLock')))
    };
  });

  /* drag a finger through the wood: each new note it reaches takes over from the last */
  canvas.addEventListener('pointermove', function (e) {
    var f = fingers.hasOwnProperty(e.pointerId) ? fingers[e.pointerId] : null;
    if (!f) return;
    var p = pointerXY(e), key = keyAt(p[0], p[1]);
    if (key.midi === f.midi) return;
    hush(f.voice);
    f.midi = key.midi;
    f.voice = note(key, p[0], p[1]);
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
    /* playing in the wood puts the sheet away; the ocarina still plays while it is open */
    canvas.addEventListener('pointerdown', function () { setHelp(false); });
  }

  /* ─── the ocarina along the bottom ─────────────────────────────── */

  /* A clay ocarina lies along the bottom of the page. It has a large hole
     for each of the nine white notes and a small one above for each sharp,
     set between the two notes it sits between. On a computer each hole
     carries the letter that plays it and its note is written under it,
     typing lights the hole, it can be clicked, and the octaves 1 to 7 are
     listed above with the current one marked. On a phone or tablet the
     letters are left off, a finger can slide along the holes, a slider
     chooses the octave, and the word "beats" turns the holes into the drum
     kit, since there is no shift to hold. ocarina.css lays out both. */
  function buildKeys() {
    var touch = win.matchMedia && win.matchMedia('(hover: none) and (pointer: coarse)');
    var SHORT = { snare: 'snr', tomlow: 'tom', tommid: 'tom', tomhigh: 'tom', crash: 'crsh', shaker: 'shk', congalow: 'cga', congahigh: 'cga' };
    var box = doc.createElement('div'), row = doc.createElement('div'), bar = doc.createElement('div');
    var mode = doc.createElement('button'), nums = doc.createElement('div'), slide = doc.createElement('label');
    var range = doc.createElement('input'), readout = doc.createElement('span');
    var beats = false, down = {}, sung = {}, all = [], byCh = {}, i, b;

    function isTouch() { return !!(touch && touch.matches); }

    /* The body: a sweet-potato ocarina, full at one end and drawn out to a
       point at the other, with its mouthpiece standing up from the gap
       between the sharps. It is painted as the rest of the page is: a pale
       under-wash, then cobalt laid over it that took unevenly, thinner in
       places and gathered darker along the edge, with an outline that
       wanders (the filters do that). It is one stretched drawing;
       ocarina.css sets the holes on it. */
    var BODY = 'M40,6 C200,-2 420,0 570,14 C596,17 613,28 613,44 C613,62 590,80 540,92 C420,119 240,129 110,127 C40,126 4,100 4,64 C4,28 18,8 40,6 Z';
    var MOUTH = 'M184,16 L189,-22 Q212,-29 235,-22 L240,16 Z';
    box.innerHTML = '<svg class="keys-body" viewBox="0 0 620 130" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<linearGradient id="oc-wash-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5566cc"/><stop offset="0.5" stop-color="#3d4bb4"/><stop offset="1" stop-color="#2c3794"/></linearGradient>' +
      /* the edge wanders */
      '<filter id="oc-edge" x="-4%" y="-40%" width="108%" height="170%" color-interpolation-filters="sRGB">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.014 0.035" numOctaves="2" seed="5" result="warp"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="warp" scale="5" xChannelSelector="R" yChannelSelector="G"/>' +
      '</filter>' +
      /* the edge wanders, and the pigment lies in clouds and specks */
      '<filter id="oc-wash" x="-4%" y="-40%" width="108%" height="170%" color-interpolation-filters="sRGB">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.014 0.035" numOctaves="2" seed="5" result="warp"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="warp" scale="5" xChannelSelector="R" yChannelSelector="G" result="shape"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="3" seed="9" result="cloud"/>' +
      '<feColorMatrix in="cloud" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.85 1.36" result="thin"/>' +
      '<feComposite in="shape" in2="thin" operator="in" result="washed"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="14" result="grain"/>' +
      '<feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.5 1.2" result="specks"/>' +
      '<feComposite in="washed" in2="specks" operator="in"/>' +
      '</filter>' +
      '</defs>' +
      '<g filter="url(#oc-edge)">' +
      '<g transform="translate(212 12) rotate(-7) scale(1.3) translate(-212 -12)"><path d="' + MOUTH + '" fill="#c3cdee"/></g>' +
      '<path d="' + BODY + '" fill="#c3cdee"/>' +
      '</g>' +
      '<g filter="url(#oc-wash)">' +
      '<g transform="translate(212 12) rotate(-7) scale(1.3) translate(-212 -12)">' +
      '<path d="' + MOUTH + '" fill="url(#oc-wash-fill)"/>' +
      '<rect x="187.6" y="-12" width="48.8" height="9" fill="#d9deea"/>' +
      '<path d="M196,-7.5 l4,-4 4,4 -4,4z M208,-7.5 l4,-4 4,4 -4,4z M220,-7.5 l4,-4 4,4 -4,4z" fill="#6e7a96" opacity="0.5"/>' +
      '</g>' +
      '<path d="' + BODY + '" fill="url(#oc-wash-fill)"/>' +
      /* where the wash dried last: deeper underneath, and a dark line round the rim */
      '<path d="M10,84 C36,116 84,127 110,127 C240,129 420,119 540,92 C572,84 598,70 609,54 C588,76 520,92 400,105 C260,118 88,120 10,84 Z" fill="#1c2478" opacity="0.4"/>' +
      '<path d="' + BODY + '" fill="none" stroke="#1c2478" stroke-width="2.5" opacity="0.45"/>' +
      /* and where a wet brush lifted a little of it off again */
      '<ellipse cx="190" cy="38" rx="150" ry="16" fill="#eef1ff" opacity="0.16"/>' +
      '</g>' +
      '</svg>';

    allKeys.forEach(function (def) {
      var el = doc.createElement('div'), hole = doc.createElement('span'), cap = doc.createElement('span'), name = doc.createElement('span');
      /* the last sharp has no white note after it: it sits at the very end (and is left off a phone) */
      el.className = 'key ' + (def.white ? 'key-white' : 'key-black') + (def.col > whiteKeys.length - 1 ? ' key-edge' : '');
      el.setAttribute('role', 'button');
      if (!def.white) el.style.left = (def.col + 0.5) / whiteKeys.length * 100 + '%';   // between its two neighbours
      /* its note's own colour: the light that comes out of the hole when it is played */
      el.style.setProperty('--pig', PIGMENTS[def.semi % 12].join(', '));
      /* the body narrows toward the high end, so the holes grow smaller along it,
         the large ones climb with its lower edge and the small ones sink a little with its upper */
      var along = def.col / (whiteKeys.length - 1);
      if (def.white) {
        el.style.setProperty('--f', (0.74 - 0.2 * along).toFixed(3));
        el.style.setProperty('--rise', (0.085 + 0.215 * Math.pow(along, 1.6)).toFixed(3));
      } else {
        el.style.setProperty('--f', (0.72 - 0.15 * along).toFixed(3));
        el.style.setProperty('--drop', (0.085 + 0.06 * along).toFixed(3));
      }
      hole.className = 'key-hole';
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
        e.lastChild.textContent = beats ? SHORT[e.def.drum] || e.def.drum : key.label;
        e.setAttribute('aria-label', (beats ? LABEL[e.def.drum] : key.label) + ' (' + e.def.ch + ')');
      });
      for (i = 0; i < nums.children.length; i++) {
        nums.children[i].setAttribute('aria-pressed', nums.children[i].value === String(octave) ? 'true' : 'false');
      }
      range.value = octave;
      readout.textContent = 'octave ' + octave;
    }
    function setBeats(on) {
      if (on === beats) return;
      beats = on;
      mode.setAttribute('aria-pressed', on ? 'true' : 'false');
      box.classList.toggle('is-beats', on);
      label();
    }

    box.className = 'keys';
    box.setAttribute('aria-label', 'ocarina');
    row.className = 'keys-row';
    box.appendChild(row);

    /* above the ocarina: the octaves (numbers on a computer, a slider on a
       phone), and the word that turns the holes into drums */
    bar.className = 'keys-bar';
    mode.type = 'button';
    mode.className = 'keys-mode';
    mode.textContent = 'beats';
    mode.setAttribute('aria-pressed', 'false');
    mode.addEventListener('click', function () { setBeats(!beats); });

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

    bar.appendChild(mode);
    bar.appendChild(nums);
    bar.appendChild(slide);
    onOctave = label;
    label();

    function keyAtPoint(e) {
      var hit = doc.elementFromPoint(e.clientX, e.clientY);
      return hit && hit.closest ? hit.closest('.key') : null;
    }
    /* a finger on a hole sounds it for as long as it stays there */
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
      if (!isTouch()) setBeats(e.shiftKey || !!(e.getModifierState && e.getModifierState('CapsLock')));
      sung[id] = note(key, p[0], p[1], beats);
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

    /* typing lights the hole it plays, and holding shift shows the drums */
    function typed(e, on) {
      var def = byCode.hasOwnProperty(e.code) ? byCode[e.code] : null, el = def ? byCh[def.ch] : null;
      if (!isTouch()) setBeats(e.shiftKey || !!(e.getModifierState && e.getModifierState('CapsLock')));
      if (el && !e.metaKey && !e.ctrlKey && !e.altKey) el.classList.toggle('is-down', on);
    }
    win.addEventListener('keydown', function (e) { typed(e, true); });
    win.addEventListener('keyup', function (e) { typed(e, false); });
    win.addEventListener('blur', function () {
      all.forEach(function (e) { e.classList.remove('is-down'); });
      Object.keys(sung).forEach(function (id) { hush(sung[id]); });
      sung = {}; down = {};
      if (!isTouch()) setBeats(false);
    });

    doc.body.appendChild(box);
    doc.body.appendChild(bar);
  }

  /* ─── start ────────────────────────────────────────────────────── */

  function start() {
    paintGrain();
    startLight();
    buildKeys();
    resize();
    win.addEventListener('resize', resize);
    /* the wood and the blossoms carry pen work: repaint them once the pen's font is in */
    if (doc.fonts && doc.fonts.load) {
      doc.fonts.load("12px 'DM Mono'").then(function () { blooms = {}; resize(true); }, function () {});
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})();
