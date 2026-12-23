'use strict';

/*
 * The photo booth (pages/photobooth.html).
 *
 * You and your room are shown as they are, in a slightly kinder light (light.js),
 * with goldfish swimming in front of you and behind (goldfish.js). Touch thumb
 * and finger together, then open them, and a goldfish grows between them; hold
 * still and it is let go. They come to a pointing finger. One can be picked up
 * and moved, pulled out of the picture, or clicked away. Cross thumb and finger
 * into a small heart, and hearts come out of it. A peace sign, the red mark or
 * the space bar takes the photos: four on a strip, or two or one on a card, to
 * save or print.
 *
 * Before all that the page is the front of an old twin-lens camera, seen
 * straight on (camera.webp). The window is its screen, with the fish already
 * moving there, and touching it is stepping in: the screen grows into the
 * window.
 *
 * There are two booths, and two words under the window to choose between them.
 * In the other the lights are off and smiskis come out (smiski.js).
 *
 * Hands are found by MediaPipe's hand landmarker, you by its selfie segmenter
 * (so that fish can pass behind you, and smiskis sit on you) and your face by
 * its face detector (so that fish steer round it), all in look.js. They are
 * fetched only once someone steps in, and run on this computer: no picture is
 * sent anywhere. Without them a mouse or a finger on the window makes them
 * (press and drag).
 *
 * Phones and old laptops get the same booth, drawn at the size their screen can
 * show and less finely if they cannot keep up (`fit`, `pace`); a photo is always
 * taken at its full size (`snap`).
 */
(function () {
  var doc = document, win = window, body = doc.body, Paint = win.Paint;
  function el(id) { return doc.getElementById(id); }
  var stage = el('stage'), marks = el('marks');
  if (!stage || !stage.getContext || !Paint) return;

  var pen = marks.getContext('2d');
  var hint = el('hint'), count = el('count'), flash = el('flash');
  var W = stage.width, H = stage.height;            // a photo, 4 x 3
  function sheet() { var c = doc.createElement('canvas'); c.width = W; c.height = H; return c; }
  /* `stage` is the whole picture, square to its edges; on the strip it has a
     painted one. `shoal` is whatever is behind you. */
  var shoal = sheet(), ctx = stage.getContext('2d'), deep = shoal.getContext('2d');
  var TAU = Math.PI * 2;
  var calm = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function wait(ms) { return new Promise(function (go) { setTimeout(go, ms); }); }
  function clock() { return performance.now() / 1000; }

  /* ─── how finely it is drawn ───────────────────────────────────── */

  /* Everything is measured in a photo's own pixels, W by H, and drawn `fine`
     times that size: as large as the window is on this screen, and no larger. A
     computer that cannot keep up goes down LEVELS, a step at a time: how fine at
     most, and how many smiskis are drawn anew in one go. At the last it draws
     only every other time, which is steadier than now and then. */
  var LEVELS = [{ most: 1, crew: 4 }, { most: 0.75, crew: 3 }, { most: 0.58, crew: 2 }, { most: 0.46, crew: 1, half: true }];
  var level = 0, fine = 1, touch = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
  function size(k) {
    var w = Math.round(W * k), h = Math.round(H * k);
    fine = w / W;
    if (stage.width === w) return;
    [stage, shoal, marks].forEach(function (c) { c.width = w; c.height = h; });
    if (light) light.size(w, h);
    drawn = marked = true;
  }
  var wide = 0;
  function measure() { wide = stage.getBoundingClientRect().width * Math.min(win.devicePixelRatio || 1, 2); }
  function fit() { size(clamp(Math.ceil(wide / W * 20) / 20, 0.4, LEVELS[level].most)); }

  /* judged by how long the pictures take to come, once whatever was loading is
     done. If all goes well for a while it may have been a passing thing, so it
     tries the step above again, but only twice. */
  var slow = 0, counted = 0, easy = 0, well = 0, tries = 2;
  function pace(gap, now) {
    if (gap > 1 || now < easy) { slow = counted = 0; return; }
    slow += gap; counted++;
    if (slow < 1.5) return;
    if (slow / counted > (LEVELS[level].half ? 1 : 1 / 40) && level < LEVELS.length - 1) { level++; easy = now + 0.7; well = 0; }
    else if (slow / counted < 1 / 55) { if (++well > 5 && level && tries) { level--; tries--; easy = now + 0.7; well = 0; } }
    else well = 0;
    slow = counted = 0;
  }

  /* ─── where the visit has got to ───────────────────────────────── */

  var state = 'idle';
  function setState(s, inside) {                     // `inside`: idle, but only until the camera is back
    state = s;
    body.setAttribute('data-state', s);
    front(s === 'idle' && !inside);
  }
  function tell(text) { if (hint.textContent !== text) hint.textContent = text; }

  /* ─── the camera it all begins at ──────────────────────────────── */

  var glass = el('glass'), tools = doc.querySelector('.tools'), words = doc.querySelector('.choices');
  var out = true, going = 0, still = 0;

  /* The page is the front of the camera, seen straight on, and the window is
     drawn small enough to be its screen. camera.webp is measured in units, 27
     across and 18 down: the screen is 4.8 wide, and 3 below the middle of what
     must be in view, which is 10 high and has some room round it. The rest is
     leather, there to reach the edges of any page. */
  function stand() {
    if (!out) return;
    var vw = doc.documentElement.clientWidth, vh = win.innerHeight;
    var over = vw > 640 ? 24 : 62, under = hint.offsetHeight + 72;        // the names of the pages; the rooms and the help
    var unit = Math.min((vh - over - under) / 11.8, vw / 7.4, 140), middle = over + (vh - over - under) / 2;
    var pages = doc.querySelector('.site-nav');
    if (pages && vw > 1200) unit = Math.min(unit, (vw / 2 - pages.offsetWidth - 46) / 4.5);     // the seam beside the front stays clear of them
    function left(e) { var x = e.offsetWidth / 2; for (; e; e = e.offsetParent) x += e.offsetLeft; return x; }   // the middle of it, on the page
    function down(e) { var y = 0; for (; e; e = e.offsetParent) y += e.offsetTop; return y; }        // all the way up: while the page is arriving the booth counts as a parent
    var base = down(tools) + tools.offsetHeight + hint.offsetHeight + 14;
    function set(name, v) { body.style.setProperty(name, v); }
    set('--s', (unit * 4.8 / glass.offsetWidth).toFixed(4));
    set('--x', (vw / 2 - left(glass)).toFixed(1) + 'px');
    set('--y', (middle + unit * 3.04 - down(glass) - glass.offsetHeight / 2).toFixed(1) + 'px');
    set('--low', (vh - 22 - base).toFixed(1) + 'px');
    set('--mid', (vw / 2 - left(words)).toFixed(1) + 'px');
    body.classList.add('is-still');                  // it is simply there: only stepping in is a movement
    measure();
    clearTimeout(still);
    still = setTimeout(function () { body.classList.remove('is-still'); }, 120);
  }

  function arrive() {                                // through the screen
    if (out) return;
    clearTimeout(going);
    body.classList.remove('is-going');
    measure();
    inside.splice(0).forEach(function (go) { go(); });
  }
  var inside = [];
  function onceInside(go) { if (body.classList.contains('is-going')) inside.push(go); else go(); }
  glass.addEventListener('transitionend', function (e) { if (e.target === glass && e.propertyName === 'transform') arrive(); });

  function front(on) {
    if (on === out) return;
    out = on;
    clearTimeout(going);
    body.classList.toggle('is-going', !on);
    if (on) stand(); else going = setTimeout(arrive, calm ? 0 : 3000);     // in case the end of it is never told
    body.classList.toggle('is-front', on);
  }

  var HANDS = 'pinch and open your fingers to make a goldfish. pinch one to move it, or pull it off the edge to remove it. a finger heart sends hearts, a peace sign takes the photos.';
  var MOUSE = 'press and drag to make one. drag one to move it, click it to remove it. the red button takes the photos.';
  var SHY = 'pinch, open your fingers, drop one on your shoulder. pinch one to move it, or pull it off the edge to remove it. a finger heart sends hearts, a peace sign takes the photos.';
  function help() { return !finder ? MOUSE : booth === 'smiski' ? SHY : HANDS; }

  /* ─── what swims, and what glows ───────────────────────────────── */

  function make(x, y) { return booth === 'smiski' ? crew.make(x, y) : gold.make(x, y); }
  function letGo(t) { if (t.smiski) crew.letGo(t); else gold.letGo(t); }

  /* The one painting of a koi, for a sticker, laid in thin slices along a bent
     back. It is put together on a sheet of its own, so its shadow has the same
     shape. */
  var KOI_PAINT = [[213, 88, 58], [227, 142, 84], [68, 66, 66], [222, 128, 138]];
  var SLICES = 64, roll = doc.createElement('canvas'), tub = roll.getContext('2d');
  function drawKoi(t, alpha) {
    var b = t.art, L = 90 + 230 * t.size, D = Paint.DPR, n = SLICES, m = ctx.getTransform().a || 1;
    var half = Math.ceil(L * 0.82 * m), size = half * 2, k = L * m / b.L, wide = b.c.width / n, i, u, x = 0, y = 0, a, back = [], mid;
    if (alpha < 0.01 || L < 3) return;
    if (roll.width < size) roll.width = roll.height = size;
    tub.setTransform(1, 0, 0, 1, 0, 0);
    tub.clearRect(0, 0, size + 2, size + 2);

    for (i = 0; i <= n; i++) {                       // the back, nose to tail, x running to the tail
      u = ((i + 0.5) * wide / D - b.pad) / b.L;
      a = clamp(u, 0, 1);
      a = (t.bend || 0) * (0.42 - 0.95 * Math.pow(a, 1.25)) - (0.05 + 0.34 * a * a) * Math.cos(t.phase - a * 4.6);
      back.push({ x: x, y: y, a: a });
      if (u < 0.45) mid = i;
      x += Math.cos(a) * wide / D; y += Math.sin(a) * wide / D;
    }
    mid = back[mid];
    for (i = n - 1; i >= 0; i--) {
      a = t.th + Math.PI;
      x = (back[i].x - mid.x) * k; y = (back[i].y - mid.y) * k;
      tub.setTransform(1, 0, 0, 1, half + Math.cos(a) * x - Math.sin(a) * y, half + Math.sin(a) * x + Math.cos(a) * y);
      tub.rotate(a + back[i].a);
      tub.scale(k, k);
      u = Math.min(b.c.width - i * wide, wide * 1.35);         // a little over the next, so no gap opens on a bend
      tub.drawImage(b.c, i * wide, 0, u, b.c.height, -wide / D / 2, -b.h / 2, u / D, b.h);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(52, 84, 92, 0.34)';      // on whatever is below
    ctx.shadowBlur = 0.05 * L * m;
    ctx.shadowOffsetX = -0.035 * L * m; ctx.shadowOffsetY = 0.07 * L * m;
    ctx.drawImage(roll, 0, 0, size, size, t.x - half / m, t.y - half / m, size / m, size / m);
    ctx.restore();
  }

  /* those behind you go to light.js, which lays you over them; often there is nobody */
  var drawn = false;
  function drawBehind() {
    if (drawn) { deep.setTransform(1, 0, 0, 1, 0, 0); deep.clearRect(0, 0, shoal.width, shoal.height); drawn = false; }
    deep.setTransform(fine, 0, 0, fine, 0, 0);
    if (night && crew.behind(deep, smooth(night))) drawn = true;
    if (gold && night < 1 && gold.behind(deep, smooth(1 - night))) drawn = true;
  }
  function drawFront() {
    if (night) crew.front(ctx, smooth(night));
    if (gold && night < 1) gold.front(ctx, smooth(1 - night));
  }

  /* ─── which booth ──────────────────────────────────────────────── */

  /* `night` follows the choice. The crew are the smiskis; `gold` is the tankful
     of goldfish, or null if this browser cannot draw them: then there are only
     smiskis */
  var booth = 'tank', night = 0, crew = win.Smiski.open(W, H, topOfYou), gold = win.Goldfish ? win.Goldfish.open(W, H) : null;
  var SEEN = { smiski: 'you in a dim room, with small glowing figures about you', tank: 'you, with goldfish swimming in front of you and behind' };

  /* how far down the picture you begin, in one column of it */
  function topOfYou(x) {
    var r = crop(), w = you.mask.width, h = you.mask.height, mx = Math.floor((W - x - r.x) / r.w * w), y;
    if (!you.on || mx < 0 || mx >= w) return null;
    for (y = Math.max(0, Math.floor(-r.y / r.h * h)); y < h; y++) if (you.img.data[(y * w + mx) * 4 + 3] > 127) return r.y + y / h * r.h;
    return null;
  }

  /* It can be chosen before you step in, too; the first time, a couple of those
     who live in the other one are already about. */
  var met = false;
  function change(to) {
    if (state !== 'live' && state !== 'idle' || booth === to) return;
    hands.forEach(function (h) { if (h.toy || h.grab) drop(h); });
    booth = to;
    if (to === 'smiski') {
      crew.home();
      if (state === 'idle' && !met) [[0.24, 0.3], [0.74, 0.42]].forEach(function (p) {
        var t = crew.make(p[0] * W, H * 0.8);
        t.size = p[1]; crew.letGo(t);
      });
      met = true;
    } else gold.home();
    stage.setAttribute('aria-label', SEEN[to]);
    body.setAttribute('data-booth', to);
    choices.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-choose') === to ? 'true' : 'false'); });
    if (state === 'live') tell(help());
  }

  /* ─── you ────────────────────────────────────────── */

  var video = doc.createElement('video'), stream = null, shown = 0;
  video.muted = true; video.playsInline = true;
  video.setAttribute('playsinline', '');

  /* your outline, a small mask, and your face */
  var you = { on: false, mask: doc.createElement('canvas'), img: null }, faces = [];

  function haveFaces(found) {
    var r = crop();
    if (!stream) return;
    faces = found.map(function (b) { return { x: W - (r.x + (b.x + b.w / 2) * r.w), y: r.y + (b.y + b.h * 0.42) * r.h, r: b.w * r.w * 0.62 }; });
  }
  function haveYou(img) {
    var g = you.mask.getContext('2d');
    if (!img || !stream) { you.on = false; return; }
    if (you.mask.width !== img.width || you.mask.height !== img.height) { you.mask.width = img.width; you.mask.height = img.height; }
    you.img = img;
    g.putImageData(img, 0, 0);
    addHands(g, img.width, img.height);
    you.on = true;
    if (light) light.outline(you.mask);
  }

  /* the segmenter tends to lose a raised finger, but the hand finder knows
     where each one is: draw them into the outline */
  var BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];
  function addHands(g, w, h) {
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#000';
    hands.forEach(function (o) {
      if (!o.raw || o.missing) return;
      g.lineWidth = Math.hypot((o.raw[0].x - o.raw[9].x) * w, (o.raw[0].y - o.raw[9].y) * h) * 0.24;
      BONES.forEach(function (line) {
        g.beginPath();
        line.forEach(function (n) { g.lineTo(o.raw[n].x * w, o.raw[n].y * h); });
        g.stroke();
      });
    });
  }

  /* the part of the camera's picture that fills a 4 x 3 photo */
  function crop() {
    var vw = video.videoWidth || 4, vh = video.videoHeight || 3, k = Math.max(W / vw, H / vh);
    return { w: vw * k, h: vh * k, x: (W - vw * k) / 2, y: (H - vh * k) / 2 };
  }

  /* light.js puts the picture together; where there is no WebGL, `plain` makes do */
  var light = null, known = 0;

  /* Webcams see a room as darker than it feels, so the light is evened out: the
     face, or failing that the middle of the picture, is brought to one level. */
  var gauge = doc.createElement('canvas'), gain = 1, metered = 0;
  gauge.width = gauge.height = 12;
  var dial = gauge.getContext('2d', { willReadFrequently: true });
  function peek(x, y, w, h) {                        // at a part of what the camera sees
    var r = crop(), k = video.videoWidth / r.w, l = clamp(x, 0, W - 40), t = clamp(y, 0, H - 40);
    w = clamp(x + w, l + 20, W) - l; h = clamp(y + h, t + 20, H) - t;
    dial.drawImage(video, (l - r.x) * k, (t - r.y) * k, w * k, h * k, 0, 0, 12, 12);
  }
  function meter(now) {
    var f = faces[0], d, i, sum = 0, want;
    if (video.readyState >= 2 && stream && now - metered > 0.2) {
      metered = now;
      if (f) peek(W - f.x - f.r * 0.7, f.y - f.r * 0.7, f.r * 1.4, f.r * 1.4);
      else peek(W * 0.2, H * 0.15, W * 0.6, H * 0.7);
      d = dial.getImageData(0, 0, 12, 12).data;
      for (i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      want = clamp(0.56 / Math.max(sum / 144 / 255, 0.05), 1, f ? 1.45 : 1.3);     // only ever a little, so a dark skin stays dark
      gain += (want - gain) * 0.15;
    }
    return gain;
  }

  function drawYou(dt, now) {
    var on = stream && video.readyState >= 2;
    shown = on ? Math.min(1, shown + dt / 1.4) : Math.max(0, shown - dt / 0.6);
    ctx.setTransform(fine, 0, 0, fine, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (light && light.ready()) {
      known += clamp((you.on ? 1 : 0) - known, -dt * 1.2, dt * 1.2);   // they pass behind once it knows which part is you
      light.draw(on ? video : null, drawn ? shoal : null, crop(), smooth(shown), smooth(known), smooth(night), meter(now));
      ctx.drawImage(light.canvas, 0, 0, W, H);
    } else plain(on);
  }

  function plain(on) {
    var r = crop();
    ctx.fillStyle = night > 0.5 ? '#3d4f54' : '#0a0c22';
    ctx.fillRect(0, 0, W, H);
    if (on) {
      ctx.save();
      ctx.globalAlpha = smooth(shown);
      ctx.translate(W, 0);
      ctx.scale(-1, 1);                              // a mirror
      ctx.drawImage(video, r.x, r.y, r.w, r.h);
      ctx.restore();
    }
    ctx.globalAlpha = 0.18 + 0.22 * night;
    ctx.fillStyle = '#0c1a1b';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    if (drawn) ctx.drawImage(shoal, 0, 0, W, H);
  }

  /* the picture as it is on the strip: water that ran out over the page, the picture
     inside its ragged edge, and the pigment that settled there */
  var edges = null, framed = null, inFrame = null;
  function frameUp(g, pic, n, x, y, fx, fy) {
    if (!edges) { edges = [Paint.edge(W, H, 3), Paint.edge(W, H, 21)]; framed = sheet(); inFrame = framed.getContext('2d'); }      // slow to paint, so not before there is a photo
    var edge = edges[n % edges.length];
    function lay(c, what) { c.save(); c.translate(fx ? W : 0, fy ? H : 0); c.scale(fx ? -1 : 1, fy ? -1 : 1); c.drawImage(what, 0, 0, W, H); c.restore(); }
    inFrame.globalCompositeOperation = 'copy';
    inFrame.drawImage(pic, 0, 0);
    inFrame.globalCompositeOperation = 'source-over';
    lay(inFrame, edge.rim);
    inFrame.globalCompositeOperation = 'destination-in';
    lay(inFrame, edge.mask);
    g.save();
    g.translate(x, y);
    lay(g, edge.stain);
    g.drawImage(framed, 0, 0);
    g.restore();
  }

  /* ─── hands ────────────────────────────────────────────────────── */

  /* A hand is { thumb, tip, gap, pointing, peace }, in the photo's own pixels.
     `gap` is thumb to finger against the size of the hand (the same measure
     cupidbity/spiderlily uses), so it reads the same near the camera or far. */
  var SHUT = 0.32, OPEN = 1.35;
  var hands = [], finder = null, seenAt = -1, nextLook = 0, hover = null;

  function readHand(lm) {
    var r = crop();
    var p = lm.map(function (q) { return { x: W - (r.x + q.x * r.w), y: r.y + q.y * r.h }; });
    function far(a, b) { return Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y); }
    function up(tip, knuckle) { return far(tip, 0) > far(knuckle, 0) * 1.12; }
    var palm = far(0, 9) || 1, folded = !up(16, 14) && !up(20, 18);
    /* A finger heart: thumb and first finger laid across each other near their
       ends, the rest folded. In a pinch they meet at the very tips instead, and
       in a fist the finger points back at the wrist. Seen from the back of the
       hand the two are read as lying side by side, so that will do as well. */
    function crossed(a, b, c, d) {
      var x = p[b].x - p[a].x, y = p[b].y - p[a].y, X = p[d].x - p[c].x, Y = p[d].y - p[c].y, k = x * Y - y * X, t, u;
      if (Math.abs(k) < 0.3 * Math.hypot(x, y) * Math.hypot(X, Y)) return x * X + y * Y > 0 && far(b, d) < palm * 0.3;
      t = ((p[c].x - p[a].x) * Y - (p[c].y - p[a].y) * X) / k; u = ((p[c].x - p[a].x) * y - (p[c].y - p[a].y) * x) / k;
      return t > -0.4 && t < 0.88 && u > -0.25 && u < 0.88;
    }
    return {
      heart: folded && !up(12, 10) && far(4, 8) < palm * 0.62 && far(8, 0) > far(6, 0) * 1.04 && far(4, 0) > far(3, 0) && crossed(3, 4, 6, 8),
      raw: lm, wrist: p[0], thumb: p[4], tip: p[8], other: p[12], gap: far(4, 8) / palm,
      pointing: up(8, 6),
      peace: folded && up(8, 6) && up(12, 10) && far(8, 12) > palm * 0.3
    };
  }

  /* carry each hand on from the last look, by whichever wrist is nearest */
  function follow(found, dt) {
    var ease = 1 - Math.exp(-dt / 0.055);
    hands.forEach(function (h) { if (!h.mouse) h.fresh = false; });
    found.forEach(function (f) {
      var best = null, near = 260;
      hands.forEach(function (h) {
        if (h.mouse || h.fresh) return;
        var d = Math.hypot(h.wrist.x - f.wrist.x, h.wrist.y - f.wrist.y);
        if (d < near) { near = d; best = h; }
      });
      if (!best) { best = f; best.held = 0; hands.push(best); }
      else {
        ['wrist', 'thumb', 'tip', 'other'].forEach(function (k) {
          best[k].x += (f[k].x - best[k].x) * ease; best[k].y += (f[k].y - best[k].y) * ease;
        });
        best.gap += (f.gap - best.gap) * ease;
        best.raw = f.raw; best.pointing = f.pointing; best.peace = f.peace; best.heart = f.heart;
      }
      best.fresh = true; best.missing = 0;
    });
    hands.forEach(function (h) { if (!h.mouse && !h.fresh) h.missing = (h.missing || 0) + dt; });
  }

  function haveHands(found) {
    var now = clock();
    if (stream) follow(found.map(readHand), look.last ? clamp(now - look.last, 0.01, 0.2) : 0.03);
    look.last = now;
  }
  var looking = false;
  function look(now) {
    if (!finder || looking || !stream || video.readyState < 2 || video.currentTime === seenAt || now < nextLook) return;
    looking = now;
    seenAt = video.currentTime;
    finder.see(video).then(function () {
      looking = false;
      nextLook = clock() + Math.min((clock() - now) * (finder.apart ? 0.25 : 1), 0.3);       // a slow computer is not looking all of the time
    }, function () {                                 // it broke: the mouse still works
      looking = false; finder = loading = null; hands = hands.filter(function (h) { return h.mouse || drop(h); }); faces = []; you.on = false;
      if (state === 'live') tell(MOUSE);
    });
  }

  /* the goldfish or the smiski at a point, if there is one */
  function find(p, look) { return booth === 'smiski' ? crew.find(p.x, p.y, look) : gold.find(p.x, p.y); }
  function remove(t) { t.held = false; t.going = 0.001; }

  /* One that is already there can be picked up, by a pinch or by pressing on
     it, and moved; pulled out of the picture, it is gone. */
  function carry(h, p) {
    var t = h.grab;
    if (!t.held) { t.held = true; if (t.smiski) crew.lift(t); else gold.lift(t); }
    t.x += (p.x - t.x) * 0.45; t.y += (p.y - t.y) * 0.45;
  }
  function putDown(h, p, lost) {                     // `lost`: the hand went out of sight, most likely over the edge
    var t = h.grab, m = lost ? 110 : 26;
    h.grab = null; h.ready = false;
    if (p.x < m || p.x > W - m || p.y < m / 2 || p.y > H - (lost ? 50 : 0)) remove(t);
    else if (t.held) letGo(t);
  }

  /* what each hand is doing: shut, then opening round something, then still */
  function work(h, dt) {
    var v = clamp((h.gap - SHUT) / (OPEN - SHUT), 0, 1), t = h.toy, shut = h.gap < SHUT, mid;
    if (!h.mouse) {
      mid = { x: (h.thumb.x + h.tip.x) / 2, y: (h.thumb.y + h.tip.y) / 2 };
      /* fingers that turn out to be a heart let go of what they had hold of */
      h.meant = h.grab && h.heart && !h.missing ? (h.meant || 0) + dt : 0;
      if (h.meant > 0.15) { t = h.grab; h.grab = null; h.ready = false; if (t.held) letGo(t); h.shut = true; return; }
      if (h.grab) {
        if (h.missing > 0.35) putDown(h, mid, true);
        else if (h.gap > SHUT + 0.12) putDown(h, mid);
        else if (!h.missing) carry(h, mid);
        h.shut = true;
        return;
      }
      if (shut && !h.shut && !t && !h.missing && !h.love && !h.heart) h.grab = find(mid);
      h.shut = shut;
      if (h.grab) return;
    } else if (h.grab) {
      if (Math.hypot(h.tip.x - h.thumb.x, h.tip.y - h.thumb.y) > 8) h.moved = true;
      if (h.moved) carry(h, h.tip);
      return;
    }
    if (h.missing > 0.35) { if (t) drop(h); return; }
    if (!t && h.love) { h.ready = false; return; }   // that is a heart, not a pinch
    if (h.gap < SHUT) {
      if (t && t.size < 0.12) { t.gone = true; h.toy = null; }
      else if (t) drop(h);
      h.ready = true;
      return;
    }
    if (!t && h.ready && h.gap > SHUT + 0.08) {
      h.ready = false;
      t = h.toy = make((h.thumb.x + h.tip.x) / 2, (h.thumb.y + h.tip.y) / 2);
      h.mark = 0; h.still = 0;
    }
    if (!t) return;
    t.x = (h.thumb.x + h.tip.x) / 2; t.y = (h.thumb.y + h.tip.y) / 2;
    t.size = v;
    t.th = Math.atan2(h.tip.y - h.thumb.y, h.tip.x - h.thumb.x);
    if (Math.abs(v - h.mark) > 0.09) { h.mark = v; h.still = 0; }
    else h.still += dt;
    if (!h.mouse && v > 0.15 && h.still > 0.7) drop(h);
  }

  function drop(h) {
    if (h.grab) { putDown(h, h.mouse ? h.tip : { x: (h.thumb.x + h.tip.x) / 2, y: (h.thumb.y + h.tip.y) / 2 }); return; }
    if (h.toy) letGo(h.toy);
    h.toy = null; h.still = 0;
  }

  /* ─── hearts ───────────────────────────────────────────────────── */

  /* Out of a finger heart come pixel hearts, one after another for as long as
     the fingers are held, and they climb. They grow and shrink a whole pixel
     at a time, as such hearts do. They are in the picture, so in the photos too. */
  var PIXELS = ['.oo.oo.', 'owooooo', 'oooooox', '.oooox.', '..oox..', '...x...'];
  var HEARTS = [{ o: '#f2415a', x: '#c42748' }, { o: '#ff7f9f', x: '#e0567f' }, { o: '#ffb3c6', x: '#f28aa8' }];
  var hearts = [], cast = [];
  function heartOf(i) {                              // a dot for every pixel
    if (cast[i]) return cast[i];
    var c = cast[i] = doc.createElement('canvas'), g = c.getContext('2d');
    c.width = 7; c.height = PIXELS.length;
    PIXELS.forEach(function (row, y) {
      row.split('').forEach(function (p, x) { if (p !== '.') { g.fillStyle = p === 'w' ? '#fff' : HEARTS[i][p]; g.fillRect(x, y, 1, 1); } });
    });
    return c;
  }
  function adore(h, dt) {
    var on, x, y, big, side;
    h.love = clamp((h.love || 0) + (h.heart && !h.missing && !h.toy && !h.grab ? dt : -dt), 0, 0.4);
    on = h.love > (h.loving ? 0.1 : 0.2);
    if (!on) { h.loving = null; return; }
    x = (h.thumb.x + h.tip.x) / 2; y = Math.min(h.thumb.y, h.tip.y);
    big = clamp(Math.hypot(h.wrist.x - x, h.wrist.y - y) / 14, 6, 14);       // how large a pixel is, for a hand of this size
    if (!h.loving) { h.loving = { n: 0 }; h.next = 0; }
    h.loving.x = x; h.loving.y = y - big * 6;
    h.next -= dt;
    if (h.next > 0) return;
    h.next = calm ? 0.6 : h.loving.n < 3 ? 0.09 : 0.2;                        // a few at once, and then a steady stream
    side = h.loving.n % 2 ? 1 : -1;
    hearts.push({ i: h.loving.n % 3, x: x + side * rnd(0, 3) * big, y: y - big * 3, cell: h.loving.n % 3 ? big * rnd(0.45, 0.75) : big * rnd(0.85, 1.05),
                  age: 0, life: rnd(1.9, 2.9), way: side * rnd(10, 85), up: rnd(150, 250), sway: rnd(0, TAU) });
    h.loving.n++;
  }
  function drawHearts(dt) {
    if (!hearts.length) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    hearts.forEach(function (o) {
      var c = heartOf(o.i), k, x;
      o.age += dt;
      o.x += o.way * dt; o.way *= Math.exp(-dt / 0.9);
      o.y -= o.up * dt; o.up += (95 - o.up) * (1 - Math.exp(-dt / 0.7));
      k = o.cell * Math.min(1, o.age / 0.16) * (o.age < 0.26 && o.age > 0.12 ? 1.2 : 1) * clamp((o.life - o.age) / 0.35, 0, 1);
      k = Math.round(k);
      if (k < 1) return;
      x = o.x + 14 * Math.sin(o.age * 2.6 + o.sway);
      ctx.drawImage(c, Math.round((x - k * 3.5) / k) * k, Math.round((o.y - k * 3) / k) * k, c.width * k, c.height * k);
    });
    ctx.restore();
    hearts = hearts.filter(function (o) { return o.age < o.life; });
  }

  var PEACE = 0.8;                                   // seconds a peace sign is held
  function handsAt(dt) {
    hands.forEach(function (h) {
      if (!h.mouse) adore(h, dt);
      work(h, dt);
      if (h.mouse) return;
      h.held = h.peace && !h.toy && !h.grab && !h.missing && state === 'live' ? (h.held || 0) + dt : 0;
      if (h.held > PEACE) { h.held = 0; shoot(); }
    });
    hands = hands.filter(function (h) { return h.mouse ? !h.done : !(h.missing > 0.5); });
  }

  /* where the booth thinks your fingers are; never in a photo */
  var marked = true;
  function drawMarks() {
    if (marked) { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, marks.width, marks.height); marked = false; }
    if (state !== 'live' || !hands.length) return;
    marked = true;
    pen.setTransform(fine, 0, 0, fine, 0, 0);
    pen.fillStyle = pen.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    pen.lineCap = 'round';
    pen.shadowColor = 'rgba(52, 80, 78, 0.6)';
    pen.shadowBlur = 8 * fine;
    hands.forEach(function (h) {
      if (h.missing > 0.15 || h.mouse || h.loving) return;
      if (h.held > 0) {                              // a ring that fills while the peace sign is held
        pen.lineWidth = 5;
        pen.beginPath();
        pen.arc((h.tip.x + h.other.x) / 2, Math.min(h.tip.y, h.other.y) - 50, 24, -Math.PI / 2, -Math.PI / 2 + TAU * h.held / PEACE);
        pen.stroke();
        return;
      }
      [h.thumb, h.tip].forEach(function (p) { pen.beginPath(); pen.arc(p.x, p.y, 6, 0, TAU); pen.fill(); });
      if (h.gap < SHUT) {
        pen.lineWidth = 2.5;
        pen.beginPath(); pen.arc((h.thumb.x + h.tip.x) / 2, (h.thumb.y + h.tip.y) / 2, 26, 0, TAU); pen.stroke();
      }
    });
  }

  /* ─── the mouse, or a finger on the window ─────────────────────── */

  function at(e) {
    var b = stage.getBoundingClientRect();
    return { x: (e.clientX - b.left) / b.width * W, y: (e.clientY - b.top) / b.height * H };
  }
  function stretch(h) { h.gap = SHUT + 0.01 + Math.hypot(h.tip.x - h.thumb.x, h.tip.y - h.thumb.y) / 300 * (OPEN - SHUT); }

  stage.addEventListener('pointerdown', function (e) {
    if (state !== 'live' || (e.button && e.pointerType === 'mouse')) return;
    var p = at(e);
    hover = null;
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* it only helps a drag that leaves the window */ }
    hands.push({ mouse: true, id: e.pointerId, thumb: p, tip: { x: p.x, y: p.y }, gap: SHUT + 0.01, ready: true, grab: find(p) });
  });
  stage.addEventListener('pointermove', function (e) {
    var p = at(e), h = hands.filter(function (o) { return o.mouse && o.id === e.pointerId && !o.done; })[0];
    if (h) { h.tip = p; stretch(h); }
    else if (e.pointerType === 'mouse' && state !== 'shooting') { hover = p; stage.style.cursor = state === 'live' && find(p, true) ? 'pointer' : ''; }
  });
  stage.addEventListener('pointerleave', function () { hover = null; });
  ['pointerup', 'pointercancel'].forEach(function (name) {
    stage.addEventListener(name, function (e) {
      hands.forEach(function (h) {
        if (!h.mouse || h.id !== e.pointerId || h.done) return;
        if (h.grab && !h.moved && name === 'pointerup') {      // a click on one: off it goes
          remove(h.grab); h.grab = null; h.done = true;
          return;
        }
        if (h.grab) { drop(h); h.done = true; return; }
        work(h, 0);                                  // a quick drag can end before the next frame
        if (!h.toy || h.toy.size < 0.12) {       // a tap: a middling one, on the spot
          if (h.toy) h.toy.gone = true;
          h.toy = make(h.thumb.x, h.thumb.y);
          h.toy.size = booth === 'smiski' ? rnd(0.3, 0.5) : rnd(0.45, 0.7);
          h.toy.th = rnd(0, TAU);
        }
        drop(h);
        h.done = true;
      });
    });
  });

  /* ─── stepping in and out ──────────────────────────────────────── */

  var loading = null;
  function loadFinder() {
    if (!loading) loading = win.Look ? win.Look.open({ hands: haveHands, faces: haveFaces, you: haveYou }) : Promise.reject();
    return loading.catch(function (e) { loading = null; throw e; });
  }

  function leaveCamera() {
    hearts = [];
    hands.forEach(drop);                             // or whatever they hold would hang there
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null; video.srcObject = null; seenAt = -1; look.last = 0; hands = []; faces = []; you.on = false;
  }

  var entering = false;
  function enter() {
    if (entering) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      tell('this browser will not lend the booth a camera.');
      return;
    }
    entering = true;
    tell('say yes to the camera …');
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false
    }).then(function (s) {
      stream = s;
      video.srcObject = s;
      s.getVideoTracks()[0].addEventListener('ended', function () {     // unplugged, or taken back
        if (stream === s) { cancel(); leaveCamera(); setState('idle'); tell('the camera went away. touch the screen to start again.'); }
      });
      return video.play();
    }).then(function () {
      setState('live');
      tell('looking for your hands …');
      onceInside(function () {                       // opening it holds everything up for a moment, so not on the way in
        new Image().src = '../static/photobooth/leather.webp';       // and what the strip will lie on
        loadFinder().then(function (f) { finder = f; easy = clock() + 2; if (state === 'live') tell(help()); },
                          function () { if (state === 'live') tell(help()); });
      });
    }).catch(function (e) {
      leaveCamera();
      setState('idle');
      tell(e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? 'no camera found on this device.' :
           e && e.name === 'NotReadableError' ? 'something else is using the camera.' :
           'the booth cannot see you. allow the camera, then touch the screen again.');
    }).then(function () { entering = false; });
  }

  /* ─── the photos ──────────────────────────────────────────────── */

  var shots = 4, run = 0, developing = false;
  function cancel() { run++; developing = false; count.textContent = ''; }

  function snap() {
    var c = sheet();
    size(1);                                         // a photo is as fine as can be, whatever the window makes do with
    crew.fresh();
    render(0, clock());
    c.getContext('2d').drawImage(stage, 0, 0);
    easy = clock() + 1;
    flash.classList.remove('is-on');
    void flash.offsetWidth;                          // so the flash plays again
    flash.classList.add('is-on');
    return c;
  }

  function shoot() {
    if (state !== 'live') return;
    var me = ++run, photos = [], many = shots;
    hands.forEach(function (h) { if (h.mouse) { drop(h); h.done = true; } });
    setState('shooting');

    function next() {
      var n = 3;
      tell(many === 1 ? 'ready …' : (photos.length + 1) + ' of ' + many);
      function tick() {
        if (me !== run) return;
        if (n) { count.textContent = n--; return wait(850).then(tick); }
        count.textContent = '';
        photos.push(snap());
        return wait(900).then(function () { if (me === run) return photos.length < many ? next() : develop(photos); });
      }
      return tick();
    }
    next();
  }

  /* ─── the strip ────────────────────────────────────────────────── */

  /* Four make a strip of 2 x 6 inches, the size of a real one; two make a card
     of 4 x 6, and one a card of 4 x 3. All are 1200 across; `size` is how wide
     a photo is against its own pixels, and `date` how far that is from the
     foot. Two strips, two small cards or one large one fill a 4 x 6 sheet. */
  var SW = 1200, STEP = 794, SHAPES = {
    4: { high: 3600, top: 74, size: 1, date: 118 },
    2: { high: 1800, top: 74, size: 1, date: 74 },
    1: { high: 900, top: 60, size: 0.89, date: 72 }
  }, shape = SHAPES[4];
  var strip = null, stripUrl = '', taken = [], base = null;

  /* Paintings down a strip of paper. One fish has got out and is on its way
     between two of them; another is by the date. */
  function layStrip(photos, paper) {
    var c = doc.createElement('canvas'), g = c.getContext('2d'), keep = ctx, date, x, i, wide = 27, n = photos.length, SH = shape.high, TOP = shape.top;
    c.width = SW; c.height = SH;
    g.fillStyle = paper.paper;
    g.fillRect(0, 0, SW, SH);
    photos.forEach(function (p, n) {
      g.save(); g.translate((SW - W * shape.size) / 2, TOP + n * STEP); g.scale(shape.size, shape.size);
      frameUp(g, p, n, 0, 0, n > 1, n % 2 === 1);
      g.restore();
    });

    ctx = g;
    if (booth === 'smiski') {                        // these two have got out of theirs
      if (n > 1) win.Smiski.draw(g, { act: 'sit', age: 1, x: 236, y: TOP + n / 2 * STEP + 30, high: 236, glow: 0 }, 1);
      if (n === 4) win.Smiski.draw(g, { act: 'nap', age: 1.6, shut: true, x: SW / 2 + 12, y: SH - 172, high: 190, glow: 0 }, 1);
      else win.Smiski.draw(g, { act: 'nap', age: 1.6, shut: true, x: SW - 188, y: SH - shape.date + 8, high: 168, glow: 0 }, 1);
    } else {
      if (n > 1) win.Goldfish.draw(g, { x: 150, y: TOP + n / 2 * STEP - 6, length: 170, tone: 0, yaw: 0.28, pitch: 0.12, phase: 2.2, seed: 1.3, shadow: 0.4 });
      if (n === 4) win.Goldfish.draw(g, { x: SW / 2 - 55, y: SH - 236, length: 112, tone: 1, yaw: 0.2, pitch: 0.04, phase: 0.6, seed: 4.1, shadow: 0.4 });
      else win.Goldfish.draw(g, { x: SW - 104, y: SH - shape.date - 28, length: 104, tone: 1, yaw: Math.PI - 0.24, pitch: 0.12, phase: 0.6, seed: 4.1, shadow: 0.4 });
    }
    ctx = keep;

    date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase();
    g.fillStyle = paper.ink;
    g.font = '400 34px ' + Paint.FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    x = SW / 2 - (date.length - 1) * wide / 2;
    for (i = 0; i < date.length; i++) g.fillText(date.charAt(i), x + i * wide, SH - shape.date);

    g.globalAlpha = 0.7;                             // paper, all over
    g.fillStyle = g.createPattern(Paint.grain(256), 'repeat');
    g.fillRect(0, 0, SW, SH);
    return c;
  }

  /* The strip on the page is the paper with stickers lying on it. The picture
     that is saved and printed is made of both, a moment after the last change. */
  var decor = win.Decorate.open({
    strip: el('strip'), tray: el('tray'), papers: el('papers'), W: SW, H: shape.high,
    koi: function (i) {
      return function (g) {
        var keep = ctx;
        ctx = g;
        drawKoi({ art: Paint.koi(KOI_PAINT[i]), x: 0, y: 0, size: 1.2, th: -2.5, phase: 1.2, bend: 0.7 }, 1);
        ctx = keep;
      };
    },
    paper: function () { layPaper(); changed(); },
    changed: changed
  });

  function layPaper() {
    var c = el('paper'), g;
    base = layStrip(taken, decor.paper());
    c.width = taken.length === 4 ? 600 : 1200; c.height = c.width * shape.high / SW;
    g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(base, 0, 0, c.width, c.height);
  }

  var making = 0, made = true, soon = 0, waiting = null;
  function changed() {
    made = false; making++;
    clearTimeout(soon);
    soon = setTimeout(function () { finish(); }, 350);
  }
  function finish(then) {
    var me = ++making, c = doc.createElement('canvas'), g = c.getContext('2d');
    clearTimeout(soon);
    c.width = SW; c.height = shape.high;
    g.imageSmoothingQuality = 'high';
    g.drawImage(base, 0, 0);
    decor.draw(g);
    c.toBlob(function (blob) {
      if (me !== making) return;
      if (blob) {
        strip = blob;
        if (stripUrl) URL.revokeObjectURL(stripUrl);
        stripUrl = URL.createObjectURL(blob);
        el('sheet').innerHTML = '';
        for (var i = 0; i < (taken.length === 2 ? 1 : 2); i++) {
          var im = doc.createElement('img');
          im.src = stripUrl; im.alt = '';
          el('sheet').appendChild(im);
        }
        made = true;
      }
      if (then) then(!!blob);
      if (waiting && blob) Promise.all(Array.prototype.map.call(el('sheet').children, function (im) { return im.decode().catch(function () {}); })).then(function () {
        var go = waiting; waiting = null;
        if (go) go();
      });
    }, 'image/png');
  }
  function whenMade(go) {                            // at once if it can be: a phone shares only straight after a tap
    if (made) { go(); return; }
    waiting = go;
    finish();
  }

  function develop(photos) {
    var me = run;
    /* the browser saves a picture only when it has nothing better to do, so
       the room holds still meanwhile */
    developing = true;
    tell('developing …');
    taken = photos; shape = SHAPES[photos.length];
    el('result').setAttribute('data-shots', photos.length); el('sheet').setAttribute('data-shots', photos.length);
    el('paper').setAttribute('aria-label', photos.length === 1 ? 'your photo, on a card' : 'your ' + photos.length + ' photos, on ' + (photos.length === 4 ? 'a strip' : 'a card'));
    decor.ready(shape.high, photos.length);
    layPaper();
    finish(function (ok) {
      if (me !== run) return;
      developing = false;
      if (!ok) { setState('live'); tell('that strip did not come out. try again?'); return; }
      leaveCamera();                                 // the light goes off while you look at it
      keep(false);
      el('result').classList.remove('is-touched');
      hung = performance.now() + 2600;               // when it has slid all the way out
      el('result').hidden = false;
      setState('done');
      el('result').focus({ preventScroll: true });
    });
  }

  function save() {
    function download() {
      var a = doc.createElement('a');
      a.href = stripUrl; a.download = 'photo-booth.png';
      a.click();
    }
    /* on a phone the share sheet is how a picture gets to the photos */
    if (win.matchMedia && win.matchMedia('(pointer: coarse)').matches) hand(function (ok) { if (!ok) download(); });
    else download();
  }

  function hand(done) {                              // the picture, handed to whatever can share one
    var file = win.File && new File([strip], 'photo-booth.png', { type: 'image/png' });
    if (!file || !navigator.canShare || !navigator.canShare({ files: [file] })) { done(false); return; }
    navigator.share({ files: [file] }).then(function () { done(true); }, function (e) { done(e.name === 'AbortError'); });
  }
  /* where nothing can, it is copied instead, to be pasted into a message */
  function share() {
    var b = el('share');
    function say(text) { b.textContent = text; clearTimeout(share.back); share.back = setTimeout(function () { b.textContent = 'share'; }, 1800); }
    hand(function (ok) {
      if (ok) return;
      if (!win.ClipboardItem || !navigator.clipboard) { save(); return; }
      navigator.clipboard.write([new ClipboardItem({ 'image/png': strip })]).then(function () { say('copied'); }, save);
    });
  }

  /* The strip hangs in the slot while it is decorated. Pulled down by its paper
     it comes out, stiffly at first, and then it can be saved, shared or printed;
     pushed up again it is back among the stickers. */
  var kept = false, pulled = null, hung = 0;
  function keep(on) {
    kept = on;
    el('result').classList.add('is-touched');
    el('result').classList.toggle('is-kept', on);
    el('keep').hidden = on;
    ['more', 'save', 'share', 'print'].forEach(function (id) { el(id).hidden = !on; });
    doc.querySelector('.trim').inert = doc.querySelector('.stuck').inert = on;
    if (on && !made) finish();                       // so that it is there by the time it is asked for
  }
  function pull(to) { el('strip').style.setProperty('--pull', to.toFixed(1) + 'px'); }
  el('strip').addEventListener('pointerdown', function (e) {
    if (pulled || e.button || performance.now() < hung || e.target.closest('.sticker, .ring')) return;
    e.preventDefault();
    pulled = { id: e.pointerId, y: e.clientY, by: 0 };
    el('result').classList.add('is-touched', 'is-pulled');
  });
  win.addEventListener('pointermove', function (e) {
    if (!pulled || e.pointerId !== pulled.id) return;
    var by = pulled.by = e.clientY - pulled.y;
    if (kept) pull(by > 0 ? by * 0.3 : Math.max(by, -110));
    else pull(by < 0 ? 0 : by < 70 ? by * 0.45 : by - 38.5);
  });
  function release(e) {
    if (!pulled || e.pointerId !== pulled.id) return;
    var by = e.type === 'pointerup' ? pulled.by : 0;
    pulled = null;
    el('result').classList.remove('is-pulled');
    void el('strip').offsetWidth;                    // so that it swings from where it was let go
    pull(0);
    if (kept ? by < -45 : by > 80) keep(!kept);
  }
  win.addEventListener('pointerup', release);
  win.addEventListener('pointercancel', release);

  function again() {
    clearTimeout(soon); making++; made = true;
    el('result').hidden = true;
    setState('idle', true);
    enter();
  }

  /* ─── words and keys ───────────────────────────────────────────── */

  function press() {                                 // the round button: start, or think better of it
    if (state === 'shooting') { cancel(); setState('live'); tell(help()); }
    else shoot();
  }
  el('shutter').addEventListener('click', press);
  el('enter').addEventListener('click', enter);
  Array.prototype.forEach.call(doc.querySelectorAll('.camera'), function (c) {     // or anywhere on the camera
    c.addEventListener('click', function () { if (state === 'idle') enter(); });
  });
  win.addEventListener('resize', function () { stand(); measure(); });
  el('clear').addEventListener('click', function () { if (booth === 'smiski') crew.clear(); else gold.clear(); });
  var choices = Array.prototype.slice.call(doc.querySelectorAll('[data-choose]'));
  choices.forEach(function (b) { b.addEventListener('click', function () { change(b.getAttribute('data-choose')); }); });
  var counts = Array.prototype.slice.call(doc.querySelectorAll('[data-shots-of]'));
  counts.forEach(function (b) {
    b.addEventListener('click', function () {
      if (state !== 'live') return;
      shots = +b.getAttribute('data-shots-of');
      counts.forEach(function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
      el('shutter').setAttribute('aria-label', 'take ' + ['', 'one photo', 'two photos', '', 'four photos'][shots]);
    });
  });
  el('keep').addEventListener('click', function () { keep(true); el('save').focus({ preventScroll: true }); });
  el('more').addEventListener('click', function () { keep(false); el('keep').focus({ preventScroll: true }); });
  el('share').addEventListener('click', function () { whenMade(share); });
  el('save').addEventListener('click', function () { whenMade(save); });
  el('print').addEventListener('click', function () { whenMade(function () { win.print(); }); });
  el('again').addEventListener('click', again);

  doc.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    var on = doc.activeElement && /^(BUTTON|A)$/.test(doc.activeElement.tagName);
    if (e.key === 'Escape' && state === 'shooting') press();
    else if (e.key === ' ' && !on && state === 'live') { e.preventDefault(); shoot(); }
  });

  /* ─── the loop ─────────────────────────────────────────────────── */

  var last = 0;
  function tips() {                                  // whatever is pointing; not fingers about to pinch, which would send the shy ones into hiding
    var p = hands.filter(function (h) { return h.pointing && h.gap > 0.85 && !h.toy && !h.grab && !h.missing && !h.mouse; }).map(function (h) { return h.tip; });
    hands.forEach(function (h) { if (h.loving) p.push({ x: h.loving.x, y: h.loving.y, mouse: true }); });       // everyone looks at a heart
    return hover ? p.concat({ x: hover.x, y: hover.y, mouse: true }) : p;
  }

  function render(dt, now) {
    drawBehind();
    drawYou(dt, now);
    drawFront();
    drawHearts(dt);
  }

  var even = false;
  function frame() {
    var now = clock(), gap = now - last, dt;
    requestAnimationFrame(frame);
    if (gap < 1 / 95) return;                        // a fast screen asks twice as often as there is anything to see
    if (LEVELS[level].half && (even = !even) && gap < 1 / 34) return;
    if (looking && level && now - looking > 0.4 && gap < 0.15) return;      // the finder is stuck behind the drawing: let it by
    last = now;
    if (state === 'done' || developing) return;
    dt = clamp(gap, 0, 0.1);
    if (body.classList.contains('is-going')) easy = now + 0.5;       // on the way in nothing is changed, or it would catch
    else fit();
    pace(gap, now);
    crew.most(LEVELS[level].crew);
    look(now);
    handsAt(dt);
    night = clamp(night + (booth === 'smiski' ? dt : -dt) / 0.9, 0, 1);
    if (night) crew.step(dt, faces[0], tips());
    if (gold && night < 1) gold.step(dt, faces[0], tips());
    render(dt, now);
    drawMarks();
  }

  function start() {
    light = win.Light ? win.Light.open(W, H) : null;
    el('shutter').style.backgroundImage = 'url(' + Paint.mark(17).toDataURL() + ')';
    if (!gold) { change('smiski'); night = 1; el('choose').hidden = true; }
    measure();
    last = clock(); easy = last + 1.5;
    frame();
    setTimeout(function () { if (win.Figure) win.Figure.warm(); }, 900);        // so that the first smiski does not keep anyone waiting
  }

  /* up out of the dark, once there is a camera to see (or soon after, if it is slow) */
  Promise.race([doc.querySelector('.camera').decode().catch(function () { /* no matter */ }), wait(3000)]).then(function () {
    requestAnimationFrame(function () { requestAnimationFrame(function () { doc.documentElement.classList.remove('is-coming'); }); });
  });
  stand();
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(stand);

  /* the goldfish are drawn in the page's own type, so wait for it (but not long) */
  Promise.race([doc.fonts ? doc.fonts.load('500 12px "DM Mono"') : 0, wait(2500)]).then(start, start);
})();
