'use strict';

/*
 * The other booth (pages/photobooth.html): a dim room with smiskis in it, the
 * small glowing figures with round heads and blank faces, each busy with
 * something of its own.
 *
 * They are drawn here from scratch, every frame, on a few joints: hips, a head,
 * two hands and two feet. An activity (ACTS) only says where those are at a
 * given moment and what is being held; `figure` puts the body round them.
 *
 * Three live here. One sits on your head, one stands behind your shoulder and
 * one walks through; the first two are shy, and duck when pointed at. Others
 * are made between two fingers like the koi. Let go, one drops until it lands
 * on you or on the floor, and gets on with what it was doing, clear of the edge
 * and of its neighbours. The walkers walk
 * along your shoulders too, and turn round where it is too steep.
 */
(function (win) {
  var doc = document, TAU = Math.PI * 2, TALL = 118, HEAD = 27;
  var SKIN = 'rgb(213, 222, 172)', INK = 'rgb(133, 159, 82)', FACE = 'rgb(88, 110, 68)';
  var GREEN = 'rgb(143, 188, 82)', DEEP = 'rgb(78, 146, 74)', HOOP = 'rgb(134, 166, 54)';
  var LINE = 1.9;                                    // how much of the pen line shows
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function mix(a, b, u) { return a + (b - a) * u; }

  /* ─── what each is doing ───────────────────────────────────────── */

  /* The joints, for a figure 118 tall standing on 0, 0: hips, the lean of its
     back, the head's tilt and where it looks, hands (1 left, 2 right) and feet.
     `mouth` is how far open it is, `slide` moves the head to one side, and
     `wear` is how far on the sweater is. */
  function still() {
    return { hx: 0, hy: -30, lean: 0, tilt: 0, nod: 0, lx: 0, ly: 0, mouth: 0, slide: 0, wear: 0,
             a1x: -23, a1y: -36, a2x: 23, a2y: -36, f1x: -10, f1y: 0, f2x: 10, f2y: 0 };
  }
  var sin = Math.sin, cos = Math.cos;
  var ACTS = {
    walk: function (t, r, o) {
      var p = o.step || 0, d = o.dir || 1, go = o.pause ? 0 : 1;
      r.f1x = -4 + go * 12 * sin(p); r.f1y = -go * 6 * Math.max(0, cos(p));
      r.f2x = 4 - go * 12 * sin(p); r.f2y = -go * 6 * Math.max(0, -cos(p));
      if (!go) { r.f1x = -9; r.f2x = 9; }
      r.hy = -30 - go * 1.8 * Math.abs(cos(p));
      r.lean = go * 0.07 * d;
      r.a1x = -17 - go * 12 * sin(p); r.a2x = 17 + go * 12 * sin(p); r.a1y = r.a2y = -37;
      r.tilt = go * 0.05 * sin(p);
      r.lx = go ? 0.4 * d : 0.42 * sin(t * 1.7);     // stopped, it looks about
    },
    hoop: function (t, r) {
      var p = t * 5.2;
      r.hx = 6 * cos(p); r.hy = -30 + 1.2 * sin(p * 2);
      r.lean = -0.13 * cos(p); r.tilt = 0.06 * cos(p + 0.6);
      r.a1x = -33 + 2 * cos(p); r.a2x = 33 + 2 * cos(p); r.a1y = -84 + 2 * sin(p); r.a2y = -84 - 2 * sin(p);
    },
    cheer: function (t, r) {
      var p = t * 5.6, s = sin(p), hop = Math.abs(sin(p)) * 5;
      r.hy = -30 - hop; r.hx = 2 * s; r.lean = 0.07 * s; r.tilt = -0.09 * s;
      r.f1y = -hop + Math.max(0, s) * 2; r.f2y = -hop + Math.max(0, -s) * 2; r.f1x = -12; r.f2x = 12;
      r.a1x = -37; r.a2x = 37; r.a1y = -66 - 27 * s - hop; r.a2y = -66 + 27 * s - hop;
    },
    /* two of them: this is the one below; `upper` stands on its shoulder */
    stack: function (t, r, o) {
      var p = t * (o.panic ? 15 : 3.4), s = sin(p);
      r.hx = -1 + 1.5 * sin(t * 1.7); r.hy = -28 - Math.abs(s); r.slide = -19; r.tilt = -0.16 + 0.03 * s; r.nod = 5;
      r.f1x = -17; r.f2x = 17;
      r.a1x = -39; r.a2x = 40; r.a1y = -44 - 12 * s; r.a2y = -40 + 9 * s;
      r.lx = -0.12; r.ly = -0.06; r.mouth = o.panic ? 0.9 : 0;
    },
    thumb: function (t, r) {                         // leans in, and out comes the thumb
      var u = (t % 3.6) / 3.6, e = u < 0.16 ? smooth(u / 0.16) : u < 0.78 ? 1 : 1 - smooth((u - 0.78) / 0.16), n = e * sin(t * 7) * (u > 0.3 && u < 0.6 ? 1 : 0);
      r.lean = -0.05 - 0.13 * e; r.tilt = 0.16 * e + 0.05 * n; r.nod = 2 * n; r.hx = 3 * e;
      r.a1x = mix(-24, -43, e); r.a1y = mix(-42, -58, e) + 1.5 * n; r.a2x = 25; r.a2y = -33;
      r.lx = -0.14 * e;
    },
    sweater: function (t, r) {                       // stuck; stuck; out comes the head; and off again
      var u = (t % 8) / 8, w = u < 0.56 ? 0.28 * smooth(u / 0.56) + 0.06 * sin(t * 5) : u < 0.62 ? mix(0.28, 1, smooth((u - 0.56) / 0.06)) : u < 0.9 ? 1 : 1 - smooth((u - 0.9) / 0.1);
      var fuss = w < 0.6 ? 1 : 0, s = sin(t * 5);
      r.wear = Math.max(0, w);
      r.hx = fuss * 2.5 * s; r.lean = fuss * 0.07 * s; r.tilt = fuss * (0.1 + 0.06 * sin(t * 5 + 1));
      r.a1x = mix(-35 + 4 * s, -25, smooth((w - 0.5) * 2)); r.a1y = mix(-100 + 4 * sin(t * 7), -38, smooth((w - 0.5) * 2));
      r.a2x = mix(9, 25, smooth((w - 0.5) * 2)); r.a2y = mix(-46 + 3 * s, -38, smooth((w - 0.5) * 2));
      r.f1y = -fuss * 3 * Math.max(0, s); r.f2y = -fuss * 3 * Math.max(0, -s);
      r.ly = fuss * -0.05; r.lx = w > 0.9 ? 0.22 * sin(t * 2.4) : 0;
    },
    think: function (t, r) {
      var s = sin(t * 0.8);
      r.lean = 0.05; r.hx = 1.5 * s; r.tilt = 0.15 + 0.07 * s; r.nod = 2;
      r.a2x = 13; r.a2y = -57 + sin(t * 2.4); r.a1x = 5; r.a1y = -41;
      r.lx = -0.12 + 0.2 * s; r.ly = -0.14;
      r.f2y = -3.5 * Math.max(0, sin(t * 5)) * (sin(t * 0.7) > 0 ? 1 : 0);
    },
    teach: function (t, r) {
      var s = sin(t * 2.2), tap = Math.max(0, sin(t * 6)) * (s > 0 ? 1 : 0);
      r.a2x = 33 + 3 * s; r.a2y = -82 - 5 * s - 2 * tap; r.a1x = 3; r.a1y = -42;
      r.tilt = 0.05 * s; r.lean = 0.03 * s; r.lx = s > 0.3 ? 0.3 : 0; r.ly = s > 0.3 ? -0.12 : 0;
      r.mouth = Math.max(0, sin(t * 9)) * 0.55 * (s < 0.3 ? 1 : 0);
    },
    wave: function (t, r) {
      var s = sin(t * 5.5);
      r.a2x = 33 + 6 * s; r.a2y = -88 + 2 * Math.abs(s); r.tilt = 0.09 + 0.03 * s; r.lean = 0.03;
    },
    sit: function (t, r) {
      r.hy = -14; r.lean = 0.03 * sin(t * 0.9); r.tilt = 0.08 * sin(t * 0.7);
      r.a1x = -22; r.a2x = 22; r.a1y = r.a2y = -7;
      r.f1x = -11 + 2 * sin(t * 2.3); r.f2x = 11 + 2 * sin(t * 2.3 + 1.7); r.f1y = 21 - 3 * Math.max(0, sin(t * 2.3)); r.f2y = 21 - 3 * Math.max(0, sin(t * 2.3 + 2));
      r.lx = 0.25 * sin(t * 0.45);
    },
    nap: function (t, r) { r.nod = 1.1 * sin(t * 1.5); },
    held: function (t, r) {                          // picked up, it kicks
      var p = t * 9;
      r.a1x = -33; r.a2x = 33; r.a1y = -80 + 7 * sin(p); r.a2y = -80 + 7 * cos(p);
      r.f1x = -11 + 4 * sin(p); r.f2x = 11 + 4 * cos(p * 0.9); r.f1y = 3 * cos(p); r.f2y = 3 * sin(p); r.mouth = 0.6; r.ly = 0.1;
    },
    fall: function (t, r) {
      r.a1x = -34; r.a2x = 34; r.a1y = -90 + 4 * sin(t * 22); r.a2y = -90 + 4 * cos(t * 22); r.f1x = -16; r.f2x = 16; r.f1y = r.f2y = -3; r.mouth = 1; r.ly = 0.1;
    }
  };
  function pose(o) { var r = still(); ACTS[o.act](o.age || 0, r, o); return r; }

  /* ─── how one is drawn ─────────────────────────────────────────── */

  /* two rounds and the skin stretched between them; always drawn the same way
     round, so that many of them make one shape */
  function cap(p, x1, y1, r1, x2, y2, r2) {
    var d = Math.hypot(x2 - x1, y2 - y1), a, th;
    if (d <= Math.abs(r1 - r2) + 0.01) {
      if (r2 > r1) { x1 = x2; y1 = y2; r1 = r2; }
      p.moveTo(x1 + r1, y1); p.arc(x1, y1, r1, 0, TAU); p.closePath();
      return;
    }
    a = Math.atan2(y2 - y1, x2 - x1); th = Math.acos((r1 - r2) / d);
    p.moveTo(x1 + cos(a + th) * r1, y1 + sin(a + th) * r1);
    p.arc(x1, y1, r1, a + th, a - th + TAU);
    p.arc(x2, y2, r2, a - th, a + th);
    p.closePath();
  }
  /* a limb: from one point to another, bending through a third */
  function limb(p, ax, ay, mx, my, bx, by, r1, r2) {
    var i, n = 7, u, v, x = ax, y = ay, r = r1, X, Y, R;
    for (i = 1; i <= n; i++) {
      u = i / n; v = 1 - u;
      X = v * v * ax + 2 * u * v * mx + u * u * bx; Y = v * v * ay + 2 * u * v * my + u * u * by; R = mix(r1, r2, u);
      cap(p, x, y, r, X, Y, R);
      x = X; y = Y; r = R;
    }
  }
  function blot(g, x, y, r, c, a) {                  // a breath of the airbrush
    var b = g.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, 'rgba(' + c + ',' + a + ')'); b.addColorStop(0.5, 'rgba(' + c + ',' + a * 0.45 + ')'); b.addColorStop(1, 'rgba(' + c + ',0)');
    g.fillStyle = b;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  var OLIVE = '150, 180, 78', PALE = '229, 235, 196';
  /* one lump of the body: its line, its colour, then `shade` inside it only */
  function lump(g, draw, shade, fill, ink, line) {
    var p = new Path2D();
    draw(p);
    g.strokeStyle = ink || INK; g.lineWidth = (line || LINE) * 2; g.lineJoin = 'round';
    g.stroke(p);
    g.fillStyle = fill || SKIN;
    g.fill(p);
    if (shade) { g.save(); g.clip(p); shade(); g.restore(); }
  }

  function arm(g, sx, sy, hx, hy, side, thumb, on) {
    var d = Math.hypot(hx - sx, hy - sy) || 1, slack = Math.max(0, 40 - d) * 0.6 + 2, mx, my, a;
    mx = (sx + hx) / 2 + (sy - hy) / d * -slack * side; my = (sy + hy) / 2 + Math.abs(hx - sx) / d * slack * 0.7 + (hy > sy ? 0 : 2);
    a = Math.atan2(hy - my, hx - mx);
    lump(g, function (p) {
      limb(p, sx, sy, mx, my, hx, hy, 8.6, 7.6);
      cap(p, hx, hy, 8.4, hx + cos(a) * 2.5, hy + sin(a) * 2.5, 8);
      if (thumb) cap(p, hx, hy, 5, hx + cos(a - side * 1.25) * 9.5, hy + sin(a - side * 1.25) * 9.5, 3.6);
    }, function () {
      blot(g, mx + 3, my + 5, 17, OLIVE, 0.4);
      blot(g, hx - 2, hy - 3, 10, PALE, 0.7);
    });
    if (on) {                                        // no line where it leaves the shoulder
      var b = g.createRadialGradient(sx, sy, 5, sx, sy, 12.5);
      b.addColorStop(0, 'rgb(208, 219, 163)'); b.addColorStop(0.6, 'rgba(208, 219, 163, 0.95)'); b.addColorStop(1, 'rgba(208, 219, 163, 0)');
      g.fillStyle = b;
      g.beginPath(); g.arc(sx, sy, 12.5, 0, TAU); g.fill();
    }
  }
  function leg(p, hx, hy, fx, fy, side, toe) {
    var ax = fx, ay = fy - 9.5, d = Math.hypot(ax - hx, ay - hy), out = Math.max(0, 19 - d) * 0.9;
    limb(p, hx, hy, (hx + ax) / 2 + side * out, (hy + ay) / 2, ax, ay, 12, 10);
    cap(p, ax, ay + 0.5, 9.4, ax + toe, ay + 1.6, 8);
  }

  function face(g, x, y, r, shut) {
    var ex, ey = y - 1.5 + r.ly * HEAD, mx = x + r.lx * HEAD;
    g.save();
    g.translate(x, y); g.rotate(r.tilt); g.translate(-x, -y);
    lump(g, function (p) { cap(p, x, y, HEAD, x, y, HEAD); }, function () {
      var b = g.createRadialGradient(x - 7, y - 9, 6, x - 3, y - 3, HEAD * 1.2);
      b.addColorStop(0, 'rgba(' + PALE + ', 0.75)'); b.addColorStop(0.55, 'rgba(213, 222, 172, 0)'); b.addColorStop(1, 'rgba(' + OLIVE + ', 0.8)');
      g.fillStyle = b;
      g.fillRect(x - 30, y - 30, 60, 60);
    });
    g.fillStyle = g.strokeStyle = FACE; g.lineCap = 'round';
    for (ex = -1; ex < 2; ex += 2) {
      var px = mx + ex * 10.4 * (1 - Math.abs(r.lx) * 0.35);
      g.beginPath();
      if (shut) { g.lineWidth = 1.7; g.moveTo(px - 2.6, ey); g.quadraticCurveTo(px, ey + 1.5, px + 2.6, ey); g.stroke(); }
      else { g.ellipse(px, ey, 2.35, 2.55, 0, 0, TAU); g.fill(); }
    }
    g.beginPath();                                   // hardly a mouth: a flat little lens
    g.ellipse(mx + 0.6, ey + 11.5 + r.mouth, 4.6 - r.mouth * 1.6, 1.15 + r.mouth * 2, 0.03, 0, TAU);
    g.fill();
    g.restore();
  }

  /* ─── what they hold ───────────────────────────────────────────── */

  function hoop(g, r, t, front) {
    var x = r.hx * 0.35, y = r.hy - 13, a = 0.1 * sin(t * 5.2), from = front ? 0 : Math.PI, s = t * 5.2 % TAU;
    g.lineCap = 'butt';
    [[DEEP, 7.6], [HOOP, 4.6]].forEach(function (c) {
      g.strokeStyle = c[0]; g.lineWidth = c[1];
      g.beginPath(); g.ellipse(x, y, 45, 9.5, a, from - 0.03, from + Math.PI + 0.03); g.stroke();
    });
    if ((s < Math.PI) === front) {                   // a gleam that goes round with it
      g.strokeStyle = 'rgba(214, 232, 130, 0.9)'; g.lineWidth = 1.8; g.lineCap = 'round';
      g.beginPath(); g.ellipse(x, y - 0.6, 45, 9.5, a, Math.max(from, s - 0.3), Math.min(from + Math.PI, s + 0.3)); g.stroke();
    }
  }
  function pompom(g, x, y, t) {
    var i, a;
    lump(g, function (p) {
      for (i = 0; i < 9; i++) { a = i / 9 * TAU + 0.25 * sin(t * 5.6); cap(p, x, y, 8, x + cos(a) * 9.5, y + sin(a) * 9.5, 4.2); }
    }, null, GREEN, DEEP);
    g.strokeStyle = DEEP; g.lineWidth = 1.1; g.lineCap = 'round';
    for (i = 0; i < 8; i++) {
      a = i * 2.4 + 0.25 * sin(t * 5.6);
      g.beginPath(); g.arc(x + cos(a) * (3 + i % 3 * 3), y + sin(a) * (3 + i % 3 * 3), 3, a, a + 2.2); g.stroke();
    }
  }
  /* a fist with the fingers folded, broad, and a stout thumb up from the side
     of it nearest the body: it must not be taken for any other finger */
  function fist(g, x, y) {
    var i;
    lump(g, function (p) {
      cap(p, x - 7, y - 2, 7.5, x - 7, y + 4, 7.5); cap(p, x - 7, y + 1, 10, x + 6, y + 1.5, 10);
      limb(p, x + 7, y - 3, x + 9.5, y - 10, x + 6.5, y - 17, 6.6, 5.4);
    }, function () { blot(g, x + 9, y + 9, 15, OLIVE, 0.7); blot(g, x - 2, y - 5, 11, PALE, 0.8); });
    g.strokeStyle = INK; g.lineWidth = 1.5; g.lineCap = 'round';
    for (i = -1; i < 2; i++) {
      g.beginPath(); g.moveTo(x - 15 + Math.abs(i), y + 1 + i * 4.6); g.quadraticCurveTo(x - 9, y + 2 + i * 4.6, x - 4, y + 1 + i * 4.6); g.stroke();
    }
  }
  /* half on, it is over the mouth and one sleeve flaps empty; on, the head is
     out of it (and drawn in front) and both hands are through */
  function sweater(g, r, nx, ny, hx, hy) {
    var on = r.wear > 0.6, c = on ? ny + 1 : hy + 1 + 7 * r.wear, hem = ny + mix(15, 29, r.wear), w = on ? 17 : 28, tip = r.tilt * 22, i, u, x, y;
    var KNIT = 'rgb(148, 184, 72)';
    function sleeve(sx, sy, ex, ey, side, empty, bare) {
      var a = Math.atan2(ey - sy, ex - sx), mx = (sx + ex) / 2 + side * 5, my = (sy + ey) / 2 + 3;
      if (!empty && !bare) lump(g, function (p) { cap(p, ex, ey, 8, ex + cos(a) * 6, ey + sin(a) * 6, 7.8); });
      lump(g, function (p) { limb(p, sx, sy, mx, my, ex, ey, 11.5, empty ? 11 : 9.6); if (empty) cap(p, ex, ey, 11, ex + cos(a + 0.5) * 8, ey + sin(a + 0.5) * 8, 9); },
           function () { blot(g, mx + 6, my + 7, 20, '104, 150, 54', 0.6); }, KNIT, DEEP);
    }
    sleeve(nx - 13, ny + 6, r.a1x, r.a1y, -1, !on);
    if (on) sleeve(nx + 13, ny + 6, r.a2x, r.a2y, 1, false);
    lump(g, function (p) {
      p.moveTo(hx - w, c - tip * 0.5);
      p.quadraticCurveTo(hx, c + (on ? 5 : 15), hx + w, c + tip * 0.5);
      p.quadraticCurveTo(nx + w + (on ? 8 : 3), ny - 1, r.hx + 22, hem);
      p.quadraticCurveTo(r.hx, hem + 6, r.hx - 22, hem);
      p.quadraticCurveTo(nx - w - (on ? 8 : 3), ny - 1, hx - w, c - tip * 0.5);
      p.closePath();
    }, function () { blot(g, nx + 14, hem - 4, 26, '104, 150, 54', 0.75); blot(g, nx - 12, ny + 2, 18, '190, 214, 120', 0.6); }, KNIT, DEEP);
    lump(g, function (p) { limb(p, hx - w, c - tip * 0.5, hx, c + (on ? 5 : 15), hx + w, c + tip * 0.5, 3.4, 3.4); }, null, 'rgb(172, 203, 100)', DEEP);
    g.strokeStyle = DEEP; g.lineWidth = 1; g.lineCap = 'butt';
    for (i = 1; i < 12; i++) {                       // the ribs of the collar
      u = i / 12;
      x = hx - w + 2 * w * u; y = (1 - u) * (1 - u) * (c - tip * 0.5) + 2 * u * (1 - u) * (c + (on ? 5 : 15)) + u * u * (c + tip * 0.5);
      g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x, y + 3); g.stroke();
    }
    if (!on) {                                       // the other hand has hold of the front, and pulls
      sleeve(nx + 17, ny + 5, r.a2x + 9, r.a2y - 1, 1, false, true);
      lump(g, function (p) { cap(p, r.a2x, r.a2y, 8.2, r.a2x + 2, r.a2y, 8); cap(p, r.a2x - 2, r.a2y - 3, 4.4, r.a2x - 7, r.a2y - 7, 3.4); });
    }
  }
  function board(g, r) {
    g.save(); g.translate(r.hx + 1, r.hy - 13); g.rotate(-0.42 + r.lean);
    lump(g, function (p) { p.moveTo(-13, -16); p.lineTo(13, -16); p.lineTo(13, 16); p.lineTo(-13, 16); p.closePath(); }, null, 'rgb(158, 196, 88)', DEEP);
    g.restore();
  }
  function pointer(g, r) {
    lump(g, function (p) { cap(p, r.a2x - 2, r.a2y + 3, 1.5, r.a2x + 15, r.a2y - 26, 1.3); }, null, 'rgb(150, 205, 96)', DEEP);
  }

  /* ─── the whole of it ──────────────────────────────────────────── */

  function body(g, r, o) {
    var t = o.age || 0, act = o.act, nx = r.hx + sin(r.lean) * 31, ny = r.hy - cos(r.lean) * 31;
    var hx = nx + (r.slide || 0) + sin(r.lean + r.tilt * 0.6) * 24, hy = ny - 23 + r.nod, sh = 13.5, seated = act === 'sit', toe = act === 'walk' ? (o.pause ? 0 : 5 * (o.dir || 1)) : 0;
    var chin = act === 'think', knit = act === 'sweater', thumb = act === 'thumb';
    function left(on) { arm(g, nx - sh, ny + 5, r.a1x, r.a1y, -1, act !== 'cheer' && !thumb, on); }
    function right(on) { arm(g, nx + sh, ny + 5, r.a2x, r.a2y, 1, act !== 'cheer', on); }
    function trunk(p) { cap(p, nx, ny + 3, 16.5, r.hx, r.hy - 2, 20); }
    function shade() {
      blot(g, nx + 6, ny + 9, 30, OLIVE, 0.95);      // the head's shadow, and the far side falling away
      blot(g, r.hx + 21, r.hy - 2, 24, OLIVE, 0.7);
      blot(g, r.hx - 9, r.hy - 6, 17, PALE, 0.6);
    }

    if (act === 'hoop') hoop(g, r, t, false);
    if (act === 'teach') pointer(g, r);
    if (r.a1y < -50 && !chin && !knit && !thumb) left(false);
    if (r.a2y < -50 && !chin && !knit) right(false);
    if (act === 'walk' && (o.dir || 1) > 0 && !o.pause) left(false);
    if (act === 'walk' && (o.dir || 1) < 0 && !o.pause) right(false);

    if (seated) {
      lump(g, trunk, shade);
      lump(g, function (p) { leg(p, r.hx - 9.5, r.hy + 5, r.f1x, r.f1y, -1, -1.5); }, function () { blot(g, r.f1x + 5, r.f1y - 16, 15, OLIVE, 0.45); });
      lump(g, function (p) { leg(p, r.hx + 9.5, r.hy + 5, r.f2x, r.f2y, 1, 1.5); }, function () { blot(g, r.f2x + 5, r.f2y - 16, 15, OLIVE, 0.45); });
      g.save(); g.beginPath(); g.rect(r.hx - 19, r.hy - 12, 38, 12); g.clip();               // thighs run into the lap
      blot(g, r.hx - 9.5, r.hy + 1, 15, '209, 219, 165', 1); blot(g, r.hx + 9.5, r.hy + 1, 15, '209, 219, 165', 1);
      g.restore();
    } else {
      if (act === 'walk' && !o.pause) {              // seen from the side: one leg passes the other
        lump(g, function (p) { leg(p, r.hx + 4, r.hy + 1, r.f2x, r.f2y, 1, toe); }, function () { blot(g, r.f2x, r.f2y - 14, 20, OLIVE, 0.8); });
        lump(g, function (p) { cap(p, nx, ny + 3, 16.5, r.hx, r.hy - 4, 18.5); leg(p, r.hx - 3, r.hy + 1, r.f1x, r.f1y, -1, toe); }, shade);
      } else {
        lump(g, function (p) { trunk(p); leg(p, r.hx - 9.5, r.hy + 2, r.f1x, r.f1y, -1, -2); leg(p, r.hx + 9.5, r.hy + 2, r.f2x, r.f2y, 1, 2); }, function () {
          shade();
          blot(g, (r.f1x + r.f2x) / 2 + 3, r.hy + 20, 15, OLIVE, 0.8);
          blot(g, r.f2x + 10, r.f2y - 8, 14, OLIVE, 0.6);
        });
        g.strokeStyle = INK; g.lineWidth = LINE; g.lineCap = 'round';                       // where the legs part
        g.beginPath(); if (r.f2x - r.f1x < 25 && Math.abs(r.f1y - r.f2y) < 12) g.moveTo((r.f1x + r.f2x) / 2, Math.min(r.f1y, r.f2y) - 5);
        if (r.f2x - r.f1x < 25 && Math.abs(r.f1y - r.f2y) < 12) g.quadraticCurveTo((r.f1x + r.f2x) / 2, r.hy + 14, r.hx + 0.6, r.hy + 8 - Math.min(6, Math.max(0, 30 + r.hy))); g.stroke();
      }
    }

    if (act === 'hoop') hoop(g, r, t, true);
    if (act === 'teach') board(g, r);
    if (thumb) { left(true); fist(g, r.a1x, r.a1y); }
    if (r.a1y >= -50 && !knit && !thumb && !(act === 'walk' && !o.pause && (o.dir || 1) > 0)) left(true);
    if (r.a2y >= -50 && !chin && !knit && !(act === 'walk' && !o.pause && (o.dir || 1) < 0)) right(true);
    if (knit && r.wear > 0.6) sweater(g, r, nx, ny, hx, hy);
    face(g, hx, hy, r, o.shut);
    if (knit && r.wear <= 0.6) sweater(g, r, nx, ny, hx, hy);
    if (chin) right(true);
    if (act === 'cheer') { pompom(g, r.a1x - 5, r.a1y - 3, t); pompom(g, r.a2x + 5, r.a2y - 3, t + 1); }
  }

  /* one on the other's shoulder, a leg in the air */
  function stack(g, r, o) {
    var t = o.age || 0, p = t * (o.panic ? 15 : 3.4), s = sin(p), up = still();
    up.hx = 3 + 1.6 * sin(t * 1.7 + 0.5); up.lean = -0.07 + 0.04 * s; up.tilt = 0.08 + 0.04 * s;
    up.f1x = -1; up.f2x = 33 + 2 * s; up.f2y = -21 - 5 * s;
    up.a1x = -36; up.a2x = 33; up.a1y = -84 - 9 * s; up.a2y = -72 + 13 * s; up.mouth = o.panic ? 1 : 0;
    up.lx = r.lx - 0.08; up.ly = r.ly + 0.06;
    g.save();
    g.scale(0.76, 0.76);
    body(g, r, { act: 'cheer', age: t, shut: o.shut });
    g.translate(r.hx + 17, r.hy - 36);
    body(g, up, { act: 'cheer', age: t + 2, shut: (t % 5.1) > 4.94 });
    g.restore();
  }

  /* face down on a pillow */
  function nap(g, r, t) {
    var b = r.nod, i, u;
    lump(g, function (p) { limb(p, -30, -14, -48, -13, -66, -9, 10.5, 7.5); });
    lump(g, function (p) { cap(p, -4, -17 - b * 0.5, 15.5, -32, -15 - b * 0.7, 15); limb(p, -32, -11, -50, -9, -70, -7.5, 11, 7); }, function () {
      blot(g, 4, -16, 26, OLIVE, 0.75); blot(g, -34, -3, 24, OLIVE, 0.4); blot(g, -24, -25, 16, PALE, 0.6);
    });
    lump(g, function (p) { p.moveTo(2, -1); p.quadraticCurveTo(-3, -12, 6, -13); p.quadraticCurveTo(28, -8, 48, -15); p.quadraticCurveTo(58, -14, 54, -2); p.quadraticCurveTo(28, 1, 2, -1); p.closePath(); },
         function () { blot(g, 30, 0, 26, '86, 160, 60', 0.7); }, GREEN, DEEP);
    face(g, 26, -34 - b * 0.4, { tilt: 0.42, lx: 0.16, ly: 0.16, mouth: 0.25 + 0.2 * b, nod: 0 }, true);
    lump(g, function (p) { limb(p, -6, -11, 4, -2, 15, -7, 7.6, 7); });
    g.fillStyle = 'rgb(206, 224, 150)';
    for (i = 0; i < 2; i++) {                        // and it is asleep
      u = (t * 0.32 + i * 0.5) % 1;
      g.save(); g.globalAlpha *= sin(u * Math.PI) * 0.9;
      g.font = '500 ' + (9 + 6 * u) + 'px "DM Mono", monospace';
      g.fillText('z', 50 + 9 * u + 2 * sin(u * 7), -58 - 26 * u);
      g.restore();
    }
  }

  /* one of them, `high` pixels tall, at the point x, y. It is put together on a
     sheet of its own, so that its light is the shape of all of it. */
  var sheet = doc.createElement('canvas'), pad = sheet.getContext('2d');
  function draw(g, o, alpha) {
    var m = g.getTransform().a || 1, k = o.high / TALL, K = k * m, w = Math.ceil(172 * K), h = Math.ceil(182 * K), r = o.high, glow, q = o.squash || 0;
    if (!(alpha > 0.01) || k < 0.03) return;
    if (sheet.width < w || sheet.height < h) { sheet.width = Math.max(sheet.width, w); sheet.height = Math.max(sheet.height, h); }
    pad.setTransform(1, 0, 0, 1, 0, 0);
    pad.clearRect(0, 0, w + 1, h + 1);
    pad.setTransform(K, 0, 0, K, 86 * K, 148 * K);
    if (o.act === 'stack') stack(pad, o.rig || pose(o), o);
    else if (o.act === 'nap') nap(pad, o.rig || pose(o), o.age || 0);
    else body(pad, o.rig || pose(o), o);

    g.save();
    g.translate(o.x, o.y);
    g.rotate(o.turn || 0);
    g.globalAlpha = alpha;
    if (o.glow !== 0) {                              // the light it gives off, on whatever is round it
      glow = g.createRadialGradient(0, -r * 0.5, r * 0.1, 0, -r * 0.5, r * 1.05);
      glow.addColorStop(0, 'rgba(204, 236, 138, 0.26)'); glow.addColorStop(0.5, 'rgba(190, 228, 130, 0.12)'); glow.addColorStop(1, 'rgba(184, 224, 130, 0)');
      g.fillStyle = glow;
      g.fillRect(-r * 1.1, -r * 1.6, r * 2.2, r * 2.2);
      g.shadowColor = 'rgba(214, 244, 150, 0.7)'; g.shadowBlur = 0.1 * o.high * m;
    } else { g.shadowColor = 'rgba(70, 92, 70, 0.3)'; g.shadowBlur = 0.05 * o.high * m; g.shadowOffsetY = 0.03 * o.high * m; }
    g.scale((o.flip ? -1 : 1) * (1 + q * 0.5), 1 - q);
    g.drawImage(sheet, 0, 0, w, h, -86 * k, -148 * k, w / m, h / m);
    g.restore();
  }

  /* ─── where they are ───────────────────────────────────────────── */

  /* who they are: how one is posed and drawn, what the ones made do in turn,
     what the one behind you gets up to, how wide each act is (to each side, as a
     part of its height), and how far its feet hang when it sits. The puppies
     (winter.js) are others that live in the same way. */
  var SMISKIS = {
    pose: pose, draw: draw, hang: 0.17,
    turns: ['sweater', 'walk', 'stack', 'thumb', 'hoop', 'think', 'nap', 'teach', 'cheer', 'sit'],
    behind: ['wave', 'thumb', 'cheer', 'think'],
    wide: { hoop: 0.48, cheer: 0.46, stack: 0.42, thumb: 0.4, sweater: 0.38, nap: 0.66 }
  };

  /* `top(x)` is how far down the picture you begin in that column, or null */
  function open(W, H, top, cast) {
    cast = cast || SMISKIS;
    var MOST = 7, FLOOR = H - 32, TURNS = cast.turns, turn = 0, made = [];
    var calm = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var onHead = { act: 'sit', high: 128, age: 0, out: 0, shy: 0.8 };
    var behind = { act: 'wave', high: 196, age: 2, out: 0, shy: 1.6, acts: 0 };
    var passer = { act: 'walk', high: 150, age: 4, out: 1, x: -90, y: FLOOR, dir: 1, step: 0, away: 1.5, rest: 4 };

    function follow(from, to, dt, lag) { return from === undefined ? to : from + (to - from) * (1 - Math.exp(-dt / lag)); }

    /* time passes, and the joints are eased towards where they should be, so
       that one thing runs into the next */
    function live(o, dt, tips) {
      var to, k, was = o.act, near = null;
      o.age += calm ? dt * 0.25 : dt;
      o.panic = o.held || o.fall > 260;
      if (o.panic && was !== 'stack') o.act = o.held ? 'held' : 'fall';      // the two of them stay together
      to = cast.pose(o);
      (tips || []).forEach(function (p) { if (Math.hypot(p.x - o.x, p.y - o.y + o.high * 0.7) < o.high * 1.4) near = p; });
      if (near) {                                    // it notices a finger
        to.lx = clamp((near.x - o.x) / o.high * 0.5, -0.42, 0.42) * (o.flip ? -1 : 1); to.ly = clamp((near.y - o.y + o.high * 0.78) / o.high * 0.4, -0.25, 0.25);
      }
      if (!o.rig || o.drawn !== o.act && (o.act === 'nap' || o.drawn === 'nap')) o.rig = to;
      else for (k in to) o.rig[k] = follow(o.rig[k], to[k], dt, 0.055);
      o.now = o.drawn = o.act; o.act = was;
      o.shut = o.now === 'nap' || (o.age % 4.3) > 4.14;
    }
    /* a walker stops now and then to look about */
    function stroll(o, dt, blocked) {
      var k = o.high / TALL;
      o.rest -= dt;
      if (o.rest < 0) { o.pause = !o.pause; o.rest = o.pause ? 1.3 + Math.random() * 1.6 : 3 + Math.random() * 4; if (!o.pause && !o.away && Math.random() < 0.35 && o !== passer) o.dir = -o.dir; }
      if (o.pause) return;
      if (blocked && blocked(o.x + o.dir * 24 * k)) { o.dir = -o.dir; if (blocked(o.x + o.dir * 24 * k)) { o.pause = true; o.rest = 1.5; return; } }
      o.step = (o.step || 0) + (calm ? 2.5 : 5.4) * dt;
      o.x += o.dir * (calm ? 2.5 : 5.4) * 7.6 * k * dt;
    }

    function residents(dt, face, tips) {
      var seat = null, x, there;
      function shy(o, lift) {
        o.shy = Math.max(0, o.shy - dt);
        if (o.x !== undefined && o.out > 0.5 && tips.some(function (p) { return Math.hypot(p.x - o.x, p.y - o.y + o.high * lift) < o.high * 0.55 && !p.mouse; })) o.shy = 2.2;
      }
      /* on your head, if there is room above it */
      if (face) { x = clamp(face.x + face.r * 0.15, 60, W - 60); seat = top(x); }
      there = seat !== null && seat > 96 && seat < face.y && !onHead.off;
      if (there) { onHead.x = follow(onHead.x, x, dt, 0.14); onHead.seat = follow(onHead.seat, seat + 9, dt, 0.09); }
      shy(onHead, 0.5);
      onHead.out = clamp(onHead.out + (there && !onHead.shy ? dt / 0.6 : -dt / 0.22), 0, 1);
      onHead.y = onHead.seat + (1 - smooth(onHead.out)) * 16;
      live(onHead, dt, tips);

      /* behind your shoulder, on whichever side there is more room */
      if (face) {
        if (cast.side) behind.side = cast.side;
        else if (behind.side === undefined || Math.abs(face.x - W / 2) > 110) behind.side = face.x > W / 2 ? -1 : 1;
        behind.flip = behind.side < 0;
        behind.x = follow(behind.x, clamp(face.x + behind.side * face.r * 2, 50, W - 50), dt, 0.14);
        behind.base = follow(behind.base, clamp(face.y + face.r * 2, 200, H + 60), dt, 0.1);
      }
      shy(behind, 0.6);
      if (!behind.out && behind.shy > 0 && !behind.changed) { behind.act = cast.behind[behind.acts++ % cast.behind.length]; behind.changed = true; }
      if (behind.out > 0.5) behind.changed = false;
      behind.out = clamp(behind.out + (face && !behind.shy && !behind.off ? dt / 0.7 : -dt / 0.25), 0, 1);
      behind.y = behind.base + (1 - smooth(behind.out)) * behind.high * 0.8;
      behind.turn = (behind.side || 1) * 0.13;
      live(behind, dt, tips);

      /* one goes through on an errand, and after a while comes back */
      passer.out = clamp(passer.out + (passer.off ? -dt : dt) / 0.4, 0, 1);
      if (passer.off && !passer.out) return;
      if (passer.away > 0) { passer.away -= dt; if (passer.away <= 0) passer.away = 0; }
      else {
        stroll(passer, dt);
        if (passer.x > W + 100 || passer.x < -100) { passer.dir = -passer.dir; passer.x = clamp(passer.x, -95, W + 95); passer.away = 3 + Math.random() * 4; passer.pause = false; passer.rest = 4; }
      }
      live(passer, dt, tips);
    }

    var s = {};
    s.make = function (x, y) {
      var o = { smiski: true, act: TURNS[turn++ % TURNS.length], flip: Math.random() < 0.5, dir: Math.random() < 0.5 ? -1 : 1, rest: 3, x: x, y: y, size: 0, held: true,
                age: Math.random() * 4, fall: 0, squash: 0, going: 0, gone: false };
      if (o.act === 'walk') o.flip = false;
      made.push(o);
      return o;
    };
    s.letGo = function (o) {
      o.held = false;
      o.y += (o.high || 70) * 0.45;                  // it was held by the middle; from here on it is where its feet are
      var loose = made.filter(function (t) { return !t.held && !t.going; });
      if (loose.length > MOST) loose[0].going = 0.001;
    };
    s.clear = function () {
      made.forEach(function (o) { if (!o.held && !o.going) o.going = 0.001; });
      onHead.off = behind.off = passer.off = true;
    };
    s.home = function () {                           // the three that live here come back
      onHead.off = behind.off = false;
      if (passer.off) { passer.off = false; passer.x = -95; passer.dir = 1; passer.away = 1.5; passer.pause = false; }
    };

    /* the one at a point. One of the three that live here gives up its place,
       and from then on is like any other; not if this is only a `look`. */
    s.find = function (x, y, look) {
      function hit(o) {
        var low = o.act === 'nap', wide = Math.max(o.high * (low ? 0.55 : 0.3), 26);
        return o.high && o.x !== undefined && Math.abs(x - o.x) < wide && y > o.y - o.high * (low ? 0.6 : o.act === 'stack' ? 1.18 : 1.02) && y < o.y + o.high * (o.act === 'sit' ? 0.2 : 0.06) + 6;
      }
      var i, o, t;
      for (i = made.length - 1; i >= 0; i--) if (!made[i].held && !made[i].going && hit(made[i])) return made[i];
      o = [passer, onHead, behind].filter(function (r) { return !r.off && r.out > 0.5 && hit(r); })[0];
      if (!o || look) return o || null;
      t = { smiski: true, act: o.act, flip: !!o.flip, dir: o.dir || 1, step: o.step, pause: o.pause, rest: 3, x: o.x, y: o.y, high: o.high, size: (o.high - 80) / 190,
            held: false, age: o.age, rig: o.rig, now: o.now, drawn: o.drawn, on: o === onHead, fall: 0, squash: 0, going: 0, gone: false };
      o.off = true; o.out = 0;
      made.push(t);
      return t;
    };
    s.lift = function (o) { o.y -= o.high * 0.45; o.on = false; o.fall = 0; };       // from its feet to its middle

    /* how much room it needs to each side */
    function half(o) { return (cast.wide[o.act] || 0.32) * o.high; }
    function level(o, t) { return t !== o && !t.held && !t.going && t.high && Math.abs(t.y - o.y) < 0.5 * (o.high + t.high) / 2; }
    /* it stays whole inside the picture, and off its neighbours */
    function elbow(o, dt) {
      var push = 0, edge = half(o) + 34;
      if (o.act !== 'walk') made.forEach(function (t) {
        if (!level(o, t) || t.act === 'walk') return;
        var d = o.x - t.x, need = (half(o) + half(t)) * 0.92;
        if (Math.abs(d) < need) push += (d || (made.indexOf(o) - made.indexOf(t))) < 0 ? -(need - Math.abs(d)) : need - Math.abs(d);
      });
      if (o.on && push) {                            // but not off the end of your shoulder
        var at = top(clamp(o.x + (push < 0 ? -18 : 18), 2, W - 2));
        if (at === null || Math.abs(at + 5 - o.y) > 46) push = 0;
      }
      o.x += clamp(push * 2.5, -90, 90) * dt;
      o.x = follow(o.x, clamp(o.x, edge, W - edge), dt, 0.12);
    }

    s.step = function (dt, face, tips) {
      residents(dt, face, tips);
      made.forEach(function (o) {
        var you, floor, land;
        o.high = 80 + 190 * o.size;
        floor = FLOOR - (o.act === 'sit' ? o.high * cast.hang : 0);
        if (o.going) { o.going += dt / 0.5; if (o.going >= 1) o.gone = true; }
        if (!o.held) {
          land = function () { o.squash = Math.min(0.2, o.fall / 4600); o.fall = 0; };
          if (o.act === 'walk' && !o.fall) stroll(o, dt, function (x) {
            var at = top(clamp(x, 2, W - 2));
            if (x < half(o) + 40 && o.dir < 0 || x > W - half(o) - 40 && o.dir > 0) return true;
            if (made.some(function (t) { return level(o, t) && (t.x - o.x) * o.dir > 0 && Math.abs(t.x - o.x) < (half(o) + half(t)) * 0.95; })) return true;
            return o.on ? at === null || Math.abs(at + 5 - o.y) > o.high * 0.3 : false;
          });
          elbow(o, dt);
          you = top(clamp(o.x, 2, W - 2));
          if (you !== null && you < floor && (o.on ? Math.abs(you - o.y) < 130 : o.fall > 0 && o.y < you + 46 || o.y < you)) {
            if (o.on || o.y >= you) { if (!o.on) land(); o.on = true; o.y = follow(o.y, you + 5, dt, 0.07); }   // on you, and goes where you go
          } else o.on = false;
          if (!o.on) {
            if (o.y < floor - 0.5) { o.fall += 1500 * dt; o.y += o.fall * dt; if (o.y >= floor) { o.y = floor; land(); } }
            else { o.y = follow(o.y, floor, dt, 0.1); o.fall = 0; }
          }
          o.squash *= Math.exp(-dt / 0.11);
        }
        live(o, dt, tips);
      });
      made = made.filter(function (o) { return !o.gone; });
    };

    /* drawn as what it is doing now, which may be falling */
    function show(g, o, alpha, lift) {
      var act = o.act, y = o.y;
      if (!o.high || o.x === undefined || !o.rig) return;
      o.act = o.now || act; o.y += lift || 0;
      cast.draw(g, o, alpha);
      o.act = act; o.y = y;
    }
    s.behind = function (g, alpha) { if (behind.base !== undefined) show(g, behind, alpha * Math.min(1, smooth(behind.out) * 3)); };
    s.front = function (g, alpha) {
      if (onHead.seat !== undefined) show(g, onHead, alpha * smooth(onHead.out));
      show(g, passer, alpha * smooth(passer.out));
      made.forEach(function (o) { show(g, o, alpha * (1 - smooth(o.going)), o.held ? o.high * 0.45 : 0); });
    };
    return s;
  }

  win.Smiski = { open: open, draw: draw, tools: { cap: cap, limb: limb, lump: lump, blot: blot } };
})(window);
