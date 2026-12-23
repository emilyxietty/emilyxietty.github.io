'use strict';

/*
 * The pond (index.html).
 *
 * Two canvases and nothing else:
 *   #water  a watercolour wash, painted once per resize
 *   #pond   the koi, the lily pads and the ripples, redrawn every frame
 *
 * Each lily pad is a page. The <a class="pad-link"> elements in the HTML
 * are the real links; this script paints a pad for each one and moves the
 * (invisible) link along with it as it drifts, so clicks, keyboard focus,
 * and "open in new tab" all behave like ordinary links.
 *
 * The koi are only fish. Each is built from characters on a grid laid over
 * a fish-shaped outline (see buildKoi), then every character is placed
 * along a bending spine each frame, which is what lets an ASCII drawing
 * swim.
 */
(function () {
  var doc = document;
  var water = doc.getElementById('water');
  var canvas = doc.getElementById('pond');
  var grain = doc.querySelector('.grain');
  if (!water || !canvas || !canvas.getContext) {
    // no pond to be had: leave the page as its plain name and links
    doc.documentElement.classList.remove('pond-on', 'pond-wait');
    return;
  }

  var ctx = canvas.getContext('2d');
  var links = Array.prototype.slice.call(doc.querySelectorAll('.pad-link'));
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var FONT = '"DM Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  var TAU = Math.PI * 2;

  // paint (the flat washes a koi is made of) and ink (the characters on top)
  var PAINT = {
    ivory:     [251, 246, 236],
    vermilion: [213, 88, 58],
    orange:    [227, 152, 96],
    ember:     [214, 122, 70],
    charcoal:  [68, 66, 66],
    peach:     [246, 222, 196]
  };
  var INK = {
    line:      '#6b645c',
    ivory:     '#8b8378',
    vermilion: '#a8341f',
    orange:    '#a9602c',
    ember:     '#96481f',
    charcoal:  '#262524'
  };
  var VEIL = [238, 244, 240];          // the colour the pond washes out to
  var NIGHT = [8, 8, 8];               // and for the photo booth, whose page is black

  var W = 0, H = 0, DPR = 1;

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
  var SPANX = 1024, SPANY = 1024, known = new Float32Array(SPANX * SPANY);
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

  /* ─── the water ────────────────────────────────────────────────── */

  // A pale blue-green wash, laid in broad sideways strokes. Where the
  // brush carried less pigment the paper shows through; where a wetter drop
  // landed it pushed the pigment outward into a bloom; and faint tide lines
  // mark where the wash settled as the paper dried.
  function paintWater() {
    var s = 2.5;
    var w = Math.ceil(W / s), h = Math.ceil(H / s);
    var off = doc.createElement('canvas');
    off.width = w; off.height = h;
    var octx = off.getContext('2d');
    var img = octx.createImageData(w, h), d = img.data;
    var k = 1 / Math.max(w, h);
    var r = rng(11), blooms = [], i, x, y;
    for (i = 0; i < 5; i++) {
      blooms.push({ x: r() * w * k, y: r() * h * k, r: 0.06 + r() * 0.12 });
    }

    var PAPER = [233, 240, 231], WASH = [207, 228, 222], DEEP = [174, 208, 207], GREEN = [200, 226, 208];

    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var u = x * k, v = y * k;
        var wx = fbm(u * 1.5 + 3.1, v * 2.4 + 7.7), wy = fbm(u * 1.5 + 11.3, v * 2.4 + 1.9);
        var n1 = fbm(u * 1.15 + wx * 0.9, v * 2.5 + wy * 0.9);            // the strokes
        var n2 = fbm(u * 3.4 + wy * 1.3 + 20, v * 5 + wx * 1.3 + 20);     // pigment within them
        var n3 = fbm(u * 11 + 40, v * 11 + 40);                           // and a fine mottle

        // how much pigment the paper took here, 0..1
        var load = clamp(smooth(0.3, 0.7, n1) * 0.74 + (n2 - 0.5) * 0.5 + (n3 - 0.5) * 0.2 + 0.13, 0, 1);

        // tide lines
        var e = Math.exp(-sq((n1 - 0.52) / 0.018)) * 0.16 + Math.exp(-sq((n2 - 0.58) / 0.012)) * 0.08;

        // blooms: pigment pushed from the middle to a soft, ragged rim
        for (i = 0; i < blooms.length; i++) {
          var b = blooms[i];
          var dd = Math.sqrt(sq(u - b.x) + sq((v - b.y) * 1.25)) / b.r + (n2 - 0.5) * 0.9 + (n3 - 0.5) * 0.3;
          if (dd < 1.25) {
            load -= (1 - smooth(0.5, 1, dd)) * 0.2;
            e += Math.exp(-sq((dd - 1) / 0.05)) * 0.24;
          }
        }
        load = clamp(load, 0, 1);

        var A = load < 0.5 ? PAPER : WASH, B = load < 0.5 ? WASH : DEEP;
        var t = load < 0.5 ? load * 2 : load * 2 - 1;
        var g = smooth(0.42, 0.7, fbm(u * 2.2 + 60, v * 2.2 + 60)) * 0.45;
        var cr = A[0] + (B[0] - A[0]) * t, cg = A[1] + (B[1] - A[1]) * t, cb = A[2] + (B[2] - A[2]) * t;
        cr += (GREEN[0] - cr) * g; cg += (GREEN[1] - cg) * g; cb += (GREEN[2] - cb) * g;

        var p = (y * w + x) * 4;
        d[p]     = cr - e * 13;
        d[p + 1] = cg - e * 9;
        d[p + 2] = cb - e * 9;
        d[p + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    wash = off;
    dress();
  }

  // The picture under the water: the wash at full size, with the name
  // written into it in the middle of the pond. It lies under the surface, so
  // the waves bend it and the koi swim over it.
  var wash = null;
  var NAME = (function () {
    var h = doc.querySelector('.intro h1');
    return h ? h.textContent.replace(/\s+/g, ' ').trim().toLowerCase() : '';
  })();
  var sign = null;                                    // where the name lies on the page

  function dress() {
    if (!wash) return;
    var cw = water.offsetWidth || W * 1.06, ch = water.offsetHeight || H * 1.06;   // the canvas is a little larger than the page
    var px = Math.min(DPR, 1.5) * Ease.water;        // smaller where the computer is slow: see js/ease.js
    var pic = doc.createElement('canvas');
    pic.width = Math.round(cw * px); pic.height = Math.round(ch * px);
    var g = pic.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(wash, 0, 0, pic.width, pic.height);
    if (NAME) writeName(g, cw, ch, px);

    if (surface === undefined) surface = makeSurface();
    if (surface) { surface.load(pic, cw, ch, px); return; }

    // no WebGL: the picture on its own, still
    water.width = pic.width; water.height = pic.height;
    water.getContext('2d').drawImage(pic, 0, 0);
  }

  // The name, in the same pigment as the deep water: once soft and wide,
  // where the ink bled into the wet paper, and once more sharply over it,
  // each letter taking a little more or less ink than the last.
  function writeName(g, cw, ch, px) {
    var size = clamp(W * 0.026, 20, 38), n = NAME.length, i, x;
    var font = '400 ' + size + 'px ' + FONT;
    g.font = font;
    var adv = g.measureText('m').width, pitch = adv + size * 0.62;
    var wide = pitch * (n - 1) + adv;
    sign = { left: W / 2 - wide / 2, right: W / 2 + wide / 2, top: H / 2 - size * 0.6, bottom: H / 2 + size * 0.6 };

    function letters(c, k, soft) {
      c.font = font;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (i = 0; i < n; i++) {
        x = (cw / 2 - wide / 2 + adv / 2 + pitch * i) * k;
        c.globalAlpha = soft ? 0.6 : 0.4 + 0.22 * hash(i * 3.7, 9.1);
        c.fillText(NAME.charAt(i), x, ch / 2 * k);
      }
    }

    // the bleed: drawn small and scaled back up, which blurs it
    var small = doc.createElement('canvas'), q = 0.14;
    small.width = Math.ceil(cw * q); small.height = Math.ceil(ch * q);
    var sg = small.getContext('2d');
    sg.fillStyle = 'rgb(72, 118, 124)';
    sg.scale(q, q);
    letters(sg, 1, true);
    g.globalAlpha = 0.5;
    g.drawImage(small, 0, 0, small.width, small.height, 0, 0, small.width / q * px, small.height / q * px);

    g.save();
    g.scale(px, px);
    g.fillStyle = 'rgb(58, 100, 110)';
    letters(g, 1, false);
    g.restore();
    g.globalAlpha = 1;
  }

  // The surface. The wash above is the pond; this is the water lying over
  // it. A slow swell (`height`) bends the wash underneath a few pixels and
  // catches a little light on the slopes that face the sun, and the small
  // waves on top throw a shifting net of sunlight across the pond (`web`),
  // brighter where the water is ruffled and fainter where it lies glassy.
  // Whatever disturbs the pond - the cursor dragged through it, a click, a
  // koi's tail - makes real waves (`WAVES`, below), and their slopes
  // (`slope`) bend the wash and the net of light in the same way.
  var SURFACE = [
    'precision highp float;',
    'uniform sampler2D wash;',
    'uniform vec3 res;',                              // css width, css height, device px per css px
    'uniform float t;',
    'uniform sampler2D slope;',                       // how the waves tilt the water at each point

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
    // a slow swell: two trains of waves, each long across the breeze
    'float height(vec2 p, vec2 w) {',
    '  vec2 a = vec2(dot(p, vec2(0.34, 0.94)), dot(p, vec2(0.94, -0.34))) + w;',
    '  vec2 b = vec2(dot(p, vec2(-0.5, 0.87)), dot(p, vec2(0.87, 0.5))) + w * 0.6;',
    '  return noise(vec2(a.x / 120.0 - t * 0.09, a.y / 230.0 + t * 0.02))',
    '       + 0.45 * noise(vec2(b.x / 52.0 - t * 0.15, b.y / 104.0 - t * 0.03) + 31.7);',
    '}',
    // the net of light that small waves throw across shallow water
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
    '  vec2 w = 46.0 * vec2(noise(p / 430.0 + vec2(0.0, t * 0.03)), noise(p / 430.0 + vec2(5.2, -t * 0.025)));',
    '  float h = height(p, w);',
    '  vec2 g = vec2(height(p + vec2(2.0, 0.0), w), height(p + vec2(0.0, 2.0), w));',
    '  g = (g - h) * 25.0;',                                            // the slope, about -1..1

    '  vec2 r = (texture2D(slope, p / res.xy).rg - 128.0 / 255.0) * 9.0;',

    '  vec3 col = texture2D(wash, (p + g * 6.0 + r * 8.0) / res.xy).rgb;',   // the wash, seen through moving water
    '  col += dot(g, vec2(0.7, -0.7)) * 0.014 + dot(r, vec2(0.7, -0.7)) * 0.06;',   // slopes that face the sun are lighter

    // some of the pond is ruffled and some lies glassy
    '  float ruffle = 0.3 + 0.7 * smoothstep(-0.25, 0.3, noise(p / 380.0 + vec2(t * 0.02, 3.7)));',
    '  float net = (web((p + w * 1.4 + r * 12.0) * vec2(0.019, 0.025), t * 0.22 + 23.0) - 0.2) * ruffle * 0.11;',
    '  col += net * (net > 0.0 ? vec3(1.0, 0.98, 0.9) : vec3(1.3, 0.9, 0.85));',   // lit strands, deeper water between
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  // The waves themselves: the height of the water on a coarse grid, moved
  // on a step at a time by the wave equation (each point is pulled toward the
  // level of its four neighbours, overshoots, and so passes the disturbance
  // along). They are damped hard, so what the cursor draws stays a wake
  // beside its path instead of spreading into rings across the pond. A texture can only hold bytes, so a height is kept as two of
  // them: this step's in red and green, the last step's in blue and alpha.
  var PACKING = [
    'precision highp float;',
    'uniform sampler2D state;',
    'uniform vec2 cell;',                             // one grid square, in texture units
    'float level(vec2 b) { return (b.x + b.y / 255.0) * 2.0 - 1.0; }',
    'vec2 bytes(float h) { h = clamp(h * 0.5 + 0.5, 0.0, 1.0) * 255.0; return vec2(floor(h) / 255.0, fract(h)); }',
    'float at(vec2 uv) { return level(texture2D(state, uv).rg); }'
  ].join('\n');

  var WAVES = PACKING + '\n' + [
    'uniform vec2 size;',                             // the water, in css px
    'uniform vec4 drag;',                             // the cursor's path since the last step: from xy to zw
    'uniform float push;',                            // how hard it pressed
    'uniform vec4 drops[10];',                        // other disturbances: x, y, radius, strength
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy * cell;',
    '  vec4 s = texture2D(state, uv);',
    '  float now = level(s.rg), was = level(s.ba);',
    '  float round = at(uv + vec2(cell.x, 0.0)) + at(uv - vec2(cell.x, 0.0)) + at(uv + vec2(0.0, cell.y)) + at(uv - vec2(0.0, cell.y));',
    '  float next = (round * 0.5 - was) * 0.982;',    // on, and dying away within a hand's width of where it began
    '  vec2 p = uv * size;',
    '  vec2 ab = drag.zw - drag.xy, ap = p - drag.xy;',
    '  float d = length(ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0));',
    '  next -= push * exp(-d * d / 14.0);',           // the cursor cuts a thin line
    '  for (int n = 0; n < 10; n++) {',
    '    vec4 o = drops[n];',
    '    if (o.w == 0.0) continue;',
    '    vec2 q = p - o.xy;',
    '    next -= o.w * exp(-dot(q, q) / (o.z * o.z));',
    '  }',
    '  gl_FragColor = vec4(bytes(next), s.rg);',
    '}'
  ].join('\n');

  // and their slopes, which is what the surface is drawn from
  var SLOPES = PACKING + '\n' + [
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy * cell;',
    // (measured over a couple of squares, so a wake bends things smoothly rather than in specks)
    '  vec2 c = cell * 2.0;',
    '  vec2 g = vec2(at(uv + vec2(c.x, 0.0)) - at(uv - vec2(c.x, 0.0)), at(uv + vec2(0.0, c.y)) - at(uv - vec2(0.0, c.y)));',
    '  gl_FragColor = vec4(clamp(g * 3.0, -1.0, 0.99) * 0.5 + 128.0 / 255.0, 0.0, 1.0);',
    '}'
  ].join('\n');

  var surface;                                        // undefined until tried; null if it cannot be had

  function makeSurface() {
    var gl = null, prog, sim, slopes, tex, U = {}, S = {}, G = {}, ok = false, s = {};
    var field = [], cur = 0, tilt = null, gw = 0, gh = 0;    // the wave grid: two turns of it, and its slopes
    try {
      gl = water.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    } catch (err) { gl = null; }
    if (!gl) return null;
    Ease.soft(gl);

    function shader(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    }
    function program(src, names, into) {
      var vs = shader(gl.VERTEX_SHADER, 'attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }');
      var fs = shader(gl.FRAGMENT_SHADER, src), pr;
      if (!vs || !fs) return null;
      pr = gl.createProgram();
      gl.attachShader(pr, vs); gl.attachShader(pr, fs);
      gl.bindAttribLocation(pr, 0, 'at');
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
      names.forEach(function (n) { into[n] = gl.getUniformLocation(pr, n); });
      return pr;
    }
    function texture(filter) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    function target(filter) {                         // a texture that can be drawn into
      var o = { tex: texture(filter), fbo: gl.createFramebuffer() };
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0);
      return o;
    }
    function build() {
      var fine = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!fine || !fine.precision) return false;
      prog = program(SURFACE, ['wash', 'slope', 'res', 't'], U);
      sim = program(WAVES, ['state', 'cell', 'size', 'drag', 'push', 'drops'], S);
      slopes = program(SLOPES, ['state', 'cell'], G);
      if (!prog || !sim || !slopes) return false;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle over the page
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.BLEND);
      tex = texture(gl.LINEAR);
      field = [target(gl.NEAREST), target(gl.NEAREST)];
      tilt = target(gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(prog); gl.uniform1i(U.wash, 0); gl.uniform1i(U.slope, 2);
      gl.useProgram(sim); gl.uniform1i(S.state, 1);
      gl.useProgram(slopes); gl.uniform1i(G.state, 1);
      gw = gh = 0;
      return true;
    }

    ok = build();
    if (!ok) {
      // this canvas now belongs to WebGL; swap in a fresh one for the still wash
      var plain = water.cloneNode(false);
      water.parentNode.replaceChild(plain, water);
      water = plain;
      return null;
    }

    // the water moves by itself now, so the canvas stays put and a point on
    // the page is always the same point on the water
    doc.documentElement.classList.add('pond-live');

    // (a computer short of memory may take the water away for a while: the page's own pale colour shows until it is back)
    water.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ok = false; water.style.visibility = 'hidden'; });
    water.addEventListener('webglcontextrestored', function () { ok = build(); if (ok) { water.style.visibility = ''; dress(); } });

    // a new picture, or a new size
    s.load = function (pic, cw, ch, px) {
      if (!ok) return;
      var w = Math.max(8, Math.round(cw / 3)), h = Math.max(8, Math.round(ch / 3)), flat, i;
      water.width = pic.width; water.height = pic.height;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
      gl.useProgram(prog);
      gl.uniform3f(U.res, cw, water.height / px, px);
      s.cw = cw; s.ch = water.height / px;
      s.ox = (cw - W) / 2; s.oy = (ch - H) / 2;      // from page to canvas

      if (w !== gw || h !== gh) {                     // a grid square is 3 css px; start it level
        gw = w; gh = h;
        flat = new Uint8Array(w * h * 4);
        for (i = 0; i < flat.length; i += 2) { flat[i] = 127; flat[i + 1] = 128; }
        field.concat([tilt]).forEach(function (o) {
          gl.bindTexture(gl.TEXTURE_2D, o.tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, flat);
        });
        gl.bindFramebuffer(gl.FRAMEBUFFER, field[0].fbo);
        s.waves = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    };

    // one step of the waves: `drag` is the cursor's path and `push` its
    // weight, `drops` whatever else touched the water
    s.step = function (drag, push, drops) {
      if (!ok || !s.waves) return;
      gl.viewport(0, 0, gw, gh);
      gl.useProgram(sim);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, field[cur].tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, field[1 - cur].fbo);
      gl.uniform2f(S.cell, 1 / gw, 1 / gh);
      gl.uniform2f(S.size, s.cw, s.ch);
      gl.uniform4fv(S.drag, drag);
      gl.uniform1f(S.push, push);
      gl.uniform4fv(S.drops, drops);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      cur = 1 - cur;
    };

    s.draw = function (t) {
      if (!ok) return;
      if (s.waves) {
        gl.viewport(0, 0, gw, gh);
        gl.useProgram(slopes);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, field[cur].tex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, tilt.fbo);
        gl.uniform2f(G.cell, 1 / gw, 1 / gh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, water.width, water.height);
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, tilt.tex);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1f(U.t, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return s;
  }

  // Paper tooth: a small tile of light and dark specks laid over everything,
  // fish included, so they sit in the same sheet as the water.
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

  /* ─── sprites ──────────────────────────────────────────────────── */

  // (side by side on one sheet, which is quicker than going from picture to picture)
  var glyphs = {}, sheet = null, SHEET = 256;

  // one character, pre-rendered, so a frame is all drawImage calls
  function glyph(ch, color, fs) {
    var key = ch + color + fs, g = glyphs[key];
    if (g) return g;
    var size = Math.ceil(fs * 1.8), n = Math.ceil(size * DPR), x;
    if (!sheet || sheet.of !== glyphs || sheet.y + n > SHEET) {
      sheet = { of: glyphs, c: doc.createElement('canvas'), x: 0, y: 0, high: 0 };
      sheet.c.width = sheet.c.height = SHEET;
    }
    if (sheet.x + n > SHEET) { sheet.x = 0; sheet.y += sheet.high + 1; sheet.high = 0; }
    x = sheet.c.getContext('2d');
    x.setTransform(DPR, 0, 0, DPR, sheet.x, sheet.y);
    x.font = '400 ' + fs + 'px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = color;
    x.fillText(ch, size / 2, size / 2);
    g = glyphs[key] = { c: sheet.c, x: sheet.x, y: sheet.y, n: n, size: n / DPR, half: size / 2 };
    sheet.x += n + 1; sheet.high = Math.max(sheet.high, n);
    return g;
  }

  // a soft disc of light, for the slow shimmer on the water
  var glow = null;
  function light() {
    if (glow) return glow;
    var n = 96, c = doc.createElement('canvas');
    c.width = c.height = n;
    var x = c.getContext('2d'), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, n, n);
    return (glow = c);
  }
  function rgba(name, a) { var c = PAINT[name]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* ─── the shape of a koi ───────────────────────────────────────── */

  // Seen from above. All measures are fractions of the fish's length:
  // x runs from the nose (0) to the tip of the tail (1), y is sideways.
  var XT = 0.72;                                   // where the tail fin begins
  var BW = 0.086;                                  // half-width at the shoulders
  var BODY = [[0, 0], [0.012, 0.3], [0.04, 0.56], [0.09, 0.8], [0.15, 0.94], [0.23, 1],
              [0.34, 0.94], [0.46, 0.78], [0.58, 0.55], [0.67, 0.37], [XT, 0.29]];
  var FINS = [
    { x: 0.2, a: 0.74, len: 0.18, wid: 0.052, swing: 0.2, rays: 7 },    // pectoral
    { x: 0.52, a: 0.5, len: 0.085, wid: 0.03, swing: 0.1, rays: 4 }     // pelvic
  ];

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
    if (t > 0.8) o *= 1 - 0.6 * sq((t - 0.8) / 0.2);
    return o;
  }
  function tailInner(x) {                           // the notch of the fork
    var t = (x - XT) / (1 - XT);
    return t > 0.45 ? 0.1 * Math.pow((t - 0.45) / 0.55, 1.2) : 0;
  }
  function finW(f, s) {                             // half-width of a fin, root (0) to tip (1)
    return f.wid * (0.1 + 0.9 * Math.pow(s, 0.7)) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 3.2)));
  }

  // one side of a symmetric outline, mirrored into a closed loop of points
  function mirror(half, L) {
    var pts = [], i;
    for (i = 0; i < half.length; i++) pts.push(half[i][0] * L, half[i][1] * L);
    for (i = half.length - 1; i >= 0; i--) if (half[i][1] > 0) pts.push(half[i][0] * L, -half[i][1] * L);
    return new Float32Array(pts);
  }
  function bodyLoop(L) {
    var half = [[0, 0]], x;
    [0.006, 0.012, 0.025, 0.04, 0.065, 0.09, 0.125, 0.16, 0.205, 0.25].forEach(function (x) { half.push([x, bodyW(x)]); });
    for (x = 0.3; x < XT; x += 0.04) half.push([x, bodyW(x)]);
    half.push([XT + 0.015, bodyW(XT)]);
    return mirror(half, L);
  }
  function tailLoop(L) {
    var half = [[XT - 0.04, bodyW(XT - 0.04) * 0.9]], n = 12, i, t, x, te = 1;
    for (t = 0.5; t <= 1; t += 0.005) {
      x = XT + t * (1 - XT);
      if (tailInner(x) >= tailOuter(x)) { te = t; break; }
    }
    for (i = 0; i <= n; i++) { x = XT + te * i / n * (1 - XT); half.push([x, tailOuter(x)]); }
    for (i = n - 1; i >= 0; i--) { x = XT + (0.45 + (te - 0.45) * i / n) * (1 - XT); half.push([x, tailInner(x)]); }
    return mirror(half, L);
  }
  function finLoop(f, L) {                          // in the fin's own frame: along it, across it
    var pts = [], S = [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.97, 1], i;
    for (i = 0; i < S.length; i++) pts.push(S[i] * f.len * L, finW(f, S[i]) * L);
    for (i = S.length - 2; i >= 0; i--) pts.push(S[i] * f.len * L, -finW(f, S[i]) * L);
    return new Float32Array(pts);
  }

  // Three varieties, one per page. Patches are loose ellipses in the same
  // units; whatever spills past the body is trimmed by its outline.
  var KOI = {
    kohaku: {                                       // ivory, vermilion saddles
      base: 'ivory', scale: INK.ivory, fin: INK.line, size: 0.94,
      patches: [
        { x: 0.082, y: 0.004, rx: 0.046, ry: 0.044, c: 'vermilion' },
        { x: 0.27, y: -0.02, rx: 0.08, ry: 0.085, c: 'vermilion' },
        { x: 0.47, y: 0.06, rx: 0.075, ry: 0.05, c: 'vermilion' },
        { x: 0.645, y: -0.012, rx: 0.044, ry: 0.05, c: 'vermilion' }
      ]
    },
    utsuri: {                                       // ivory and sumi, one warm mark
      base: 'ivory', scale: INK.ivory, fin: INK.line, size: 1,
      patches: [
        { x: 0.2, y: 0.052, rx: 0.052, ry: 0.042, c: 'vermilion' },
        { x: 0.062, y: 0.03, rx: 0.036, ry: 0.03, c: 'charcoal' },
        { x: 0.23, y: -0.066, rx: 0.07, ry: 0.046, c: 'charcoal' },
        { x: 0.41, y: 0.08, rx: 0.08, ry: 0.036, c: 'charcoal' },
        { x: 0.57, y: -0.056, rx: 0.06, ry: 0.03, c: 'charcoal' },
        { x: 0.69, y: 0.006, rx: 0.034, ry: 0.04, c: 'charcoal' }
      ]
    },
    ogon: {                                         // muted orange, nose to tail
      base: 'orange', veil: 'peach', scale: INK.orange, fin: INK.orange, size: 1.06,
      patches: [
        { x: 0.3, y: 0.02, rx: 0.1, ry: 0.05, c: 'ember' },
        { x: 0.56, y: -0.016, rx: 0.08, ry: 0.036, c: 'ember' }
      ]
    },
    tancho: {                                       // all ivory but for one red mark on the head
      base: 'ivory', scale: INK.ivory, fin: INK.line, size: 0.88,
      patches: [
        { x: 0.1, y: 0, rx: 0.05, ry: 0.052, c: 'vermilion' }
      ]
    },
    hi: {                                           // warm red-orange, banded in sumi
      base: 'ember', veil: 'peach', scale: INK.ember, fin: INK.ember, size: 0.97,
      patches: [
        { x: 0.075, y: -0.03, rx: 0.04, ry: 0.03, c: 'charcoal' },
        { x: 0.26, y: 0.05, rx: 0.075, ry: 0.05, c: 'charcoal' },
        { x: 0.44, y: -0.06, rx: 0.07, ry: 0.04, c: 'charcoal' },
        { x: 0.62, y: 0.03, rx: 0.05, ry: 0.04, c: 'charcoal' }
      ]
    }
  };

  function wobble(p, th) {                          // a patch's edge is never a clean ellipse
    return 1 + 0.2 * Math.sin(th * 2 + p.x * 40) + 0.12 * Math.sin(th * 3 + p.y * 90 + 1) +
           0.07 * Math.sin(th * 5 + p.x * 17);
  }
  function patchAt(def, x, y) {
    for (var i = def.patches.length - 1; i >= 0; i--) {
      var p = def.patches[i], u = (x - p.x) / p.rx, v = (y - p.y) / p.ry;
      if (Math.hypot(u, v) < wobble(p, Math.atan2(v, u))) return p.c;
    }
    return null;
  }
  // grow > 1 spreads the loop past the marking, turn skews its wobble, so
  // the same marking can be laid down as several glazes that do not line up
  function patchLoop(p, L, grow, turn) {
    var pts = [], n = 18, i, th, k;
    for (i = 0; i < n; i++) {
      th = i / n * TAU; k = wobble(p, th + turn) * grow;
      pts.push((p.x + Math.cos(th) * p.rx * k) * L, (p.y + Math.sin(th) * p.ry * k) * L);
    }
    return new Float32Array(pts);
  }

  // A koi is painted and then drawn: flat washes of colour for the body,
  // fins and markings (the loops), and over them the characters, which are
  // the pen work. The drawing has its nose at column 0 and rows count across
  // the fish.
  function buildKoi(def, L) {
    var fs = clamp(L / 42, 7.5, 10.5);
    var dx = fs * 0.6, dy = fs * 0.96;
    var cols = Math.ceil(XT * L / dx), R = Math.ceil(BW * L / dy) + 1;
    var cells = [], finCells = [], used = {}, c, r, i, k, x, y, s;

    function put(c, r, ch, color, a) {
      used[c + ',' + r] = 1;
      cells.push({ x: (c + 0.5) * dx, y: r * dy, ch: ch, color: color, a: a, rc: 1, rs: 0 });
    }

    var eyeC = Math.round(0.082 * L / dx - 0.5);
    var eyeR = Math.max(1, Math.floor(bodyW((eyeC + 0.5) * dx / L) * L / dy - 0.62));
    var gillC = Math.round(0.162 * L / dx - 0.5);

    put(-1, 0, ')', INK.line, 0.85);                // the nose
    put(-2, -1, '~', INK.line, 0.45);               // barbels
    put(-2, 1, '~', INK.line, 0.45);

    for (c = 0; c < cols; c++) {
      var xm = (c + 0.5) * dx / L;
      if (xm >= XT) break;
      var wa = bodyW(c * dx / L) * L, wb = bodyW((c + 1) * dx / L) * L, wm = bodyW(xm) * L;

      // the edge: pick the stroke that sits where the outline crosses the cell
      // (gentle slopes step between _ - and ¯; slashes only where it is steep)
      var ra = Math.round(wa / dy), rb = Math.round(wb / dy), rm = Math.round(wm / dy);
      if (Math.abs(wb - wa) < dy * 0.75) {
        if (rm > 0) {
          var f = wm / dy - rm;
          put(c, rm, f < -0.17 ? '¯' : f > 0.17 ? '_' : '-', INK.line, 0.62);
          put(c, -rm, f > 0.17 ? '¯' : f < -0.17 ? '_' : '-', INK.line, 0.62);
        }
      } else {
        var wide = wb > wa;
        for (r = Math.min(ra, rb) + 1; r <= Math.max(ra, rb); r++) {
          put(c, r, wide ? '/' : '\\', INK.line, 0.62);
          put(c, -r, wide ? '\\' : '/', INK.line, 0.62);
        }
      }

      for (r = -R; r <= R; r++) {
        if (used[c + ',' + r]) continue;
        var ay = Math.abs(r) * dy, odd = (c + Math.abs(r)) % 2;
        if (ay >= wm - 0.55 * dy) continue;
        var patch = patchAt(def, xm, r * dy / L);
        var ink = patch ? INK[patch] : def.scale;
        if (c === gillC && r !== 0) {               // gill covers
          put(c, r, '(', patch ? ink : INK.line, 0.62);
        } else if (xm < 0.15) {                     // the head is smooth
          if (c === eyeC && Math.abs(r) === eyeR) put(c, r, 'o', INK.charcoal, 0.95);
          else if (patch && !odd) put(c, r, ':', ink, 0.6);
        } else if (r === 0) {                       // dorsal ridge
          if (c % 2 === 0) put(c, 0, '-', patch ? ink : INK.line, 0.5);
        } else if (!odd) {                          // scales
          put(c, r, '(', ink, patch ? 0.8 : 0.58);
        }
      }
    }

    // tail rays: dashes fanning out from the root of the tail
    var step = 0.68 * fs / L, ox = XT - 0.07, dth = 0.05, th, rr;
    function ray(x, y, th, a) {
      cells.push({ x: x * L, y: y * L, ch: '-', color: def.fin, a: a, rc: Math.cos(th), rs: -Math.sin(th) });
    }
    for (k = 0; k < 10; k++) {
      th = 0.035 + k * dth;
      for (i = 0, rr = 0.075 + (k % 2) * step * 0.5; rr < 0.42; rr += step, i++) {
        x = ox + rr * Math.cos(th); y = rr * Math.sin(th);
        if (x < XT - 0.005 || x >= 1) continue;
        if (y > tailOuter(x) - 0.007 || y < tailInner(x) + 0.005) continue;
        if (k % 2 && rr * dth * L < 3.4) continue;          // rays merge near the root
        s = (x - XT) / (1 - XT);
        ray(x, y, th, (0.74 - 0.46 * s) * (i % 4 === 3 ? 0.45 : 1));
        ray(x, -y, -th, (0.74 - 0.46 * s) * (i % 4 === 1 ? 0.45 : 1));
      }
    }

    // fin rays, kept in each fin's own frame so the fins can scull
    var fins = FINS.map(function (f, n) {
      var e, pe, slope, gap;
      for (k = 0; k < f.rays; k++) {
        e = -0.78 + 1.56 * k / (f.rays - 1);
        for (i = 0, s = 0.2 + (k % 2) * 0.03; s < 0.95; s += step / f.len, i++) {
          gap = finW(f, s) * 1.56 / (f.rays - 1) * L;
          if (k % 2 && gap < 3.2) continue;
          pe = e * finW(f, s);
          slope = Math.atan2(e * (finW(f, s + 0.02) - finW(f, s - 0.02)), 0.04 * f.len);
          finCells.push({ k: n, al: s * f.len * L, pe: pe * L, turn: slope, a: (0.7 - 0.42 * s) * (i % 4 === 2 ? 0.5 : 1) });
        }
      }
      return { x: f.x * L, y: bodyW(f.x) * 0.72 * L, a: f.a, swing: f.swing, len: f.len * L, loop: finLoop(f, L), now: [f.a, f.a] };
    });

    return {
      L: L, fs: fs, cells: cells, finCells: finCells, fins: fins, fin: def.fin,
      body: bodyLoop(L), tail: tailLoop(L), base: def.base, veil: def.veil || def.base,
      patches: def.patches.map(function (p) {
        return { c: p.c, loop: patchLoop(p, L, 1, 0), bleed: patchLoop(p, L, 1.1, 0.5), pool: patchLoop(p, L, 0.62, 1.4) };
      })
    };
  }

  // The little ones: a row of characters, nothing more.
  function buildMinnow(text, color, fs) {
    var cells = [], dx = fs * 0.6, i;
    for (i = 0; i < text.length; i++) {
      cells.push({ x: (i + 0.5) * dx, y: 0, ch: text.charAt(text.length - 1 - i), color: color, a: 0.72, rc: 1, rs: 0 });
    }
    return { L: text.length * dx, fs: fs, cells: cells };
  }

  /* ─── a fish ───────────────────────────────────────────────────── */

  function Fish(o) {
    this.koi = !!o.koi;
    this.x = o.x; this.y = o.y; this.a = o.a;
    this.cruise = this.v = o.speed;
    this.amp = o.amp;
    this.seed = o.seed;
    this.phase = o.seed * 10;
    this.N = o.koi ? 22 : 5;
    this.j = new Float32Array((this.N + 1) * 2);    // the chain the body hangs on
    this.P = new Float32Array((this.N + 1) * 2);    // the same, with the swim wave
    this.T = new Float32Array((this.N + 1) * 2);    // heading at each joint
    this.dart = 0;
    this.way = 1;                                   // how clear the water ahead is, 0..1
    this.gait = 0.5;                                // how hard it is swimming: a glide (0) to a push (1)
    this.sip = 5 + o.seed * 14;                     // seconds until it next touches the surface
    this.th = 0;                                    // where it is on its lap of the pond
    this.pace = 1;                                  // hurrying or idling, to keep its distance
    this.lure = 0;                                  // how much the cursor has its attention, 0..1
    this.zeal = 1;                                  // and what that does to its speed
    this.shy = 0;                                   // seconds it stays wary after a fright
    this.fx = this.fy = 0;                          // where the fright came from
    this.rush = 0;                                  // racing for food: 1
    this.pet = 0;                                   // just stroked: 1, fading
    this.pets = 0; this.petAt = -99;                // how many times lately, and when last
    this.wear(o.shape);
    this.straighten();
  }

  Fish.prototype.wear = function (shape) {
    var seg = shape.L / this.N, N = this.N;
    this.shape = shape; this.L = shape.L; this.seg = seg;
    function index(g) {
      var i = clamp(Math.floor(g.x / seg), 0, N - 1);
      g.i = i; g.f = g.x / seg - i;
    }
    shape.cells.forEach(index);
    shape.cells.forEach(function (g) { g.sprite = null; });
  };

  Fish.prototype.straighten = function () {
    for (var i = 0; i <= this.N; i++) {
      this.j[i * 2] = this.x - Math.cos(this.a) * this.seg * i;
      this.j[i * 2 + 1] = this.y - Math.sin(this.a) * this.seg * i;
    }
    this.pose();
  };

  // lay a koi along its lap of the pond, already curved to it
  Fish.prototype.coil = function (th, lap) {
    for (var i = 0; i <= this.N; i++) {
      this.j[i * 2] = ring.cx + lap * ring.A * Math.cos(th);
      this.j[i * 2 + 1] = ring.cy + lap * ring.B * Math.sin(th);
      th -= this.seg / (lap * Math.hypot(ring.A * Math.sin(th), ring.B * Math.cos(th)));
    }
    this.x = this.j[0]; this.y = this.j[1];
    this.a = Math.atan2(this.j[1] - this.j[3], this.j[0] - this.j[2]);
    this.pose();
  };

  Fish.prototype.steer = function (t, dt) {
    var a = this.a, L = this.L, steer, i, o, dx, dy, d, k;
    // (a fish that has slowed to let another pass can still turn)
    var turnMax = Math.max(this.v, this.cruise * 0.45) / (this.koi ? L * 0.42 : 22);

    if (this.koi) {
      // Koi circle their pond. Each follows the lap (see `ring`) at its own
      // distance from the middle, weaving a little, and the few things it
      // minds - the other koi and the cursor - bend that course.
      var ex = (this.x - ring.cx) / ring.A, ey = (this.y - ring.cy) / ring.B, r = Math.hypot(ex, ey) || 0.001;
      var lap = 0.68 + 0.27 * fbm(t * 0.025 + this.seed * 31, this.seed * 7);
      this.th = Math.atan2(ey, ex);

      // along the lap, and back toward it when it has strayed
      var vx = -ey * ring.A, vy = ex * ring.B, ox = ex / ring.A, oy = ey / ring.B;
      d = Math.hypot(vx, vy) || 1; vx /= d; vy /= d;
      d = Math.hypot(ox, oy) || 1; k = clamp((lap - r) * 5, -1.2, 1.2);
      vx += ox / d * k; vy += oy / d * k;

      // veering to one side or the other as the mood takes it
      var veer = (fbm(t * 0.09 + this.seed * 13, 2.2) - 0.5) * 1.3;
      d = vx;
      vx = vx * Math.cos(veer) - vy * Math.sin(veer);
      vy = d * Math.sin(veer) + vy * Math.cos(veer);

      // Koi are curious. A cursor that comes near and moves gently, or
      // rests, draws them off their lap: they swim over and circle it, the
      // nearest one closest in. Two at most; the third keeps to its lap. Left
      // still for long enough they lose interest and move on.
      var cx = this.x - ptr.x, cy = this.y - ptr.y, cd = Math.hypot(cx, cy) || 1, want = 0, rank = 0;
      for (i = 0; i < koi.length; i++) {
        o = koi[i];
        if (o !== this && o.lure > 0.3 && Math.hypot(o.x - ptr.x, o.y - ptr.y) < cd) rank++;
      }
      // (food comes first: a koi that can see a pellet has no time for the cursor)
      var bite = null, bd = L * 1.7;
      if (this.shy <= 0) {
        for (i = 0; i < food.length; i++) {
          d = Math.hypot(food[i].x - this.x, food[i].y - this.y);
          if (d < bd) { bd = d; bite = food[i]; }
        }
      }
      if (ptr.on && this.shy <= 0 && rank < 2 && !bite) {
        want = clamp(1 - (t - ptr.t - 12) / 6, 0, 1) * smooth(L * 1.25, L * 0.85, cd);
      }
      this.lure += (want - this.lure) * Math.min(1, dt * 1.5);
      this.zeal = 1;
      if (this.lure > 0.01) {
        // round the cursor the same way as round the pond, in toward its
        // circle from outside and out to it from inside
        var orbit = L * (0.4 + 0.25 * rank);
        k = clamp((orbit - cd) / (L * 0.25), -1.6, 1.2);
        d = this.lure;
        vx = vx * (1 - 0.85 * d) + (-cy + cx * k) / cd * 1.8 * d;
        vy = vy * (1 - 0.85 * d) + (cx + cy * k) / cd * 1.8 * d;
        // quicker on the way over, unhurried once it is there
        this.zeal = 1 + d * (0.3 * smooth(orbit + L * 0.15, orbit + L * 0.5, cd) - 0.2 * smooth(orbit + L * 0.3, orbit, cd));
        turnMax *= 1 + 0.25 * d;
      }

      // A pellet on the water: straight for it and fast, the way koi rush to
      // be fed, easing off as it arrives and slowing to turn if it has
      // overshot; once it is close enough the koi sucks it in.
      this.rush = 0;
      if (bite) {
        k = Math.abs(angDiff(Math.atan2(bite.y - this.y, bite.x - this.x), a));
        vx = vx * 0.1 + (bite.x - this.x) / bd * 2.2;
        vy = vy * 0.1 + (bite.y - this.y) / bd * 2.2;
        this.zeal = bd > L * 0.5 ? 2.7 : k > 0.7 ? 0.55 : bd > L * 0.2 ? 1.7 : 1.1;
        this.rush = bd > L * 0.2 ? 1 : 0;
        turnMax *= 2.2;
        if (bd < L * 0.2) {
          bite.x += (this.x - bite.x) / bd * 120 * dt;
          bite.y += (this.y - bite.y) / bd * 120 * dt;
        }
        if (bd < Math.max(11, L * 0.035)) this.eat(bite);
      }

      // never out of the pond: judged from a point a little ahead of its nose
      var ax = this.x + Math.cos(a) * L * 0.35, ay = this.y + Math.sin(a) * L * 0.35, m = L * 0.2;
      vx += 3 * (sq(clamp(1 - ax / m, 0, 1.4)) - sq(clamp(1 - (W - ax) / m, 0, 1.4)));
      vy += 3 * (sq(clamp(1 - ay / m, 0, 1.4)) - sq(clamp(1 - (H - ay) / m, 0, 1.4)));

      var near, px, py, n;

      // room for the other koi, measured to the nearest part of each
      var room = L * 0.5, ahead, gap = TAU;
      this.way = 1;
      for (i = 0; i < koi.length; i++) {
        o = koi[i];
        if (o === this) continue;
        d = (o.th - this.th) % TAU; if (d < 0) d += TAU;
        gap = Math.min(gap, d);
        near = room; ahead = false;
        for (n = 0; n <= o.N; n += 3) {
          dx = ax - o.P[n * 2]; dy = ay - o.P[n * 2 + 1]; d = Math.hypot(dx, dy);
          if (d < near) { near = d; px = dx; py = dy; ahead = true; }
          dx = this.x - o.P[n * 2]; dy = this.y - o.P[n * 2 + 1]; d = Math.hypot(dx, dy);
          if (d < near) { near = d; px = dx; py = dy; ahead = false; }
        }
        if (near < room) {
          k = 2.5 * sq(1 - near / room) / (near || 1);
          vx += px * k; vy += py * k;
          if (ahead) this.way = Math.min(this.way, near / room);     // and it waits for the one in front
        }
      }
      // it hurries a little when the koi ahead is far off and idles when it
      // is close, which keeps them spread around the pond
      if (koi.length > 1) {
        this.pace += (clamp(0.55 + 0.45 * gap / (TAU / koi.length), 0.75, 1.2) - this.pace) * Math.min(1, dt * 0.5);
      }

      // but a cursor that sweeps past close and fast gives them a fright,
      // and they bolt from it
      if (ptr.on && ptr.v > 800 && t - ptr.t < 0.1 && this.dart < 0.3 && this.span(ptr.x, ptr.y) < L * 0.24) {
        this.startle(ptr.x, ptr.y);
      }
      if (this.dart > 0.1) {
        dx = this.x - this.fx; dy = this.y - this.fy; d = Math.hypot(dx, dy) || 1;
        vx += dx / d * 5 * this.dart; vy += dy / d * 5 * this.dart;
        turnMax *= 1 + 1.6 * this.dart;
      }

      steer = angDiff(Math.atan2(vy, vx), a) * 1.8;
    } else {
      steer = (fbm(t * 0.06 + this.seed * 31, this.seed * 7) - 0.5) * 2.6 * turnMax;

      // loosely keep company
      var cx = 0, cy = 0, hx = 0, hy = 0, n = 0;
      for (i = 0; i < minnows.length; i++) {
        o = minnows[i];
        if (o === this) continue;
        dx = o.x - this.x; dy = o.y - this.y; d = Math.hypot(dx, dy);
        if (d > 240) continue;
        if (d < 34) steer -= angDiff(Math.atan2(dy, dx), a) * 0.8;
        cx += dx; cy += dy; hx += Math.cos(o.a); hy += Math.sin(o.a); n++;
      }
      if (n) {
        steer += angDiff(Math.atan2(hy, hx), a) * 0.35;
        steer += angDiff(Math.atan2(cy, cx), a) * 0.12;
      }

      // and slip away from a moving cursor, from further off the faster it goes
      if (ptr.on && t - ptr.t < 0.6) {
        var wary = 120 + Math.min(ptr.v, 1500) * 0.07;
        dx = this.x - ptr.x; dy = this.y - ptr.y; d = Math.hypot(dx, dy);
        if (d < wary) {
          steer += angDiff(Math.atan2(dy, dx), a) * (1 - d / wary) * 5;
          this.dart = Math.max(this.dart, 1 - d / wary);
        }
      }
      if (this.shy > 0 && this.dart > 0.1) {
        steer += angDiff(Math.atan2(this.y - this.fy, this.x - this.fx), a) * 5 * this.dart;
      }
      turnMax *= 1 + this.dart * 3;
    }

    this.a = a + clamp(steer, -turnMax, turnMax) * dt;
  };

  // how near a point is to any part of the fish
  Fish.prototype.span = function (x, y) {
    var best = Infinity, i, d;
    for (i = 0; i <= this.N; i += 2) {
      d = Math.hypot(this.P[i * 2] - x, this.P[i * 2 + 1] - y);
      if (d < best) best = d;
    }
    return best;
  };

  // a fright: it bolts from (x, y), and keeps its distance for a while after
  Fish.prototype.startle = function (x, y) {
    if (calm) return;
    this.fx = x; this.fy = y;
    this.dart = 1;
    this.v = Math.max(this.v, this.cruise * 2.6);   // off at once
    this.shy = 3 + Math.random() * 2;
    this.lure = 0;
    // (with the wave field its tail churns the water as it goes, see `stir`;
    // without it, the kick is a drawn ring)
    if (this.koi && !(surface && surface.waves)) {
      var n = this.N - 4;
      ripple(this.P[n * 2], this.P[n * 2 + 1], 30 + Math.random() * 12, 1.6, 0.5);
    }
  };

  // It has reached a pellet.
  Fish.prototype.eat = function (pellet) {
    var i = food.indexOf(pellet);
    if (i >= 0) food.splice(i, 1);
    ripple(this.x, this.y, 16, 1.5, 0.3);
    if (Math.random() < 0.35) say(this, pick(MUNCH, this.said), 1.7);
  };

  // Stroked: it stops being wary, wriggles, and has something to say.
  Fish.prototype.petted = function (x, y) {
    this.pets = clock - this.petAt < 5 ? this.pets + 1 : 1;
    this.petAt = clock;
    this.pet = 1; this.shy = 0; this.dart = 0;
    ripple(x, y, 22, 1.6, 0.26);
    say(this, this.pets >= 4 ? pick(FOND, this.said) : pick(Math.random() < 0.35 ? (OWN[this.def.name] || CHAT) : CHAT, this.said), 2.6);
  };

  Fish.prototype.step = function (t, dt) {
    this.shy -= dt;
    this.pet *= Math.pow(0.3, dt);
    this.steer(t, dt);

    this.dart *= Math.pow(this.koi ? 0.4 : 0.25, dt);
    // a koi swims in pushes and glides: a few strong beats, then it coasts
    if (this.koi) {
      this.gait += (smooth(0.36, 0.64, fbm(t * 0.17 + this.seed * 53, 3.7)) - this.gait) * Math.min(1, dt * 1.4);
    }
    var want = this.cruise * (this.koi ? 0.62 + 0.76 * this.gait : 1 + 0.18 * Math.sin(t * 0.21 + this.seed * 9)) *
               (1 + 1.6 * this.dart) * (0.45 + 0.55 * this.way) * this.pace * this.zeal * (1 - 0.5 * this.pet) * (calm ? 0.55 : 1);
    // (a koi after food beats hard and gets up to speed quickly)
    if (this.rush) this.gait = Math.max(this.gait, 0.9);
    this.v += (want - this.v) * Math.min(1, dt * (this.rush ? 4.5 : 2.2));
    this.x += Math.cos(this.a) * this.v * dt;
    this.y += Math.sin(this.a) * this.v * dt;
    if (this.koi) {                                   // a koi's head never leaves the page
      this.x = clamp(this.x, 14, W - 14);
      this.y = clamp(this.y, 14, H - 14);
    }

    // minnows wander off one side and come back on the other
    if (!this.koi) {
      var pad = this.L + 30, moved = true;
      if (this.x < -pad) this.x = W + pad; else if (this.x > W + pad) this.x = -pad;
      else if (this.y < -pad) this.y = H + pad; else if (this.y > H + pad) this.y = -pad;
      else moved = false;
      if (moved) { this.straighten(); return; }
    }

    // the body follows where the head has been
    var j = this.j, seg = this.seg, i, dx, dy, d;
    j[0] = this.x; j[1] = this.y;
    for (i = 1; i <= this.N; i++) {
      dx = j[i * 2] - j[i * 2 - 2]; dy = j[i * 2 + 1] - j[i * 2 - 1];
      d = Math.sqrt(dx * dx + dy * dy) || 1;
      j[i * 2] = j[i * 2 - 2] + dx / d * seg;
      j[i * 2 + 1] = j[i * 2 - 1] + dy / d * seg;
    }

    this.phase += dt * (this.koi ? 1 + 1.5 * this.gait + this.v * 0.03 + 5 * this.pet : 3 + this.v * 0.12);
    this.pose();

    if (this.koi) {
      // now and then a koi touches the surface and leaves a ring
      this.sip -= dt;
      if (this.sip < 0) {
        this.sip = 9 + Math.random() * 16;
        if (!calm) {
          ripple(this.x + Math.cos(this.a) * 6, this.y + Math.sin(this.a) * 6, 20 + Math.random() * 10, 2.6, 0.34);
        }
      }

    }
  };

  // lay the swim wave over the chain: small at the head, wide at the tail
  Fish.prototype.pose = function () {
    var N = this.N, j = this.j, P = this.P, T = this.T, i, k, dx, dy, d, s, off;
    var reach = this.amp * (this.koi ? 0.5 + 0.9 * this.gait + 0.5 * this.dart + 0.7 * this.pet : 1) * this.L, wave = this.koi ? 5.2 : 4;
    for (i = 0; i <= N; i++) {
      k = i < N ? i : i - 1;
      dx = j[k * 2 + 2] - j[k * 2]; dy = j[k * 2 + 3] - j[k * 2 + 1];
      d = Math.sqrt(dx * dx + dy * dy) || 1;
      s = i / N;
      off = reach * (0.03 + 0.97 * s * s) * Math.sin(this.phase - s * wave);
      P[i * 2] = j[i * 2] + dy / d * off;
      P[i * 2 + 1] = j[i * 2 + 1] - dx / d * off;
    }
    for (i = 0; i <= N; i++) {
      var p = i > 0 ? i - 1 : i, n = i < N ? i + 1 : i;
      dx = P[p * 2] - P[n * 2]; dy = P[p * 2 + 1] - P[n * 2 + 1];
      d = Math.sqrt(dx * dx + dy * dy) || 1;
      T[i * 2] = dx / d; T[i * 2 + 1] = dy / d;
    }
  };

  // where a point of the flat drawing ends up on the bent fish
  var at = { x: 0, y: 0, c: 1, s: 0 };
  Fish.prototype.place = function (i, f, y) {
    var P = this.P, T = this.T, k = i * 2;
    var px = P[k] + (P[k + 2] - P[k]) * f, py = P[k + 1] + (P[k + 3] - P[k + 1]) * f;
    var tx = T[k] + (T[k + 2] - T[k]) * f, ty = T[k + 1] + (T[k + 3] - T[k + 1]) * f;
    var d = Math.sqrt(tx * tx + ty * ty) || 1;
    tx /= d; ty /= d;
    at.x = px - ty * y; at.y = py + tx * y; at.c = tx; at.s = ty;
    return at;
  };
  Fish.prototype.placeX = function (x, y) {
    var i = clamp(Math.floor(x / this.seg), 0, this.N - 1);
    return this.place(i, x / this.seg - i, y);
  };

  // bend a loop of points (drawn on the flat fish) onto the swimming one,
  // and trace it as a closed, rounded curve
  var loopBuf = new Float32Array(160);
  Fish.prototype.trace = function (loop, fin, side, into) {
    var n = loop.length / 2, i, k, p, x, y, x1, y1, co = 1, si = 0;
    if (fin) { co = Math.cos(fin.now[side]); si = Math.sin(fin.now[side]); }
    for (i = 0; i < n; i++) {
      x = loop[i * 2]; y = loop[i * 2 + 1];
      p = fin ? this.placeX(fin.x + x * co - y * si, (side ? 1 : -1) * (fin.y + x * si + y * co))
              : this.placeX(x, y);
      loopBuf[i * 2] = p.x; loopBuf[i * 2 + 1] = p.y;
    }
    var c = into || ctx;                              // onto the canvas, or into a path being gathered
    x = loopBuf[n * 2 - 2]; y = loopBuf[n * 2 - 1];
    if (!into) c.beginPath();
    c.moveTo((x + loopBuf[0]) / 2, (y + loopBuf[1]) / 2);
    for (i = 0; i < n; i++) {
      k = (i + 1) % n;
      x = loopBuf[i * 2]; y = loopBuf[i * 2 + 1]; x1 = loopBuf[k * 2]; y1 = loopBuf[k * 2 + 1];
      c.quadraticCurveTo(x, y, (x + x1) / 2, (y + y1) / 2);
    }
    c.closePath();
  };

  // The shadow a koi throws on the floor of the pond: its whole outline,
  // slid away from the sun and laid down a few times a little apart, which
  // leaves the edge soft.
  var SHADE = [[0, 0], [1, 0], [0.5, 0.87], [-0.5, 0.87], [-1, 0], [-0.5, -0.87], [0.5, -0.87]];
  Fish.prototype.shadow = function () {
    var sh = this.shape, L = sh.L, i, f, side, out;
    if (!window.Path2D) return;
    out = new Path2D();
    this.trace(sh.body, null, 0, out);
    this.trace(sh.tail, null, 0, out);
    for (i = 0; i < sh.fins.length; i++) {
      f = sh.fins[i];
      for (side = 0; side < 2; side++) this.trace(f.loop, f, side, out);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(52, 96, 104, 0.03)';
    for (i = 0; i < SHADE.length; i++) {
      ctx.setTransform(DPR, 0, 0, DPR, (-0.04 * L + SHADE[i][0] * L * 0.014) * DPR, (0.055 * L + SHADE[i][1] * L * 0.014) * DPR);
      ctx.fill(out);
    }
  };

  // the washes: fins and tail thin enough to see the water through, the
  // body opaque, the markings trimmed to it and darker at their edges
  Fish.prototype.paint = function (bare) {
    var sh = this.shape, i, f, side, m;
    for (i = 0; i < sh.fins.length; i++) {            // where each fin is in its stroke
      f = sh.fins[i];
      for (side = 0; side < 2; side++) f.now[side] = f.a + f.swing * Math.sin(this.phase * 0.55 + i * 1.7 + side * 0.9);
    }
    if (!bare) this.shadow();

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    ctx.lineJoin = 'round';

    // a wet edge: the same colour, wider and fainter, under each shape
    ctx.fillStyle = rgba(sh.veil, 0.34);
    ctx.strokeStyle = rgba(sh.veil, 0.12);
    ctx.lineWidth = 4;
    this.trace(sh.tail); ctx.stroke(); ctx.fill();
    for (i = 0; i < sh.fins.length; i++) {
      f = sh.fins[i];
      for (side = 0; side < 2; side++) { this.trace(f.loop, f, side); ctx.stroke(); ctx.fill(); }
    }

    this.trace(sh.body);
    ctx.strokeStyle = rgba(sh.base, 0.22);
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = rgba(sh.base, sh.base === 'ivory' ? 0.8 : 0.66);
    ctx.fill();

    ctx.save();
    ctx.clip();
    for (i = 0; i < sh.patches.length; i++) {
      m = sh.patches[i];
      ctx.fillStyle = rgba(m.c, 0.17);
      this.trace(m.bleed); ctx.fill();
      ctx.fillStyle = rgba(m.c, 0.46);
      this.trace(m.loop); ctx.fill();
      ctx.strokeStyle = rgba(m.c, 0.3);               // pigment pools at the edge of a wash
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = rgba(m.c, 0.22);
      this.trace(m.pool); ctx.fill();
    }
    this.trace(sh.body);                              // and the sides fall away into shade
    ctx.strokeStyle = 'rgba(96, 110, 104, 0.09)';
    ctx.lineWidth = sh.L * 0.036;
    ctx.stroke();
    ctx.restore();
  };

  // The pen work of a koi is some four hundred characters, far too many to
  // set one by one in every frame. So it is written once, on the flat fish, and
  // that sheet is laid along the bent back in slices, joint to joint; each fin
  // has a small sheet of its own, turned as it sculls.
  function inked(cells, fs) {                         // each cell: u, v, turned by co, si, what, its colour, how strong
    var q = DPR < 1.5 ? DPR * 1.5 : DPR, x0 = 0, x1 = 0, h = 0, c = doc.createElement('canvas'), x = c.getContext('2d');
    cells.forEach(function (g) { x0 = Math.min(x0, g[0]); x1 = Math.max(x1, g[0]); h = Math.max(h, Math.abs(g[1])); });
    x0 -= fs; x1 += fs; h += fs;
    c.width = Math.ceil((x1 - x0) * q); c.height = Math.ceil(h * 2 * q);
    x.font = '400 ' + fs + 'px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    cells.forEach(function (g) {
      x.setTransform(g[2] * q, g[3] * q, -g[3] * q, g[2] * q, (g[0] - x0) * q, (g[1] + h) * q);
      x.globalAlpha = g[6];
      x.fillStyle = g[5];
      x.fillText(g[4], 0, 0);
    });
    return { c: c, q: q, x0: x0, x1: x1, h: h };
  }

  // a flat sheet laid along the back, `dx`, `dy` to one side of it, each slice
  // reaching `over` the next by a hair so that no seam shows
  Fish.prototype.lay = function (s, dx, dy, over) {
    var P = this.P, T = this.T, N = this.N, seg = this.seg, i, k, a, b, d, tx, ty;
    for (i = 0; i < N; i++) {
      k = i * 2;
      a = i === N - 1 ? s.x0 : -(i + 1) * seg - over;
      b = i ? -i * seg : s.x1;
      tx = T[k] + T[k + 2]; ty = T[k + 1] + T[k + 3]; d = Math.sqrt(tx * tx + ty * ty) || 1;
      ctx.setTransform((P[k] - P[k + 2]) / seg * DPR, (P[k + 1] - P[k + 3]) / seg * DPR, -ty / d * DPR, tx / d * DPR, (P[k] + dx) * DPR, (P[k + 1] + dy) * DPR);
      ctx.drawImage(s.c, (a - s.x0) * s.q, 0, (b - a) * s.q, s.c.height, a + i * seg, -s.h, b - a, s.c.height / s.q);
    }
  };

  // For a computer that has to draw without a graphics card, which is slow
  // above all at smooth shapes: the whole koi painted once, washes and all,
  // held out straight, and then only laid along its back. Its fins keep still.
  Fish.prototype.whole = function (shade) {
    var sh = this.shape, L = this.L, s = sh.whole, i, m, c, g, was;
    if (!s) {
      m = 14; c = doc.createElement('canvas');
      s = sh.whole = { c: c, q: Math.max(Math.min(window.devicePixelRatio || 1, 2), 1.5), x0: -L - m, x1: m, h: L * 0.32 };
      c.width = Math.ceil((L + m * 2) * s.q); c.height = Math.ceil(s.h * 2 * s.q);
      was = [ctx, DPR, this.P, this.T];
      ctx = c.getContext('2d'); DPR = s.q;
      this.P = new Float32Array(was[2].length); this.T = new Float32Array(was[3].length);
      for (i = 0; i <= this.N; i++) { this.P[i * 2] = L + m - i * this.seg; this.P[i * 2 + 1] = s.h; this.T[i * 2] = 1; }
      // (the body on a ground the colour of the water, so that it is not seen
      // through, and where one slice lies over the next nothing shows)
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.fillStyle = 'rgb(207, 228, 222)';
      this.trace(sh.body); ctx.fill();
      this.paint(true); this.pen();
      ctx = was[0]; DPR = was[1]; this.P = was[2]; this.T = was[3];
      g = doc.createElement('canvas'); g.width = c.width; g.height = c.height;
      sh.shade = { c: g, q: s.q, x0: s.x0, x1: s.x1, h: s.h };
      g = g.getContext('2d');
      for (i = 0; i < 6; i++) g.drawImage(c, 0, 0);   // solid all over, fins and all
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = 'rgb(52, 96, 104)';
      g.fillRect(0, 0, c.width, c.height);
    }
    if (shade) { this.lay(sh.shade, -0.04 * L, 0.055 * L, 1.6); return; }
    ctx.globalAlpha = 1;
    this.lay(s, 0, 0, 1.6);
  };

  // and all their shadows, put down solid on a small sheet that is laid over the
  // pond's floor once, thinly. Being small, it is soft at the edges too.
  var dusk = null;
  function shadows() {
    var was = [ctx, DPR], i;
    dusk = dusk || doc.createElement('canvas');
    ctx = dusk.getContext('2d'); DPR = 0.4;
    i = Math.ceil(W * DPR); if (dusk.width !== i) dusk.width = i;
    i = Math.ceil(H * DPR); if (dusk.height !== i) dusk.height = i;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, dusk.width, dusk.height);
    ctx.globalAlpha = 1;
    for (i = 0; i < koi.length; i++) koi[i].whole(true);
    i = DPR; ctx = was[0]; DPR = was[1];
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 0.17;
    ctx.drawImage(dusk, 0, 0, dusk.width / i, dusk.height / i);
  }

  Fish.prototype.pen = function () {
    var sh = this.shape, i, m, f, p, side, co, si, up, s;
    if (!sh.sheet) {                                  // the nose is at 0 and points right, as a character does
      sh.sheet = inked(sh.cells.map(function (g) { return [-g.x, g.y, g.rc, g.rs, g.ch, g.color, g.a]; }), sh.fs);
      sh.fins.forEach(function (f, n) {
        f.sheet = inked(sh.finCells.filter(function (g) { return g.k === n; }).map(function (g) {
          return [-g.al, g.pe, Math.cos(g.turn), -Math.sin(g.turn), '-', sh.fin, g.a];
        }), sh.fs);
      });
    }
    ctx.globalAlpha = 1;
    this.lay(sh.sheet, 0, 0, 0.4);
    for (i = 0; i < sh.fins.length; i++) {
      f = sh.fins[i]; s = f.sheet; m = f.len * 0.5;
      for (side = 0; side < 2; side++) {
        up = side ? 1 : -1;
        co = Math.cos(f.now[side]); si = Math.sin(f.now[side]);
        p = this.placeX(f.x + m * co, up * (f.y + m * si));       // by its middle
        si *= up;
        ctx.setTransform((p.c * co + p.s * si) * DPR, (p.s * co - p.c * si) * DPR,
                         (p.c * si * up - p.s * co * up) * DPR, (p.s * si * up + p.c * co * up) * DPR, p.x * DPR, p.y * DPR);
        ctx.drawImage(s.c, s.x0 + m, -s.h, s.c.width / s.q, s.c.height / s.q);
      }
    }
  };

  Fish.prototype.draw = function () {
    var sh = this.shape, i, g, p, b, co, si;

    if (sh.body && Ease.rest) { this.whole(); return; }
    if (sh.body) { this.paint(); this.pen(); return; }

    for (i = 0; i < sh.cells.length; i++) {           // a minnow is only a few characters
      g = sh.cells[i]; p = this.place(g.i, g.f, g.y);
      b = g.sprite || (g.sprite = glyph(g.ch, g.color, sh.fs));
      co = p.c * DPR; si = p.s * DPR;
      ctx.setTransform(co, si, -si, co, p.x * DPR, p.y * DPR);
      ctx.globalAlpha = g.a;
      ctx.drawImage(b.c, b.x, b.y, b.n, b.n, -b.half, -b.half, b.size, b.size);
    }
  };

  /* ─── lily pads ────────────────────────────────────────────────── */

  // The pads are the way in: each carries the name of a page and is a link.
  // Some have a lily in flower at the rim, and a few small pads with a lily
  // on them drift about for their own sake.
  var LEAF = { wash: [170, 197, 168], light: [208, 222, 186], deep: [112, 148, 128], ink: '#4f6a56' };
  var LILY = {
    white: [254, 252, 247], cool: [240, 242, 248], shade: [176, 186, 208], throat: [226, 226, 150],
    heart: [242, 196, 78], pool: [224, 132, 52], ink: '#857f7a'
  };

  // A water lily from above, painted the way the koi are: thin washes first,
  // then pen work in characters. Two rings of narrow pointed petals, each a
  // white wash with a wet edge, a cool shade down one side and a little of
  // the heart's yellow at its base; the edges and the rib of each petal are
  // drawn in dashes, and the heart is a pool of yellow ringed with stamens.
  function paintLily(x, r, seed) {
    var rings = [[10, 1, 0.21, 0.14], [8, 0.68, 0.18, 0.08]], fs = clamp(r * 0.24, 5.5, 8.5);
    var n, i, k, s, len, wid, base, turn, tone, pts, px, py, g;
    function rgb(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
    function mark(ch, px, py, th, a) {
      x.save(); x.translate(px, py); x.rotate(th); x.globalAlpha = a; x.fillText(ch, 0, 0); x.restore();
    }
    // a petal, base to tip along +x: widest a third of the way out, then a long point
    function edge(s) { return wid * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.85); }
    function petal() {
      x.beginPath();
      for (s = 0; s <= 1.001; s += 1 / 14) x.lineTo(base + (len - base) * s, edge(s));
      for (s = 1; s >= -0.001; s -= 1 / 14) x.lineTo(base + (len - base) * s, -edge(s));
      x.closePath();
    }

    x.save();
    x.lineJoin = 'round';
    x.font = '400 ' + fs + 'px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';

    // the shade it throws on whatever it sits on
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
        x.strokeStyle = rgb(LILY.white, 0.3);         // a wet edge
        x.lineWidth = 3;
        x.stroke();
        x.fillStyle = rgb(tone < 0.4 ? LILY.cool : LILY.white, 0.9);
        x.fill();

        x.save();
        x.clip();
        // the side turned from the sun, in a cool grey that pools toward the base
        g = x.createLinearGradient(base, 0, len, 0);
        g.addColorStop(0, rgb(LILY.shade, 0.5));
        g.addColorStop(1, rgb(LILY.shade, 0.12));
        x.fillStyle = g;
        x.fillRect(base, Math.sin(turn) > 0 ? -wid * 1.2 : wid * 0.06, len - base, wid * 1.14);
        // and the heart's yellow, run a little way up into it
        g = x.createLinearGradient(base, 0, base + (len - base) * 0.5, 0);
        g.addColorStop(0, rgb(LILY.throat, 0.5));
        g.addColorStop(1, rgb(LILY.throat, 0));
        x.fillStyle = g;
        x.fillRect(base, -wid, (len - base) * 0.5, wid * 2);
        x.restore();

        // pen work: dashes along both edges, turned to follow them, and down the rib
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

    // the heart: a pool of yellow, deeper where the pigment settled, and stamens
    x.globalAlpha = 1;
    x.fillStyle = rgb(LILY.heart, 0.3);
    x.beginPath(); x.arc(0, 0, r * 0.27, 0, TAU); x.fill();
    x.fillStyle = rgb(LILY.heart, 0.94);
    x.beginPath();
    for (i = 0; i <= 24; i++) {
      s = r * 0.2 * (1 + 0.1 * Math.sin(i / 24 * TAU * 3 + seed * 20));
      x.lineTo(Math.cos(i / 24 * TAU) * s, Math.sin(i / 24 * TAU) * s);
    }
    x.closePath(); x.fill();
    x.fillStyle = rgb(LILY.pool, 0.55);
    x.beginPath(); x.ellipse(r * 0.04, r * 0.05, r * 0.11, r * 0.09, seed * 6, 0, TAU); x.fill();
    x.fillStyle = INK.orange;
    n = 9;
    for (i = 0; i < n; i++) {
      s = (i + 0.5) / n * TAU + seed * 9;
      mark("'", Math.cos(s) * r * 0.2, Math.sin(s) * r * 0.2, s + Math.PI / 2, 0.85);
    }
    x.fillStyle = INK.ember;
    mark('*', 0, r * 0.03, seed * 3, 0.8);
    x.restore();
  }

  // A long name is set on two lines, broken at the space nearest its middle.
  function wrap(label) {
    var best = -1, i;
    if (label.length <= 10) return [label];
    for (i = 0; i < label.length; i++) {
      if (label.charAt(i) === ' ' && (best < 0 || Math.abs(i - label.length / 2) < Math.abs(best - label.length / 2))) best = i;
    }
    return best < 0 ? [label] : [label.slice(0, best), label.slice(best + 1)];
  }
  function widest(lines) {
    return lines.reduce(function (n, line) { return Math.max(n, line.length); }, 0);
  }

  function padRadius(label) {
    return clamp(Math.min(W, H) * 0.07 + 30, 54, 88) * clamp(0.82 + 0.03 * widest(wrap(label)), 0.9, 1.08);
  }

  // A pad is painted once, flat, onto a small canvas of its own: a round
  // leaf with a notch, washed in green, its veins and rim drawn in
  // characters. The name is set across it every frame, so it can grow when
  // the pad is hovered.
  function buildPad(R, label, seed, bloom) {
    var bx = bloom ? Math.cos(bloom.a) * bloom.d * R : 0, by = bloom ? Math.sin(bloom.a) * bloom.d * R : 0;
    var half = Math.ceil(Math.max(R, bloom ? Math.hypot(bx, by) + bloom.r * R * 1.1 : 0) + 10), c = doc.createElement('canvas');
    c.width = c.height = Math.ceil(half * 2 * DPR);
    var x = c.getContext('2d'), fs = clamp(R / 9, 7.5, 10), i, k, th, rr, d, px, py;
    var notch = -Math.PI / 2 + (seed - 0.5) * 1.1, gape = 0.1;

    var size = clamp(R * 0.16, 12, 15.5);
    var lines = wrap(label), lead = size * 1.4;
    var pitch = Math.min(size * 1.12, 1.5 * R / (widest(lines) || 1));
    // the name sits just below the middle; two lines sit across it
    var ly = R * (lines.length > 1 ? 0.03 : 0.16), lw = label ? widest(lines) * pitch / 2 + 7 : 0;

    function edge(th) {                               // how far the leaf reaches in this direction
      var e = R * (1 + 0.026 * Math.sin(th * 3 + seed * 20) + 0.018 * Math.sin(th * 5 + seed * 50));
      d = Math.abs(angDiff(th, notch));
      return d < gape ? e * (0.14 + 0.86 * Math.pow(d / gape, 0.8)) : e;
    }
    function leaf() {
      x.beginPath();
      for (i = 0; i <= 180; i++) {
        th = notch + i / 180 * TAU; rr = edge(th);
        if (i) x.lineTo(Math.cos(th) * rr, Math.sin(th) * rr); else x.moveTo(Math.cos(th) * rr, Math.sin(th) * rr);
      }
      x.closePath();
    }
    function wash(rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')'; }
    function mark(ch, px, py, turn, a) {
      x.save(); x.translate(px, py); x.rotate(turn); x.globalAlpha = a; x.fillText(ch, 0, 0); x.restore();
    }

    x.scale(DPR, DPR);
    x.translate(half, half);
    x.lineJoin = 'round';

    leaf();
    x.strokeStyle = 'rgba(84, 128, 126, 0.14)';       // the water darkens a little around it
    x.lineWidth = 6;
    x.stroke();
    x.fillStyle = wash(LEAF.wash, 0.8);
    x.fill();

    x.save();
    x.clip();
    x.fillStyle = wash(LEAF.light, 0.26);             // a paler glaze where the wash ran thin
    x.beginPath(); x.ellipse(-R * 0.24, -R * 0.2, R * 0.62, R * 0.5, 0.5 + seed, 0, TAU); x.fill();
    x.fillStyle = wash(LEAF.deep, 0.1);               // and a deeper one where it pooled
    x.beginPath(); x.ellipse(R * 0.34, R * 0.4, R * 0.52, R * 0.4, -0.4 + seed, 0, TAU); x.fill();
    leaf();
    x.strokeStyle = wash(LEAF.deep, 0.1);
    x.lineWidth = R * 0.16;
    x.stroke();
    x.strokeStyle = wash(LEAF.deep, 0.45);            // pigment gathers at the edge
    x.lineWidth = 2.2;
    x.stroke();
    x.restore();

    // the pen work: veins out from the middle, a broken line just inside the rim
    x.font = '400 ' + fs + 'px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = LEAF.ink;
    var veins = 13, step = fs * 0.7;
    for (k = 0; k < veins; k++) {
      th = notch + (k + 0.5) / veins * TAU;
      for (i = 0, rr = R * 0.2 + (k % 2) * step * 0.5; rr < edge(th) - 9; rr += step, i++) {
        if (k % 2 && rr < R * 0.42) continue;                      // every other vein starts further out
        px = Math.cos(th) * rr; py = Math.sin(th) * rr;
        if (Math.abs(px) < lw && Math.abs(py - ly) < size * 0.78 + (lines.length - 1) * lead / 2) continue;   // leave room for the name
        mark('-', px, py, th, (0.74 - 0.36 * rr / R) * (i % 4 === 3 ? 0.5 : 1));
      }
    }
    for (th = notch + gape + 0.05; th < notch + TAU - gape - 0.05; th += 9.5 / R) {
      rr = edge(th) - 5;
      mark('~', Math.cos(th) * rr, Math.sin(th) * rr, th + Math.PI / 2, 0.36);
    }

    if (bloom) {
      x.globalAlpha = 1;
      x.translate(bx, by);
      paintLily(x, bloom.r * R, seed);
    }

    // its shadow: the same outline, laid down a few times a little apart so
    // the edge is soft, then turned the colour of deep water
    var soft = clamp(R * 0.07, 3, 6), pad = Math.ceil(soft + 2);
    var sc = doc.createElement('canvas'), sx = sc.getContext('2d');
    sc.width = sc.height = c.width + Math.ceil(pad * 2 * DPR);
    sx.globalAlpha = 1 / SHADE.length;
    for (i = 0; i < SHADE.length; i++) {
      sx.drawImage(c, (pad + SHADE[i][0] * soft) * DPR, (pad + SHADE[i][1] * soft) * DPR);
    }
    sx.globalAlpha = 1;
    sx.globalCompositeOperation = 'source-in';
    sx.fillStyle = 'rgb(52, 96, 104)';
    sx.fillRect(0, 0, sc.width, sc.height);

    return { c: c, half: half, shade: sc, shadeHalf: half + pad, label: label, lines: lines, lead: lead, size: size, pitch: pitch, ly: ly };
  }

  // `link` is the page it leads to; a pad without one is only a lily
  function Pad(link, seed, bloom) {
    this.link = link || null;
    this.label = link ? link.textContent.trim().toLowerCase() : '';
    this.bloom = bloom || null;                       // where its lily sits, in pad radii: angle, distance, size
    this.seed = seed;
    this.x = this.y = this.hx = this.hy = 0;          // where it is, and where it is moored
    this.vx = this.vy = 0;
    this.a = 0;
    this.hot = false; this.hover = 0;
    this.wear();
  }

  // (it is painted when it is first drawn: by then its typeface is here)
  Pad.prototype.wear = function () {
    this.R = this.link ? padRadius(this.label) : padRadius('lilies') * 0.62;
    this.shape = null;
    if (this.link) this.link.style.width = this.link.style.height = Math.round(this.R * 2) + 'px';
  };

  // A pad drifts: on a slow current of its own, on a long mooring that
  // brings it back, and a little way along with any koi that passes under it.
  Pad.prototype.step = function (t, dt) {
    var R = this.R, i, o, dx, dy, d, k, keep;
    this.hover += ((this.hot ? 1 : 0) - this.hover) * Math.min(1, dt * 5);

    var th = fbm(t * 0.018 + this.seed * 17, this.seed * 5) * TAU * 2.5;
    var drift = 12 * clamp(Math.min(W, H) / 900, 0.55, 1);           // gentler on a small pond
    var tx = Math.cos(th) * drift + (this.hx - this.x) * 0.04;
    var ty = Math.sin(th) * drift + (this.hy - this.y) * 0.04;

    // it keeps off the edges, the name and the other pads
    keep = R + 26;
    tx += 48 * (clamp(1 - this.x / keep, 0, 1.5) - clamp(1 - (W - this.x) / keep, 0, 1.5));
    ty += 48 * (clamp(1 - this.y / keep, 0, 1.5) - clamp(1 - (H - this.y) / keep, 0, 1.5));
    if (sign) {
      dx = this.x - clamp(this.x, sign.left, sign.right);
      dy = this.y - clamp(this.y, sign.top, sign.bottom);
      d = Math.hypot(dx, dy); keep = R + 26;
      if (d < keep) {
        if (d < 1) { dx = 0; dy = this.seed < 0.5 ? -1 : 1; d = 1; }     // right on it: off to one side
        k = 80 * (1 - Math.min(d, keep) / keep) / d;
        tx += dx * k; ty += dy * k;
      }
    }
    for (i = 0; i < pads.length; i++) {
      o = pads[i];
      if (o === this) continue;
      dx = this.x - o.x; dy = this.y - o.y; d = Math.hypot(dx, dy) || 1; keep = R + o.R + 36;
      if (d < keep) { k = 48 * (1 - d / keep) / d; tx += dx * k; ty += dy * k; }
    }
    for (i = 0; i < koi.length; i++) {
      o = koi[i];
      d = Math.hypot(o.x - this.x, o.y - this.y);
      if (d < R) { k = (1 - d / R) * 0.3 * o.v; tx += Math.cos(o.a) * k; ty += Math.sin(o.a) * k; }
    }

    // and it holds still while the cursor rests on it
    k = (1 - this.hover) * (calm ? 0.4 : 1);
    this.vx += (tx * k - this.vx) * Math.min(1, dt * 0.7);
    this.vy += (ty * k - this.vy) * Math.min(1, dt * 0.7);
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.a = 0.13 * Math.sin(t * 0.11 + this.seed * 9) + 0.06 * Math.sin(t * 0.27 + this.seed * 4);
  };

  // its shadow on the floor of the pond, further off than a koi's since the
  // pad floats on top
  Pad.prototype.shade = function () {
    var sh = this.shape || (this.shape = buildPad(this.R, this.label, this.seed, this.bloom)), co = Math.cos(this.a) * DPR, si = Math.sin(this.a) * DPR;
    ctx.setTransform(co, si, -si, co, (this.x - reach * 0.05) * DPR, (this.y + reach * 0.07) * DPR);
    ctx.globalAlpha = 0.17;
    ctx.drawImage(sh.shade, -sh.shadeHalf, -sh.shadeHalf, sh.shadeHalf * 2, sh.shadeHalf * 2);
  };

  Pad.prototype.draw = function () {
    var sh = this.shape, h = this.hover, n, i, k, line, y;
    var co = Math.cos(this.a) * DPR, si = Math.sin(this.a) * DPR;
    var size = sh.size * (1 + 0.12 * h), pitch = sh.pitch * (1 + 0.12 * h), lead = sh.lead * (1 + 0.12 * h);

    ctx.setTransform(co, si, -si, co, this.x * DPR, this.y * DPR);
    ctx.globalAlpha = 1;
    ctx.drawImage(sh.c, -sh.half, -sh.half, sh.half * 2, sh.half * 2);

    ctx.font = '500 ' + size + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = INK.charcoal;
    ctx.strokeStyle = INK.charcoal;
    ctx.lineWidth = 1;
    for (k = 0; k < sh.lines.length; k++) {
      line = sh.lines[k]; n = line.length;
      y = sh.ly + (k - (sh.lines.length - 1) / 2) * lead;
      ctx.globalAlpha = 0.86 + 0.14 * h;
      for (i = 0; i < n; i++) ctx.fillText(line.charAt(i), (i - (n - 1) / 2) * pitch, y + size * 0.31);
      if (h > 0.02) {                                 // underlined on hover, like any link
        ctx.globalAlpha = 0.7 * h;
        ctx.beginPath();
        ctx.moveTo(-n * pitch / 2, y + size * 0.72);
        ctx.lineTo(n * pitch / 2, y + size * 0.72);
        ctx.stroke();
      }
    }
  };

  // keep the real link sitting on the pad
  Pad.prototype.carry = function () {
    if (!this.link) return;
    this.link.style.transform = 'translate(' + this.x.toFixed(1) + 'px,' + this.y.toFixed(1) + 'px) translate(-50%,-50%)';
  };

  /* ─── the pond ─────────────────────────────────────────────────── */

  var koi = [], minnows = [], pads = [], ripples = [];
  var ptr = { x: -999, y: -999, sx: -999, sy: -999, on: false, t: -99, run: 0, v: 0, at: 0 };
  var shown = false, typeReady = !(doc.fonts && doc.fonts.load), hand = false, drops = [], DROPS = 10, wet = new Float32Array(DROPS * 4), drag = new Float32Array(4), tide = 0;
  var leaving = null, clock = 0, last = 0, turn = false;

  // The lap the koi swim: an ellipse set in from the edges. Seen from above
  // it runs clockwise, so a koi crossing the top of the page swims to the
  // right. `openWater` is the stretch of water it was fitted to.
  var ring = { cx: 0, cy: 0, A: 1, B: 1 };
  var openWater = { x0: 0, y0: 0, x1: 0, y1: 0 };
  var SWIMMERS = ['kohaku', 'utsuri', 'ogon', 'hi', 'tancho'];   // who is in the pond, in the order they follow one another
  var wasSmall = null, everyKoi = [], everyPad = [];                  // all of them; `koi` and `pads` are those out on this size of pond

  var reach = 0;                                     // the length of a koi, before its variety's size
  function koiLength(def) { return reach * def.size; }

  // Fit the lap, and the koi, to a stretch of open water.
  function lapIn(x0, y0, x1, y1) {
    var w = x1 - x0, h = y1 - y0, L = Math.min(clamp(w * 0.2 + 90, 150, 380), h * 0.46);
    return {
      L: L, x0: x0, y0: y0, x1: x1, y1: y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2,
      A: Math.max(40, w / 2 - (w > h ? 0.16 * L + 40 : 0.14 * L + 26)),
      B: Math.max(40, h / 2 - (w > h ? 0.12 * L + 45 : 0.16 * L + 30))
    };
  }

  function stock() {
    var r = rng(23);
    SWIMMERS.forEach(function (name, i) {
      var def = KOI[name];
      var f = new Fish({
        koi: true, shape: buildKoi(def, koiLength(def)),
        x: 0, y: 0, a: 0,
        speed: 24 + r() * 6, amp: 0.05, seed: r()
      });
      f.def = def; def.name = name;
      everyKoi.push(f);
    });

    links.forEach(function (link, i) {
      // every other pad has a lily at its lower rim, clear of the name
      var seed = r(), side = seed < 0.5 ? -1 : 1;
      everyPad.push(new Pad(link, seed, i % 2 ? null : { a: Math.PI / 2 + side * 0.55, d: 0.98, r: 0.4 }));
    });
    for (var n = 0; n < 2; n++) everyPad.push(new Pad(null, r(), { a: r() * TAU, d: 0.1, r: 0.62 }));
    muster();

    var inks = [INK.orange, INK.charcoal, INK.vermilion, INK.orange, INK.line, INK.charcoal, INK.orange];
    var school = { x: 0.78 * W, y: 0.22 * H, a: 2.6 };
    inks.forEach(function (ink, i) {
      var together = i < 4;
      minnows.push(new Fish({
        shape: buildMinnow(i % 3 === 2 ? '><>' : "><(('>", ink, i % 3 === 2 ? 10 : 11),
        x: together ? school.x + (r() - 0.5) * 150 : r() * W,
        y: together ? school.y + (r() - 0.5) * 110 : r() * H,
        a: together ? school.a + (r() - 0.5) * 0.6 : r() * TAU,
        speed: 34 + r() * 14, amp: 0.085, seed: r()
      }));
    });
  }

  // A phone's pond is small: three koi and one loose lily there, five and
  // two anywhere larger. Whoever joins is put in place: the koi spaced evenly
  // round the lap, a pad at its mooring.
  function muster() {
    var small = Math.min(W, H) < 480;
    var k = small ? 3 : everyKoi.length, p = links.length + (small ? 1 : 2), had = pads.length, i;
    if (koi.length !== k) {
      koi = everyKoi.slice(0, k);
      koi.forEach(function (f, i) { f.lure = 0; f.coil(4.19 + i / k * TAU, i % 2 ? 0.92 : 0.8); });
    }
    pads = everyPad.slice(0, p);
    moor();
    for (i = small === wasSmall ? had : 0; i < pads.length; i++) { pads[i].x = pads[i].hx; pads[i].y = pads[i].hy; }
    wasSmall = small;
  }

  // Moor the pads across the open water: a loose zigzag, so no two start
  // side by side and none starts on the name.
  function moor() {
    var w = openWater.x1 - openWater.x0, h = openWater.y1 - openWater.y0, zig = [0.3, 0.66, 0.38, 0.62], n = links.length;
    var loose = [[0.3, 0.86], [0.7, 0.12], [0.92, 0.7]];              // where the lilies with no page lie
    pads.forEach(function (p, i) {
      var along = (i + 0.5) / n, across = zig[i % zig.length];
      if (!p.link) { along = loose[(i - n) % loose.length][0]; across = loose[(i - n) % loose.length][1]; }
      p.hx = openWater.x0 + w * (w > h ? along : across);
      p.hy = openWater.y0 + h * (w > h ? across : along);
      // not on the name: above it or below it, whichever is nearer
      var clear = p.R + 26;
      if (sign && p.hx > sign.left - clear && p.hx < sign.right + clear && p.hy > sign.top - clear && p.hy < sign.bottom + clear) {
        p.hy = p.hy < (sign.top + sign.bottom) / 2 ? sign.top - clear : sign.bottom + clear;
      }
    });
  }

  function resize() {
    var w = window.innerWidth, h = window.innerHeight, first = !W;
    if (!w || !h) return;                            // not laid out yet; a resize will follow
    var sx = first ? 1 : w / W, sy = first ? 1 : h / H;
    W = w; H = h;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    glyphs = {};
    paintWater();
    // the lap takes the whole page, round the name in the middle
    var was = { cx: ring.cx, cy: ring.cy, A: ring.A, B: ring.B }, lap = lapIn(0, 0, W, H);
    ring.cx = lap.cx; ring.cy = lap.cy; ring.A = lap.A; ring.B = lap.B;
    openWater.x0 = lap.x0; openWater.y0 = lap.y0; openWater.x1 = lap.x1; openWater.y1 = lap.y1;
    reach = lap.L;

    if (first) { stock(); wire(); return; }
    everyKoi.forEach(function (f) { f.wear(buildKoi(f.def, koiLength(f.def))); });
    koi.forEach(function (f) {                       // each koi keeps its place on the lap
      var ex = (f.x - was.cx) / was.A, ey = (f.y - was.cy) / was.B;
      f.coil(Math.atan2(ey, ex), clamp(Math.hypot(ex, ey), 0.72, 0.96));
    });
    minnows.forEach(function (f) {
      f.x *= sx; f.y *= sy;
      f.shape.cells.forEach(function (g) { g.sprite = null; });
      f.straighten();
    });
    everyPad.forEach(function (p) { p.x *= sx; p.y *= sy; p.wear(); });
    muster();
  }

  // Koi that still end up side by side ease each other apart, the way two
  // fish brushing past would.
  function jostle(dt) {
    var i, j, m, n, A, B, dx, dy, d, best, bx, by, reach, push;
    for (i = 0; i < koi.length; i++) {
      for (j = i + 1; j < koi.length; j++) {
        A = koi[i]; B = koi[j];
        reach = (A.L + B.L) * 0.17; best = reach; bx = by = 0;
        for (m = 0; m <= A.N; m += 4) {
          for (n = 0; n <= B.N; n += 4) {
            dx = A.P[m * 2] - B.P[n * 2]; dy = A.P[m * 2 + 1] - B.P[n * 2 + 1];
            d = Math.hypot(dx, dy);
            if (d < best) { best = d; bx = dx; by = dy; }
          }
        }
        if (best < reach && best > 0.01) {
          push = (1 - best / reach) * 24 * dt / best;
          A.x += bx * push; A.y += by * push;
          B.x -= bx * push; B.y -= by * push;
        }
      }
    }
  }

  // What a koi says when it is stroked: mostly from the common stock, now and
  // then something of its own, and something fonder if you keep at it.
  var CHAT = ['blub blub', 'again!', 'that tickles', 'more pls', ':)', 'oh! hello'];
  var FOND = ['ok ok ok <3', 'i love you too', 'best day ever', 'never stop'];
  var MUNCH = ['nom', 'yum', 'mm!', 'thank u', 'more?'];
  var OWN = {
    kohaku: ['do i mog?'],
    utsuri: ["what's up with 67?"],
    ogon: ['i miss japan'],
    hi: ['moo'],
    tancho: ['i like emily']
  };
  function pick(lines, last) {
    var line;
    do { line = lines[Math.floor(Math.random() * lines.length)]; } while (line === last && lines.length > 1);
    return line;
  }

  // Its words float up from its head for a moment: plain type on the water,
  // no bubble.
  var says = [];
  function say(fish, text, life) {
    fish.said = text;
    says = says.filter(function (o) { return o.f !== fish; });
    says.push({ f: fish, text: text, t: clock, life: life });
  }
  function drawSays() {
    var i, o, p, w, x, y;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.font = '500 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    for (i = says.length - 1; i >= 0; i--) {
      o = says[i]; p = (clock - o.t) / o.life;
      if (p >= 1) { says.splice(i, 1); continue; }
      w = ctx.measureText(o.text).width / 2 + 8;
      x = clamp(o.f.x, w, W - w);
      y = clamp(o.f.y - o.f.L * 0.1 - 16 - 12 * p, 20, H - 8);
      ctx.globalAlpha = smooth(0, 0.1, p) * (1 - smooth(0.72, 1, p));
      ctx.strokeStyle = 'rgba(' + VEIL.join(',') + ',0.85)';         // a little light behind it, to read over anything
      ctx.strokeText(o.text, x, y);
      ctx.fillStyle = INK.charcoal;
      ctx.fillText(o.text, x, y);
    }
  }

  // Food: a click on open water drops a handful of pellets, which drift, and
  // sink after a while if no one comes. A pellet is only a soft dot of warm
  // pigment let fall onto the wet page: strongest in the middle and fading
  // out to nothing, with no outline at all.
  var food = [];
  var DAB = [[206, 152, 94], [190, 132, 82], [214, 166, 106], [178, 126, 86]];
  var dabs = {};
  function dab(n) {
    var key = n + '@' + DPR, sp = dabs[key];
    if (sp) return sp;
    var half = 11, c = doc.createElement('canvas'), col = DAB[n], g;
    function tint(a) { return 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + a + ')'; }
    c.width = c.height = Math.ceil(half * 2 * DPR);
    var x = c.getContext('2d');
    x.scale(DPR, DPR);
    x.translate(half, half);
    g = x.createRadialGradient(0, 0, 0, 0, 0, 10);
    g.addColorStop(0, tint(0.62));
    g.addColorStop(0.4, tint(0.4));
    g.addColorStop(0.75, tint(0.12));
    g.addColorStop(1, tint(0));
    x.fillStyle = g;
    x.beginPath(); x.arc(0, 0, 10, 0, TAU); x.fill();
    return (dabs[key] = { c: c, half: half });
  }
  function feed(x, y) {
    var n = 5 + Math.floor(Math.random() * 3), i, a, d;
    for (i = 0; i < n; i++) {
      a = Math.random() * TAU; d = 4 + Math.random() * 26;
      if (food.length >= 30) food.shift();
      food.push({
        x: clamp(x + Math.cos(a) * d, 6, W - 6), y: clamp(y + Math.sin(a) * d, 6, H - 6), t: clock, seed: Math.random(),
        kind: Math.floor(Math.random() * DAB.length), size: 0.55 + Math.random() * 0.65
      });
    }
    ripple(x, y, 34, 1.8, 0.4);
  }
  function drawFood(dt) {
    var i, o, age, a, sp, k;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (i = food.length - 1; i >= 0; i--) {
      o = food[i]; age = clock - o.t;
      if (age > 16) { food.splice(i, 1); continue; }
      a = fbm(clock * 0.05 + o.seed * 40, o.seed * 9) * TAU * 2;
      o.x += Math.cos(a) * 3 * dt; o.y += Math.sin(a) * 3 * dt;
      sp = dab(o.kind);
      k = o.size * (0.85 + 0.3 * smooth(0, 7, age)) * DPR;      // it soaks outward a little as it sits
      ctx.globalAlpha = smooth(0, 0.3, age) * (1 - smooth(12, 16, age));
      ctx.setTransform(k, 0, 0, k, o.x * DPR, o.y * DPR);
      ctx.drawImage(sp.c, -sp.half, -sp.half, sp.half * 2, sp.half * 2);
    }
  }

  // Something touched the water. With the wave field it is a push on the
  // water, and the waves carry it away; without it, a drawn ring.
  function ripple(x, y, max, dur, alpha, delay) {
    if (surface && surface.waves) {
      if (drops.length < 40) drops.push({ x: x, y: y, r: clamp(max * 0.28, 9, 26), w: alpha * 1.1, t: clock + (delay || 0) });
      return;
    }
    if (ripples.length > 90) ripples.shift();
    ripples.push({ x: x, y: y, max: max, dur: dur, a: alpha, t: clock + (delay || 0) });
  }

  // One step of the waves, and what disturbed the water since the last: the
  // cursor dragged through it (the faster, the harder it pushes), the koi's
  // tails, and anything dropped in.
  function stir() {
    var n = 0, i, d, f, k, moved;
    if (!surface.waves) return;
    moved = ptr.on && ptr.sx > -900 ? Math.hypot(ptr.x - ptr.sx, ptr.y - ptr.sy) : 0;
    if (moved > 320) moved = 0;                      // it left and came back somewhere else: no wake between
    drag[0] = (moved ? ptr.sx : ptr.x) + surface.ox; drag[1] = (moved ? ptr.sy : ptr.y) + surface.oy;
    drag[2] = ptr.x + surface.ox; drag[3] = ptr.y + surface.oy;
    ptr.sx = ptr.on ? ptr.x : -999; ptr.sy = ptr.y;

    for (i = drops.length - 1; i >= 0; i--) {
      d = drops[i];
      if (d.t > clock) continue;
      drops.splice(i, 1);
      if (n < DROPS) { wet[n * 4] = d.x + surface.ox; wet[n * 4 + 1] = d.y + surface.oy; wet[n * 4 + 2] = d.r; wet[n * 4 + 3] = d.w; n++; }
    }
    for (i = 0; i < koi.length && n < DROPS; i++) {  // a koi's tail stirs the water as it beats
      f = koi[i]; k = (f.N - 1) * 2;                  // in pulses, one to each beat
      wet[n * 4] = f.P[k] + surface.ox; wet[n * 4 + 1] = f.P[k + 1] + surface.oy;
      wet[n * 4 + 2] = 4.5;
      wet[n * 4 + 3] = 0.02 * f.v / 25 * (0.5 + f.gait + 3 * f.dart + 2 * f.pet) * (0.5 + 0.5 * Math.sin(f.phase * 2));
      n++;
    }
    for (; n < DROPS; n++) wet[n * 4 + 3] = 0;
    surface.step(drag, calm || moved < 2 ? 0 : clamp(moved * 0.35, 4, 16) / 90, wet);
  }

  function drawRipples() {
    var i, r, p, rad, a;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.lineWidth = 1;
    for (i = ripples.length - 1; i >= 0; i--) {
      r = ripples[i]; p = (clock - r.t) / r.dur;
      if (p >= 1) { ripples.splice(i, 1); continue; }
      if (p < 0) continue;
      rad = r.max * (1 - Math.pow(1 - p, 3));
      a = r.a * Math.pow(1 - p, 1.6);
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
      ctx.globalAlpha = a * 0.4;
      ctx.strokeStyle = '#7fa39e';
      ctx.beginPath(); ctx.arc(r.x, r.y, rad + 1.6, 0, TAU); ctx.stroke();
    }
  }

  // very slow patches of lighter water, so the surface is never quite still
  function drawLight() {
    var b = light(), size = Math.max(W, H) * 0.62, i, x, y;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 0.09;
    for (i = 0; i < 4; i++) {
      x = W * (0.5 + 0.46 * Math.sin(clock * 0.021 * (1 + i * 0.23) + i * 2.1));
      y = H * (0.5 + 0.44 * Math.cos(clock * 0.017 * (1 + i * 0.31) + i * 1.3));
      ctx.drawImage(b, x - size / 2, y - size / 2, size, size);
    }
  }

  // the way out: a ripple that widens until the pond is only pale water
  function drawVeil() {
    var p = clamp((clock - leaving.t) / 0.95, 0, 1), e = p * p * (3 - 2 * p);
    var rad = leaving.r * e, col = 'rgba(' + (/photobooth\.html/.test(leaving.href) ? NIGHT : VEIL).join(',') + ',';
    var g = ctx.createRadialGradient(leaving.x, leaving.y, Math.max(0, rad - 170), leaving.x, leaving.y, Math.max(1, rad));
    g.addColorStop(0, col + '1)');
    g.addColorStop(1, col + '0)');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (p >= 1 && !leaving.gone) {
      leaving.gone = true;
      window.location.href = leaving.href;
    }
  }

  function frame(now) {
    var t = now / 1000, dt = Math.min(0.05, t - last || 0.016), i;
    window.requestAnimationFrame(frame);
    last = t;
    if (!typeReady) return;                          // nothing is shown before then
    clock += dt; turn = !turn;
    Ease.tick(t);

    for (i = 0; i < minnows.length; i++) minnows[i].step(clock, dt);
    for (i = 0; i < koi.length; i++) koi[i].step(clock, dt);
    jostle(dt);
    for (i = 0; i < pads.length; i++) pads[i].step(clock, dt);

    ptr.v *= Math.pow(0.02, dt);
    if (surface) tide = Math.min(tide + dt, 0.05);
    if (surface && !(Ease.rest && turn)) {
      // the waves move on at a steady sixty steps a second, whatever the screen's rate
      while (tide >= 1 / 60) { tide -= 1 / 60; stir(); }
      surface.draw(clock * (calm ? 0.35 : 1));
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (Ease.rest) shadows(); else drawLight();
    for (i = 0; i < minnows.length; i++) minnows[i].draw();
    for (i = 0; i < koi.length; i++) koi[i].draw();
    drawFood(dt);
    for (i = 0; i < pads.length; i++) pads[i].shade();
    for (i = 0; i < pads.length; i++) { pads[i].draw(); pads[i].carry(); }
    if (ripples.length) drawRipples();
    if (says.length) drawSays();
    if (leaving) drawVeil();
    // the pond is shown once it is painted and its typeface has arrived, so
    // the name and the pads are never seen in a stand-in face first
    if (!shown && typeReady) { shown = true; doc.documentElement.classList.remove('pond-wait'); }

    // a hand over a koi, since it can be stroked
    i = ptr.on && ptr.open && !leaving && !!overKoi(ptr.x, ptr.y);
    if (i !== hand) { hand = i; doc.body.style.cursor = hand ? 'pointer' : ''; }
  }

  /* ─── touch and cursor ─────────────────────────────────────────── */

  function point(e) {
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; ptr.t = clock;
    // over open water, or over something lying on it (a pad, or a page's own text)?
    ptr.open = e.target === doc.body || e.target === doc.documentElement;
  }

  window.addEventListener('pointermove', function (e) {
    var d = ptr.on ? Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) : 0;
    var now = e.timeStamp || 0, gap = clamp(now - ptr.at, 8, 200);
    ptr.at = now;
    ptr.v += (d / gap * 1000 - ptr.v) * 0.35;        // how fast it is moving, px a second
    point(e);
    ptr.run += d;
    if (ptr.run > 44 && !calm) {
      ptr.run = 0;
      // (with the wave field the cursor's wake is made in `stir`, not ring by ring)
      if (!surface || !surface.waves) ripple(ptr.x, ptr.y, 20 + Math.random() * 14, 1.7, 0.4);
    }
  }, { passive: true });

  // which koi, if any, is under this point
  function overKoi(x, y) {
    var best = null, near = Infinity, i, d;
    for (i = 0; i < koi.length; i++) {
      d = koi[i].span(x, y);
      if (d < koi[i].L * 0.1 && d < near) { near = d; best = koi[i]; }
    }
    return best;
  }

  // a click on a koi strokes it; a click on the water feeds them
  window.addEventListener('pointerdown', function (e) {
    var x = e.clientX, y = e.clientY, who = overKoi(x, y);
    point(e);
    if (!ptr.open || leaving) return;                // a pad is a way out, and a page's text is for reading
    if (who) { who.petted(x, y); return; }           // on a koi: a stroke
    feed(x, y);                                      // on the water: something to eat
    minnows.forEach(function (f) { if (Math.hypot(f.x - x, f.y - y) < 120) f.startle(x, y); });
  }, { passive: true });

  doc.documentElement.addEventListener('pointerleave', function () { ptr.on = false; });

  // On a phone the links to elsewhere sit behind one word, "socials": a tap
  // opens the list, and a tap anywhere else puts it away again.
  (function () {
    var box = doc.querySelector('.socials'), word = doc.querySelector('.socials-toggle');
    if (!box || !word) return;
    function set(open) {
      box.classList.toggle('is-open', open);
      word.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    word.addEventListener('click', function () { set(!box.classList.contains('is-open')); });
    window.addEventListener('pointerdown', function (e) { if (!box.contains(e.target)) set(false); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  })();

  function leave(href, x, y) {
    if (leaving) return;
    if (calm) { window.location.href = href; return; }
    leaving = {
      href: href, x: x, y: y, t: clock,
      r: Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)) + 180
    };
    ripple(x, y, leaving.r * 0.5, 1.5, 0.6);
    ripple(x, y, leaving.r * 0.7, 1.7, 0.4, 0.1);
    doc.documentElement.classList.add('is-leaving');
  }

  function wire() {
    pads.forEach(function (f) {
      var link = f.link;
      if (!link) return;
      link.addEventListener('pointerenter', function () { f.hot = true; });
      link.addEventListener('pointerleave', function () { f.hot = false; });
      link.addEventListener('focus', function () { f.hot = true; });
      link.addEventListener('blur', function () { f.hot = false; });
      link.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        // a keyboard "click" has no position: ripple from the pad itself
        var p = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : f;
        leave(link.href, p.x, p.y);
      });
    });
  }

  // coming back with the back button: the pond should be there again
  window.addEventListener('pageshow', function () {
    leaving = null;
    doc.documentElement.classList.remove('is-leaving');
    pads.forEach(function (f) { f.hot = false; });
  });

  /* ─── begin ────────────────────────────────────────────────────── */

  // (index.html has already hidden the plain page; say the pond has begun,
  // so it is not brought back, and show the pond once a frame is painted)
  doc.documentElement.setAttribute('data-pond', '');
  doc.documentElement.classList.add('pond-on');
  paintGrain();
  resize();
  Ease.on(dress);

  var pending = 0;
  window.addEventListener('resize', function () {
    window.clearTimeout(pending);
    pending = window.setTimeout(resize, 120);
  });

  // the characters are cached as sprites; redraw them once the font arrives
  if (doc.fonts && doc.fonts.load) {
    Promise.all([doc.fonts.load('400 11px "DM Mono"'), doc.fonts.load('500 14px "DM Mono"')]).then(function () {
      glyphs = {};
      everyKoi.concat(minnows).forEach(function (f) {
        f.shape.cells.forEach(function (g) { g.sprite = null; });
        f.shape.sheet = f.shape.whole = null;
      });
      everyPad.forEach(function (p) { p.wear(); });
      dress();                                       // and write the name again in its own face
      typeReady = true;
    }, function () { typeReady = true; });
    window.setTimeout(function () { typeReady = true; }, 2000);   // but do not wait for it for ever
  }

  window.requestAnimationFrame(frame);
})();
