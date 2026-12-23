'use strict';

/*
 * The Christmas booth (pages/photobooth.html): a quiet evening with snow coming
 * down, a string of lights along the top, a small pine in a pot, and shaggy
 * caramel puppies in striped scarves, with a robin that goes about with them.
 * It is drawn like a printed card: a thick ink line, flat colour, fat snow.
 *
 * The puppies live as the smiskis do (smiski.js, `open`): one sits on your
 * head, one is behind your shoulder, one trots through, and others are made
 * between two fingers. Only what they do and how they are drawn is here. As
 * there, an activity (ACTS) says where the joints are at a given moment, and
 * `sitting`, `trotting` and `nap` put a puppy round them.
 */
(function (win) {
  var doc = document, TAU = Math.PI * 2, TALL = 112, sin = Math.sin, cos = Math.cos;
  var S = win.Smiski, cap = S.tools.cap, limb = S.tools.limb, glow = S.tools.blot;
  var FUR = 'rgb(236, 172, 104)', INK = 'rgb(36, 30, 34)', EAR = 'rgb(150, 88, 54)', CREAM = 'rgb(255, 248, 234)', DARK = INK;
  var BERRY = 'rgb(208, 48, 46)', PINE = 'rgb(46, 128, 84)', PINK = 'rgb(240, 128, 126)', GOLD = 'rgb(250, 198, 72)';
  var BULBS = ['246, 146, 58', '214, 52, 48', '250, 206, 78', '58, 146, 96', '52, 104, 178'];
  var TAN = '184, 122, 72', LIGHT = '246, 214, 168';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function mix(a, b, u) { return a + (b - a) * u; }
  function lump(g, draw, fill, shade) { S.tools.lump(g, draw, shade, fill || FUR, INK, 2.5); }
  /* colour here is flat: of the shading only the pale tips and the cheeks are kept */
  function blot(g, x, y, r, c) {
    if (c === '250, 240, 222') { g.fillStyle = CREAM; round(g, x, y, r * 0.8, r * 0.8); }
    else if (c === '236, 128, 108') { g.fillStyle = 'rgba(232, 104, 84, 0.5)'; round(g, x, y, r * 0.62, r * 0.46); }
  }
  function round(g, x, y, a, b, turn) { g.beginPath(); g.ellipse(x, y, a, b, turn || 0, 0, TAU); g.fill(); }

  /* ─── what each is doing ───────────────────────────────────────── */

  /* a puppy 112 tall sitting on 0, 0: its head, where it looks (`lx`, `ly`),
     its front paws, the wag of its tail, how far its ears fly up, and `u`,
     whatever else is going on */
  function still(t) {
    return { hx: 0, hy: -76, tilt: 0, lx: 0, ly: 0, mouth: 0, p1x: -9, p1y: -5, p2x: 9, p2y: -5, wag: sin(t * 7) * 0.3, ear: 0, hop: 0, u: 0 };
  }
  var ACTS = {
    sit: function (t, r) { r.tilt = 0.12 * sin(t * 0.8); r.lx = 0.2 * sin(t * 0.5); r.hy += 0.8 * sin(t * 2); },
    walk: function (t, r, o) {
      var go = o.pause ? 0 : 1, p = (o.step || 0) * 1.5;
      r.u = go; r.hop = go * 2.2 * Math.abs(sin(p)); r.tilt = go * 0.05 * sin(p); r.lx = go ? 0.12 : 0.25 * sin(t * 1.7); r.ear = go * 0.18 * Math.abs(cos(p)); r.wag = sin(t * 11) * 0.5;
    },
    wave: function (t, r) { var s = sin(t * 6); r.p2x = 45 + 5 * s; r.p2y = -58 + 3 * s; r.tilt = 0.12 + 0.03 * s; r.mouth = 0.45; r.wag = sin(t * 12) * 0.5; },
    /* a flake comes down; it lands on the tongue */
    catch: function (t, r) {
      var u = (t % 3.2) / 3.2, up = smooth(u / 0.15) * (1 - smooth((u - 0.68) / 0.1)), glad = u > 0.72 ? 1 : 0;
      r.u = u; r.ly = -0.26 * up; r.hy -= 3 * up; r.lx = 0.1 * sin(u * 9) * up; r.mouth = 0.95 * up + 0.3 * glad;
      r.hop = glad * 7 * Math.abs(sin((u - 0.72) / 0.28 * Math.PI * 2)); r.wag = sin(t * (glad ? 16 : 7)) * (0.3 + 0.3 * glad); r.ear = 0.35 * r.hop / 7;
    },
    sing: function (t, r) {
      var s = sin(t * 2.6);
      r.tilt = 0.13 * sin(t * 1.3); r.ly = -0.2; r.hy -= 2 + s; r.mouth = 0.55 + 0.3 * sin(t * 5.2); r.wag = sin(t * 2.6) * 0.4;
    },
    /* a present that someone is already in */
    gift: function (t, r) {
      var u = (t % 5) / 5, out = smooth((u - 0.34) / 0.07) * (1 - smooth((u - 0.88) / 0.08));
      r.u = out; r.lx = -0.34; r.ly = 0.2 - 0.18 * out; r.tilt = -0.14 - 0.06 * sin(t * 3) * (1 - out);
      r.hop = u > 0.34 && u < 0.5 ? 8 * sin((u - 0.34) / 0.16 * Math.PI) : 0; r.mouth = out * 0.6; r.ear = r.hop / 14; r.wag = sin(t * (out ? 14 : 6)) * (0.25 + 0.3 * out);
      r.p1x = -15; r.p1y = u < 0.32 ? -7 - 4 * Math.max(0, sin(t * 9)) : -5;
    },
    /* a hat too big for it, which comes down over its eyes until it is shaken off them */
    hat: function (t, r) {
      var u = (t % 5.4) / 5.4, shake = u > 0.68 && u < 0.84 ? sin(t * 26) * (1 - Math.abs(u - 0.76) / 0.08) : 0;
      r.u = u < 0.18 ? 0 : u < 0.24 ? smooth((u - 0.18) / 0.06) : u < 0.7 ? 1 : 1 - smooth((u - 0.7) / 0.1);
      r.tilt = 0.24 * shake + 0.1 * sin(t * 1.8) * r.u; r.hx = 3 * shake; r.ear = Math.abs(shake) * 0.8; r.mouth = u > 0.84 ? 0.5 : 0; r.lx = r.u ? 0 : 0.15 * sin(t);
    },
    lights: function (t, r) { r.tilt = 0.16 * sin(t * 1.1); r.lx = 0.32 * sin(t * 1.1); r.ly = 0.16; r.p1x = -11; r.p1y = -5 - 5 * Math.max(0, sin(t * 3)); r.wag = sin(t * 9) * 0.35; },
    nap: function (t, r) { r.u = sin(t * 1.5); },
    held: function (t, r) { var p = t * 8; r.p1x = -17; r.p2x = 17; r.p1y = -32 + 4 * sin(p); r.p2y = -32 - 4 * sin(p); r.mouth = 0.4; r.wag = sin(t * 14) * 0.5; r.ly = 0.06; },
    fall: function (t, r) { r.p1x = -27; r.p2x = 27; r.p1y = -46 + 3 * sin(t * 22); r.p2y = -46 + 3 * cos(t * 22); r.ear = 1; r.mouth = 0.9; }
  };
  function pose(o) { var r = still(o.age || 0); ACTS[o.act](o.age || 0, r, o); return r; }

  /* ─── how one is drawn ─────────────────────────────────────────── */

  function tufts(g, list, c, w) {                    // the shag: a few strokes of the pen
    g.strokeStyle = c || INK; g.lineWidth = w || 1.8; g.lineCap = 'round';
    list.forEach(function (q) { g.beginPath(); g.moveTo(q[0], q[1]); g.quadraticCurveTo(q[2], q[3], q[4], q[5]); g.stroke(); });
  }

  function head(g, x, y, r, o) {
    var i, mx = x + r.lx * 17, my = y + r.ly * 24, ex, m = clamp(r.mouth, 0, 1), fly = clamp(r.ear, 0, 1);
    g.save();
    g.translate(x, y); g.rotate(r.tilt); g.translate(-x, -y);
    lump(g, function (p) {                           // wide in the cheek, with a cowlick
      p.moveTo(x - 29, y + 4);
      p.bezierCurveTo(x - 30, y - 17, x - 17, y - 26, x - 4, y - 26);
      p.quadraticCurveTo(x - 5, y - 32, x + 3, y - 35); p.quadraticCurveTo(x + 1, y - 30, x + 5, y - 28);
      p.quadraticCurveTo(x + 9, y - 32, x + 13, y - 31); p.quadraticCurveTo(x + 10, y - 28, x + 11, y - 25);
      p.bezierCurveTo(x + 22, y - 21, x + 30, y - 12, x + 29, y + 4);
      p.quadraticCurveTo(x + 33, y + 9, x + 28, y + 12); p.quadraticCurveTo(x + 27, y + 17, x + 21, y + 18);
      p.quadraticCurveTo(x, y + 29, x - 21, y + 18); p.quadraticCurveTo(x - 27, y + 17, x - 28, y + 12); p.quadraticCurveTo(x - 33, y + 9, x - 29, y + 4);
      p.closePath();
    }, FUR, function () {
      blot(g, x - 8, y - 14, 24, LIGHT, 0.8); blot(g, x + 24, y + 14, 24, TAN, 0.4);
      g.fillStyle = CREAM;                           // a blaze, and a pale muzzle
      g.beginPath(); g.moveTo(mx - 3, my - 36); g.quadraticCurveTo(mx - 5, my - 8, mx - 13, my + 3); g.lineTo(mx + 13, my + 3); g.quadraticCurveTo(mx + 5, my - 8, mx + 4, my - 36); g.fill();
      round(g, mx, my + 11, 18, 13.5);
      blot(g, mx - 20, my + 9, 9, '236, 128, 108', 0.5); blot(g, mx + 20, my + 9, 9, '236, 128, 108', 0.5);
    });
    for (i = -1; i < 2; i += 2) {                    // ears, which fly up when it does
      ex = x + i * 23;
      lump(g, function (p) { limb(p, ex, y - 15, x + i * mix(38, 44, fly), y - mix(12, 26, fly), x + i * mix(34, 50, fly), y + mix(13, -24, fly), 7.5, 9.5); }, EAR, function () { blot(g, ex + i * 9, y + 10 - 26 * fly, 14, '122, 76, 52', 0.55); });
    }
    g.fillStyle = g.strokeStyle = DARK; g.lineCap = 'round';
    for (i = -1; i < 2; i += 2) {
      ex = mx + i * 12.5; g.beginPath();
      if (o.shut || o.act === 'sing') { g.lineWidth = 2; g.moveTo(ex - 3.8, my + 0.5); g.quadraticCurveTo(ex, my - 3.4, ex + 3.8, my + 0.5); g.stroke(); }
      else { round(g, ex, my - 1, 3.1, 3.7); g.fillStyle = '#fff'; round(g, ex - 1, my - 2.6, 1.1, 1.1); g.fillStyle = DARK; }
    }
    if (m > 0.08) {
      g.fillStyle = 'rgb(128, 62, 58)'; round(g, mx, my + 14.5 + 3 * m, 3 + 3 * m, 1 + 5.4 * m);
      g.fillStyle = PINK; round(g, mx, my + 16.5 + 5 * m, 2.2 + 2 * m, 0.6 + 3 * m);
      g.fillStyle = DARK;
    }
    g.lineWidth = 1.7; g.beginPath(); g.moveTo(mx - 7, my + 12); g.quadraticCurveTo(mx - 3.5, my + 16, mx, my + 12.4); g.quadraticCurveTo(mx + 3.5, my + 16, mx + 7, my + 12); g.stroke();
    g.beginPath(); g.moveTo(mx - 5, my + 4.6); g.quadraticCurveTo(mx, my + 2.6, mx + 5, my + 4.6); g.quadraticCurveTo(mx + 4, my + 10, mx, my + 11); g.quadraticCurveTo(mx - 4, my + 10, mx - 5, my + 4.6); g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.55)'; round(g, mx - 1.6, my + 5.4, 1.6, 0.8);
    if (o.act === 'hat') hat(g, x, y - 17 + 20 * r.u, r);
    g.restore();
  }

  function hat(g, x, y, r) {
    lump(g, function (p) { p.moveTo(x - 25, y - 2); p.bezierCurveTo(x - 24, y - 30, x - 4, y - 38, x + 14, y - 34); p.quadraticCurveTo(x + 34, y - 28, x + 38, y - 10); p.quadraticCurveTo(x + 28, y - 18, x + 24, y - 17); p.lineTo(x + 25, y - 2); p.closePath(); }, PINE, function () { blot(g, x + 20, y - 6, 30, '46, 88, 68', 0.6); blot(g, x - 8, y - 26, 18, '142, 180, 150', 0.6); }, 'rgb(54, 92, 72)');
    lump(g, function (p) { cap(p, x - 23, y, 6.5, x + 23, y, 6.5); }, CREAM, null, 'rgb(176, 156, 128)');
    lump(g, function (p) { cap(p, x + 38, y - 5 + r.tilt * 12, 7.5, x + 38, y - 5 + r.tilt * 12, 7.5); }, CREAM, null, 'rgb(176, 156, 128)');
  }

  /* stripes along a band from one point to another */
  function stripes(g, draw, x, y, dx, dy, n, wide) {
    var i, d = Math.hypot(dx, dy);
    lump(g, draw, BERRY, function () {
      g.lineCap = 'butt'; g.lineWidth = d / n * 0.42; g.strokeStyle = CREAM;
      for (i = 0; i < n; i++) { var u = (i + 0.5) / n, px = x + dx * u, py = y + dy * u; g.beginPath(); g.moveTo(px - dy / d * wide, py + dx / d * wide); g.lineTo(px + dy / d * wide, py - dx / d * wide); g.stroke(); }
    }, 'rgb(132, 48, 50)');
  }
  function scarf(g, x, y, t, wind) {
    var s = 3 * sin(t * 2.4), ex = x + 13 + wind * 16 + s, ey = y + 27 - wind * 16;
    stripes(g, function (p) { limb(p, x + 11, y + 2, x + 13 + wind * 6, y + 14, ex, ey, 5.5, 6.5); }, x + 11, y, ex - x - 11, ey - y + 4, 4, 12);
    stripes(g, function (p) { limb(p, x - 19, y - 2, x, y + 8, x + 19, y - 2, 6, 6); }, x - 22, y, 44, 0, 7, 14);
  }

  function robin(g, x, y, t, o) {                    // about 24 tall, feet on x, y
    var k = (o && o.k) || 1, sing = o && o.sing ? Math.max(0, sin(t * 5.2)) : 0, bob = Math.abs(sin(t * 3)) * 1.2;
    g.save(); g.translate(x, y); g.scale(k * (o && o.flip ? -1 : 1), k);
    g.strokeStyle = DARK; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-3, -4); g.lineTo(-3, 0); g.moveTo(3, -4); g.lineTo(3, 0); g.stroke();
    lump(g, function (p) { cap(p, -10, -11 - bob, 3.4, -18, -15 - bob, 2.4); }, 'rgb(140, 112, 92)', null, 'rgb(96, 72, 58)');
    lump(g, function (p) { cap(p, 0, -13 - bob, 10.5, 1, -17 - bob, 9.5); }, 'rgb(158, 128, 104)', function () { g.fillStyle = 'rgb(226, 112, 72)'; round(g, 7, -12 - bob, 9, 10.5); g.fillStyle = CREAM; round(g, 3, -2 - bob, 8, 4); }, 'rgb(96, 72, 58)');
    lump(g, function (p) { cap(p, -5, -12 - bob, 4.6, -9, -9 - bob, 2.6); }, 'rgb(130, 102, 84)', null, 'rgb(96, 72, 58)');
    g.fillStyle = GOLD; g.beginPath(); g.moveTo(9.5, -21 - bob); g.lineTo(16, -19.5 - bob - sing * 2.5); g.lineTo(10, -17.5 - bob + sing * 1.5); g.fill();
    g.fillStyle = DARK; round(g, 5, -20.5 - bob, 1.6, 1.8);
    g.restore();
  }

  function flake(g, x, y, r, turn) {
    var i; g.strokeStyle = '#fff'; g.lineWidth = r * 0.26; g.lineCap = 'round';
    for (i = 0; i < 6; i++) { var a = turn + i * TAU / 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * r, y + sin(a) * r); g.stroke(); }
  }
  function star(p, x, y, r, turn) { for (var i = 0; i < 10; i++) { var a = turn - Math.PI / 2 + i * TAU / 10, q = i % 2 ? r * 0.5 : r; p[i ? 'lineTo' : 'moveTo'](x + cos(a) * q, y + sin(a) * q); } p.closePath(); }
  function bulb(g, x, y, i, t, k) {                  // one of the string: its light, then itself
    var c = BULBS[i % BULBS.length], on = 0.62 + 0.38 * sin(t * 1.7 + i * 2.1);
    glow(g, x, y, 14 * k, c, 0.7 * on);
    g.strokeStyle = g.fillStyle = INK; g.lineWidth = 1.5 * k; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x, y + 6 * k); g.bezierCurveTo(x - 6 * k, y + 1 * k, x - 3.6 * k, y - 4 * k, x, y - 4 * k); g.bezierCurveTo(x + 3.6 * k, y - 4 * k, x + 6 * k, y + 1 * k, x, y + 6 * k); g.stroke();
    g.fillRect(x - 1.9 * k, y - 6 * k, 3.8 * k, 2.6 * k);
    g.fillStyle = 'rgb(' + c + ')'; g.fill();
    g.fillStyle = 'rgba(255, 255, 255, ' + 0.8 * on + ')'; round(g, x - 1.2 * k, y - 0.6 * k, 0.8 * k, 1.5 * k);
  }

  function sitting(g, r, o) {
    var t = o.age || 0, act = o.act, y = -r.hop, up = act === 'held' || act === 'fall', i, a, x;
    function paw(px, py, side) {
      var high = py < -24;
      lump(g, function (p) { limb(p, side * (high ? 14 : 9), y - 40, high ? side * 26 : px, (y - 40 + py + y) / 2, px, py + y, 8, 7.6); cap(p, px - 1.5, py + y + 0.5, 7.4, px + 1.5, py + y + 0.5, 7.4); }, FUR, function () { g.fillStyle = CREAM; round(g, px, py + y + 1, 11, 8.5); });
      tufts(g, [[px - 2.6, py + y + 2, px - 2.6, py + y + 4, px - 2.6, py + y + 6], [px + 2.6, py + y + 2, px + 2.6, py + y + 4, px + 2.6, py + y + 6]], INK, 1.2);
    }
    a = -0.75 + r.wag;                               // tail
    lump(g, function (p) { limb(p, 16, y - 12, 34, y - 10, 30 + cos(a) * 14, y - 16 + sin(a) * 20, 8, 5.5); }, FUR, function () { blot(g, 30 + cos(a) * 16, y - 16 + sin(a) * 24, 13, '250, 240, 222', 1); });
    if (up) [-1, 1].forEach(function (s) { lump(g, function (p) { limb(p, s * 13, y - 16, s * 17, y - 6, s * (15 + 2 * sin(t * 9 + s)), y + 1, 9.5, 8); }, FUR, function () { g.fillStyle = CREAM; round(g, s * 15, y + 6, 12, 8); }); });
    lump(g, function (p) {                           // body, with shag at its sides
      p.moveTo(-15, y - 54); p.quadraticCurveTo(-24, y - 38, -28, y - 24); p.lineTo(-32, y - 20); p.lineTo(-28, y - 17); p.quadraticCurveTo(-31, y - 1, -18, y);
      p.lineTo(18, y); p.quadraticCurveTo(31, y - 1, 28, y - 17); p.lineTo(32, y - 20); p.lineTo(28, y - 24); p.quadraticCurveTo(24, y - 38, 15, y - 54); p.closePath();
    }, FUR, function () {
      blot(g, 22, y - 10, 28, TAN, 0.6); blot(g, -14, y - 34, 22, LIGHT, 0.7);
      g.fillStyle = CREAM; g.beginPath(); g.moveTo(-13, y - 52); g.lineTo(-13, y - 32); g.lineTo(-8, y - 34); g.lineTo(-6, y - 24); g.lineTo(0, y - 30); g.lineTo(6, y - 24); g.lineTo(8, y - 34); g.lineTo(13, y - 32); g.lineTo(13, y - 52); g.fill();
    });
    if (!up) [-1, 1].forEach(function (s) { lump(g, function (p) { cap(p, s * 20, y - 5, 6.4, s * 26, y - 5, 6); }, FUR, function () { g.fillStyle = CREAM; round(g, s * 26, y - 4, 9, 7); }); });
    if (r.p1y >= -24) paw(r.p1x, r.p1y, -1);
    if (r.p2y >= -24) paw(r.p2x, r.p2y, 1);
    if (act === 'lights') {                          // it has got itself into these
      [[-29, -14, 0, 4, 29, -26], [-26, -34, 0, -18, 25, -44]].forEach(function (w, n) {
        tufts(g, [w], INK, 1.8);
        for (i = 0; i < 4; i++) { a = (i + 0.5) / 4; bulb(g, (1 - a) * (1 - a) * w[0] + 2 * a * (1 - a) * w[2] + a * a * w[4], (1 - a) * (1 - a) * w[1] + 2 * a * (1 - a) * w[3] + a * a * w[5] + 3, i + n * 2, t * 2, 1); }
      });
    }
    scarf(g, 0, y - 52, t, act === 'fall' ? -0.8 : 0.1 + 0.1 * sin(t));
    if (r.p1y < -24) paw(r.p1x, r.p1y, -1);
    if (r.p2y < -24) paw(r.p2x, r.p2y, 1);
    head(g, r.hx, r.hy + y, r, o);

    if (act === 'catch' && r.u < 0.7) flake(g, 9 * sin(r.u * 9) * (1 - r.u / 0.7) + r.lx * 17, mix(-150, -64, r.u / 0.7), 6, t);
    if (act === 'sing') {
      robin(g, 4, r.hy - 27, t, { sing: true, k: 0.86 });
      g.fillStyle = CREAM;
      for (i = 0; i < 3; i++) {                      // notes, going up
        a = (t * 0.36 + i / 3) % 1; x = 32 + 11 * sin(a * 6 + i * 2) + 8 * a;
        g.save(); g.globalAlpha *= sin(a * Math.PI); g.translate(x, -78 - 48 * a); g.rotate(0.2 * sin(a * 7));
        round(g, 0, 0, 4, 3.1, -0.35); g.fillRect(2.4, -14, 1.7, 14); if (i % 2) { g.beginPath(); g.moveTo(2.4, -14); g.quadraticCurveTo(10, -11, 9, -4); g.quadraticCurveTo(8, -8, 2.4, -9); g.fill(); }
        g.restore();
      }
    }
    if (act === 'gift') {
      x = -42;
      if (r.u > 0.02) robin(g, x, -20 - 15 * r.u + 14 * (1 - r.u), t, {});
      lump(g, function (p) { p.moveTo(x - 16, -23); p.lineTo(x + 16, -23); p.lineTo(x + 15, 0); p.lineTo(x - 15, 0); p.closePath(); }, PINE, function () { g.fillStyle = GOLD; g.fillRect(x - 3, -30, 6, 34); blot(g, x + 14, -2, 20, '46, 88, 68', 0.5); }, 'rgb(54, 92, 72)');
      g.save(); g.translate(x - 17, -25 + (1 - r.u) * 0.6 * sin(t * 24) * (sin(t * 2.5) > 0.3 ? 1 : 0)); g.rotate(-1.25 * r.u);
      lump(g, function (p) { cap(p, 1, 0, 3.6, 33, 0, 3.6); }, 'rgb(112, 158, 126)', function () { g.fillStyle = GOLD; g.fillRect(14, -6, 6, 12); }, 'rgb(54, 92, 72)');
      lump(g, function (p) { limb(p, 17, -4, 8, -14, 7, -7, 2.4, 2.4); limb(p, 17, -4, 26, -14, 27, -7, 2.4, 2.4); }, GOLD, null, 'rgb(176, 132, 56)');
      g.restore();
    }
  }

  /* on its four feet, seen from the side, with the robin along for the ride */
  function trotting(g, r, o) {
    var t = o.age || 0, p = (o.step || 0) * 1.5, y = -r.hop, a = -1.1 + r.wag * 0.7;
    function leg(x, ph, far) {
      var s = r.u * sin(p + ph), fx = x + 12 * s, fy = -6 - r.u * 6 * Math.max(0, cos(p + ph));
      lump(g, function (q) { limb(q, x, y - 28, x + 3 * s - 2, (y - 28 + fy) / 2, fx, fy, 9.5, 7); cap(q, fx, fy, 6.8, fx + 3.5, fy + 0.6, 6.2); }, far ? 'rgb(202, 150, 102)' : FUR, function () { g.fillStyle = CREAM; round(g, fx + 2, fy + 2, 11, 7.5); });
    }
    leg(-19, 2.2, true); leg(17, 5.3, true);
    lump(g, function (q) { limb(q, -30, y - 38, -42, y - 44, -36 + cos(a) * 14, y - 46 + sin(a) * 14, 7.5, 5.5); }, FUR, function () { blot(g, -36 + cos(a) * 16, y - 46 + sin(a) * 18, 13, '250, 240, 222', 1); });
    leg(-24, -0.9); leg(14, 2.2);
    lump(g, function (q) { q.moveTo(-34, y - 38); q.quadraticCurveTo(-32, y - 55, -14, y - 53); q.quadraticCurveTo(8, y - 50, 22, y - 58); q.lineTo(32, y - 40); q.quadraticCurveTo(28, y - 22, 14, y - 21); q.lineTo(8, y - 16); q.lineTo(3, y - 20); q.lineTo(-3, y - 15); q.lineTo(-9, y - 20); q.lineTo(-15, y - 17); q.quadraticCurveTo(-34, y - 18, -34, y - 38); q.closePath(); }, FUR, function () {
      blot(g, -8, y - 50, 26, LIGHT, 0.8); blot(g, -2, y - 16, 26, TAN, 0.55); blot(g, 30, y - 30, 17, '250, 240, 222', 1);
    });
    robin(g, -23, y - 50 - (r.u ? 1.5 * Math.abs(cos(p)) : 0), t, { k: 0.9 });
    g.save(); g.translate(26, y - 53); g.rotate(-0.25); g.scale(-0.9, 0.9); scarf(g, 0, 2, t, r.u * 0.9); g.restore();
    head(g, 31, y - 76, r, o);
  }

  /* asleep in a ring, nose under its scarf, and the robin asleep on top */
  function nap(g, r, t) {
    var b = r.u, i, u;
    lump(g, function (p) { p.moveTo(-46, -4); p.bezierCurveTo(-52, -34 - b, -24, -47 - b * 1.4, 4, -44 - b * 1.4); p.bezierCurveTo(36, -42 - b, 50, -24, 46, -5); p.quadraticCurveTo(40, 1, 0, 0); p.quadraticCurveTo(-42, 1, -46, -4); p.closePath(); }, FUR, function () { blot(g, 26, -8, 36, TAN, 0.6); blot(g, 4, -40, 26, LIGHT, 0.7); });
    tufts(g, [[14, -36 - b, 20, -33, 25, -35], [24, -28, 30, -25, 35, -27], [8, -26, 14, -23, 19, -25]]);
    robin(g, 17, -41 - b * 1.4, 0, { k: 0.9 });
    head(g, -23, -27 - b * 0.5, { tilt: -0.16, lx: -0.1, ly: 0.12, mouth: 0, ear: 0 }, { shut: true, act: 'nap' });
    stripes(g, function (p) { limb(p, -46, -5, -14, 2, 18, -7, 6.5, 6.5); }, -50, -4, 72, 0, 9, 14);
    lump(g, function (p) { limb(p, 46, -9, 40, -3, 20, -6, 8, 6.5); }, FUR, function () { blot(g, 17, -6, 13, '250, 240, 222', 1); });
    g.fillStyle = CREAM;
    for (i = 0; i < 2; i++) {
      u = (t * 0.32 + i * 0.5) % 1;
      g.save(); g.globalAlpha *= sin(u * Math.PI) * 0.9; g.font = '500 ' + (9 + 6 * u) + 'px "DM Mono", monospace';
      g.fillText('z', -50 - 9 * u + 2 * sin(u * 7), -54 - 26 * u); g.restore();
    }
  }

  /* one of them, `high` pixels tall, at o.x, o.y; put together on a sheet of
     its own, so that its shadow has the shape of all of it */
  var sheet = doc.createElement('canvas'), pad = sheet.getContext('2d');
  function draw(g, o, alpha) {
    var m = g.getTransform().a || 1, k = o.high / TALL, K = k * m, w = Math.ceil(180 * K), h = Math.ceil(190 * K), q = o.squash || 0, r = o.rig || pose(o), left = o.act === 'walk' ? o.dir < 0 : o.flip;
    if (!(alpha > 0.01) || k < 0.03) return;
    if (sheet.width < w || sheet.height < h) { sheet.width = Math.max(sheet.width, w); sheet.height = Math.max(sheet.height, h); }
    pad.setTransform(1, 0, 0, 1, 0, 0);
    pad.clearRect(0, 0, w + 1, h + 1);
    pad.setTransform(K, 0, 0, K, 90 * K, 168 * K);
    if (o.act === 'nap') nap(pad, r, o.age || 0);
    else if (o.act === 'walk') trotting(pad, r, o);
    else sitting(pad, r, o);
    g.save();
    g.translate(o.x, o.y);
    g.rotate(o.turn || 0);
    g.globalAlpha = alpha;
    g.shadowColor = 'rgba(44, 52, 78, 0.38)'; g.shadowBlur = 0.06 * o.high * m; g.shadowOffsetY = 0.025 * o.high * m;
    g.scale((left ? -1 : 1) * (1 + q * 0.5), 1 - q);
    g.drawImage(sheet, 0, 0, w, h, -90 * k, -168 * k, w / m, h / m);
    g.restore();
  }

  /* ─── the evening ──────────────────────────────────────────────── */

  function canvas(w, h) { var c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* a small full pine in a pot, hung with paper stars and berries, 180 x 270 */
  function pine() {
    var c = canvas(360, 540), g = c.getContext('2d'), i, n, y, wide, x;
    g.scale(2, 2); g.translate(90, 262);
    lump(g, function (p) { cap(p, 0, -58, 6, 0, -30, 7); }, EAR);
    for (n = 0; n < 4; n++) {
      y = -52 - n * 41; wide = 70 - n * 14;
      lump(g, function (p) {
        p.moveTo(0, y - 68); p.quadraticCurveTo(-wide * 0.3, y - 26, -wide, y - 4);
        for (i = 0; i < 6; i++) { x = -wide + (i + 1) * wide / 3; p.quadraticCurveTo(x - wide / 6, y + 13 - Math.abs(i - 2.5) * 1.5, x, y + (i === 5 ? -4 : 1)); }
        p.quadraticCurveTo(wide * 0.3, y - 26, 0, y - 68); p.closePath();
      }, PINE, function () { blot(g, wide * 0.5, y, wide, '46, 92, 76', 0.65); blot(g, -wide * 0.4, y - 18, wide * 0.7, '150, 186, 158', 0.5); }, 'rgb(54, 92, 72)');
      g.fillStyle = 'rgba(255, 255, 255, 0.9)';      // snow, on the tips
      round(g, -wide + 7, y - 6, 9, 3.6, -0.35); round(g, wide - 7, y - 6, 9, 3.6, 0.35);
    }
    [[-30, -66, 0], [18, -62, 1], [46, -70, 0], [-6, -92, 1], [30, -108, 0], [-28, -112, 0], [2, -136, 0], [20, -152, 1], [-16, -156, 1], [2, -182, 1]].forEach(function (d) {
      if (d[2]) { lump(g, function (p) { cap(p, d[0], d[1], 4.4, d[0], d[1], 4.4); }, BERRY, null, 'rgb(132, 48, 50)'); g.fillStyle = 'rgba(255,255,255,0.6)'; round(g, d[0] - 1.4, d[1] - 1.5, 1.2, 1.2); }
      else lump(g, function (p) { star(p, d[0], d[1], 7.5, 0.2); }, CREAM, null, 'rgb(176, 156, 128)');
    });
    lump(g, function (p) { star(p, 0, -243, 15, 0); }, GOLD, function () { blot(g, -4, -247, 12, '255, 240, 190', 0.9); }, 'rgb(188, 140, 62)');
    lump(g, function (p) { p.moveTo(-24, -34); p.lineTo(24, -34); p.lineTo(18, 0); p.lineTo(-18, 0); p.closePath(); }, 'rgb(202, 124, 92)', function () { blot(g, 18, -8, 26, '150, 78, 58', 0.6); }, 'rgb(136, 74, 56)');
    lump(g, function (p) { cap(p, -24, -36, 5, 24, -36, 5); }, 'rgb(216, 142, 108)', null, 'rgb(136, 74, 56)');
    return c;
  }

  function drift(W, H) {                             // snow lying along the bottom
    var c = canvas(W, 130), g = c.getContext('2d');
    [[34, 20, 'rgb(214, 229, 243)', 0.4], [54, 15, 'rgb(253, 253, 250)', 2.6]].forEach(function (d) {
      var x;
      g.fillStyle = d[2]; g.beginPath(); g.moveTo(0, 130);
      for (x = 0; x <= W; x += 8) g.lineTo(x, d[0] + d[1] * (0.6 * sin(x / 150 + d[3]) + 0.4 * sin(x / 67 + d[3] * 2)));
      g.lineTo(W, 130); g.fill();
    });
    return c;
  }

  function open(W, H, top) {
    var s = S.open(W, H, top, {
      pose: pose, draw: draw, hang: 0, side: -1,     // always on the left: the pine is on the right
      turns: ['lights', 'gift', 'walk', 'hat', 'sing', 'catch', 'nap', 'sit'],
      behind: ['wave', 'sing', 'hat', 'catch'],
      wide: { gift: 0.7, walk: 0.5, nap: 0.5, lights: 0.38 }
    });
    var tree = pine(), bank = drift(W, H), t = 0, snow = [], i, step = s.step, front = s.front, behind = s.behind;
    var calm = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    for (i = 0; i < 74; i++) snow.push({ x: Math.random() * W, y: Math.random() * H, r: i < 12 ? 6 + Math.random() * 2.5 : 3 + Math.random() * 4, s: Math.random() * TAU, q: 0.72 + Math.random() * 0.28 });

    /* the first dozen fall between you and the glass, the rest behind you */
    function fall(g, from, to, alpha) {
      g.save(); g.fillStyle = '#fff';
      for (i = from; i < to; i++) { g.globalAlpha = alpha; round(g, snow[i].x + 14 * sin(t * 0.7 + snow[i].s), snow[i].y, snow[i].r, snow[i].r * snow[i].q, snow[i].s + t * 0.3); }
      g.restore();
    }
    s.step = function (dt, face, tips) {
      if (!calm) { t += dt; snow.forEach(function (f) { f.y += (20 + f.r * 7) * dt; if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; } }); }
      step(dt, face, tips);
    };
    s.behind = function (g, alpha) {
      fall(g, 12, snow.length, alpha);
      g.save(); g.globalAlpha = alpha; g.drawImage(tree, W - 262, H - 394, 220, 330); g.restore();
      behind(g, alpha);
    };
    s.front = function (g, alpha) {
      var k, u, x, y, n = 4, span = (W + 40) / n;
      g.save(); g.globalAlpha = alpha;
      g.drawImage(bank, 0, H - 118);
      for (k = 0; k < n; k++) {                      // the string, in four swags
        x = -20 + k * span;
        tufts(g, [[x, 34, x + span / 2, 92 + 5 * sin(t * 0.6 + k), x + span, 34]], INK, 3);
        for (i = 0; i < 4; i++) { u = (i + 0.5) / 4; y = 2 * u * (1 - u); bulb(g, x + span * u, 34 * (1 - y) + (92 + 5 * sin(t * 0.6 + k)) * y + 8, k * 4 + i, t, 2.3); }
      }
      g.restore();
      front(g, alpha);
      fall(g, 0, 12, alpha);
    };
    return s;
  }

  win.Winter = { open: open, draw: draw };
})(window);
