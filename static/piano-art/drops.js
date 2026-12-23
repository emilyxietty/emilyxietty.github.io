/*
 * The water the hands play in. hands.js (the "hands" sound) says where things
 * touch the water, and this file is what the water does about it. It covers
 * the page only while the hands are the sound, over the piano's own sheet.
 *
 *   hit    a drop lands: a dent that rolls outward as rings, and a little of
 *          the note's colour, which billows out and hangs in the water
 *   hum    something goes on ringing at a place, as a singing bowl does: rings
 *          keep coming, closer together the higher the note. where the rings
 *          of two notes meet they cross, so a chord has a pattern of its own
 *   press  something moves through the water and leaves a wake
 *
 * Three small programs run on the graphics card. WAVE moves the height of the
 * water on by the wave equation, on a grid of 3px squares. DYE carries the
 * colour along on slow currents, and lets it spread and thin. WATER draws the
 * page: whatever lies under the surface (`under`, a canvas hands.js paints the
 * pond's floor and the hands on) is bent by the waves,
 * stained by the colour and lit by the same net of light as the pond.
 *
 * Without WebGL 2 `open` returns null and hands.js draws rings in pen.
 */
(function () {
  'use strict';

  var P = window.Pond;
  if (!P) return;

  var CELL = 3, STEP = 1 / 120, SPEED = 0.35;         // SPEED is the square of the squares a wave crosses in a step
  var PACE = Math.sqrt(SPEED) * CELL / STEP;          // and so this many px a second
  var MOST = 26, BLOOMS = 8;

  var HEAD = [
    '#version 300 es',
    'precision highp float;',
    'precision highp sampler2D;',
    'uniform vec2 size;',                             /* the page, in css px. everything is in these, from the top left */
    'uniform float t;'
  ].join('\n') + '\n';

  var NOISE = [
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
    '}'
  ].join('\n') + '\n';

  /* red is the height now, green the height a step ago */
  var WAVE = HEAD + [
    'uniform sampler2D was;',
    'uniform vec4 at[' + MOST + '];',                 /* what is touching the water: x, y, how wide, how hard */
    'uniform int count;',
    'out vec4 o;',
    'void main() {',
    '  ivec2 i = ivec2(gl_FragCoord.xy), top = textureSize(was, 0) - 1;',
    '  vec2 s = texelFetch(was, i, 0).rg, p = gl_FragCoord.xy * ' + CELL + '.0;',
    '  float round = texelFetch(was, min(i + ivec2(1, 0), top), 0).r + texelFetch(was, max(i - ivec2(1, 0), ivec2(0)), 0).r',
    '              + texelFetch(was, min(i + ivec2(0, 1), top), 0).r + texelFetch(was, max(i - ivec2(0, 1), ivec2(0)), 0).r;',
    /* it dies away slowly, and at once by the edges of the page, so nothing comes back from them */
    '  vec2 e = min(p, size - p);',
    '  float keep = 1.0 - 0.011 - 0.16 * (1.0 - smoothstep(0.0, 60.0, min(e.x, e.y)));',
    '  float h = s.r + (s.r - s.g) * keep + ' + SPEED + ' * (round - 4.0 * s.r);',
    '  for (int n = 0; n < count; n++) {',
    '    vec2 q = p - at[n].xy;',
    '    h += at[n].w * exp(-dot(q, q) / (at[n].z * at[n].z));',
    '  }',
    '  o = vec4(clamp(h * 0.9995, -4.0, 4.0), s.r, 0.0, 1.0);',
    '}'
  ].join('\n');

  /* rgb is how much of each light the colour in the water keeps back; alpha how much colour there is */
  var DYE = HEAD + NOISE + [
    'uniform sampler2D was;',
    'uniform float dt;',
    'uniform vec4 at[' + MOST + '];',                 /* colour coming in: x, y, how wide, how much */
    'uniform vec3 tint[' + MOST + '];',
    'uniform int count;',
    'uniform vec4 bloom[' + BLOOMS + '];',            /* drops still opening: x, y, how wide, how fast */
    'out vec4 o;',
    'float flow(vec2 p) {',
    '  return noise(p / 150.0 + vec2(t * 0.05, -t * 0.03)) * 150.0 * 14.0',
    '       + noise(p / 46.0 + vec2(-t * 0.1, t * 0.08) + 7.0) * 46.0 * 13.0;',
    '}',
    'void main() {',
    '  vec2 p = gl_FragCoord.xy * ' + CELL + '.0, px = 1.0 / vec2(textureSize(was, 0));',
    '  float f = flow(p);',
    '  vec2 v = vec2(flow(p + vec2(0.0, 2.0)) - f, f - flow(p + vec2(2.0, 0.0))) * 0.5;',
    '  for (int n = 0; n < ' + BLOOMS + '; n++) {',
    '    if (bloom[n].w == 0.0) continue;',
    '    vec2 q = (p - bloom[n].xy) / bloom[n].z;',
    '    v += q * exp(-dot(q, q)) * bloom[n].w * (1.0 + 1.6 * noise(q * 2.6 + bloom[n].xy));',
    '  }',
    '  vec2 uv = (p - v * dt) / size;',
    '  vec4 d = texture(was, uv);',
    '  vec4 near = texture(was, uv + vec2(px.x, 0.0)) + texture(was, uv - vec2(px.x, 0.0)) + texture(was, uv + vec2(0.0, px.y)) + texture(was, uv - vec2(0.0, px.y));',
    '  d = mix(d, near * 0.25, 0.05) * exp(-dt / 1.9);',      // gone in a few seconds, before it can pile up
    '  d *= max(0.0, 1.0 - 0.02 * dt / max(d.a, 0.02));',       // and the last thin veil of it sooner still
    '  for (int n = 0; n < count; n++) {',
    '    vec2 q = (p - at[n].xy) / at[n].z;',
    '    float r = length(q) * (1.0 + 0.55 * noise(p / (at[n].z * 0.8) + at[n].xy + t));',
    '    float a = at[n].w * exp(-r * r);',
    /* new colour pushes the old aside: mixed half and half, two notes make mud */
    '    d = d * (1.0 - min(0.8, a * 2.2)) + vec4(tint[n], 1.0) * a;',
    '  }',
    '  o = min(d, vec4(3.0));',
    '}'
  ].join('\n');

  var WATER = HEAD + NOISE + [
    'uniform sampler2D wave, dye, under;',
    'uniform float px;',                              /* device px to a css px */
    'out vec4 o;',
    'float height(vec2 p, vec2 w) {',
    '  vec2 a = vec2(dot(p, vec2(0.34, 0.94)), dot(p, vec2(0.94, -0.34))) + w;',
    '  vec2 b = vec2(dot(p, vec2(-0.5, 0.87)), dot(p, vec2(0.87, 0.5))) + w * 0.6;',
    '  return noise(vec2(a.x / 120.0 - t * 0.14, a.y / 230.0 + t * 0.03))',
    '       + 0.45 * noise(vec2(b.x / 52.0 - t * 0.24, b.y / 104.0 - t * 0.05) + 31.7);',
    '}',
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
    'float lift(vec2 p) { return texture(wave, p / size).r; }',
    'void main() {',
    '  vec2 p = vec2(gl_FragCoord.x / px, size.y - gl_FragCoord.y / px);',
    '  vec2 w = 60.0 * vec2(noise(p / 430.0 + vec2(0.0, t * 0.05)), noise(p / 430.0 + vec2(5.2, -t * 0.04)));',
    '  float h = height(p, w);',
    '  vec2 g = (vec2(height(p + vec2(2.0, 0.0), w), height(p + vec2(0.0, 2.0), w)) - h) * 25.0;',
    /* the slope of the waves, and how sharply they curve */
    '  float c = lift(p), l = lift(p - vec2(4.0, 0.0)), r = lift(p + vec2(4.0, 0.0)), u = lift(p - vec2(0.0, 4.0)), d = lift(p + vec2(0.0, 4.0));',
    '  vec2 s = vec2(r - l, d - u) * 1.5;',
    '  s = s / (1.0 + length(s) * 0.7);',
    '  float bend = clamp((l + r + u + d - 4.0 * c) * 1.6, -1.0, 1.0);',

    '  vec2 off = g * 5.0 + s * 26.0;',
    '  vec3 col = texture(under, (p + off) / size).rgb;',

    /* the colour in the water: it holds light back, as a wash does, and is deepest at its edge */
    '  vec2 q = p + g * 6.0 + s * 14.0;',
    '  vec4 k = texture(dye, q / size);',
    '  vec2 rim = vec2(texture(dye, (q + vec2(5.0, 0.0)) / size).a - texture(dye, (q - vec2(5.0, 0.0)) / size).a,',
    '                  texture(dye, (q + vec2(0.0, 5.0)) / size).a - texture(dye, (q - vec2(0.0, 5.0)) / size).a);',
    '  float grainy = 1.0 + 0.35 * noise(q / 9.0) + 0.3 * noise(q / 31.0 + 4.0);',
    /* however much gathers in one place it stays a thin wash, and words can be read over it */
    '  vec3 pure = k.rgb / max(k.a, 0.001);',
    '  float much = 0.7 * (1.0 - exp(-k.a * 1.7 * grainy));',
    '  col *= exp(-pure * much * (1.0 + 0.45 * smoothstep(0.03, 0.3, length(rim))));',
    '  col = mix(col, exp(-pure), 0.4 * much);',      // partly its own colour, or the water greens a yellow

    /* light: the net on the floor, gathered under each crest and thinned under each trough, and the sky on the slopes */
    '  float ruffle = 0.4 + 0.6 * smoothstep(-0.25, 0.3, noise(p / 380.0 + vec2(t * 0.04, 3.7)));',
    '  float net = (web((p + w * 1.4 + g * 9.0 + s * 22.0) * vec2(0.019, 0.025), t * 0.32 + 23.0) - 0.2) * ruffle * 0.2;',
    '  vec2 e = p / 340.0 + w / 300.0;',
    '  float cloud = noise(e + vec2(t * 0.04, -t * 0.03)) + 0.5 * noise(e * 2.1 + vec2(-t * 0.05, t * 0.04) + 9.0);',
    '  float sun = dot(s, vec2(0.7, 0.7));',
    '  float shade = dot(g, vec2(0.7, -0.7)) * 0.05 + net + cloud * 0.12 - bend * 0.3 + sun * 0.3;',
    '  float a = clamp(abs(shade), 0.0, 0.6);',
    '  col = mix(col, shade > 0.0 ? vec3(1.0, 0.988, 0.94) : vec3(0.27, 0.47, 0.52), a);',
    '  col += vec3(1.0, 0.99, 0.95) * pow(clamp(sun * 1.5, 0.0, 1.0), 4.0) * 0.4;',     /* a glint on the steepest */
    '  o = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* what a colour keeps back of red, green and blue: a dark one is thinned, so none is a stain */
  function holds(c) {
    var a = c.map(function (v) { return -Math.log(P.clamp(v / 255, 0.03, 0.99)); }), m = Math.max(a[0], a[1], a[2], 0.01);
    return a.map(function (v) { return v * Math.min(1, 1.15 / m); });
  }

  P.openWater = function () {
    var c = document.createElement('canvas'), gl = null, ok = false, made = {}, wave, dye, cur = { wave: 0, dye: 0 }, pic, gw = 0, gh = 0, W = 0, H = 0, px = 1;
    var under = document.createElement('canvas'), self = { canvas: c, under: under, scale: 1 }, wide = 1;
    var hits = [], hums = {}, presses = [], inks = [], opening = [], owed = 0;
    var at = new Float32Array(MOST * 4), tints = new Float32Array(MOST * 3), blooms = new Float32Array(BLOOMS * 4);
    try { gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return null;
    window.Ease.soft(gl);

    function program(src, names) {
      var p = gl.createProgram(), good = true, u = {};
      [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, src]].forEach(function (s) {
        var sh = gl.createShader(s[0]);
        gl.shaderSource(sh, s[1]); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { good = false; if (window.console) console.warn('the water would not start', gl.getShaderInfoLog(sh)); }
        gl.attachShader(p, sh);
      });
      gl.bindAttribLocation(p, 0, 'a');
      if (good) gl.linkProgram(p);
      if (!good || !gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
      return { p: p, u: u };
    }
    function texture() {
      var x = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, x);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
        .forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k[0], k[1]); });
      return x;
    }
    function pair() { return [0, 1].map(function () { return { x: texture(), f: gl.createFramebuffer() }; }); }

    function build() {
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return false;
      made.wave = program(WAVE, ['size', 'was', 'at', 'count']);
      made.dye = made.wave && program(DYE, ['size', 't', 'was', 'dt', 'at', 'tint', 'count', 'bloom']);
      made.water = made.dye && program(WATER, ['size', 't', 'wave', 'dye', 'under', 'px']);
      if (!made.water) return false;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.BLEND);
      wave = pair(); dye = pair(); pic = texture();
      gw = gh = 0;
      return true;
    }
    ok = build();
    if (!ok) return null;
    c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ok = false; });
    c.addEventListener('webglcontextrestored', function () { ok = build(); W = 0; });
    window.Ease.on(function () { if (W) sharpen(); });

    /* smaller where the computer is slow: see js/ease.js */
    function sharpen() {
      px = Math.min(window.devicePixelRatio || 1, 1.5) * window.Ease.water;
      c.width = Math.round(W * px); c.height = Math.round(H * px);
    }

    function fit() {
      var z = P.size();
      if (z.W === W && z.H === H) return;
      W = z.W; H = z.H;
      wide = P.clamp(W / 1000, 0.45, 1.15);           // how far colour spreads: less on a small page, or it all runs together
      self.scale = Math.min(1, 1600 / W);
      sharpen();
      under.width = Math.ceil(W * self.scale); under.height = Math.ceil(H * self.scale);
      gw = Math.ceil(W / CELL); gh = Math.ceil(H / CELL);
      wave.concat(dye).forEach(function (o) {
        gl.bindTexture(gl.TEXTURE_2D, o.x);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, o.f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.x, 0);
        gl.clearColor(0, 0, 0, 1);
        if (dye.indexOf(o) >= 0) gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      });
    }

    function use(m, t) {
      gl.useProgram(m.p);
      /* the grid is whole squares, so it reaches a little past the page */
      gl.uniform2f(m.u.size, m === made.water ? W : gw * CELL, m === made.water ? H : gh * CELL);
      if (m.u.t) gl.uniform1f(m.u.t, t);
    }
    function bind(n, x, where) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(where, n); }
    function put(n, x, y, r, s) { at[n * 4] = x; at[n * 4 + 1] = y; at[n * 4 + 2] = r; at[n * 4 + 3] = s; }

    /* a drop: how wide it is, how hard it lands, its colour and how much of that it carries */
    self.hit = function (x, y, r, hard, col, much) {
      hits.push({ x: x, y: y, r: r, hard: hard, age: 0, tint: col && holds(col), much: much || 0, left: 0.16 });
      if (hits.length > 12) hits.shift();
      if (much > 0.2) { opening.push({ x: x, y: y, r: r * 8 * wide, age: 0, by: 430 * wide * Math.min(1.2, much) }); if (opening.length > BLOOMS) opening.shift(); }
    };
    /* go on ringing here, this strongly (0 to 1) for this note, letting out `much` of its colour. call it every frame; when it is not called it fades */
    self.hum = function (id, x, y, loud, midi, col, much) {
      var q = hums[id] || (hums[id] = { x: x, y: y, loud: 0, turn: 0 });
      q.x = x; q.y = y; q.want = loud; q.tint = holds(col); q.much = much == null ? 1 : much;
      q.long = 88 * Math.pow(2, -(midi - 40) / 24);      // from crest to crest
    };
    /* a touch of colour and nothing else, for one frame: a brush */
    self.ink = function (x, y, r, much, col) { if (inks.length < 14) inks.push([x, y, r, much, holds(col)]); };
    self.press = function (x, y, r, hard) { if (presses.length < 10) presses.push([x, y, r, hard]); };

    function ripple() {
      var n = 0, k;
      hits.forEach(function (h) {
        if (h.age < 0.09 && n < MOST) put(n++, h.x, h.y, Math.max(h.r, CELL * 1.6), -h.hard * Math.sin(Math.PI * h.age / 0.09) * 0.16);
        h.age += STEP;
      });
      for (k in hums) {
        var q = hums[k];
        q.turn += STEP * PACE / q.long * Math.PI * 2;
        if (q.loud > 0.01 && n < MOST) put(n++, q.x, q.y, Math.max(q.long * 0.24, CELL * 1.7), Math.sin(q.turn) * q.loud * 0.13 * Math.sqrt(30 / q.long));
      }
      presses.forEach(function (p) { if (n < MOST) put(n++, p[0], p[1], p[2], -p[3] * 0.02); });
      use(made.wave);
      gl.uniform1i(made.wave.u.count, n);
      gl.uniform4fv(made.wave.u.at, at);
      bind(0, wave[cur.wave].x, made.wave.u.was);
      cur.wave = 1 - cur.wave;
      gl.bindFramebuffer(gl.FRAMEBUFFER, wave[cur.wave].f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function stain(t, dt) {
      var n = 0, k, i, o;
      function add(x, y, r, a, tint) { if (n < MOST) { put(n, x, y, r, a); tints.set(tint, n * 3); n++; } }
      hits.forEach(function (h) {
        if (h.much > 0 && h.left > 0) { add(h.x, h.y, h.r * 3.6 * wide, h.much * Math.min(dt, h.left) / 0.16, h.tint); h.left -= dt; }
      });
      hits = hits.filter(function (h) { return h.age < 0.09 || h.much > 0 && h.left > 0; });
      inks.forEach(function (q) { add(q[0], q[1], q[2], q[3], q[4]); });
      inks = [];
      for (k in hums) {
        var q = hums[k];
        q.loud += (q.want - q.loud) * (1 - Math.exp(-dt / 0.12));
        q.want = 0;
        if (q.loud > 0.02 && q.much > 0) add(q.x, q.y, 62 * wide, q.loud * q.much * dt * 0.7, q.tint);
        if (q.loud <= 0.02) delete hums[k];
      }
      opening.forEach(function (b) { b.age += dt; });
      opening = opening.filter(function (b) { return b.age < 1.6; });
      for (i = 0; i < BLOOMS; i++) {
        o = opening[i];
        blooms.set(o ? [o.x, o.y, o.r * (1 + o.age * 1.3), o.by * Math.pow(1 - o.age / 1.6, 2)] : [0, 0, 1, 0], i * 4);
      }
      use(made.dye, t);
      gl.uniform1f(made.dye.u.dt, dt);
      gl.uniform1i(made.dye.u.count, n);
      gl.uniform4fv(made.dye.u.at, at);
      gl.uniform3fv(made.dye.u.tint, tints);
      gl.uniform4fv(made.dye.u.bloom, blooms);
      bind(0, dye[cur.dye].x, made.dye.u.was);
      cur.dye = 1 - cur.dye;
      gl.bindFramebuffer(gl.FRAMEBUFFER, dye[cur.dye].f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    /* before `under` is painted, in case the page has changed its size; then `draw` */
    self.ready = function () { if (ok) fit(); return ok && W > 0; };
    self.draw = function (t, dt) {
      var n = 0;
      if (!ok) return;
      gl.viewport(0, 0, gw, gh);
      owed = Math.min(owed + dt, STEP * 7);
      while (owed >= STEP && n++ < 7) { ripple(); owed -= STEP; }
      presses = [];
      stain(t, Math.max(dt, 0.001));

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, c.width, c.height);
      use(made.water, t);
      gl.uniform1f(made.water.u.px, c.height / H);
      bind(0, wave[cur.wave].x, made.water.u.wave);
      bind(1, dye[cur.dye].x, made.water.u.dye);
      bind(2, pic, made.water.u.under);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, under);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return self;
  };
})();
