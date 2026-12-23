'use strict';

/*
 * The light in the photo booth (pages/photobooth.html), in WebGL.
 *
 * You and your room, as the camera sees them. `kind` is the only filter: evenly
 * lit, a soft glow off the light parts, shadows that are never black. In the
 * tank it is all a little darker. With `night` the lights in the room are low,
 * with a soft pool of light round the person (`pool`, their outline blurred
 * away to nothing, so they never look cut out). In both, whatever is on the
 * sheet `behind` stands behind the person and in front of their room.
 *
 * Light.open(W, H) gives { canvas, ready(), size(w, h), outline(mask), draw(...) },
 * or null where there is no WebGL. W x H is a photo; `size` is how many pixels of
 * it are drawn.
 */
(function (win) {
  var doc = document;

  var SURFACE = [
    'precision highp float;',
    'uniform sampler2D pic, behind, mask, pool;',     // the camera's picture, what is behind the person, the person, the light round them
    'uniform vec2 res; uniform float fine;',
    'uniform vec4 fit;',                              // where the camera's picture lies on this one: x, y, width, height
    'uniform float you, known, night, gain;',         // how much of the camera shows; whether the outline is known yet; the dark room; how much light to add

    // the camera's picture in a kind light
    'vec3 kind(vec2 uv) {',
    '  vec3 c = texture2D(pic, uv).rgb, near = vec3(0.0), far = vec3(0.0);',
    '  for (int n = 0; n < 8; n++) {',
    '    vec2 d = vec2(cos(float(n) * 1.5708 + float(n / 4) * 0.7854), sin(float(n) * 1.5708 + float(n / 4) * 0.7854)) / fit.zw;',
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
    '  vec2 p = gl_FragCoord.xy / fine; p.y = res.y - p.y;',
    '  vec2 uv = p / res, off = abs(uv - 0.5) * 2.0;',
    '  vec4 swim = texture2D(behind, uv);',
    '  vec2 m = (vec2(res.x - p.x, p.y) - fit.xy) / fit.zw;',              // the camera sees it the other way round: this is a mirror
    '  vec3 face = you > 0.0 ? kind(m) : vec3(0.0);',
    '  float me = smoothstep(0.35, 0.8, texture2D(mask, m).a) * known * you;',

    // the tank: the room as it is, a little darker, and before there is a camera only dark water
    '  vec3 dim = mix(vec3(0.045, 0.06, 0.17), vec3(0.02, 0.025, 0.08), uv.y);',
    '  dim = mix(dim, pow(face, vec3(1.1)) * vec3(0.74, 0.75, 0.82) * (1.0 - 0.26 * smoothstep(0.7, 1.4, length(off))), you);',

    // the smiskis' room: the lights are low, but for a pool of light round the person
    '  float lit = 0.0;',
    '  for (int n = 0; n < 4; n++) lit += texture2D(pool, m + 0.05 * vec2(n < 2 ? -1.0 : 1.0, n == 0 || n == 2 ? -1.0 : 1.0)).a * 0.25;',
    '  lit = mix(0.6, smoothstep(0.0, 0.9, lit), known);',
    '  vec3 dusk = face * mix(vec3(0.5, 0.58, 0.63), vec3(0.97, 0.96, 0.93), lit);',
    '  dusk = mix(vec3(0.24, 0.31, 0.33), dusk, you);',
    '  vec3 col = mix(dim, dusk, night);',
    '  col = mix(col * (1.0 - swim.a) + swim.rgb, col, me);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function open(W, H) {
    var canvas = doc.createElement('canvas'), gl = null, ok = false, s = { canvas: canvas };
    var surface, U = {}, pic, behindTex, maskTex, poolTex, seen = -1, fine = 1, empty = true;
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
    function use(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
    function shape() { gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform1f(U.fine, canvas.width / W); }
    function build() {
      var fine = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!fine || !fine.precision) return false;
      surface = program(SURFACE, ['pic', 'behind', 'mask', 'pool', 'res', 'fine', 'fit', 'you', 'known', 'night', 'gain'], U);
      if (!surface) return false;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      pic = texture(gl.LINEAR, 1, 1, new Uint8Array(4)); seen = -1;
      behindTex = texture(gl.LINEAR, 1, 1, new Uint8Array(4)); empty = true;
      maskTex = texture(gl.LINEAR, 1, 1, new Uint8Array(4));                         // nobody yet
      poolTex = texture(gl.LINEAR, 1, 1, new Uint8Array(4));
      gl.useProgram(surface);
      gl.uniform1i(U.pic, 0); gl.uniform1i(U.behind, 1); gl.uniform1i(U.mask, 2); gl.uniform1i(U.pool, 3);
      gl.uniform2f(U.res, W, H);
      shape();
      return true;
    }

    ok = build();
    if (!ok) return null;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ok = false; });
    canvas.addEventListener('webglcontextrestored', function () { ok = build(); });

    s.ready = function () { return ok; };
    s.size = function (w, h) { canvas.width = w; canvas.height = h; if (ok) shape(); };

    /* a new outline: a canvas whose alpha is the person, as the camera sees them */
    s.outline = function (mask) {
      if (!ok) return;
      use(2, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      var from = mask;                               // shrunk to almost nothing, by halves, which blurs it
      small.forEach(function (c) {
        var g = c.getContext('2d');
        g.globalCompositeOperation = 'copy';
        g.imageSmoothingQuality = 'high';
        g.drawImage(from, 0, 0, c.width, c.height);
        from = c;
      });
      use(3, poolTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    };

    /* `video` is the camera, or null, `behind` a canvas with what goes behind the
       person, or null; `fit` is where the camera's picture lies on a photo */
    s.draw = function (video, behind, fit, you, known, night, gain) {
      if (!ok) return;
      if (video && video.currentTime !== seen) {     // it has a new picture only every other time
        seen = video.currentTime;
        use(0, pic);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      }
      use(1, behindTex);
      if (behind) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, behind);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      } else if (!empty) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      empty = !behind;
      use(0, pic); use(2, maskTex); use(3, poolTex);
      gl.uniform4f(U.fit, fit.x, fit.y, fit.w, fit.h);
      gl.uniform1f(U.you, you); gl.uniform1f(U.known, known); gl.uniform1f(U.night, night); gl.uniform1f(U.gain, gain);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return s;
  }

  win.Light = { open: open };
})(window);
