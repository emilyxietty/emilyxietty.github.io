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
 * along to keep up. Now and then it has something to say (LINES, below),
 * and it says one when it is tapped.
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

  /* ─── what the fish says ───────────────────────────────────────── */

  // Now and then, a few words written out beside it, a letter at a time, in
  // plain type with no bubble. They stay a moment and fade.
  var LINES = ["i'm free!", 'am i nemo?', 'emily is one in a krillion!'];
  var said = null, lastLine = -1, nextLine = 5;       // the first comes soon after the page opens

  function speak() {
    var i = Math.floor(Math.random() * LINES.length);
    if (LINES.length > 1 && i === lastLine) i = (i + 1) % LINES.length;
    lastLine = i;
    said = { text: LINES[i], t: clock, rows: null, B: 0 };
    nextLine = clock + 22 + Math.random() * 16;
  }

  function drawSaid(top) {
    if (!said) return;
    var RATE = 24, t = clock - said.t, n = said.text.length;
    var hold = (calm ? 0 : n / RATE) + 2.8, fade = 0.9;
    if (t > hold + fade) { said = null; return; }

    var fs = B < 150 ? 10 : 11.5, lh = fs * 1.55, max = Math.min(B - 10, 190), i, row, w;
    ctx.font = '400 ' + fs + 'px ' + FONT;
    if (said.B !== B) {                                 // break it into rows that fit the river's band
      var words = said.text.split(' ');
      said.rows = []; said.B = B; row = '';
      for (i = 0; i < words.length; i++) {
        if (row && ctx.measureText(row + ' ' + words[i]).width > max) { said.rows.push(row); row = words[i]; }
        else row = row ? row + ' ' + words[i] : words[i];
      }
      said.rows.push(row);
    }

    // above the fish, clear of its tail; below it when there is no room above
    var P = fish.P, rows = said.rows, tall = rows.length * lh;
    var y = Math.min(P[0].y, P[N - 1].y) - fish.L * 0.34 - tall + lh / 2;
    if (y - lh / 2 < top + 10) y = Math.max(P[0].y, P[N - 1].y) + fish.L * 0.4 + lh / 2;

    var left = calm ? n : Math.floor(t * RATE), x;      // how many letters are written so far
    ctx.fillStyle = '#3c3a39';
    ctx.globalAlpha = 0.86 * (t > hold ? 1 - (t - hold) / fade : 1);
    ctx.textAlign = 'left';
    for (i = 0; i < rows.length && left > 0; i++) {
      w = ctx.measureText(rows[i]).width;
      x = clamp(P[0].x - w / 2, 5, Math.max(5, B - w - 5));
      ctx.fillText(rows[i].slice(0, left), x, y + i * lh);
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
    drawFlow(off - 30, off + life.height / DPR + 30);
    drawRipples();
    drawFish();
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
      var mid = fish.P[5];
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
