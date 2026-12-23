'use strict';

/*
 * The river (pages/resume.html).
 *
 * A river runs down the left of the page, the whole length of the resume,
 * and one small koi lives in it.
 *
 *   .river-wash  the water: a watercolour wash painted once, as long as the
 *                page, which scrolls with it
 *   .river-life  the fish, the ripples and the marks drifting downstream:
 *                a window the height of the screen, redrawn every frame
 *
 * The fish is steered with the arrow keys or w a s d, with the keys on
 * screen (.keys), or by tapping the water. Swimming it down the river takes
 * the page with it; scrolling the page any other way, and the fish swims
 * along to keep up. Every few seconds it has something to say, in a speech
 * bubble (LINES, below; and a line of its own beside some parts of the
 * resume, set there with `data-says`), and it says one when it is tapped.
 *
 * It has company: reeds on the banks, lily pads with a frog that hops
 * between them (and plops into the water when tapped), and petals drifting
 * downstream (`settle`, below).
 *
 * Painted the way the pond is: thin washes first, then pen work in
 * characters.
 */
(function () {
  var doc = document, root = doc.documentElement;
  var river = doc.querySelector('.river');
  var washEl = doc.querySelector('.river-wash');
  var view = doc.querySelector('.river-view');
  var life = doc.querySelector('.river-life');
  var grain = doc.querySelector('.grain');
  var buttons = Array.prototype.slice.call(doc.querySelectorAll('.keys button'));
  if (!river || !washEl || !view || !life || !life.getContext) return;

  var ctx = life.getContext('2d');
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var FONT = '"DM Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  var TAU = Math.PI * 2;

  var WATER = 'rgb(58, 100, 110)';                    // pen work on the water
  var IVORY = '251, 246, 236', VERMILION = '213, 88, 58', ORANGE = '227, 152, 96';
  var INK = { line: '#6b645c', ivory: '#8b8378', eye: '#262524' };

  var B = 0, HT = 0, VH = 0, DPR = 1;                 // the band's width, the river's length, the screen's height
  var amp = 0, half = 0;                              // how far the river wanders, and half its width

  /* ─── small maths ──────────────────────────────────────────────── */

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sq(v) { return v * v; }
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function angDiff(to, from) {
    var d = (to - from) % TAU;
    if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
    return d;
  }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash(x, y) {
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  // The washes ask for the same few thousand values millions of times over, so
  // each is worked out once and kept.
  var SPANX = 512, SPANY = 2048, known = new Float32Array(SPANX * SPANY);
  function lattice(x, y) {
    if (x < 0 || y < 0 || x >= SPANX || y >= SPANY) return hash(x, y);
    var k = y * SPANX + x;
    return known[k] || (known[k] = hash(x, y));
  }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = lattice(xi, yi), b = lattice(xi + 1, yi), c = lattice(xi, yi + 1), d = lattice(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) {
    var s = 0, a = 0.5, i;
    for (i = 0; i < 4; i++) { s += a * vnoise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; }
    return s / 0.9375;
  }

  /* ─── the course of the river ──────────────────────────────────── */

  // Everything is measured from the top left of the band: y down the page.
  function cx(y) { return B * 0.5 + amp * (0.72 * Math.sin(y / 150 + 0.6) + 0.28 * Math.sin(y / 61 + 2.1)); }
  function hw(y) { return half * (1 + 0.16 * Math.sin(y / 210 + 1.3) + 0.06 * Math.sin(y / 47)); }
  function lean(y) { return Math.atan2(8, cx(y + 4) - cx(y - 4)); }       // the way the water runs here

  /* ─── the water ────────────────────────────────────────────────── */

  // One long stroke of blue-green, laid downstream. The pigment thins where
  // the brush ran dry, gathers in a darker line where the wash stopped, and
  // bleeds a little way into the dry paper past it.
  function paintWash() {
    var s = 2, w = Math.ceil(B / s), h = Math.ceil(HT / s);
    washEl.width = w; washEl.height = h;
    var g = washEl.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    var WASH = [205, 227, 222], DEEP = [164, 203, 205];
    var px, py, x, y, c, hh, edge, n1, n2, load, dry, tide, a, p;

    for (py = 0; py < h; py++) {
      y = (py + 0.5) * s; c = cx(y); hh = hw(y);
      for (px = 0; px < w; px++) {
        x = (px + 0.5) * s;
        edge = Math.abs(x - c) / hh;
        if (edge > 1.8) continue;
        // a ragged bank: 1 is where the water stops
        edge += (fbm(x * 0.017 + 3.1, y * 0.011 + 7.7) - 0.5) * 0.46 + (fbm(x * 0.085 + 20, y * 0.06 + 20) - 0.5) * 0.14;
        if (edge > 1.5) continue;

        n1 = fbm(x * 0.013 + 11.3, y * 0.0042 + 1.9);                 // long strokes, downstream
        n2 = fbm(x * 0.05 + 40, y * 0.021 + 40);                      // pigment within them
        load = clamp(0.3 + (n1 - 0.5) * 1.1 + (n2 - 0.5) * 0.4 + smooth(0.3, 1, edge) * 0.2, 0, 1);
        dry = smooth(0.6, 0.78, fbm(x * 0.02 + 70, y * 0.008 + 70));
        tide = Math.exp(-sq((edge - 0.95) / 0.05));

        a = (1 - smooth(0.9, 1.06, edge)) * (0.8 + 0.18 * load) * (1 - 0.4 * dry) + tide * 0.2;
        if (edge > 1) a += Math.exp(-(edge - 1) * 9) * 0.16;

        p = (py * w + px) * 4;
        d[p]     = WASH[0] + (DEEP[0] - WASH[0]) * load - tide * 16;
        d[p + 1] = WASH[1] + (DEEP[1] - WASH[1]) * load - tide * 10;
        d[p + 2] = WASH[2] + (DEEP[2] - WASH[2]) * load - tide * 9;
        d[p + 3] = clamp(a, 0, 1) * 255;
      }
    }
    g.putImageData(img, 0, 0);
  }

  // Paper tooth: a small tile of light and dark specks laid over everything.
  function paintGrain() {
    if (!grain) return;
    var n = 220, c = doc.createElement('canvas');
    c.width = c.height = n;
    var g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data;
    var r = rng(5), x, y;
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) {
        var v = (r() - 0.5) * (0.55 + 0.45 * r());
        var p = (y * n + x) * 4, dark = v < 0;
        d[p] = d[p + 1] = d[p + 2] = dark ? 60 : 255;
        d[p + 3] = Math.abs(v) * (dark ? 38 : 60);
      }
    }
    g.putImageData(img, 0, 0);
    grain.style.backgroundImage = 'url(' + c.toDataURL() + ')';
  }

  /* ─── pen work ─────────────────────────────────────────────────── */

  function mark(ch, x, y, turn, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.globalAlpha = a; ctx.fillText(ch, 0, 0); ctx.restore();
  }

  // a closed, rounded outline through a ring of points
  function trace(pts) {
    var n = pts.length, i, a = pts[n - 1], b = pts[0];
    ctx.beginPath();
    ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    for (i = 0; i < n; i++) {
      a = pts[i]; b = pts[(i + 1) % n];
      ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    ctx.closePath();
  }

  /* ─── the current ──────────────────────────────────────────────── */

  // Short marks carried downstream, so the water is seen to move.
  var flow = [], clock = 0;

  function lay() {
    var r = rng(7), n = Math.round(HT / 66), i;
    flow = [];
    for (i = 0; i < n; i++) {
      flow.push({ y: (i + r()) * 66, u: (r() * 2 - 1) * 0.66, v: 9 + r() * 15, ch: r() < 0.72 ? '~' : '-', a: 0.13 + r() * 0.19, big: r() < 0.4 });
    }
  }

  function drawFlow(top, bottom) {
    var i, f, y, big = null;
    ctx.fillStyle = WATER;
    for (i = 0; i < flow.length; i++) {
      f = flow[i];
      y = (f.y + (calm ? 0 : f.v * clock)) % HT;
      if (y < top || y > bottom) continue;
      if (f.big !== big) { big = f.big; ctx.font = '400 ' + (big ? 11 : 9) + 'px ' + FONT; }
      mark(f.ch, cx(y) + f.u * hw(y), y, lean(y), f.a * smooth(0, 50, y) * smooth(HT, HT - 50, y));
    }
  }

  var ripples = [];

  function ripple(x, y, max, dur, alpha, delay) {
    ripples.push({ x: x, y: y, max: max, dur: dur, alpha: alpha, t: clock + (delay || 0) });
  }

  // a ring of dashes that widens and fades, and stops at the bank
  function drawRipples() {
    var i, k, r, p, rad, a, n, th, x, y;
    ctx.fillStyle = WATER;
    ctx.font = '400 8px ' + FONT;
    for (i = ripples.length - 1; i >= 0; i--) {
      r = ripples[i];
      p = (clock - r.t) / r.dur;
      if (p < 0) continue;
      if (p >= 1) { ripples.splice(i, 1); continue; }
      rad = 3 + r.max * (1 - sq(1 - p));
      a = r.alpha * (1 - p);
      n = Math.max(6, Math.round(TAU * rad / 9));
      for (k = 0; k < n; k++) {
        th = k / n * TAU + r.t;
        x = r.x + Math.cos(th) * rad; y = r.y + Math.sin(th) * rad;
        if (Math.abs(x - cx(y)) > hw(y) * 0.96) continue;
        mark('-', x, y, th + Math.PI / 2, a);
      }
    }
  }

  /* ─── the fish ─────────────────────────────────────────────────── */

  // A small koi seen from above: white, with one red spot on its head. Its
  // spine is a chain of joints that trail after the head, which is what lets
  // it bend through a turn; the body is drawn around the chain each frame.
  var N = 12;                                          // joints, nose to the root of the tail
  var BODY = [[0, 0.05], [0.07, 0.09], [0.18, 0.122], [0.32, 0.13], [0.48, 0.114], [0.66, 0.078], [0.84, 0.042], [1, 0.024]];
  var fish = { x: 0, y: 0, a: Math.PI / 2, v: 0, vmax: 300, L: 60, seg: 4, P: [], phase: 0, sip: 3, wake: 0 };
  var yMin = 0, yMax = 0;

  function bodyW(s) {                                  // half-width, as a share of its length
    for (var i = 1; i < BODY.length; i++) {
      if (s <= BODY[i][0]) {
        var a = BODY[i - 1], b = BODY[i];
        return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]);
      }
    }
    return BODY[BODY.length - 1][1];
  }

  function straighten() {
    for (var i = 0; i < N; i++) {
      fish.P[i] = { x: fish.x - Math.cos(fish.a) * fish.seg * i, y: fish.y - Math.sin(fish.a) * fish.seg * i };
    }
  }

  function place(y, a) {
    fish.y = clamp(y, yMin, yMax);
    fish.x = cx(fish.y);
    fish.a = a; fish.v = 0;
    straighten();
  }

  function lane() { return clamp((fish.x - cx(fish.y)) / hw(fish.y), -1, 1); }   // where it is across the river, -1..1

  // the heading that follows the river up or down, keeping to its lane
  function along(dir) {
    var y = fish.y + dir * 34;
    return Math.atan2(y - fish.y, cx(y) + lane() * 0.92 * hw(y) - fish.x);
  }

  /* ─── steering ─────────────────────────────────────────────────── */

  var held = { up: false, down: false, left: false, right: false };
  var goal = null;                                     // somewhere to swim to: a tap, or to catch up with the page
  var lastKey = -9, carry = 0, pull = 0, last = 0, pageAt = 0;

  function step(dt, top) {
    var ix = (held.right ? 1 : 0) - (held.left ? 1 : 0), iy = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    var keyed = ix !== 0 || iy !== 0, want = null, vmax = fish.vmax, sy, dx, dy, d, i, k, tx, ty;

    if (keyed) { lastKey = clock; goal = null; }
    var leading = clock - lastKey < 0.5;               // the fish leads the page; otherwise the page leads the fish

    if (!leading) {
      // scrolled out of sight: come in from just past the edge it left by
      sy = fish.y - top;
      if (sy < -0.5 * VH) place(top - 30, Math.PI / 2);
      else if (sy > 1.5 * VH) place(top + VH + 30, -Math.PI / 2);
      sy = fish.y - top;
      if (sy < 0.1 * VH && top > 2) goal = { y: top + 0.3 * VH, auto: true };
      else if (sy > 0.84 * VH) goal = { y: top + 0.62 * VH, auto: true };
      if (goal && goal.auto) {
        goal.y = clamp(goal.y, yMin, yMax);
        goal.x = cx(goal.y) + lane() * 0.7 * hw(goal.y);
      }
    }

    if (keyed) {
      want = ix === 0 ? along(iy) : Math.atan2(iy, ix);
    } else if (goal) {
      dx = goal.x - fish.x; dy = goal.y - fish.y; d = Math.hypot(dx, dy);
      if (d < 8) goal = null;
      else {
        want = Math.abs(dy) > 70 ? along(dy > 0 ? 1 : -1) : Math.atan2(dy, dx);
        vmax = goal.auto ? clamp(d * 2.4, 50, 1500) : fish.vmax * clamp(d / 50, 0.3, 1);
      }
    }

    if (want !== null) {
      // it turns as a fish does, in an arc, and slows through a tight one
      d = angDiff(want, fish.a);
      fish.a += clamp(d, -7.5 * dt, 7.5 * dt);
      fish.v += (vmax * Math.max(0.25, Math.cos(d)) - fish.v) * (1 - Math.exp(-5 * dt));
    } else {
      fish.v *= Math.exp(-2.4 * dt);
      if (fish.v < 14) fish.a += angDiff(lean(fish.y), fish.a) * (1 - Math.exp(-0.9 * dt));   // at rest it noses downstream
    }

    fish.x += Math.cos(fish.a) * fish.v * dt;
    fish.y = clamp(fish.y + Math.sin(fish.a) * fish.v * dt, yMin, yMax);
    var room = Math.max(2, hw(fish.y) - fish.L * 0.2), off = fish.x - cx(fish.y);
    if (Math.abs(off) > room) fish.x = cx(fish.y) + (off > 0 ? room : -room);       // the bank

    fish.phase += dt * (calm && fish.v < 10 ? 0 : 2.2 + fish.v * 0.045);

    // the spine: each joint follows the one ahead, and eases back toward straight
    var P = fish.P, seg = fish.seg;
    P[0].x = fish.x; P[0].y = fish.y;
    for (i = 1; i < N; i++) {
      if (i === 1) { tx = P[0].x - Math.cos(fish.a) * seg; ty = P[0].y - Math.sin(fish.a) * seg; k = 1 - Math.exp(-12 * dt); }
      else { tx = 2 * P[i - 1].x - P[i - 2].x; ty = 2 * P[i - 1].y - P[i - 2].y; k = 1 - Math.exp(-3.5 * dt); }
      P[i].x += (tx - P[i].x) * k; P[i].y += (ty - P[i].y) * k;
      dx = P[i].x - P[i - 1].x; dy = P[i].y - P[i - 1].y; d = Math.hypot(dx, dy) || 1;
      P[i].x = P[i - 1].x + dx / d * seg; P[i].y = P[i - 1].y + dy / d * seg;
    }

    // what it leaves on the water: a wake when it hurries, a ring now and then when it rests
    if (fish.v > 110) {
      fish.wake -= dt;
      if (fish.wake <= 0) { fish.wake = 0.3; ripple(P[N - 1].x, P[N - 1].y, 8 + fish.L * 0.14, 1, 0.2); }
    } else if (fish.v < 10 && !calm) {
      fish.sip -= dt;
      if (fish.sip <= 0) { fish.sip = 5 + Math.random() * 7; ripple(fish.x, fish.y, 14 + fish.L * 0.1, 1.7, 0.3); }
    }

    // and how far the page should follow, if the fish is leading
    sy = fish.y - top;
    pull = !leading ? 0 : sy > 0.56 * VH ? sy - 0.56 * VH : sy < 0.36 * VH ? sy - 0.36 * VH : 0;
    return pull;
  }

  function drawFish() {
    var P = fish.P, L = fish.L, Q = [], i, s, a, b, tx, ty, d, off, q, p, side, turn;
    var go = clamp(fish.v / fish.vmax, 0, 1), sway = L * (0.028 + 0.05 * go);

    // the spine with the swimming wave run down it; each joint knows which way is forward
    for (i = 0; i < N; i++) {
      a = P[Math.max(0, i - 1)]; b = P[Math.min(N - 1, i + 1)];
      tx = a.x - b.x; ty = a.y - b.y; d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
      s = i / (N - 1);
      off = Math.sin(fish.phase - s * 5) * sway * Math.pow(s, 1.3);
      Q.push({ x: P[i].x - ty * off, y: P[i].y + tx * off, tx: tx, ty: ty, w: bodyW(s) * L });
    }
    function at(q, across, fwd) { return { x: q.x - q.ty * across + q.tx * fwd, y: q.y + q.tx * across + q.ty * fwd }; }

    var loop = [at(Q[0], 0, L * 0.04)];
    for (i = 0; i < N; i++) loop.push(at(Q[i], Q[i].w, 0));
    for (i = N - 1; i >= 0; i--) loop.push(at(Q[i], -Q[i].w, 0));

    var end = Q[N - 1], back = Math.atan2(-end.ty, -end.tx) + Math.sin(fish.phase - 5.4) * (0.22 + 0.3 * go);
    function out(th, r) { return { x: end.x + Math.cos(th) * r, y: end.y + Math.sin(th) * r }; }
    var tail = [at(end, end.w, 0), out(back - 0.85, L * 0.16), out(back - 0.5, L * 0.3), out(back - 0.16, L * 0.25), out(back, L * 0.15),
      out(back + 0.16, L * 0.25), out(back + 0.5, L * 0.3), out(back + 0.85, L * 0.16), at(end, -end.w, 0)];

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 1;

    // washes, each with the shade it throws on the river bed
    ctx.shadowColor = 'rgba(46, 92, 100, 0.3)';
    ctx.shadowBlur = 6 * DPR;
    ctx.shadowOffsetX = 2 * DPR;
    ctx.shadowOffsetY = 4 * DPR;

    ctx.fillStyle = 'rgba(' + IVORY + ', 0.66)';       // the fins are thin: the water shows through
    trace(tail); ctx.fill();
    q = Q[3];
    for (side = -1; side <= 1; side += 2) {
      p = at(q, side * q.w * 0.8, 0);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(-q.ty, -q.tx) - side * (0.95 + 0.14 * Math.sin(fish.phase * 0.5 + side)));
      ctx.beginPath(); ctx.ellipse(L * 0.085, 0, L * 0.105, L * 0.045, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(' + IVORY + ', 0.97)';
    trace(loop); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(' + IVORY + ', 0.4)';       // a wet edge
    ctx.lineWidth = 2;
    ctx.stroke();

    // its markings, kept inside the body: a wide pale bleed, then the pigment
    function blot(c, rx, ry, rot, rgb) {
      ctx.fillStyle = 'rgba(' + rgb + ', 0.3)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y, rx * 1.3, ry * 1.3, rot, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(' + rgb + ', 0.86)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, rot, 0, TAU); ctx.fill();
    }
    ctx.save();
    trace(loop); ctx.clip();
    blot({ x: (Q[1].x + Q[2].x) / 2, y: (Q[1].y + Q[2].y) / 2 }, Q[2].w * 0.68, Q[2].w * 0.68, 0, VERMILION);
    blot(at(Q[6], Q[6].w * 0.35, 0), L * 0.1, Q[6].w * 0.9, Math.atan2(Q[6].ty, Q[6].tx), VERMILION);
    blot(at(Q[9], -Q[9].w * 0.25, 0), L * 0.055, Q[9].w * 1.1, Math.atan2(Q[9].ty, Q[9].tx), ORANGE);
    ctx.restore();

    // pen work: a broken line along each side, scales down the back, rays in the tail
    ctx.font = '400 ' + clamp(L * 0.115, 5, 7.5).toFixed(1) + 'px ' + FONT;
    ctx.fillStyle = INK.line;
    for (i = 1; i < N; i++) {
      q = Q[i]; p = at(q, (i % 2 ? 1 : -1) * q.w, 0);
      mark('-', p.x, p.y, Math.atan2(q.ty, q.tx), 0.55);
    }
    ctx.fillStyle = INK.ivory;
    for (i = 4; i < N - 2; i++) {
      q = Q[i]; turn = Math.atan2(-q.ty, -q.tx);
      mark(')', q.x, q.y, turn, 0.32);
      if (i % 2) for (side = -1; side <= 1; side += 2) { p = at(q, side * q.w * 0.52, 0); mark(')', p.x, p.y, turn, 0.24); }
    }
    for (i = 0; i < 4; i++) {
      turn = back + [-0.44, -0.2, 0.2, 0.44][i];
      p = out(turn, L * 0.2);
      mark('-', p.x, p.y, turn, 0.42);
    }

    // and two dots of ink for eyes
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = INK.eye;
    for (side = -1; side <= 1; side += 2) {
      p = at(Q[1], side * Q[1].w * 0.78, 0);
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.9, L * 0.021), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* ─── the bank, and what else lives here ───────────────────────── */

  // Reeds stand on the banks and sway; lily pads float in twos and threes,
  // a frog on each group, which hops
  // from pad to pad, jumps when the koi hurries past, and plops into the
  // water when it is tapped; and petals drift down the whole river.
  // Where everything is depends only on how long the river is.
  var reeds = [], pads = [], frogs = [], petals = [], K = 1;
  var HOP = 0.42;                                      // seconds a frog is in the air

  function padXY(p) { return { x: cx(p.y) + p.u * hw(p.y), y: p.y }; }

  function settle() {
    var r = rng(19), y, side = 1, i, n, c, list;
    K = B < 150 ? 0.68 : 1;
    reeds = []; pads = []; frogs = []; petals = [];
    for (y = 230 + r() * 90; y < HT - 140; y += 360 + r() * 200) {
      side = -side;
      c = { y: y, side: side, stems: [] };
      n = 4 + Math.floor(r() * 3);
      for (i = 0; i < n; i++) {
        c.stems.push({ dx: (r() - 0.5) * 15 * K, dy: (r() - 0.5) * 16 * K, h: (22 + r() * 30) * K, lean: side * 0.22 + (r() - 0.5) * 0.6, ph: r() * TAU, head: r() < 0.4 });
      }
      reeds.push(c);
      r();                                             // (keeps everything after it where it was)
    }
    for (y = 470 + r() * 140; y < HT - 220; y += 600 + r() * 280) {
      side = r() < 0.5 ? -1 : 1;
      n = 2 + (r() < 0.55 ? 1 : 0);
      list = [];
      for (i = 0; i < n; i++) {
        list.push({ y: y + i * 27 * K + (r() - 0.5) * 8, u: side * (i === 1 ? 0.2 + r() * 0.2 : 0.5 + r() * 0.22), r: (i === 1 ? 8 : 10.5 + r() * 3) * K, rot: r() * TAU, ph: r() * TAU, lily: false });
      }
      list[n - 1].lily = r() < 0.6;
      pads = pads.concat(list);
      frogs.push({ pads: list, on: 0, from: 0, hop: -1, next: clock + 3 + r() * 5, gone: 0, back: -9, landed: -9, a: side > 0 ? Math.PI : 0 });
    }
    n = Math.max(3, Math.round(HT / 210));
    for (i = 0; i < n; i++) petals.push({ y: r() * HT, u: (r() * 2 - 1) * 0.6, v: 9 + r() * 11, rot: r() * TAU, spin: (r() - 0.5) * 1.1, ph: r() * TAU, pale: r() < 0.35 });
  }

  function jump(f) {
    var to = (f.on + 1 + Math.floor(Math.random() * (f.pads.length - 1))) % f.pads.length;
    var a = padXY(f.pads[f.on]), b = padXY(f.pads[to]);
    f.from = f.on; f.on = to; f.hop = clock;
    f.a = Math.atan2(b.y - a.y, b.x - a.x);
    f.next = clock + 5 + Math.random() * 7;
  }

  // into the water, and back onto a pad a few seconds later
  function plop(f) {
    var p = padXY(f.pads[f.on]);
    f.hop = -1;
    f.gone = clock + 4.5;
    ripple(p.x, p.y, 20, 1.4, 0.42);
    ripple(p.x, p.y, 34, 1.9, 0.24, 0.15);
  }

  function frogXY(f) {
    var b = padXY(f.pads[f.on]), a, u, e;
    if (f.hop < 0) return { x: b.x, y: b.y, lift: 0 };
    a = padXY(f.pads[f.from]);
    u = clamp((clock - f.hop) / HOP, 0, 1); e = u * u * (3 - 2 * u);
    return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, lift: Math.sin(Math.PI * u) };
  }

  function stepLife(dt) {
    var i, f, p;
    for (i = 0; i < frogs.length; i++) {
      f = frogs[i];
      if (f.gone) {
        if (clock > f.gone) {
          f.gone = 0; f.back = clock; f.landed = clock;
          f.on = Math.floor(Math.random() * f.pads.length);
          f.next = clock + 4 + Math.random() * 6;
          p = padXY(f.pads[f.on]);
          ripple(p.x, p.y, 14, 1.2, 0.26);
        }
        continue;
      }
      if (f.hop >= 0) {
        if (clock - f.hop > HOP) { f.hop = -1; f.landed = clock; p = padXY(f.pads[f.on]); ripple(p.x, p.y, 13, 1.1, 0.24); }
        continue;
      }
      if (calm) continue;
      p = padXY(f.pads[f.on]);
      if (clock > f.next || (fish.v > 70 && clock - f.landed > 1 && Math.hypot(fish.x - p.x, fish.y - p.y) < 30 * K + 8)) jump(f);
    }
  }

  function drawPetals(top, bottom) {
    var i, p, y, x;
    for (i = 0; i < petals.length; i++) {
      p = petals[i];
      y = (p.y + (calm ? 0 : p.v * clock)) % HT;
      if (y < top || y > bottom) continue;
      x = cx(y) + (p.u + 0.08 * Math.sin(clock * 0.5 + p.ph)) * hw(y);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.rot + (calm ? 0 : p.spin * clock));
      ctx.globalAlpha = 0.85 * smooth(0, 60, y) * smooth(HT, HT - 60, y);
      ctx.fillStyle = p.pale ? 'rgb(252, 244, 240)' : 'rgb(242, 196, 208)';
      ctx.beginPath(); ctx.ellipse(0, 0, 3.4 * K, 1.9 * K, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawPads(top, bottom) {
    var i, k, p, c, a;
    for (i = 0; i < pads.length; i++) {
      p = pads[i];
      if (p.y < top - 20 || p.y > bottom + 20) continue;
      c = padXY(p);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(p.rot + (calm ? 0 : Math.sin(clock * 0.5 + p.ph) * 0.07));
      ctx.shadowColor = 'rgba(46, 92, 100, 0.26)';
      ctx.shadowBlur = 5 * DPR; ctx.shadowOffsetX = 2 * DPR; ctx.shadowOffsetY = 3 * DPR;
      ctx.fillStyle = 'rgba(136, 186, 134, 0.92)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, p.r, 0.3, TAU - 0.3); ctx.closePath(); ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(84, 140, 100, 0.45)';     // a wet edge
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(70, 120, 88, 0.3)';
      ctx.beginPath();
      for (k = 0; k < 4; k++) { a = 1.2 + k * 1.25; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * p.r * 0.8, Math.sin(a) * p.r * 0.8); }
      ctx.stroke();
      if (p.lily) {
        ctx.translate(-p.r * 0.35, p.r * 0.3);
        ctx.fillStyle = 'rgba(252, 240, 242, 0.96)';
        for (k = 0; k < 6; k++) {
          ctx.rotate(TAU / 6);
          ctx.beginPath(); ctx.ellipse(p.r * 0.3, 0, p.r * 0.3, p.r * 0.13, 0, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = 'rgb(240, 206, 120)';
        ctx.beginPath(); ctx.arc(0, 0, p.r * 0.13, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  // a frog from above: legs folded at rest, trailing when it is in the air
  function drawFrogs(top, bottom) {
    var i, f, q, s, side;
    for (i = 0; i < frogs.length; i++) {
      f = frogs[i];
      if (f.gone) continue;
      q = frogXY(f);
      if (q.y < top - 20 || q.y > bottom + 20) continue;
      s = K * (1 + 0.4 * q.lift);
      ctx.save();
      ctx.translate(q.x, q.y - q.lift * 4);
      ctx.rotate(f.a);
      ctx.scale(s, s);
      ctx.globalAlpha = smooth(0, 0.4, clock - f.back);
      ctx.shadowColor = 'rgba(46, 80, 70, 0.32)';
      ctx.shadowBlur = (3 + 6 * q.lift) * DPR; ctx.shadowOffsetX = (1 + 3 * q.lift) * DPR; ctx.shadowOffsetY = (2 + 7 * q.lift) * DPR;
      ctx.fillStyle = 'rgb(96, 150, 82)';
      for (side = -1; side <= 1; side += 2) {
        ctx.beginPath();
        if (q.lift > 0.05) ctx.ellipse(-8.5, side * 3.4, 5.2, 1.6, side * -0.15, 0, TAU);
        else ctx.ellipse(-4.6, side * 4.9, 4.2, 1.9, side * 0.55, 0, TAU);
        ctx.fill();
        ctx.beginPath(); ctx.ellipse(4.2, side * 4.4, 2.2, 1.2, side * -0.5, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgb(114, 168, 92)';
      ctx.beginPath(); ctx.ellipse(0, 0, 6.8, 5.2, 0, 0, TAU); ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = 'rgba(70, 120, 66, 0.55)';
      ctx.beginPath(); ctx.ellipse(-1.6, 1.7, 1.5, 1, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-2.8, -1.5, 1.2, 0.9, 0, 0, TAU); ctx.fill();
      for (side = -1; side <= 1; side += 2) {
        ctx.fillStyle = 'rgb(134, 186, 106)';
        ctx.beginPath(); ctx.arc(4.4, side * 2.9, 1.9, 0, TAU); ctx.fill();
        ctx.fillStyle = INK.eye;
        ctx.beginPath(); ctx.arc(4.9, side * 3, 0.9, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawReeds(top, bottom) {
    var i, k, c, s, bx0, bx, by, ang, room, tx, ty;
    ctx.lineCap = 'round';
    for (i = 0; i < reeds.length; i++) {
      c = reeds[i];
      if (c.y < top - 20 || c.y > bottom + 70) continue;
      bx0 = clamp(cx(c.y) + c.side * (hw(c.y) * 1.04 + 5 * K), 4, B - 4);
      for (k = 0; k < c.stems.length; k++) {
        s = c.stems[k];
        bx = clamp(bx0 + s.dx, 3, B - 3); by = c.y + s.dy;
        ang = s.lean + (calm ? 0 : Math.sin(clock * 0.9 + s.ph) * 0.07 + Math.sin(clock * 2.3 + s.ph * 2) * 0.02);
        room = ang > 0 ? B - 3 - bx : bx - 3;             // it must not lean off the paper
        if (Math.abs(Math.sin(ang)) * s.h > room) ang = (ang > 0 ? 1 : -1) * Math.asin(clamp(room / s.h, 0, 1));
        tx = bx + Math.sin(ang) * s.h; ty = by - Math.cos(ang) * s.h;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + Math.sin(ang * 0.3) * s.h * 0.55, by - Math.cos(ang * 0.3) * s.h * 0.55, tx, ty);
        ctx.strokeStyle = 'rgba(124, 170, 122, 0.34)';   // the wash, then the stem within it
        ctx.lineWidth = 3.4 * K;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(86, 134, 96, 0.85)';
        ctx.lineWidth = 1.3 * K;
        ctx.stroke();
        if (s.head) {
          ctx.fillStyle = 'rgba(140, 104, 72, 0.88)';
          ctx.beginPath(); ctx.ellipse(tx, ty, 1.9 * K, 5 * K, ang, 0, TAU); ctx.fill();
        }
      }
      ctx.fillStyle = WATER;
      ctx.font = '400 9px ' + FONT;
      mark('"', bx0, c.y + 9 * K, 0, 0.32);
    }
  }

  /* ─── what the fish says ───────────────────────────────────────── */

  // Every few seconds, a few words written out beside it, a letter at a
  // time, in a speech bubble painted as a pale wash. They stay a moment and
  // fade. Some parts of the resume have a line of their own, which it says as
  // it swims in beside them: an element there carries it in `data-says`.
  var LINES = ["i'm free!", 'am i nemo?', 'emily is one in a krillion!'];
  var said = null, lastLine = -1, nextLine = 4;       // the first comes soon after the page opens
  var zones = [], zone = null;                         // where it has something particular to say, and which it is in

  function speak(text) {
    var i;
    if (!text) {
      i = Math.floor(Math.random() * LINES.length);
      if (LINES.length > 1 && i === lastLine) i = (i + 1) % LINES.length;
      lastLine = i;
      text = LINES[i];
    }
    said = { text: text, t: clock, rows: null, B: 0, wide: 0, seed: Math.random() * 100 };
    nextLine = clock + 5.5 + Math.random() * 3.5;
  }

  // the stretches of river that run beside the parts of the page with something to say
  function mapZones() {
    var top = river.getBoundingClientRect().top, list = [], last;
    Array.prototype.forEach.call(doc.querySelectorAll('[data-says]'), function (el) {
      var r = el.getBoundingClientRect(), text = el.getAttribute('data-says');
      if (!r.height || !text) return;
      last = list[list.length - 1];
      if (last && last.text === text && r.top - top - last.bottom < 80) last.bottom = r.bottom - top;   // neighbours that say the same are one stretch
      else list.push({ text: text, top: r.top - top, bottom: r.bottom - top });
    });
    zones = list;
  }

  // it says a place's line once, on coming in beside it
  function notice() {
    var i, z = null;
    for (i = 0; i < zones.length; i++) if (fish.y > zones[i].top - 6 && fish.y < zones[i].bottom) z = zones[i];
    if (z === zone) return;
    zone = z;
    if (z) speak(z.text);
  }

  // A speech bubble in watercolour: a rounded shape that is not quite regular,
  // filled with a few thin coats of pale paint a little off each other, with
  // the water's own colour gathered faintly at its edge, and a small tail
  // toward the fish. `seed` keeps one bubble the same from frame to frame.
  function bubble(cx, cy, w, h, to, seed, alpha) {
    var pts = [], n = 30, rx = w / 2 + 12, ry = h / 2 + 9, i, th, c, sn, k, down = to.y > cy;
    var bx = clamp(to.x, cx - rx * 0.55, cx + rx * 0.55), by = cy + (down ? 1 : -1) * ry * 0.9;
    var len = clamp(Math.abs(to.y - by), 4, 11), tx = bx + clamp(to.x - bx, -6, 6), ty = by + (down ? len : -len);
    for (i = 0; i < n; i++) {
      th = i / n * TAU; c = Math.cos(th); sn = Math.sin(th);
      k = 1 + 0.05 * Math.sin(th * 3 + seed) + 0.035 * Math.sin(th * 5 + seed * 2.3);
      pts.push({ x: cx + (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 0.6) * rx * k, y: cy + (sn < 0 ? -1 : 1) * Math.pow(Math.abs(sn), 0.6) * ry * k });
    }
    function tail() {
      ctx.beginPath();
      ctx.moveTo(bx - 6, by - (down ? 3 : -3));
      ctx.quadraticCurveTo(bx - 1, by + (down ? 2 : -2), tx, ty);
      ctx.quadraticCurveTo(bx + 2, by + (down ? 1 : -1), bx + 6, by - (down ? 3 : -3));
      ctx.closePath();
    }
    ctx.save();
    for (i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(Math.sin(seed * (i + 1) * 1.7) * 1.6, Math.cos(seed * (i + 1) * 2.1) * 1.6);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(253, 251, 245, 0.36)';
      trace(pts); ctx.fill();
      tail(); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    trace(pts);
    ctx.strokeStyle = 'rgba(58, 100, 110, 0.07)';      // the wash is a little deeper toward its edge
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(58, 100, 110, 0.24)';      // and dried to a line there
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawSaid(top) {
    if (!said) return;
    var RATE = 24, t = clock - said.t, n = said.text.length;
    var hold = (calm ? 0 : n / RATE) + 2.8, fade = 0.9;
    if (t > hold + fade) { said = null; return; }

    var fs = B < 150 ? 10 : 11.5, lh = fs * 1.55, max = Math.max(40, Math.min(B - 36, 170)), i, row, w;
    ctx.font = '400 ' + fs + 'px ' + FONT;
    if (said.B !== B) {                                 // break it into rows that fit the river's band
      var words = said.text.split(' ');
      said.rows = []; said.B = B; said.wide = 0; row = '';
      for (i = 0; i < words.length; i++) {
        if (row && ctx.measureText(row + ' ' + words[i]).width > max) { said.rows.push(row); row = words[i]; }
        else row = row ? row + ' ' + words[i] : words[i];
      }
      said.rows.push(row);
      for (i = 0; i < said.rows.length; i++) said.wide = Math.max(said.wide, ctx.measureText(said.rows[i]).width);
    }

    // above the fish, clear of its tail; below it when there is no room above
    var P = fish.P, rows = said.rows, tall = rows.length * lh, half = said.wide / 2 + 15;
    var hi = Math.min(P[0].y, P[N - 1].y), lo = Math.max(P[0].y, P[N - 1].y);
    var bx = clamp(P[0].x, half, Math.max(half, B - half)), by = hi - fish.L * 0.3 - 20 - tall / 2, to = { x: P[0].x, y: hi - fish.L * 0.2 };
    if (by - tall / 2 - 10 < top + 8) { by = lo + fish.L * 0.3 + 20 + tall / 2; to.y = lo + fish.L * 0.2; }

    var a = (t > hold ? 1 - (t - hold) / fade : 1) * smooth(0, 0.25, t);
    bubble(bx, by, said.wide, tall, to, said.seed, a);

    var left = calm ? n : Math.floor(t * RATE);         // how many letters are written so far
    ctx.fillStyle = '#3c3a39';
    ctx.globalAlpha = 0.86 * a;
    ctx.textAlign = 'left';
    for (i = 0; i < rows.length && left > 0; i++) {
      w = ctx.measureText(rows[i]).width;
      ctx.fillText(rows[i].slice(0, left), bx - w / 2, by - tall / 2 + lh / 2 + i * lh);
      left -= rows[i].length + 1;
    }
    ctx.textAlign = 'center';
    ctx.globalAlpha = 1;
  }

  /* ─── each frame ───────────────────────────────────────────────── */

  function paint(off) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, life.width, life.height);
    ctx.setTransform(DPR, 0, 0, DPR, 0, -off * DPR);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var bottom = off + life.height / DPR;
    drawFlow(off - 30, bottom + 30);
    drawPetals(off - 10, bottom + 10);
    drawRipples();
    drawFish();
    drawPads(off, bottom);                             // the pads float over the fish
    drawFrogs(off, bottom);
    drawReeds(off, bottom);
    drawSaid(off);
  }

  function frame(now) {
    var t = now / 1000, dt = Math.min(0.05, t - last || 0.016), whole;
    last = t; clock += dt;

    // someone moved the page themselves: the fish stops leading at once
    if (Math.abs(window.pageYOffset - pageAt) > 1.5 && !(held.up || held.down || held.left || held.right)) { lastKey = -9; pull = 0; }

    // the page follows the fish (asked for last frame, so it is in place before anything is measured)
    if (pull) {
      carry += pull * (1 - Math.exp(-7 * dt));
      whole = carry < 0 ? Math.ceil(carry) : Math.floor(carry);
      if (whole) { window.scrollBy(0, whole); carry -= whole; }
    } else carry = 0;
    pageAt = window.pageYOffset;

    var rr = river.getBoundingClientRect(), vr = view.getBoundingClientRect();
    VH = window.innerHeight || vr.height;
    step(dt, -rr.top);
    stepLife(dt);
    notice();
    var sy = fish.y + rr.top;
    if (!said && clock > nextLine && sy > VH * 0.12 && sy < VH * 0.88) speak();
    paint(vr.top - rr.top);
    window.requestAnimationFrame(frame);
  }

  /* ─── keys, on the keyboard and on screen ──────────────────────── */

  var KEYS = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };

  function press(k, on) {
    held[k] = on;
    buttons.forEach(function (b) { if (b.getAttribute('data-k') === k) b.classList.toggle('is-down', on); });
  }
  function letGo() { press('up', false); press('down', false); press('left', false); press('right', false); }

  function key(e, on) {
    var k = KEYS[String(e.key || '').toLowerCase()], t = e.target;
    if (!k) return;
    if (!on) { press(k, false); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || ''))) return;
    e.preventDefault();                                // the arrows steer the fish; the page follows it
    press(k, true);
  }

  function wire() {
    window.addEventListener('keydown', function (e) { key(e, true); });
    window.addEventListener('keyup', function (e) { key(e, false); });
    window.addEventListener('blur', letGo);
    doc.addEventListener('visibilitychange', letGo);

    buttons.forEach(function (b) {
      var k = b.getAttribute('data-k');
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (b.setPointerCapture) { try { b.setPointerCapture(e.pointerId); } catch (err) {} }
        press(k, true);
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (name) {
        b.addEventListener(name, function () { press(k, false); });
      });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });

    // a tap on the water: a splash, and the fish comes over
    life.addEventListener('pointerdown', function (e) {
      var r = river.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      var mid = fish.P[5], i, q;
      for (i = 0; i < frogs.length; i++) {                               // on a frog: in it goes
        if (frogs[i].gone) continue;
        q = frogXY(frogs[i]);
        if (Math.hypot(x - q.x, y - q.y) < 15) { plop(frogs[i]); return; }
      }
      if (Math.hypot(x - mid.x, y - mid.y) < fish.L * 0.6) {             // on the fish itself: it has something to say
        if (!said || clock - said.t > 1) speak();
        ripple(mid.x, mid.y, 18, 1.3, 0.34);
        return;
      }
      if (Math.abs(x - cx(y)) > hw(y) * 1.15) return;
      var room = Math.max(2, hw(y) - fish.L * 0.2);
      goal = { x: cx(y) + clamp(x - cx(y), -room, room), y: clamp(y, yMin, yMax), auto: false };
      ripple(x, y, 22, 1.4, 0.42);
      ripple(x, y, 36, 1.9, 0.24, 0.15);
    });
  }

  /* ─── begin ────────────────────────────────────────────────────── */

  function resize() {
    var b = river.clientWidth, h = river.offsetHeight, first = !B;
    if (!b || !h) return;
    var changed = b !== B || Math.abs(h - HT) > 1, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(b * dpr), tall = Math.round(view.clientHeight * dpr);
    B = b; HT = h; DPR = dpr;
    VH = window.innerHeight || view.clientHeight;
    mapZones();
    if (life.width !== w || life.height !== tall) { life.width = w; life.height = tall; }

    if (changed) {
      var small = B < 150;
      amp = B * (small ? 0.09 : 0.14);
      half = B * (small ? 0.27 : 0.19);
      fish.L = small ? 46 : clamp(B * 0.27, 60, 88);
      fish.seg = fish.L * 0.74 / (N - 1);
      fish.vmax = small ? 230 : 300;
      yMin = fish.L; yMax = HT - fish.L;
      paintWash();
      lay();
      settle();
      if (first) {
        // it starts beside the name
        var name = doc.querySelector('.who h1');
        place(name ? name.getBoundingClientRect().top - river.getBoundingClientRect().top + 24 : VH * 0.32, Math.PI / 2);
      } else {
        fish.y = clamp(fish.y, yMin, yMax);
        fish.x = cx(fish.y) + lane() * 0.5 * hw(fish.y);
        straighten();
      }
    }
    if (!first) paint(view.getBoundingClientRect().top - river.getBoundingClientRect().top);
  }

  root.classList.add('river-on');
  paintGrain();
  resize();
  if (!B) { root.classList.remove('river-on'); return; }
  wire();

  var pending = 0;
  function later() { window.clearTimeout(pending); pending = window.setTimeout(resize, 140); }
  window.addEventListener('resize', later);
  if (window.ResizeObserver) new ResizeObserver(later).observe(river);     // the page grows when the type arrives

  window.requestAnimationFrame(frame);
})();
