'use strict';

/*
 * The paintings for the photo booth (pages/photobooth.html): the koi, the wash
 * of water the booth shows before the camera is on, the wet edge round every
 * picture, and the red mark that is the shutter.
 *
 * The koi is the one from the make music page (static/piano-art/piano-art.js),
 * which is the pond's (js/pond.js). The lily and the bubble are not used at
 * the moment: the booth makes only fish for now.
 */
(function (win) {
  var doc = document;
  var FONT = "'DM Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
  var TAU = Math.PI * 2;
  var DPR = 2.4;                                   // painted large: they are photographed

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sq(v) { return v * v; }
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* a square canvas, `half` from the middle to each edge */
  function sheet(half) {
    var c = doc.createElement('canvas');
    c.width = c.height = Math.ceil(half * 2 * DPR);
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    return { c: c, g: g, half: half };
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

  /* every koi is the same ivory fish; only its markings carry the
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
     and fins, a fuller one for the body, its colour as markings on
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
    g.fillStyle = rgba(IVORY, 0.6);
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
    g.fillStyle = rgba(IVORY, 0.95);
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

  /* ─── a water lily ─────────────────────────────────────────────── */

  /* the pond's white water lily: two rings of narrow pointed petals, each a
     white wash with a wet edge, a cool shade down one side and a little of
     the heart's yellow at its base; edges and ribs in pen dashes; the heart
     a pool of yellow ringed with stamens */
  var LILY = {
    white: [254, 252, 247], cool: [240, 242, 248], shade: [176, 186, 208], throat: [226, 226, 150],
    heart: [242, 196, 78], pool: [224, 132, 52], ink: '#857f7a', stamen: '#a9602c', star: '#96481f'
  };
  var LILY_R = 84;

  function makeLily() {
    var r = LILY_R, sh = sheet(r * 1.25), x = sh.g, seed = rnd(0, 10);
    var rings = [[10, 1, 0.21, 0.14], [8, 0.68, 0.18, 0.08]], fs = 11;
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

    /* the shade it throws on whatever is under it, soft all round so the
       lily can turn */
    g = x.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.12);
    g.addColorStop(0, 'rgba(46, 66, 62, 0.2)');
    g.addColorStop(1, 'rgba(46, 66, 62, 0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(0, 0, r * 1.12, 0, TAU); x.fill();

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

  /* ─── a bubble ─────────────────────────────────────────────────── */

  /* a ring of thin washes, almost nothing in the middle: blue, pink and
     yellow run into each other round the rim, with a few pen marks on it */
  var BUBBLE_R = 84;
  var FILM = [[150, 196, 210], [232, 176, 190], [240, 214, 150], [170, 206, 184], [178, 176, 214]];

  function makeBubble() {
    var r = BUBBLE_R, sh = sheet(r * 1.12), x = sh.g, turn = rnd(0, TAU), i, a, g, c, s;
    x.translate(sh.half, sh.half);

    g = x.createRadialGradient(0, 0, r * 0.35, 0, 0, r);
    g.addColorStop(0, 'rgba(246, 251, 249, 0.05)');
    g.addColorStop(0.75, 'rgba(232, 244, 243, 0.16)');
    g.addColorStop(1, 'rgba(214, 233, 234, 0.46)');
    x.fillStyle = g;
    x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();

    x.save();
    x.beginPath(); x.arc(0, 0, r, 0, TAU); x.clip();
    for (i = 0; i < 15; i++) {                       // the colours of the film, wet into wet
      a = turn + i / 15 * TAU + rnd(-0.15, 0.15);
      c = FILM[i % FILM.length]; s = r * rnd(0.3, 0.5);
      g = x.createRadialGradient(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(a) * r, s);
      g.addColorStop(0, rgba(c, 0.6));
      g.addColorStop(1, rgba(c, 0));
      x.fillStyle = g;
      x.fillRect(-r, -r, r * 2, r * 2);
    }
    x.restore();

    x.strokeStyle = 'rgba(255, 255, 255, 0.55)';     // where the pigment stopped
    x.lineWidth = 1.6;
    x.beginPath(); x.arc(0, 0, r - 1, 0, TAU); x.stroke();

    x.lineCap = 'round';                             // paper left bare, where the light falls
    x.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    x.lineWidth = 7;
    x.beginPath(); x.arc(0, 0, r * 0.76, -2.5, -1.95); x.stroke();
    x.beginPath(); x.arc(0, 0, r * 0.76, -1.72, -1.69); x.stroke();

    x.font = '400 12px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = INK_LINE;
    for (i = 0; i < 46; i++) {
      a = i / 46 * TAU;
      if (Math.sin(a * 2 + turn) < -0.25) continue;  // the pen lifts now and then
      x.save();
      x.rotate(a);
      x.translate(r - 1, 0);
      x.rotate(Math.PI / 2);
      x.globalAlpha = 0.3 + 0.25 * Math.sin(a * 2 + turn);
      x.fillText('-', 0, 0);
      x.restore();
    }
    return sh;
  }

  /* ─── the water ────────────────────────────────────────────────── */

  function hash(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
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

  /* the pond's pale wash (js/pond.js, paintWater), without its blooms */
  function makeWash(w, h) {
    var c = doc.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data, k = 1 / Math.max(w, h);
    var PAPER = [233, 240, 231], WASH = [207, 228, 222], DEEP = [174, 208, 207];
    var x, y, u, v, wx, n1, n2, load, e, A, B, t, p;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        u = x * k; v = y * k;
        wx = fbm(u * 1.5 + 3.1, v * 2.4 + 7.7);
        n1 = fbm(u * 1.15 + wx * 0.9, v * 2.5 + wx * 0.7);
        n2 = fbm(u * 3.4 + 20, v * 5 + wx * 1.3 + 20);
        load = clamp(smooth(0.3, 0.7, n1) * 0.74 + (n2 - 0.5) * 0.6 + 0.13, 0, 1);
        e = Math.exp(-sq((n1 - 0.52) / 0.018)) * 0.16 + Math.exp(-sq((n2 - 0.58) / 0.012)) * 0.08;
        A = load < 0.5 ? PAPER : WASH; B = load < 0.5 ? WASH : DEEP;
        t = load < 0.5 ? load * 2 : load * 2 - 1;
        p = (y * w + x) * 4;
        d[p] = A[0] + (B[0] - A[0]) * t - e * 13;
        d[p + 1] = A[1] + (B[1] - A[1]) * t - e * 9;
        d[p + 2] = A[2] + (B[2] - A[2]) * t - e * 9;
        d[p + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* The edge of a painting: where the wash stopped. `mask` is what is kept of
     the picture, `rim` the pigment that settled along its edge, and `stain`
     the clear water that ran a little further out. */
  function makeEdge(W, H, seed) {
    var w = Math.round(W / 2), h = Math.round(H / 2), n = w * h, i, x, y, d, p, k, far, far2;
    function layer() { var c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }
    var mask = layer(), rim = layer(), stain = layer();
    var M = new ImageData(w, h), R = new ImageData(w, h), S = new ImageData(w, h);
    for (i = 0, y = 0; y < h; y++) {
      for (x = 0; x < w; x++, i++) {
        p = i * 4;
        /* how far in from the edge, its corners well rounded */
        var dx = Math.max(0, 62 - Math.min(x, w - x)), dy = Math.max(0, 62 - Math.min(y, h - y));
        d = 62 - Math.sqrt(dx * dx + dy * dy);
        if (d > 58) { M.data[p + 3] = 255; continue; }
        far = d - 11 - (vnoise(x / 64 + seed, y / 64) - 0.5) * 15 - (vnoise(x / 23 + seed, y / 23 + 7) - 0.5) * 6 - (vnoise(x / 7, y / 7 + seed) - 0.5) * 1.8;
        far2 = d - 5 - (vnoise(x / 80 + seed + 40, y / 80) - 0.5) * 15 - (vnoise(x / 29 + seed, y / 29) - 0.5) * 5;
        k = smooth(-1, 1.6, far);
        M.data[p + 3] = 255 * k;
        R.data[p] = 62; R.data[p + 1] = 104; R.data[p + 2] = 110;
        R.data[p + 3] = 255 * k * (0.24 * Math.exp(-sq((far - 1.2) / 1.7)) + 0.15 * Math.exp(-Math.max(far, 0) / 9));
        S.data[p] = 120; S.data[p + 1] = 166; S.data[p + 2] = 166;
        S.data[p + 3] = 255 * smooth(-2, 3, far2) * (0.1 + 0.12 * Math.exp(-sq((far2 - 1.5) / 1.6)));
      }
    }
    mask.getContext('2d').putImageData(M, 0, 0);
    rim.getContext('2d').putImageData(R, 0, 0);
    stain.getContext('2d').putImageData(S, 0, 0);
    return { mask: mask, rim: rim, stain: stain };
  }

  /* a round red mark, like the one on a tancho koi's head: the shutter */
  function makeMark(r) {
    var sh = sheet(r * 1.3), g = sh.g, col = [213, 88, 58], i, k, th, lay;
    g.translate(sh.half, sh.half);
    for (lay = 0; lay < 4; lay++) {
      g.beginPath();
      for (i = 0; i <= 60; i++) {
        th = i / 60 * TAU;
        k = r * [1.1, 0.98, 0.95, 0.66][lay] * (1 + 0.05 * Math.sin(th * 2 + lay * 1.4) + 0.03 * Math.sin(th * 5 + lay));
        g.lineTo(Math.cos(th) * k + (lay === 3 ? r * 0.1 : 0), Math.sin(th) * k + (lay === 3 ? r * 0.12 : 0));
      }
      g.closePath();
      g.fillStyle = rgba(col, [0.16, 0.5, 0.26, 0.24][lay]);
      g.fill();
      if (lay === 1) { g.strokeStyle = rgba([168, 52, 31], 0.4); g.lineWidth = 1.1; g.stroke(); }
    }
    return sh.c;
  }

  /* a tile of paper grain */
  function makeGrain(n) {
    var c = doc.createElement('canvas');
    c.width = c.height = n;
    var g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data, i;
    for (i = 0; i < d.length; i += 4) {
      d[i] = d[i + 1] = d[i + 2] = Math.random() < 0.5 ? 40 : 255;
      d[i + 3] = Math.random() * 13;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  win.Paint = {
    koi: makeKoi, lily: makeLily, bubble: makeBubble, wash: makeWash, grain: makeGrain,
    edge: makeEdge, mark: makeMark,
    DPR: DPR, LILY_R: LILY_R, BUBBLE_R: BUBBLE_R, FONT: FONT
  };
})(window);
