/*
 * What can be done to a strip once it is out: another colour of paper, and
 * stickers. A sticker is tapped or dragged off the tray, dragged about, sized
 * and turned by the dot at its corner, and pulled off the strip to remove it.
 *
 * On the page the stickers are buttons lying over the paper; `draw` puts them
 * on the picture that is saved and printed. Places and sizes are in the
 * strip's own pixels.
 */
(function (win) {
  'use strict';

  var doc = document, TAU = Math.PI * 2, ART = 480;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function square() { var c = doc.createElement('canvas'); c.width = c.height = ART; return c; }

  /* the papers, and the ink the date is written in on each */
  var INK = 'rgb(58, 100, 110)';
  var PAPERS = [
    { name: 'white', paper: '#faf8f1', ink: INK },
    { name: 'pink', paper: '#f5d9d8', ink: 'rgb(142, 78, 82)' },
    { name: 'butter', paper: '#f8e9bd', ink: 'rgb(126, 98, 50)' },
    { name: 'pond', paper: '#c9e0dc', ink: INK },
    { name: 'moss', paper: '#d6e3b8', ink: 'rgb(84, 106, 58)' },
    { name: 'night', paper: '#34444c', ink: 'rgb(222, 230, 214)' }
  ];

  /* ─── the painted ones ─────────────────────────────────────────── */

  /* a shape in watercolour: a wash, more pigment along its edge, a paler
     patch where it dried last, and a thin line of ink */
  function wash(g, path, col, dark) {
    g.save();
    path(g);
    g.fillStyle = rgba(col, 1); g.fill();
    g.save();
    g.clip();
    var b = g.createRadialGradient(-50, -60, 4, -50, -60, 130);
    b.addColorStop(0, 'rgba(255, 252, 244, 0.5)'); b.addColorStop(1, 'rgba(255, 252, 244, 0)');
    g.fillStyle = b; g.fillRect(-ART / 2, -ART / 2, ART, ART);
    path(g);
    g.lineWidth = 34; g.strokeStyle = rgba(dark, 0.12); g.stroke();
    g.lineWidth = 14; g.strokeStyle = rgba(dark, 0.16); g.stroke();
    g.restore();
    path(g);
    g.lineWidth = 4; g.strokeStyle = rgba(dark, 0.72); g.stroke();
    g.restore();
  }

  function heart(g) {
    wash(g, function (p) {
      p.beginPath();
      p.moveTo(2, 132);
      p.bezierCurveTo(-70, 82, -152, 22, -140, -54);
      p.bezierCurveTo(-130, -122, -40, -134, -2, -62);
      p.bezierCurveTo(34, -136, 128, -126, 142, -56);
      p.bezierCurveTo(154, 18, 78, 80, 2, 132);
      p.closePath();
    }, [226, 116, 104], [150, 48, 40]);
  }

  function star(g) {
    wash(g, function (p) {
      var i, a, b, r = 156, s = 88;
      p.beginPath();
      for (i = 0; i < 5; i++) {                      // round at the points, like something cut from dough
        a = -Math.PI / 2 + i * TAU / 5; b = a + TAU / 10;
        p.lineTo(Math.cos(a - 0.17) * r * 0.85, Math.sin(a - 0.17) * r * 0.85);
        p.quadraticCurveTo(Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08, Math.cos(a + 0.17) * r * 0.85, Math.sin(a + 0.17) * r * 0.85);
        p.lineTo(Math.cos(b) * s, Math.sin(b) * s);
      }
      p.closePath();
    }, [246, 206, 104], [172, 116, 30]);
  }

  function bow(g) {
    var col = [238, 160, 164], dark = [158, 72, 84];
    [-1, 1].forEach(function (s) {
      wash(g, function (p) {                         // a tail
        p.beginPath();
        p.moveTo(s * 4, 6);
        p.bezierCurveTo(s * 30, 60, s * 54, 88, s * 96, 134);
        p.lineTo(s * 58, 128); p.lineTo(s * 40, 156);
        p.bezierCurveTo(s * 24, 96, s * 8, 60, s * -8, 16);
        p.closePath();
      }, col, dark);
    });
    [-1, 1].forEach(function (s) {
      wash(g, function (p) {                         // a loop
        p.beginPath();
        p.moveTo(0, -8);
        p.bezierCurveTo(s * 46, -96, s * 150, -122, s * 160, -58);
        p.bezierCurveTo(s * 168, 6, s * 150, 62, s * 112, 56);
        p.bezierCurveTo(s * 70, 50, s * 34, 22, 0, 12);
        p.closePath();
      }, col, dark);
      g.beginPath();                                 // and the fold in it
      g.moveTo(s * 26, -6); g.quadraticCurveTo(s * 66, -30, s * 98, -32);
      g.moveTo(s * 28, 6); g.quadraticCurveTo(s * 60, 14, s * 82, 10);
      g.strokeStyle = rgba(dark, 0.5); g.lineWidth = 4; g.lineCap = 'round'; g.stroke();
    });
    wash(g, function (p) { p.beginPath(); p.ellipse(0, 0, 28, 32, 0, 0, TAU); }, col, dark);
  }

  function blossom(g) {
    var i, a, dark = [186, 96, 116];
    for (i = 0; i < 5; i++) {
      g.save();
      g.rotate(i * TAU / 5);
      wash(g, function (p) {
        p.beginPath();
        p.moveTo(0, -8);
        p.bezierCurveTo(-84, -60, -70, -150, -20, -152);
        p.lineTo(0, -130); p.lineTo(20, -152);
        p.bezierCurveTo(70, -150, 84, -60, 0, -8);
        p.closePath();
      }, [250, 214, 218], dark);
      g.restore();
    }
    g.lineCap = 'round';
    for (i = 0; i < 10; i++) {
      a = i * TAU / 10 + 0.3;
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(Math.cos(a) * (i % 2 ? 40 : 54), Math.sin(a) * (i % 2 ? 40 : 54));
      g.strokeStyle = rgba(dark, 0.7); g.lineWidth = 3.5; g.stroke();
      g.beginPath();
      g.arc(Math.cos(a) * (i % 2 ? 42 : 56), Math.sin(a) * (i % 2 ? 42 : 56), 7, 0, TAU);
      g.fillStyle = 'rgb(232, 176, 72)'; g.fill();
    }
  }

  function smiski(o) {
    return function (g) { win.Smiski.draw(g, Object.assign({ x: 0, y: 150, high: 290, glow: 0 }, o), 1); };
  }

  /* cut out with a border of white round it, and a little shadow under */
  function cut(paint) {
    var art = square(), g = art.getContext('2d'), white = square(), w = white.getContext('2d'), out = square(), o = out.getContext('2d'), d, i;
    g.translate(ART / 2, ART / 2);
    paint(g);
    d = g.getImageData(0, 0, ART, ART);
    for (i = 0; i < d.data.length; i += 4) {         // its shape, without the shadow it was painted with
      d.data[i] = 255; d.data[i + 1] = 254; d.data[i + 2] = 250;
      d.data[i + 3] = clamp((d.data[i + 3] - 96) * 4, 0, 255);
    }
    var shape = square();
    shape.getContext('2d').putImageData(d, 0, 0);
    for (i = 0; i < 40; i++) w.drawImage(shape, Math.cos(i * TAU / 40) * 13, Math.sin(i * TAU / 40) * 13);
    for (i = 0; i < 4; i++) w.drawImage(shape, 0, 0);
    o.shadowColor = 'rgba(52, 66, 70, 0.36)'; o.shadowBlur = 11; o.shadowOffsetY = 5;
    o.drawImage(white, 0, 0);
    o.shadowColor = 'transparent';
    o.globalCompositeOperation = 'source-atop';      // nothing of the painting outside the border
    o.drawImage(art, 0, 0);
    return out;
  }

  /* ─── on the page ──────────────────────────────────────────────── */

  /* o: strip, tray, papers (elements), W, H (the strip's pixels),
     koi(i) gives a painter of a koi, paper(p) is told of a new paper,
     changed() of anything else */
  function open(o) {
    var strip = o.strip, list = [], kinds = null, chosen = null, put = 0, scale = 1, LEAST = 70;       // `scale`: on a card they are smaller than on a strip
    var bed = doc.createElement('div'), ring = doc.createElement('div'), dot = doc.createElement('i');
    bed.className = 'stuck'; ring.className = 'ring'; ring.hidden = true;
    ring.appendChild(dot);
    strip.appendChild(bed); strip.appendChild(ring);

    function place(el, s) {
      el.style.left = s.x / o.W * 100 + '%';
      el.style.top = s.y / o.H * 100 + '%';
      el.style.width = s.size / o.W * 100 + '%';
      el.style.transform = 'translate(-50%, -50%) rotate(' + s.turn + 'rad)';
    }
    function show(s) { place(s.el, s); if (s === chosen) place(ring, s); }
    function choose(s) { chosen = s; ring.hidden = !s; if (s) show(s); }
    function on(s) { return s.x > 0 && s.x < o.W && s.y > 0 && s.y < o.H; }
    function point(e) {
      var b = strip.getBoundingClientRect();
      return { x: (e.clientX - b.left) / b.width * o.W, y: (e.clientY - b.top) / b.height * o.H };
    }

    function add(kind, x, y) {
      var b = doc.createElement('button'), c = square(), s;
      c.getContext('2d').drawImage(kind.art, 0, 0);
      b.type = 'button'; b.className = 'sticker';
      b.setAttribute('aria-label', kind.name + ' sticker. arrow keys move it, delete removes it.');
      b.appendChild(c);
      s = { el: b, art: kind.art, x: x, y: y, size: kind.size * scale, turn: (Math.random() - 0.5) * 0.5 };
      b.addEventListener('pointerdown', function (e) { if (!drag && !e.button) { e.preventDefault(); b.focus({ preventScroll: true }); take(e, s); } });
      b.addEventListener('focus', function () { choose(s); });
      b.addEventListener('keydown', function (e) {
        var step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (step) { s.x = clamp(s.x + step[0] * 24, 1, o.W - 1); s.y = clamp(s.y + step[1] * 24, 1, o.H - 1); }
        else if (e.key === '+' || e.key === '=') s.size = clamp(s.size * 1.08, LEAST, 1000);
        else if (e.key === '-') s.size = clamp(s.size / 1.08, LEAST, 1000);
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(s); o.changed(); return; }
        else return;
        e.preventDefault(); show(s); o.changed();
      });
      list.push(s);
      bed.appendChild(b);
      show(s);
      return s;
    }
    function remove(s) {
      list.splice(list.indexOf(s), 1);
      if (chosen === s) choose(null);
      s.el.remove();
    }

    /* one finger, or the mouse, at a time */
    var drag = null;
    function take(e, s) {
      var p = point(e);
      if (list[list.length - 1] !== s) { list.splice(list.indexOf(s), 1); list.push(s); }   // it comes to the top
      list.forEach(function (t, i) { t.el.style.zIndex = i; });
      drag = { id: e.pointerId, s: s, dx: s.x - p.x, dy: s.y - p.y };
      strip.classList.add('is-moving');
      choose(s);
    }
    dot.addEventListener('pointerdown', function (e) {
      if (drag || !chosen || e.button) return;
      e.preventDefault(); e.stopPropagation();
      var p = point(e), s = chosen;
      drag = { id: e.pointerId, s: s, far: Math.max(20, Math.hypot(p.x - s.x, p.y - s.y)), way: Math.atan2(p.y - s.y, p.x - s.x), size: s.size, turn: s.turn };
    });
    win.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var p = point(e), s = drag.s;
      if (drag.kind) {                               // off the tray, once it is clear that it is not a tap
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
        drag.used.dragged = true;
        s = add(drag.kind, p.x, p.y);
        take(e, s);
      }
      if (drag.far) {
        s.size = clamp(drag.size * Math.hypot(p.x - s.x, p.y - s.y) / drag.far, LEAST, 1000);
        s.turn = drag.turn + Math.atan2(p.y - s.y, p.x - s.x) - drag.way;
      } else {
        s.x = p.x + drag.dx; s.y = p.y + drag.dy;
        s.el.classList.toggle('is-off', !on(s));
      }
      show(s);
    });
    function let_go(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var s = drag.s;
      drag = null;
      strip.classList.remove('is-moving');
      if (!s) return;
      if (!on(s)) remove(s);
      o.changed();
    }
    win.addEventListener('pointerup', let_go);
    win.addEventListener('pointercancel', let_go);
    doc.addEventListener('pointerdown', function (e) { if (chosen && !e.target.closest('.sticker, .ring')) choose(null); });

    /* where a tapped one goes: about the corners of the photos, by turns */
    var SPOTS, PLACES = {
      4: [[0.84, 0.235], [0.17, 0.235], [0.84, 0.68], [0.85, 0.455], [0.16, 0.68], [0.82, 0.9], [0.17, 0.9], [0.5, 0.235], [0.5, 0.68]],
      2: [[0.88, 0.47], [0.12, 0.07], [0.88, 0.07], [0.12, 0.9], [0.5, 0.48], [0.9, 0.75], [0.1, 0.28]],
      1: [[0.12, 0.14], [0.88, 0.14], [0.12, 0.82], [0.9, 0.56], [0.1, 0.48], [0.5, 0.08]]
    };

    function fill() {                                // the tray is painted the first time it is needed
      kinds = [
        { name: 'red koi', size: 400, paint: o.koi(0) },
        win.Goldfish && win.Goldfish.works() ? { name: 'fish', size: 420, paint: function (g) { win.Goldfish.draw(g, { x: -84, y: 8, length: 172, tone: 0, yaw: 0.24, pitch: 0.12, phase: 2.2, seed: 1.3, cell: 11 }); } }
          : { name: 'ink koi', size: 400, paint: o.koi(2) },
        { name: 'sitting smiski', size: 400, paint: smiski({ act: 'sit', age: 1 }) },
        { name: 'cheering smiski', size: 400, paint: smiski({ act: 'cheer', age: 0.35, high: 250 }) },
        { name: 'heart', size: 290, paint: heart },
        { name: 'star', size: 290, paint: star },
        { name: 'bow', size: 330, paint: bow },
        { name: 'blossom', size: 300, paint: blossom }
      ];
      kinds.forEach(function (k) {
        var b = doc.createElement('button'), used = {};
        k.art = cut(k.paint);
        b.type = 'button';
        b.setAttribute('aria-label', 'add a ' + k.name);
        b.appendChild(k.art);
        b.addEventListener('pointerdown', function (e) {
          if (drag || e.button) return;
          used.dragged = false;
          drag = { id: e.pointerId, kind: k, x: e.clientX, y: e.clientY, used: used };
        });
        b.addEventListener('click', function (e) {
          if (used.dragged && e.detail) { used.dragged = false; return; }
          var p = SPOTS[put++ % SPOTS.length], s = add(k, p[0] * o.W, p[1] * o.H);
          s.el.classList.add('is-new');
          choose(s);
          o.changed();
        });
        o.tray.appendChild(b);
      });
    }

    var paper = PAPERS[0], dabs = PAPERS.map(function (p) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.style.setProperty('--paper', p.paper);
      b.setAttribute('aria-label', p.name + ' paper');
      b.setAttribute('aria-pressed', p === paper ? 'true' : 'false');
      b.addEventListener('click', function () {
        if (p === paper) return;
        paper = p;
        dabs.forEach(function (d) { d.setAttribute('aria-pressed', d === b ? 'true' : 'false'); });
        o.paper(p);
      });
      o.papers.appendChild(b);
      return b;
    });

    return {
      paper: function () { return paper; },
      ready: function (high, photos) {               // a new strip or card, with nothing on it
        o.H = high; SPOTS = PLACES[photos]; scale = photos === 4 ? 1 : 0.62;
        while (list.length) remove(list[0]);
        put = 0;
        if (!kinds) fill();
      },
      draw: function (g) {
        list.forEach(function (s) {
          if (!on(s)) return;
          g.save();
          g.translate(s.x, s.y); g.rotate(s.turn);
          g.drawImage(s.art, -s.size / 2, -s.size / 2, s.size, s.size);
          g.restore();
        });
      }
    };
  }

  win.Decorate = { open: open };
})(window);
