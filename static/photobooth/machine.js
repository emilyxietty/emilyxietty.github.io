'use strict';

/*
 * The machine the photo booth is in (pages/photobooth.html): what it is made of,
 * and the strip that hangs out of its side.
 *
 * The cabinet itself is laid out in photobooth.css. The walnut, the enamel and
 * the folds of the curtain are painted here, once, and handed to it as
 * --walnut, --enamel and --curtain.
 *
 * `deliver` feeds the strip out of the slot, a jerk at a time, until half of it
 * hangs there. It is held by the rollers: pulled, it comes out against them and
 * stays where it is left; pulled all the way, it is free, and `kept` is called.
 * A click, or Enter, pulls it out too.
 */
(function (win) {
  var doc = document, TAU = Math.PI * 2;
  var calm = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ─── what it is made of ───────────────────────────────────────── */

  function texture(w, h, paint) {                    // `paint` gives the colour at a point
    var c = doc.createElement('canvas'), g = c.getContext('2d'), x, y, i = 0, img, p;
    c.width = w; c.height = h; img = g.createImageData(w, h);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++, i += 4) {
      p = paint(x, y);
      img.data[i] = p[0]; img.data[i + 1] = p[1]; img.data[i + 2] = p[2]; img.data[i + 3] = p[3] === undefined ? 255 : p[3];
    }
    g.putImageData(img, 0, 0);
    return 'url(' + c.toDataURL() + ')';
  }

  /* upright grain; it meets itself on every side */
  function walnut() {
    var W = 240, H = 480, fleck = [];
    for (var i = 0; i < W; i++) fleck.push(Math.random());
    return texture(W, H, function (x, y) {
      var a = x / W * TAU, b = y / H * TAU, u = a * 5 + 1.3 * Math.sin(b + a * 2) + 0.6 * Math.sin(b * 2 + a * 3 + 1);
      var ring = Math.sin(u) * 0.5 + 0.3 * Math.sin(u * 3 + 0.7) + 0.2 * Math.sin(a * 23 + Math.sin(b) * 1.5);
      var v = 0.5 + 0.26 * ring + 0.2 * (fleck[x] - 0.5) + 0.05 * (Math.random() - 0.5);
      return [82 + 66 * v, 52 + 48 * v, 36 + 33 * v];
    });
  }
  /* the small unevenness of paint that was baked on; laid over the colour */
  function enamel() {
    return texture(180, 180, function () { var v = Math.random(); return v < 0.5 ? [90, 72, 50, 13 * Math.random()] : [255, 255, 250, 26 * Math.random()]; });
  }
  /* one curtain: folds that wander a little on the way down, darker under the rail */
  function curtain() {
    var W = 360, H = 540;
    return texture(W, H, function (x, y) {
      var d = y / H, q = x / W * TAU + 0.05 * Math.sin(d * 5 + x / 40);
      var fold = 0.62 * Math.sin(q * 7 + 0.7 * Math.sin(q * 2) + 0.35 * d) + 0.3 * Math.sin(q * 13 + 1.1 - 0.5 * d);
      var v = 0.6 + 0.36 * fold, sheen = Math.pow(clamp(v, 0, 1), 5) * 0.32;
      v = clamp(v, 0.06, 1) * (0.68 + 0.32 * clamp(d * 5, 0, 1)) + 0.025 * (Math.random() - 0.5);
      if (d > 0.955) v *= d < 0.96 ? 0.72 : 0.94;    // the hem
      return [92 + 128 * v + 70 * sheen, 30 + 66 * v + 70 * sheen, 32 + 54 * v + 58 * sheen];
    });
  }
  var root = doc.documentElement.style;
  root.setProperty('--walnut', walnut());
  root.setProperty('--enamel', enamel());
  root.setProperty('--curtain', curtain());

  /* ─── the strip ────────────────────────────────────────────────── */

  var result = doc.getElementById('result'), strip = doc.getElementById('pull');
  var HANG = 0.5, out = 0, state = 'in', run = 0, grip = null, kept = null;   // `out` is how much of it is out, 0 to 1

  function set(s) { state = s; result.setAttribute('data-strip', s); }
  function lay(x, y, turn) { strip.style.transform = 'translate(' + (x || 0) + 'px, ' + (y || 0) + 'px) rotate(' + (turn || 0) + 'deg)'; }
  function show() { lay(0, (out - 1) * strip.offsetHeight, 0); }

  /* turn the rollers: from where it is to `to`, in so many jerks */
  function feed(to, secs, jerks, then) {
    var me = ++run, from = out, t0 = performance.now();
    if (calm) { out = to; show(); then(); return; }
    (function turn() {
      if (me !== run) return;
      var u = clamp((performance.now() - t0) / 1000 / secs, 0, 1), k = u * jerks, f = k - Math.floor(k);
      out = from + (to - from) * (u === 1 ? 1 : (Math.floor(k) + f * f * (3 - 2 * f)) / jerks);
      show();
      if (u < 1) win.requestAnimationFrame(turn); else then();
    })();
  }

  function loose() {                                 // clear of the rollers
    run++; out = 1;
    set('free');
  }
  function keep() {
    if (state !== 'free') return;
    set('kept');
    lay(0, 0, 0);
    strip.setAttribute('aria-disabled', 'true');
    if (kept) kept();
  }
  function pull() { feed(1, 0.7, 3, function () { loose(); keep(); }); }

  strip.addEventListener('pointerdown', function (e) {
    if (e.button || grip || state !== 'held' && state !== 'feeding') return;
    e.preventDefault();
    run++; set('held');
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, from: out, moved: false, sx: 0, sy: 0 };
    strip.classList.add('is-gripped');
    try { strip.setPointerCapture(e.pointerId); } catch (err) { /* it may have let go already */ }
  });
  strip.addEventListener('pointermove', function (e) {
    if (!grip || e.pointerId !== grip.id) return;
    var dx = e.clientX - grip.x, dy = e.clientY - grip.y;
    if (Math.hypot(dx, dy) > 5) grip.moved = true;
    if (state === 'free') { dx = e.clientX - grip.sx; lay(dx, e.clientY - grip.sy, clamp(dx * 0.05, -14, 14)); return; }
    out = Math.max(out, clamp(grip.from + dy * 0.8 / strip.offsetHeight, 0, 1));   // the rollers drag, and do not take it back
    if (out >= 1) { loose(); grip.sx = e.clientX; grip.sy = e.clientY; }
    show();
  });
  function release(e) {
    if (!grip || e.pointerId !== grip.id) return;
    var tapped = !grip.moved && e.type === 'pointerup';
    grip = null;
    strip.classList.remove('is-gripped');
    if (state === 'free') keep();
    else if (tapped) pull();
  }
  strip.addEventListener('pointerup', release);
  strip.addEventListener('pointercancel', release);
  strip.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && (state === 'held' || state === 'feeding')) { e.preventDefault(); set('held'); pull(); }
  });
  strip.addEventListener('dragstart', function (e) { e.preventDefault(); });

  win.Machine = {
    deliver: function (then) {
      kept = then; grip = null; out = 0;
      strip.classList.remove('is-gripped');
      strip.removeAttribute('aria-disabled');
      set('feeding');
      show();
      feed(HANG, 2.8, 9, function () { if (state === 'feeding') set('held'); });
    }
  };
})(window);
