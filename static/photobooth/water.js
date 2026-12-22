'use strict';

/*
 * The water in the photo booth (pages/photobooth.html), in WebGL.
 *
 * What the camera sees, room and all, is a reflection lying on the pond.
 * SURFACE puts it together from the bottom up: the bare water, the koi
 * swimming in it, and the reflection, which thins out into bare water at the
 * edges and where a koi is under it. `kind` is the only filter on it: evenly
 * lit, a soft glow off the light parts, shadows that are never black. The
 * surface bends all of it, slowly: a long swell, and real waves where a hand
 * or a koi's tail moves. The water is the home page's (js/pond.js: SURFACE,
 * WAVES).
 *
 * With `night` (and `snow`, which is a bluer, lighter evening) there is no water: the lights in the room are low, with a soft
 * pool of light round the person (`pool`, their outline blurred away to
 * nothing, so they never look cut out), and whatever is on the koi's sheet
 * stands behind them.
 *
 * Water.open(wash, W, H) gives { canvas, ready(), step(drops), outline(mask),
 * draw(...) }, or null where there is no WebGL.
 */
(function (win) {
  var doc = document;

  var SURFACE = [
    'precision highp float;',
    'uniform sampler2D pic, koi, wash, slope, mask, pool;', // the camera's picture, the koi, bare water, how the waves tilt, the person, the light round them
    'uniform vec2 res;',
    'uniform vec4 fit;',                              // where the camera's picture lies on this one: x, y, width, height
    'uniform float t, you, known, night, snow, gain;', // seconds; how much of the camera shows; whether the outline is known yet; the dark room; and whether that is the snowy one; how much light to add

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
    'float height(vec2 p, vec2 w) {',
    '  vec2 a = vec2(dot(p, vec2(0.34, 0.94)), dot(p, vec2(0.94, -0.34))) + w;',
    '  vec2 b = vec2(dot(p, vec2(-0.5, 0.87)), dot(p, vec2(0.87, 0.5))) + w * 0.6;',
    '  return noise(vec2(a.x / 120.0 - t * 0.09, a.y / 230.0 + t * 0.02))',
    '       + 0.45 * noise(vec2(b.x / 52.0 - t * 0.15, b.y / 104.0 - t * 0.03) + 31.7);',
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
    // the camera's picture in a kind light
    'vec3 kind(vec2 uv) {',
    '  vec3 c = texture2D(pic, uv).rgb, near = vec3(0.0), far = vec3(0.0);',
    '  for (int n = 0; n < 8; n++) {',
    '    vec2 d = vec2(cos(float(n) * 1.5708 + float(n / 4) * 0.7854), sin(float(n) * 1.5708 + float(n / 4) * 0.7854)) / res;',
    '    near += texture2D(pic, uv + d * 3.5).rgb;',
    '    far += texture2D(pic, uv + d * (n < 4 ? 13.0 : 26.0)).rgb;',
    '  }',
    '  near /= 8.0; far /= 8.0;',
    '  c = mix(c, near, 0.3) * gain;',
    '  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - 0.3 * smoothstep(0.35, 1.0, far * gain));',          // the glow
    '  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.08);',
    '  c = pow(clamp(c, 0.0, 1.0), vec3(0.88, 0.9, 0.91));',
    '  return mix(vec3(0.105, 0.115, 0.14), vec3(1.0, 0.988, 0.968), c);',
    '}',

    'void main() {',
    '  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);',
    '  vec2 w = 46.0 * vec2(noise(p / 430.0 + vec2(0.0, t * 0.03)), noise(p / 430.0 + vec2(5.2, -t * 0.025)));',
    '  float h = height(p, w), day = 1.0 - night;',
    '  vec2 g = (vec2(height(p + vec2(2.0, 0.0), w), height(p + vec2(0.0, 2.0), w)) - h) * 25.0;',
    '  vec2 r = (texture2D(slope, p / res).rg - 128.0 / 255.0) * 9.0;',

    // the middle, where a face is, lies nearly still; the water moves more toward the edge
    '  vec2 off = abs(p / res - 0.5) * 2.0;',
    '  float rim = smoothstep(0.35, 1.05, length(off * vec2(0.92, 0.95)));',
    '  vec2 bend = (g * mix(6.0, mix(2.2, 11.0, rim), you) + r * 8.0) * day;',
    '  vec2 uv = (p + bend) / res;',

    // the pond, and what swims in it
    '  vec3 pond = texture2D(wash, uv).rgb;',
    '  vec4 swim = texture2D(koi, (p + bend * 0.7) / res);',
    '  vec3 face = kind(uv);',
    '  float lies = you * (0.96 - 0.62 * rim * rim) * (1.0 - 0.84 * swim.a);',
    '  vec3 col = mix(pond * (1.0 - swim.a) + swim.rgb, face, lies);',

    // the other booth: the lights are low, but for a pool of light round the person
    '  vec2 m = (vec2(res.x - p.x, p.y) - fit.xy) / fit.zw;',              // the mask is not mirrored; the picture is
    '  float me = smoothstep(0.35, 0.8, texture2D(mask, m).a) * known;',
    '  float lit = 0.0;',
    '  for (int n = 0; n < 4; n++) lit += texture2D(pool, m + 0.05 * vec2(n < 2 ? -1.0 : 1.0, n == 0 || n == 2 ? -1.0 : 1.0)).a * 0.25;',
    '  lit = mix(0.6, smoothstep(0.0, 0.9, lit), known);',
    '  vec3 dusk = face * mix(mix(vec3(0.5, 0.58, 0.63), vec3(0.59, 0.67, 0.82), snow), mix(vec3(0.97, 0.96, 0.93), vec3(1.02, 0.975, 0.92), snow), lit);',
    '  dusk = mix(mix(vec3(0.24, 0.31, 0.33), vec3(0.42, 0.5, 0.63), snow), dusk, you);',
    '  col = mix(col, mix(dusk * (1.0 - swim.a) + swim.rgb, dusk, me * you), night);',

    // light on the water, lightest where a face is
    '  float wet = mix(1.0, 0.35 + 0.65 * rim, you) * day;',
    '  col += (dot(g, vec2(0.7, -0.7)) * 0.02 + dot(r, vec2(0.7, -0.7)) * 0.07) * wet;',
    '  float ruffle = 0.3 + 0.7 * smoothstep(-0.25, 0.3, noise(p / 380.0 + vec2(t * 0.02, 3.7)));',
    '  float net = (web((p + w * 1.4 + r * 12.0) * vec2(0.014, 0.0185), t * 0.22 + 23.0) - 0.2) * ruffle * 0.11;',
    '  net *= wet;',
    '  col += net * (net > 0.0 ? vec3(1.0, 0.98, 0.9) : vec3(1.3, 0.9, 0.85));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* the waves: see js/pond.js for how a height is kept in two bytes */
  var PACKING = [
    'precision highp float;',
    'uniform sampler2D state;',
    'uniform vec2 cell;',
    'float level(vec2 b) { return (b.x + b.y / 255.0) * 2.0 - 1.0; }',
    'vec2 bytes(float h) { h = clamp(h * 0.5 + 0.5, 0.0, 1.0) * 255.0; return vec2(floor(h) / 255.0, fract(h)); }',
    'float at(vec2 uv) { return level(texture2D(state, uv).rg); }'
  ].join('\n');

  var WAVES = PACKING + '\n' + [
    'uniform vec2 size;',
    'uniform vec4 drops[16];',                        // what touched the water: x, y, radius, strength
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy * cell;',
    '  vec4 s = texture2D(state, uv);',
    '  float now = level(s.rg), was = level(s.ba);',
    '  float round = at(uv + vec2(cell.x, 0.0)) + at(uv - vec2(cell.x, 0.0)) + at(uv + vec2(0.0, cell.y)) + at(uv - vec2(0.0, cell.y));',
    '  float next = (round * 0.5 - was) * 0.982;',
    '  vec2 p = uv * size;',
    '  for (int n = 0; n < 16; n++) {',
    '    vec4 o = drops[n];',
    '    if (o.w == 0.0) continue;',
    '    vec2 q = p - o.xy;',
    '    next -= o.w * exp(-dot(q, q) / (o.z * o.z));',
    '  }',
    '  gl_FragColor = vec4(bytes(next), s.rg);',
    '}'
  ].join('\n');

  var SLOPES = PACKING + '\n' + [
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy * cell;',
    '  vec2 c = cell * 2.0;',
    '  vec2 g = vec2(at(uv + vec2(c.x, 0.0)) - at(uv - vec2(c.x, 0.0)), at(uv + vec2(0.0, c.y)) - at(uv - vec2(0.0, c.y)));',
    '  gl_FragColor = vec4(clamp(g * 3.0, -1.0, 0.99) * 0.5 + 128.0 / 255.0, 0.0, 1.0);',
    '}'
  ].join('\n');

  function open(wash, W, H) {
    var canvas = doc.createElement('canvas'), gl = null, ok = false, s = { canvas: canvas };
    var surface, waves, slopes, U = {}, S = {}, G = {};
    var pic, koiTex, washTex, maskTex, poolTex, field, tilt, cur;
    var gw = Math.round(W / 4), gh = Math.round(H / 4);        // a square of the wave grid is 4 pixels
    var small = [96, 48, 24, 12, 7].map(function (n) { var c = doc.createElement('canvas'); c.width = c.height = n; return c; });
    canvas.width = W; canvas.height = H;
    try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false }); }
    catch (e) { gl = null; }
    if (!gl) return null;

    function program(src, names, into) {
      function shader(type, text) {
        var sh = gl.createShader(type);
        gl.shaderSource(sh, text);
        gl.compileShader(sh);
        return sh;
      }
      var pr = gl.createProgram();
      gl.attachShader(pr, shader(gl.VERTEX_SHADER, 'attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }'));
      gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, src));
      gl.bindAttribLocation(pr, 0, 'at');
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
      names.forEach(function (n) { into[n] = gl.getUniformLocation(pr, n); });
      return pr;
    }
    function texture(filter, w, h, bytes) {
      var x = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes || null);
      return x;
    }
    function target(filter, w, h, bytes) {
      var o = { tex: texture(filter, w, h, bytes), fbo: gl.createFramebuffer() };
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0);
      return o;
    }
    function use(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
    function run(fbo, w, h) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function build() {
      var fine = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT), flat = new Uint8Array(gw * gh * 4), i;
      if (!fine || !fine.precision) return false;
      surface = program(SURFACE, ['pic', 'koi', 'wash', 'slope', 'mask', 'pool', 'res', 'fit', 't', 'you', 'known', 'night', 'snow', 'gain'], U);
      waves = program(WAVES, ['state', 'cell', 'size', 'drops'], S);
      slopes = program(SLOPES, ['state', 'cell'], G);
      if (!surface || !waves || !slopes) return false;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      pic = texture(gl.LINEAR);
      koiTex = texture(gl.LINEAR);
      for (i = 0; i < flat.length; i += 2) { flat[i] = 127; flat[i + 1] = 128; }     // level water
      field = [target(gl.NEAREST, gw, gh, flat), target(gl.NEAREST, gw, gh, flat)];
      tilt = target(gl.LINEAR, gw, gh, flat);
      cur = 0;
      maskTex = texture(gl.LINEAR, 1, 1, new Uint8Array(4));                         // nobody yet
      poolTex = texture(gl.LINEAR, 1, 1, new Uint8Array(4));
      washTex = texture(gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wash);

      gl.useProgram(surface);
      gl.uniform1i(U.pic, 0); gl.uniform1i(U.koi, 1); gl.uniform1i(U.wash, 2); gl.uniform1i(U.slope, 3); gl.uniform1i(U.mask, 5); gl.uniform1i(U.pool, 6);
      gl.uniform2f(U.res, W, H);
      gl.useProgram(waves);
      gl.uniform1i(S.state, 4); gl.uniform2f(S.cell, 1 / gw, 1 / gh); gl.uniform2f(S.size, W, H);
      gl.useProgram(slopes);
      gl.uniform1i(G.state, 4); gl.uniform2f(G.cell, 1 / gw, 1 / gh);
      return true;
    }

    ok = build();
    if (!ok) return null;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ok = false; });
    canvas.addEventListener('webglcontextrestored', function () { ok = build(); });

    s.ready = function () { return ok; };

    /* one step of the waves; `drops` is 16 lots of x, y, radius, strength */
    s.step = function (drops) {
      if (!ok) return;
      gl.useProgram(waves);
      use(4, field[cur].tex);
      gl.uniform4fv(S.drops, drops);
      run(field[1 - cur].fbo, gw, gh);
      cur = 1 - cur;
    };

    /* a new outline: a canvas whose alpha is the person, as the camera sees them */
    s.outline = function (mask) {
      if (!ok) return;
      use(5, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      var from = mask;                               // shrunk to almost nothing, by halves, which blurs it
      small.forEach(function (c) {
        var g = c.getContext('2d');
        g.globalCompositeOperation = 'copy';
        g.imageSmoothingQuality = 'high';
        g.drawImage(from, 0, 0, c.width, c.height);
        from = c;
      });
      use(6, poolTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    };

    /* `under` is a W x H canvas holding the camera's picture, `koi` one with
       the fish on it; `fit` is where the camera's picture was laid */
    s.draw = function (under, koi, fit, t, you, known, night, snow, gain) {
      if (!ok) return;
      gl.useProgram(slopes);
      use(4, field[cur].tex);
      run(tilt.fbo, gw, gh);

      use(0, pic);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, under);
      use(1, koiTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, koi);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

      gl.useProgram(surface);
      use(2, washTex); use(3, tilt.tex); use(5, maskTex); use(6, poolTex);
      gl.uniform4f(U.fit, fit.x, fit.y, fit.w, fit.h);
      gl.uniform1f(U.t, t); gl.uniform1f(U.you, you); gl.uniform1f(U.known, known); gl.uniform1f(U.night, night); gl.uniform1f(U.snow, snow); gl.uniform1f(U.gain, gain);
      run(null, W, H);
    };
    return s;
  }

  win.Water = { open: open };
})(window);
