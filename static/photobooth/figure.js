'use strict';

/*
 * A smiski in the round. smiski.js says where the joints are; this puts a
 * small solid body on them and lights it: rounds and tapering limbs that melt
 * into one another (a distance field, walked through by a WebGL shader), in
 * soft pale vinyl with the light above on the left.
 *
 * Figure.draw(kit, w, h, k, flip) paints one on a clear canvas and returns it,
 * or null where there is no WebGL, and smiski.js then draws it flat with a pen.
 * Figure.warm() gets it ready beforehand.
 * A `kit` is in the figure's own units (118 tall, feet at 0, y down, z towards
 * you): `p`, nineteen points with a thickness; `extra`, up to ten tapering
 * rods for what it holds or wears; one ring, one block, and the face.
 */
(function (win) {
  var POINTS = 19, EXTRA = 10;
  var VERT = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
  var FRAG = [
    'precision highp float;',
    'uniform vec2 size; uniform float k; uniform float flip;',
    'uniform vec4 P[' + POINTS + '];',
    'uniform vec4 A[' + EXTRA + '], B[' + EXTRA + ']; uniform float M[' + EXTRA + '];',
    'uniform vec4 ring, ringTo; uniform float ringMat;',          // middle and radius; which way it faces and thickness
    'uniform vec4 block, blockSize; uniform float blockTurn;',
    'uniform vec4 look; uniform vec2 mouth;',                     // tilt, turn, nod, eyes shut; how open, and whether it can be seen
    'float mat;',
    'float rod(vec3 p, vec4 a, vec4 b) { vec3 q = p - a.xyz, d = b.xyz - a.xyz; float h = clamp(dot(q, d) / max(dot(d, d), 0.0001), 0.0, 1.0); return length(q - d * h) - mix(a.w, b.w, h); }',
    'float cone(vec3 p, vec4 a, vec4 b) { vec3 ba = b.xyz - a.xyz, pa = p - a.xyz; float l2 = dot(ba, ba), rr = a.w - b.w, a2 = l2 - rr * rr, il2 = 1.0 / l2, y = dot(pa, ba), z = y - l2; vec3 xx = pa * l2 - ba * y; float x2 = dot(xx, xx), y2 = y * y * l2, z2 = z * z * l2, k = sign(rr) * rr * rr * x2; if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - b.w; if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - a.w; return (sqrt(x2 * a2 * il2) + y * rr) * il2 - a.w; }',
    /* a limb is one bent thing, not pieces: a curve from a to b by way of m, so there is no joint to stick out */
    'float bend(vec3 p, vec4 a, vec4 m, vec4 b) {',
    '  vec3 A = a.xyz, B = 2.0 * m.xyz - 0.5 * (a.xyz + b.xyz) + vec3(0.013, 0.017, 0.011), u = B - A, v = A - 2.0 * B + b.xyz, w = u * 2.0, d = A - p;',
    '  float kk = 1.0 / max(dot(v, v), 0.0001), kx = kk * dot(u, v), ky = kk * (2.0 * dot(u, u) + dot(d, v)) / 3.0, kz = kk * dot(d, u);',
    '  float P = ky - kx * kx, Q = kx * (2.0 * kx * kx - 3.0 * ky) + kz, h = Q * Q + 4.0 * P * P * P, t, s;',
    '  if (h >= 0.0) { h = sqrt(h); vec2 x = (vec2(h, -h) - Q) * 0.5, r = sign(x) * pow(abs(x), vec2(1.0 / 3.0)); t = clamp(r.x + r.y - kx, 0.0, 1.0); }',
    '  else { float z = sqrt(-P), c = acos(clamp(Q / (P * z * 2.0), -1.0, 1.0)) / 3.0, o = cos(c), i = sin(c) * 1.7320508; vec2 r = clamp(vec2(o + o, -i - o) * z - kx, 0.0, 1.0);',
    '    vec3 e = d + (w + v * r.x) * r.x, f = d + (w + v * r.y) * r.y; t = dot(e, e) < dot(f, f) ? r.x : r.y; }',
    '  s = 1.0 - t; return length(d + (w + v * t) * t) - (a.w * s * s + 2.0 * (2.0 * m.w - 0.5 * (a.w + b.w)) * s * t + b.w * t * t); }',
    'float melt(float a, float b, float r) { float h = max(r - abs(a - b), 0.0) / r; return min(a, b) - h * h * r * 0.25; }',
    /* a limb melts into the body where it begins, and only lies against it further on */
    'float limb(vec3 p, float d, float c, vec3 root) { return melt(d, c, mix(7.0, 1.0, smoothstep(8.0, 20.0, length(p - root)))); }',
    'vec3 turnTo(vec3 q) {',                                      // from the picture to the head's own front
    '  float s = sin(look.x), c = cos(look.x); q.xy = vec2(c * q.x + s * q.y, c * q.y - s * q.x);',
    '  s = sin(look.y); c = cos(look.y); q.xz = vec2(c * q.x - s * q.z, s * q.x + c * q.z);',
    '  s = sin(look.z); c = cos(look.z); q.yz = vec2(c * q.y - s * q.z, s * q.y + c * q.z);',
    '  return q; }',
    'float map(vec3 p) {',
    '  float d = cone(p, P[0], P[1]), c;',
    '  c = melt(bend(p, P[9], P[10], P[11]), rod(p, P[11] - vec4(0.0, 0.0, 0.0, 1.4), P[12]), 4.0); float legs = c;',
    '  c = melt(bend(p, P[13], P[14], P[15]), rod(p, P[15] - vec4(0.0, 0.0, 0.0, 1.4), P[16]), 4.0); legs = melt(legs, c, 2.4); d = melt(d, legs, 8.0);',
    '  c = bend(p, P[3], P[4], P[17]); d = limb(p, d, c, P[3].xyz);',
    '  c = bend(p, P[6], P[7], P[18]); d = limb(p, d, c, P[6].xyz);',
    '  mat = 0.0;',
    '  c = (length((p - P[2].xyz) * vec3(0.985, 1.015, 1.0)) - P[2].w) * 0.98;',
    '  if (c < 4.0) { vec3 q = turnTo((p - P[2].xyz) / P[2].w) - vec3(0.0, 0.17, 0.935); c = melt(c, (length(q * vec3(1.15, 0.72, 1.0)) - 0.068) * P[2].w, 3.4); }',      // a very small nose
    '  if (c < d) mat = 1.0; d = melt(d, c, 1.8);',
    '  for (int i = 0; i < ' + EXTRA + '; i++) { if (M[i] < 0.5) break; c = rod(p, A[i], B[i]); if (M[i] > 4.2 && M[i] < 4.4) c = max(c, dot(p - ring.xyz, ringTo.xyz));',
    '    if (M[i] > 2.5 && M[i] < 3.5) c -= 1.5 * sin(p.x * 0.75 + p.z * 0.4) * sin(p.y * 0.8) * sin(p.z * 0.7 + p.x * 0.3);',
    '    if (c < d) mat = M[i]; d = M[i] > 3.5 && M[i] < 4.5 && mat > 3.5 && mat < 4.5 ? melt(d, c, 3.0) : min(d, c); }',
    '  if (ringMat > 0.5) { vec3 q = p - ring.xyz; float h = dot(q, ringTo.xyz); c = length(vec2(length(q - ringTo.xyz * h) - ring.w, h)) - ringTo.w; if (c < d) mat = ringMat; d = min(d, c); }',
    '  if (block.w > 0.5) { vec3 q = p - block.xyz; float s = sin(blockTurn), o = cos(blockTurn); q.xy = vec2(o * q.x + s * q.y, o * q.y - s * q.x);',
    '    q = abs(q) - blockSize.xyz + blockSize.w; c = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - blockSize.w; if (c < d) mat = block.w; d = min(d, c); }',
    '  return d;',
    '}',
    'void main() {',
    '  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / k - vec2(86.0, 148.0);',
    '  float z = 74.0, near = 99.0, d, px = 1.0 / k, seen = 74.0, a; bool hit = false;',
    '  for (int i = 0; i < 44; i++) {',
    '    d = map(vec3(at, z));',
    '    if (d < near) { near = d; seen = z; }',
    '    if (d < 0.12) { hit = true; break; }',
    '    z -= d * 0.93; if (z < -56.0) break;',
    '  }',
    '  a = hit ? 1.0 : clamp(1.0 - near / px, 0.0, 1.0);',
    '  if (a < 0.004) { gl_FragColor = vec4(0.0); return; }',
    '  vec3 p = vec3(at, hit ? z : seen);',
    '  vec2 e = vec2(1.0, -1.0) * 0.35;',
    '  vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));',
    '  float open = 1.0; open -= 0.24 * clamp(1.0 - map(p + n * 3.0) / 3.0, 0.0, 1.0) + 0.3 * clamp(1.0 - map(p + n * 8.0) / 8.0, 0.0, 1.0) + 0.3 * clamp(1.0 - map(p + n * 17.0) / 17.0, 0.0, 1.0);',
    '  map(p); float m = mat;',
    '  vec3 key = normalize(vec3(-0.5 * flip, -0.72, 0.62)), v = vec3(0.0, 0.0, 1.0);',
    '  float lit = dot(n, key) * 0.5 + 0.5, face = clamp(n.z, 0.0, 1.0), under = clamp(n.y, 0.0, 1.0);',
    '  float s = clamp(lit * lit * 1.12, 0.0, 1.0) * mix(0.42, 1.0, open);',
    '  float gloss = pow(max(dot(n, normalize(key + v)), 0.0), 14.0), rim = pow(1.0 - face, 3.0);',
    '  vec3 dark = vec3(0.47, 0.52, 0.23), mid = vec3(0.77, 0.81, 0.52), pale = vec3(0.95, 0.97, 0.79);',
    '  if (m > 1.5) { mid = vec3(0.42, 0.62, 0.15); dark = vec3(0.17, 0.36, 0.08); pale = vec3(0.70, 0.86, 0.36); }',            // 2, 3: what it holds
    '  if (m > 3.5) { mid = vec3(0.56, 0.70, 0.26); dark = vec3(0.24, 0.42, 0.16); pale = vec3(0.80, 0.88, 0.48);',             // 4: knitted
    '    s *= 0.93 + 0.07 * sin(p.y * 2.6) * sin(p.x * 1.7 + p.z); }',
    '  if (m > 4.5) { mid = vec3(0.68, 0.80, 0.36); pale = vec3(0.88, 0.94, 0.60); s *= 0.88 + 0.12 * sin(atan(p.x - ring.x, p.z - ring.z) * 26.0); }',
    '  vec3 c = s < 0.5 ? mix(dark, mid, smoothstep(0.02, 0.5, s)) : mix(mid, pale, smoothstep(0.5, 0.98, s));',
    '  c += (m > 1.5 ? 0.12 : 0.06) * gloss;',
    '  c = mix(c, mix(dark, mid, 0.45), 0.4 * rim);',                                                      // the edge turns away
    '  if (m < 1.5) c += vec3(0.09, 0.11, 0.03) * (0.6 * under + 0.3) * (1.0 - s);',                              // its own light, from below
    '  if (m > 0.5 && m < 1.5) {',
    '    vec3 q = turnTo((p - P[2].xyz) / P[2].w); float w = 1.1 * px / P[2].w, i = 0.0;',
    '    if (q.z > 0.0) {',
    '      vec2 y = vec2(abs(q.x) - 0.37, q.y + 0.03), o = vec2(look.w > 0.5 ? 0.085 : 0.066, look.w > 0.5 ? 0.017 : 0.074);',
    '      if (look.w > 0.5) y.y += 6.0 * y.x * y.x - 0.03;',
    '      i = 1.0 - smoothstep(-w, w, (length(y / o) - 1.0) * o.y);',
    '      y = q.xy - vec2(0.0, 0.45 + mouth.x * 0.03); y.y -= 0.4 * y.x * y.x - 0.004; o = vec2(0.155 - mouth.x * 0.05, 0.030 + mouth.x * 0.075);',
    '      i = max(i, mouth.y * (1.0 - smoothstep(-w, w, (length(y / o) - 1.0) * o.y)));',
    '      c = mix(c, vec3(0.10, 0.12, 0.07), i);',
    '    }',
    '  }',
    '  gl_FragColor = vec4(clamp(c, 0.0, 1.0) * a, a);',
    '}'
  ].join('\n');

  var canvas = null, gl = null, at = {}, dead = false;
  function begin() {
    var prog, buf, ok = true;
    canvas = canvas || document.createElement('canvas');
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) return false;
    prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (s) {
      var sh = gl.createShader(s[0]);
      gl.shaderSource(sh, s[1]); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { ok = false; if (win.console) console.warn(gl.getShaderInfoLog(sh)); }
      gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog);
    if (!ok || !gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    ['size', 'k', 'flip', 'P', 'A', 'B', 'M', 'ring', 'ringTo', 'ringMat', 'block', 'blockSize', 'blockTurn', 'look', 'mouth'].forEach(function (n) { at[n] = gl.getUniformLocation(prog, n); });
    return true;
  }

  /* a phone may take the graphics chip away for a while, and give it back */
  function works() {
    if (canvas || dead) return !dead;
    dead = !begin();
    if (canvas) {
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); dead = true; });
      canvas.addEventListener('webglcontextrestored', function () { dead = !begin(); });
    }
    return !dead;
  }

  var pts = new Float32Array(POINTS * 4), ea = new Float32Array(EXTRA * 4), eb = new Float32Array(EXTRA * 4), em = new Float32Array(EXTRA);
  function draw(kit, w, h, k, flip) {
    var i;
    if (!works()) return null;
    if (canvas.width < w || canvas.height < h) canvas.width = canvas.height = 128 * Math.ceil(Math.max(canvas.width, w, h) / 128);
    for (i = 0; i < POINTS; i++) pts.set(kit.p[i], i * 4);
    em.fill(0);
    kit.extra.forEach(function (x, n) { ea.set(x[0], n * 4); eb.set(x[1], n * 4); em[n] = x[2]; });
    gl.viewport(0, canvas.height - h, w, h);         // the top left corner of the canvas
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, canvas.height - h - 2, w + 2, h + 2);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at.size, w, canvas.height); gl.uniform1f(at.k, k); gl.uniform1f(at.flip, flip ? -1 : 1);
    gl.uniform4fv(at.P, pts); gl.uniform4fv(at.A, ea); gl.uniform4fv(at.B, eb); gl.uniform1fv(at.M, em);
    gl.uniform4fv(at.ring, kit.ring || [0, 0, 0, 0]); gl.uniform4fv(at.ringTo, kit.ringTo || [0, 1, 0, 0]); gl.uniform1f(at.ringMat, kit.ring ? kit.ringMat : 0);
    gl.uniform4fv(at.block, kit.block || [0, 0, 0, 0]); gl.uniform4fv(at.blockSize, kit.blockSize || [1, 1, 1, 0]); gl.uniform1f(at.blockTurn, kit.blockTurn || 0);
    gl.uniform4fv(at.look, kit.look); gl.uniform2fv(at.mouth, kit.mouth);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }

  win.Figure = { draw: draw, warm: works };
})(window);
