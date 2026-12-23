'use strict';

/*
 * The fish in the photo booth's tank (pages/photobooth.html): solid, lit, and
 * then written out in small characters, in WebGL 2.
 *
 * One fish, made here as a mesh: a slender round body drawn out along a spine,
 * grey towards the head, and long red fins like a fighting fish's. An eye is
 * only a gap in the writing. It lies along `s`, nose at 0 and the root of the tail at 1, in lengths
 * of its own body; the fins trail to about 1.7. Every frame the spine is bent
 * (`spine`: a wave that grows towards the tail, and the curve of a turn), the
 * mesh is hung on it, and the fins flutter by themselves on top of that. Seen
 * from the side, it turns round by coming about towards you.
 *
 * Goldfish.draw(g, fish) paints one on a 2D canvas. Goldfish.open(W, H) is a
 * tankful of them, though it starts with one: each swims at a depth `d`, 0 at
 * the back and 1 against the glass, which says how large and how dim it is;
 * those under a half are behind the person. They stay about the picture: one that
 * comes to the side goes a little way out, turns round, and swims back at another depth. Now and then
 * that is behind the person, but only for the one crossing (`turn`).
 */
(function (win) {
  var doc = document, TAU = Math.PI * 2, BONES = 28, REACH = 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function mix(a, b, u) { return a + (b - a) * u; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* back, side and belly, the ends of the fins, and the head */
  var TONES = [
    { back: [0.62, 0.05, 0.05], side: [0.86, 0.08, 0.07], belly: [0.80, 0.16, 0.10], tip: [1.00, 0.36, 0.22], head: [0.17, 0.22, 0.19] },
    { back: [0.80, 0.12, 0.03], side: [1.00, 0.24, 0.04], belly: [0.92, 0.34, 0.10], tip: [1.00, 0.50, 0.20], head: [0.24, 0.20, 0.16] },
    { back: [0.40, 0.03, 0.05], side: [0.58, 0.05, 0.07], belly: [0.52, 0.10, 0.09], tip: [0.86, 0.34, 0.28], head: [0.12, 0.16, 0.17] },
    { back: [0.78, 0.09, 0.05], side: [0.95, 0.16, 0.07], belly: [0.86, 0.30, 0.16], tip: [1.00, 0.56, 0.40], head: [0.34, 0.38, 0.35] }
  ];

  /* ─── the mesh ─────────────────────────────────────────────────── */

  /* a smooth line through points: [s, value], ..., all of it made `k` times as thick */
  function line(p, k) {
    return function (s) {
      var i = 0, a, b, c, d, u;
      while (i < p.length - 2 && s > p[i + 1][0]) i++;
      b = p[i]; c = p[i + 1]; a = p[Math.max(0, i - 1)]; d = p[Math.min(p.length - 1, i + 2)];
      u = clamp((s - b[0]) / (c[0] - b[0]), 0, 1);
      var m = (c[1] - a[1]) / (c[0] - a[0]) * (c[0] - b[0]), n = (d[1] - b[1]) / (d[0] - b[0]) * (c[0] - b[0]), v = u * u, w = v * u;
      return k * ((2 * w - 3 * v + 1) * b[1] + (w - 2 * v + u) * m + (3 * v - 2 * w) * c[1] + (w - v) * n);
    };
  }
  var top = line([[0, 0.012], [0.01, 0.045], [0.035, 0.08], [0.09, 0.122], [0.18, 0.17], [0.3, 0.218], [0.42, 0.232], [0.56, 0.212], [0.72, 0.168], [0.86, 0.128], [1, 0.108]], 0.7);
  var low = line([[0, 0.012], [0.01, 0.04], [0.035, 0.072], [0.09, 0.115], [0.18, 0.165], [0.3, 0.222], [0.44, 0.25], [0.58, 0.228], [0.72, 0.172], [0.86, 0.124], [1, 0.104]], 0.66);
  var wide = line([[0, 0.010], [0.01, 0.036], [0.035, 0.066], [0.09, 0.1], [0.18, 0.13], [0.3, 0.156], [0.44, 0.158], [0.58, 0.13], [0.72, 0.082], [0.86, 0.042], [1, 0.016]], 0.86);

  /* each corner is eleven numbers: s, up, across; its normal; what it is (0
     body, 1 fin), two places on it, how far it flutters, and when */
  function mesh() {
    var v = [], f = [], fins;
    function sheet(nu, nv, at) {
      var base = v.length / 11, i, j, a;
      for (i = 0; i <= nu; i++) for (j = 0; j <= nv; j++) { a = at(i / nu, j / nv); v.push.apply(v, a); }
      for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) { a = base + i * (nv + 1) + j; f.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); }
    }
    function skin(s, a) { return [s, Math.cos(a) * (Math.cos(a) > 0 ? top(s) : low(s)), Math.sin(a) * wide(s)]; }
    sheet(56, 44, function (u, w) {
      var s = u * u * (1.6 - 0.6 * u), a = w * TAU, h = 0.004;
      var p = skin(s, a), q = skin(Math.min(1, s + h), a), q0 = skin(Math.max(0, s - h), a), r = skin(s, a + 0.01), r0 = skin(s, a - 0.01);
      var x = q[0] - q0[0], y = q[1] - q0[1], z = q[2] - q0[2], X = r[0] - r0[0], Y = r[1] - r0[1], Z = r[2] - r0[2];
      var n = [z * Y - y * Z, x * Z - z * X, y * X - x * Y], k = Math.hypot(n[0], n[1], n[2]) || 1;
      if (n[1] * p[1] + n[2] * p[2] < 0) k = -k;
      return p.concat(n[0] / k, n[1] / k, n[2] / k, 0, s, a > Math.PI ? TAU - a : a, 0, 0);
    });
    fins = f.length;
    function fin(nu, nv, at, amp, when) {
      sheet(nu, nv, function (u, w) { return at(u, w).concat(0, 0, 1, 1, u, w, amp, when); });
    }
    function strand(side) {                          // two long ones under the throat
      fin(6, 18, function (u, w) {
        var s = 0.27 + u * 0.05;
        return [s + w * (0.10 + 0.22 * w), -low(s) + 0.02 - w * (0.30 - 0.10 * w) - u * 0.05 * (1 - w), side * (0.03 + w * 0.05)];
      }, 0.05, 0.6 + side);
    }
    function oar(side) {                             // and the two it steers with
      fin(12, 12, function (u, w) {
        var a = 0.1 + u * 0.9, l = 0.2 - 0.05 * u;
        return [0.30 + w * Math.cos(a) * l, -0.02 - u * 0.02 - w * Math.sin(a) * l, side * (wide(0.3) * 0.88 + w * 0.08)];
      }, 0.07, 2.4 + side * 0.5);
    }
    /* the far ones first, so that the near ones lie over them */
    strand(-1); oar(-1);
    fin(72, 26, function (u, w) {                    // the tail: one wide sail, longest above and below, in folds
      var b = u * 2 - 1, k = Math.abs(b), a = b * 1.14, l = 0.76 + 0.14 * k * k * k - 0.035 * Math.cos(b * 11) * w;
      return [0.93 + Math.cos(a * (1 - 0.2 * w)) * l * w, b * 0.072 + Math.sin(a) * l * w, 0.055 * w * Math.sin(b * 10)];
    }, 0.13, 0);
    fin(44, 16, function (u, w) {                    // all along the belly
      var s = 0.34 + u * 0.62;
      return [s + w * (0.12 + 0.1 * u), -low(s) + 0.014 - w * (0.10 + 0.20 * u * u + 0.03 * Math.sin(u * 5)), 0.03 * w * Math.sin(u * 14)];
    }, 0.06, 1.4);
    fin(30, 18, function (u, w) {                    // along the back
      var s = 0.46 + u * 0.38;
      return [s + w * (0.26 + 0.12 * u), top(s) - 0.012 + w * 0.27 * smooth(u * 3 + 0.35) * (1 - 0.45 * u), 0.03 * w * Math.sin(u * 11)];
    }, 0.07, 0.4);
    oar(1); strand(1);
    return { v: new Float32Array(v), f: new Uint16Array(f), body: fins, all: f.length };
  }

  /* ─── how it is lit ────────────────────────────────────────────── */

  var VERT = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 at, nrm; in vec3 what; in vec2 stir;',
    'uniform vec3 bone[' + (BONES + 1) + '];',        // where the spine is, seen from above, and which way it runs
    'uniform mat3 turn; uniform float beat, size, half_;',
    'out vec3 P, N, Q; flat out float kind; out float s;',
    'void main() {',
    '  kind = what.x; Q = vec3(what.yz, at.y); s = at.x;',
    '  float f = clamp(at.x / ' + REACH.toFixed(1) + ', 0.0, 0.9999) * ' + BONES.toFixed(1) + '; int i = int(f);',
    '  vec3 b = mix(bone[i], bone[i + 1], fract(f)); vec2 r = vec2(cos(b.z), sin(b.z));',
    '  float y = at.y, z = at.z, w = kind == 1.0 ? what.z : 0.0;',
    '  if (kind == 1.0) {',
    '    float p = beat + stir.y - 3.4 * w + what.y * 2.4;',
    '    z += stir.x * pow(w, 1.35) * (sin(p) + 0.35 * sin(p * 1.9 + what.y * 7.0));',
    '    y += stir.x * 0.5 * w * w * cos(p * 0.83 + 1.0);',
    '  }',
    '  P = turn * vec3(b.x - r.y * z, y, b.y + r.x * z);',
    '  N = turn * vec3(nrm.x * r.x - nrm.z * r.y, nrm.y, nrm.x * r.y + nrm.z * r.x);',
    '  gl_Position = vec4(P.xy * size / half_ / (1.0 - P.z * 0.2), -P.z * 0.4, 1.0);',
    '}'
  ].join('\n');

  var FRAG = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 P, N, Q; flat in float kind; in float s;',
    'uniform vec3 back, side, belly, tip, head, water; uniform float seed, far_;',
    'out vec4 ink;',
    'float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }',
    'float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }',
    'const vec3 KEY = vec3(-0.22, 0.58, 0.784), SEE = vec3(0.0, 0.0, 1.0);',
    'void main() {',
    '  vec3 half_ = normalize(KEY + SEE), c; float a = 1.0;',
    '  vec2 patchy = vec2(s * 5.0 + seed, Q.z * 7.0 + seed * 3.0);',
    '  if (kind < 0.5) {',                                                    // the body
    '    vec3 n = normalize(N); float arc = Q.y / 3.14159;',                  // 0 along the back, 1 along the belly
    '    float up = noise(patchy * 1.6) * 0.16 - 0.08;',
    '    c = mix(back, side, smoothstep(0.05, 0.42, arc + up)); c = mix(c, belly, smoothstep(0.56, 0.86, arc + up * 1.4 - 0.05 * smoothstep(0.7, 1.0, s)));',
    '    float grey = smoothstep(0.74, 0.34, s + 0.16 * (noise(patchy * 1.3) - 0.5)) * smoothstep(0.16, 0.30, arc + 0.5 * smoothstep(0.42, 0.1, s)) * smoothstep(0.86, 0.72, arc - 0.4 * smoothstep(0.34, 0.1, s));',
    '    c = mix(c, head, grey);',                                         // the head and the middle of its sides are grey
    '    vec2 q = vec2(s * 25.0, arc * 19.0), cell = vec2(0.0), e = vec2(0.0); float d = 1.0, x0 = floor(q.x * 2.0);',
    '    for (int j = -1; j < 2; j++) {',                                     // the one nearest the head is on top
    '      float x = x0 + float(j), o = 0.5 * mod(x, 2.0); vec2 m = vec2(x * 0.5, floor(q.y - o) + 0.5 + o), w = q - m; w.x -= -0.16;',
    '      float l = length(w * vec2(0.92, 1.0)) / 0.66; if (l < 1.0) { cell = m; e = w; d = l; break; }',
    '    }',
    '    float on = smoothstep(0.25, 0.33, s) * smoothstep(1.03, 0.86, s), h = hash(cell * 2.0 + floor(seed * 9.0));',
    '    n = normalize(n + on * 0.10 * vec3(e.x, -e.y, 0.0) + on * 0.10 * vec3(h - 0.5, hash(cell + 7.0) - 0.5, 0.0));',
    '    float lit = clamp(dot(n, KEY) * 0.62 + 0.42, 0.0, 1.0), shine = max(dot(n, half_), 0.0);',
    '    c *= 0.80 + 0.40 * noise(vec2(s * 9.0 + seed, Q.z * 13.0)); c *= mix(vec3(0.16, 0.08, 0.10), vec3(1.16, 1.12, 1.06), lit * lit * (1.6 - 0.6 * lit));',   // mottled, and the shadows go a deep red
    '    c *= 1.0 - on * 0.10 * smoothstep(0.6, 1.0, d);',                   // each scale over the next
    '    c += mix(vec3(0.42, 0.16, 0.10), vec3(0.26, 0.32, 0.27), grey) * pow(shine, 5.0) * (0.35 + 0.65 * smoothstep(0.55, 0.2, arc)) * (0.7 + 0.6 * h * on);',     // a soft sheen, as on wet skin
    '    c *= 1.0 + 0.16 * (noise(vec2(s * 22.0, Q.z * 22.0) + seed) - 0.5);',
    '    float g = s - 0.262 - 0.05 * cos(Q.z * 11.0 + 0.25);',               // the cover of the gill
    '    float in_ = smoothstep(0.03, 0.09, arc) * smoothstep(0.92, 0.8, arc); c *= 1.0 - 0.17 * exp(-g * g * 2600.0) * in_;',
    '    c *= 1.0 - 0.30 * pow(1.0 - max(n.z, 0.0), 2.2);',                                                 // and it turns away at the edge
    '  } else {',                                                             // a fin
    '    float u = Q.x, v = Q.y, edge = 0.80 + 0.20 * noise(vec2(u * 26.0, seed)) * noise(vec2(u * 7.0, seed + 4.0)) * 2.4;',
    '    vec3 n = normalize(cross(dFdx(P), dFdy(P)));',
    '    float ray = 0.5 + 0.5 * cos(u * 96.0), wide_ = fwidth(u * 96.0); ray = mix(pow(ray, 2.5), 0.4, smoothstep(1.2, 3.4, wide_));',
    '    float lit = abs(dot(n, KEY)), thin = smoothstep(0.30, 0.55, v + 0.3 * (noise(vec2(u * 6.0, v * 2.0) + seed) - 0.5)), ends = smoothstep(0.24, 0.02, edge - v) * 0.8 * smoothstep(0.42, 0.8, noise(vec2(u * 9.0 + seed, 2.0)));',
    '    c = mix(side, mix(back, vec3(0.30, 0.24, 0.24), 0.45), thin); c = mix(c, tip, ends);',   // red where it is thick, dim where it is thin, and here and there a bright end
    '    c *= 0.45 + 0.80 * lit; c *= 0.85 + 0.30 * ray;',
    '    c += vec3(1.0, 0.6, 0.5) * pow(abs(dot(n, half_)), 12.0) * 0.10;',
    '    a = mix(0.80, 0.52, thin) + 0.22 * ends; a *= 1.0 - smoothstep(edge - 0.03, edge, v);',
    '    a *= smoothstep(0.0, 0.012, u) * smoothstep(1.0, 0.988, u);',
    '  }',
    '  c = 1.0 - exp(-c * 1.55); c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.94);',      // as film would have it: nothing burns out
    '  c = mix(c, water, far_);',
    '  ink = vec4(clamp(c, 0.0, 1.0) * a, a);',
    '}'
  ].join('\n');

  /* ─── in characters ────────────────────────────────────────────── */

  /* The lit fish is drawn out of sight, and then again as type: each cell takes
     the light that falls on that part of the fish, and the character that holds
     that much ink. Where a fin is thin it takes a stroke that runs along the fin. */
  var RAMP = " .,:;~+=ixoaekXH8#%@", LEAN = '/\\|-', SET = RAMP + LEAN;
  var FLAT = '#version 300 es\nin vec2 at; out vec2 uv; void main() { uv = at * 0.5 + 0.5; gl_Position = vec4(at, 0.0, 1.0); }';
  var TYPE = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 uv; uniform sampler2D seen, type; uniform vec2 part, grid, root; uniform vec3 eyes[2]; uniform float fine;',
    'out vec4 ink;',
    'vec4 mean(vec2 c) {',                                                   // what is in one cell
    '  vec4 t = vec4(0.0);',
    '  for (int i = 0; i < 6; i++) t += texture(seen, (c + vec2(float(i % 2) * 0.5 + 0.25, float(i / 2) / 3.0 + 0.167)) / grid * part);',
    '  return t / 6.0; }',
    'void main() {',
    '  vec2 q = uv * grid, c = floor(q), f = q - c; vec4 m = mean(c);',
    '  if (m.a < 0.03) { ink = vec4(0.0); return; }',
    '  vec3 col = m.rgb / m.a; float light = dot(col, vec3(0.55, 0.40, 0.05));',
    '  float n = ' + (RAMP.length - 1) + '.0, v = clamp((light - 0.03) / 0.46, 0.0, 1.0), g = max(3.0, floor(pow(v, 0.75) * n + 0.5));',
    '  if (m.a < 0.70 && v < 0.52) { vec2 e = (c + 0.5) / grid - root; float a = mod(atan(e.y, e.x) + 6.28318, 3.14159);',        // where a fin is thin, a stroke along its rays
    '    g = n + (a < 0.42 || a > 2.72 ? 4.0 : a < 1.36 ? 1.0 : a < 1.78 ? 3.0 : 2.0); v = max(v, 0.3); }',
    '  float gap = 0.0;',                                                    // an eye is a dark gap in the writing, with one bright fleck in it
    '  for (int i = 0; i < 2; i++) if (eyes[i].z > 0.2) { vec2 k = 1.0 / grid, d = abs((c + 0.5) * k - eyes[i].xy);',
    '    vec2 o = max(vec2(0.0125, 0.0135), k * vec2(1.5, 1.05)); if (length(d / o) < 1.0) g = 0.0; gap = max(gap, 1.0 - smoothstep(0.8, 1.0, length((uv - eyes[i].xy) / o)));',
    '    if (d.x < k.x * 0.5 && d.y < k.y * 0.5) { g = 9.0; v = 1.0; col = vec3(0.80, 0.86, 0.80); } }',
    '  float t = textureLod(type, vec2((g + clamp(f.x, 0.06, 0.94)) / ' + SET.length + '.0, clamp(f.y, 0.03, 0.97)), fine).a * smoothstep(0.05, 0.25, m.a);',
    '  vec4 under = texture(seen, uv * part); under = vec4(under.rgb * 0.34 * (1.0 - gap), under.a) * mix(0.78, 0.94, gap);',       // only a shade of the fish itself, so that it can be read on any wall
    '  vec3 lit = pow(col, vec3(0.80)) * (0.95 + 0.62 * v); lit = min(lit + col / max(max(col.r, col.g), 0.05) * max(0.0, 0.42 - max(lit.r, lit.g)), 1.0);',
    '  ink = under * (1.0 - t) + vec4(lit, 1.0) * t;',
    '}'
  ].join('\n');
  var typed = null;
  function program(vert, frag) {
    var pr = gl.createProgram(), ok = true;
    [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].forEach(function (x) {
      var sh = gl.createShader(x[0]);
      gl.shaderSource(sh, x[1]); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { ok = false; if (win.console) console.warn(gl.getShaderInfoLog(sh)); }
      gl.attachShader(pr, sh);
    });
    gl.linkProgram(pr);
    return ok && gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null;
  }
  function letters() {                               // every character in a row, white on nothing
    var c = doc.createElement('canvas'), g, i;
    c.width = 40 * SET.length; c.height = 64;
    g = c.getContext('2d');
    g.font = '500 60px "DM Mono", ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    for (i = 0; i < SET.length; i++) g.fillText(SET[i], 40 * i + 20, 34);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, typed.type);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function setType() {
    var pr = program(FLAT, TYPE), b;
    if (!pr) return false;
    typed = { pr: pr, u: {}, size: 0, type: gl.createTexture(), seen: gl.createTexture(), depth: gl.createRenderbuffer(), into: gl.createFramebuffer(), sheet: gl.createVertexArray() };
    ['seen', 'type', 'part', 'grid', 'root', 'eyes', 'fine'].forEach(function (n) { typed.u[n] = gl.getUniformLocation(pr, n); });
    gl.bindVertexArray(typed.sheet); b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    b = gl.getAttribLocation(pr, 'at'); gl.enableVertexAttribArray(b); gl.vertexAttribPointer(b, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    letters();
    if (doc.fonts && doc.fonts.load) doc.fonts.load('500 60px "DM Mono"').then(letters, function () {});
    return true;
  }
  function outOfSight(n) {                           // the sheet the fish is lit on
    if (typed.size < n) {
      typed.size = n = 256 * Math.ceil(n / 256);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, typed.seen);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, typed.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, n);
      gl.bindFramebuffer(gl.FRAMEBUFFER, typed.into);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, typed.seen, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, typed.depth);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, typed.into);
  }

  /* ─── drawing one ──────────────────────────────────────────────── */

  var canvas = null, gl = null, U = {}, lit = null, body = null, dead = false;
  function begin() {
    var pr, at = { at: [3, 0], nrm: [3, 3], what: [3, 6], stir: [2, 9] };
    canvas = canvas || doc.createElement('canvas'); canvas.width = canvas.height = 512;
    try { gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); } catch (e) { gl = null; }
    if (!gl) return false;
    pr = lit = program(VERT, FRAG);
    if (!pr) return false;
    gl.useProgram(pr);
    body = mesh();
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, body.v, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, body.f, gl.STATIC_DRAW);
    Object.keys(at).forEach(function (n) {
      var l = gl.getAttribLocation(pr, n);
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, at[n][0], gl.FLOAT, false, 44, at[n][1] * 4);
    });
    ['bone', 'turn', 'beat', 'size', 'half_', 'back', 'side', 'belly', 'tip', 'head', 'water', 'seed', 'far_'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.SCISSOR_TEST);
    if (!setType()) return false;
    return true;
  }
  /* a phone may take the graphics chip away for a while, and give it back */
  function works() {
    if (canvas || dead) return !dead;
    dead = !begin();
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); dead = true; });
    canvas.addEventListener('webglcontextrestored', function () { dead = !begin(); });
    return !dead;
  }

  /* the spine from above, nose to the end of the tail: a wave runs down it, and it curves with a turn */
  var bones = new Float32Array((BONES + 1) * 3);
  function spine(o) {
    var i, s, a, x = 0, z = 0, ds = REACH / BONES, mid = Math.round(0.42 / ds) * 3, mx, mz, lash = o.lash === undefined ? 1 : o.lash;
    for (i = 0; i <= BONES; i++) {
      s = i * ds;
      a = lash * (0.07 + 0.52 * Math.pow(Math.min(s, 1.3), 1.7)) * Math.sin(o.phase - s * 3.7) + (o.bend || 0) * (s - 0.3);
      bones[i * 3] = x; bones[i * 3 + 1] = z; bones[i * 3 + 2] = a;
      x += Math.cos(a) * ds; z += Math.sin(a) * ds;
    }
    mx = bones[mid]; mz = bones[mid + 1];
    for (i = 0; i <= BONES; i++) { bones[i * 3] -= mx; bones[i * 3 + 1] -= mz; }
  }

  /* facing: yaw 0 looks left, PI looks right, and half way between it looks at
     you; pitch is nose up, roll is over on its side */
  function facing(yaw, pitch, roll) {
    var a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
    function go(x, y, z) {
      var Y = y * e - z * f, Z = y * f + z * e, X = x * c + Y * d;
      Y = Y * c - x * d;
      return [X * a + Z * b, Y, Z * a - X * b];
    }
    return new Float32Array([].concat(go(1, 0, 0), go(0, 1, 0), go(0, 0, 1)));
  }

  /* fish: x, y, length (nose to the root of the tail), tone, yaw, pitch, roll,
     phase, bend, lash; far (0 to 1, lost in the water), cell (how tall a character is) */
  function draw(g, o, alpha) {
    if (!works() || o.length < 2) return;
    var m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1, h = o.length * 1.62, n = Math.min(2048, 4 * Math.ceil(h * 0.5 * k)), t = TONES[(o.tone || 0) % TONES.length];
    var tall = o.cell || clamp(o.length * 0.036, 6.5, 12), down = 2 * Math.round(h / tall), over = 2 * Math.round(h / tall / 0.6), p = Math.min(1024, Math.ceil(n * 0.6));
    if (canvas.width < n) canvas.width = canvas.height = 256 * Math.ceil(n / 256);       // in steps, as growing it is slow
    spine(o);
    gl.useProgram(lit); outOfSight(p);
    gl.viewport(0, 0, p, p); gl.scissor(0, 0, Math.min(typed.size, p + 2), Math.min(typed.size, p + 2));
    gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(U.bone, bones);
    gl.uniformMatrix3fv(U.turn, false, facing(o.yaw || 0, o.pitch || 0, o.roll || 0));
    var way = facing(o.yaw || 0, o.pitch || 0, o.roll || 0), at = Math.round(0.8 / REACH * BONES) * 3, bx = bones[at], bz = bones[at + 1];
    var root = [0.5 + (way[0] * bx + way[6] * bz) * o.length / h / 2, 0.5 + (way[1] * bx + way[7] * bz) * o.length / h / 2];       // where the fins spread from
    var eyes = new Float32Array(6);
    [-1, 1].forEach(function (side, i) {             // where its eyes come on the picture, and whether they face this way
      var s = 0.125, j = Math.floor(s / REACH * BONES) * 3, u = s / REACH * BONES - j / 3, a = mix(bones[j + 2], bones[j + 5], u), across = side * wide(s) * 0.97;
      var x = mix(bones[j], bones[j + 3], u) - Math.sin(a) * across, y = top(s) * 0.22, z = mix(bones[j + 1], bones[j + 4], u) + Math.cos(a) * across;
      var near = 1 - (way[2] * x + way[5] * y + way[8] * z) * 0.2;
      eyes[i * 3] = 0.5 + (way[0] * x + way[3] * y + way[6] * z) * o.length / h / 2 / near;
      eyes[i * 3 + 1] = 0.5 + (way[1] * x + way[4] * y + way[7] * z) * o.length / h / 2 / near;
      eyes[i * 3 + 2] = side * (way[8] * Math.cos(a) - way[2] * Math.sin(a));
    });
    gl.uniform1f(U.beat, o.beat === undefined ? o.phase * 0.8 : o.beat); gl.uniform1f(U.size, o.length); gl.uniform1f(U.half_, h);
    gl.uniform3fv(U.back, t.back); gl.uniform3fv(U.side, t.side); gl.uniform3fv(U.belly, t.belly); gl.uniform3fv(U.tip, t.tip);
    gl.uniform3f(U.water, 0.07, 0.07, 0.14); gl.uniform3fv(U.head, t.head); gl.uniform1f(U.seed, o.seed || 1.3); gl.uniform1f(U.far_, o.far || 0);
    gl.drawElements(gl.TRIANGLES, body.body, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(false);                             // the fins let what is behind them through
    gl.drawElements(gl.TRIANGLES, body.all - body.body, gl.UNSIGNED_SHORT, body.body * 2);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(typed.pr); gl.bindVertexArray(typed.sheet);
    gl.viewport(0, canvas.height - n, n, n); gl.scissor(0, canvas.height - n - 2, n + 2, n + 2);        // and a little beyond, or the last one shows at the edge
    gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.uniform1i(typed.u.seen, 0); gl.uniform1i(typed.u.type, 1);
    gl.uniform2f(typed.u.part, p / typed.size, p / typed.size); gl.uniform2f(typed.u.grid, over, down); gl.uniform2f(typed.u.root, root[0], root[1]); gl.uniform3fv(typed.u.eyes, eyes); gl.uniform1f(typed.u.fine, Math.max(0, Math.log(64 * down / n) / Math.LN2 - 0.35));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindVertexArray(null);

    g.save();
    g.globalAlpha *= alpha === undefined ? 1 : alpha; g.imageSmoothingQuality = 'high';
    if (o.shadow) { g.shadowColor = 'rgba(40, 60, 80, ' + o.shadow + ')'; g.shadowBlur = 0.05 * o.length * k; g.shadowOffsetY = 0.05 * o.length * k; }
    g.drawImage(canvas, 0, 0, n, n, o.x - h, o.y - h, h * 2, h * 2);
    g.restore();
  }

  /* ─── a tankful ────────────────────────────────────────────────── */

  function open(W, H) {
    if (!works()) return null;
    var calm = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var MOST = 9, all = [], count = 0, s = {}, crowd = 1;

    function near(d) { return 150 + 60 * d + 130 * d * d + 60 * Math.pow(d, 6); }       // how long one is at a depth
    function fish(x, y, d, dir, tone) {
      return { gold: true, x: x, y: y, d: d, deep: d, dir: dir, yaw: dir > 0 ? Math.PI : 0, to: dir > 0 ? Math.PI : 0, tone: tone, big: 1, own: 1, size: 1, seed: rnd(0, 9),
               pitch: 0, bend: 0, phase: rnd(0, TAU), beat: rnd(0, TAU), pace: 1, goal: y, rest: rnd(2, 6), shy: 0, edge: rnd(0.1, 0.6), dart: 0, held: false, going: 0, gone: false, age: 9 };
    }
    s.home = function () {                           // there is always one
      var n = all.filter(function (o) { return !o.going; }).length;
      if (n) return;
      all.push(fish(0.16 * W, 0.62 * H, 0.68, 1, 0));
    };
    s.home();

    s.make = function (x, y) {
      var o = fish(x, y, 0.66, Math.random() < 0.5 ? -1 : 1, count++ % TONES.length);
      o.held = o.mine = true; o.size = 0; o.age = 0; o.big = 0.6;
      all.push(o);
      return o;
    };
    function length(o) { return o.held && o.age < 60 && o.mine ? 40 + 340 * o.size : near(o.d) * o.big * crowd; }
    s.letGo = function (o) {
      o.big = length(o) / near(o.d) / crowd; o.own = clamp(o.big, 0.65, 1.4);     // a very small one grows a little
      o.held = o.mine = false; o.age = 0; o.goal = o.y;
      if (room(o) < length(o) * 2) { o.dir = o.x < W / 2 ? 1 : -1; o.to = o.dir > 0 ? Math.PI : 0; o.dart = 0.3; } else o.dart = 1;
      var loose = all.filter(function (t) { return !t.held && !t.going; });
      if (loose.length > MOST) loose[0].going = 0.001;
    };
    s.lift = function (o) { o.d = o.deep = Math.max(o.d, 0.6); };        // to the front, whichever it was
    s.clear = function () { all.forEach(function (o) { if (!o.held && !o.going) o.going = 0.001; }); };
    s.find = function (x, y) {
      return all.filter(function (o) {
        var L = length(o);
        return !o.held && !o.going && Math.abs(x - o.x) < L * 0.5 + 10 && Math.abs(y - o.y) < L * 0.17 + 10;       // its body, not its fins: a click takes it away
      }).sort(function (a, b) { return b.d - a.d; })[0] || null;
    };

    function room(o) { return o.dir > 0 ? W - o.x : o.x; }      // from here to the side it is making for
    function about(o) {                              // turns round, by way of you
      o.dir = -o.dir; o.to = o.dir > 0 ? Math.PI : 0; o.rest = rnd(4, 9);
    }
    function turn(o) {                               // at the side: back again, nearer or further off
      var there = all.filter(function (t) { return !t.going && t.deep < 0.5; }).length;
      o.deep = o.deep > 0.5 && there < Math.max(1, Math.floor(all.length / 3)) && Math.random() < (all.length < 3 ? 0.15 : 0.3) ? rnd(0.28, 0.42) : rnd(0.58, 0.86);
      if (o.side) {                                  // and round the other side of a face, if there are more on this one
        there = 0;
        all.forEach(function (t) { if (t !== o && t.d > 0.5) there += (t.side || 0) * o.side; });
        if (there > 0 || there === 0 && Math.random() < 0.3) o.swap = true;
      }
      o.edge = rnd(0.1, 0.6);                        // how near it comes the next time, in lengths of itself: at 0.4 its nose is at the side
      about(o);
    }

    function swim(o, dt, face, tips) {
      var L = length(o), v, lure = null, want, was = o.yaw, reach, d, a, front = o.deep > 0.5, low, give = 1;
      o.d += (o.deep - o.d) * (1 - Math.exp(-dt / 0.8));
      o.big += (o.own - o.big) * (1 - Math.exp(-dt / 0.8));
      tips.forEach(function (p) { if (front && (o.seed < 4 || all.length < 3) && (!lure || Math.hypot(p.x - o.x, p.y - o.y) < Math.hypot(lure.x - o.x, lure.y - o.y))) lure = p; });

      o.rest -= dt; o.shy -= dt;
      if (o.rest < 0) {
        o.rest = rnd(2.5, 7);
        o.goal = clamp(o.y + rnd(-0.45, 0.45) * H, H * 0.08, H * 0.92); o.pace = rnd(0.7, 1.35);
        if (front && Math.random() < 0.25 && o.x > W * 0.3 && o.x < W * 0.7) about(o);      // not behind you, where it would be out of sight for long
      }
      want = o.goal;
      if (lure) {                                    // some come to see what it is, and nose about it
        want = lure.y + 0.24 * L * Math.sin(o.age * 0.9 + o.seed);
        if ((lure.x - o.x) * o.dir < -L * 0.95 && Math.abs(o.yaw - o.to) < 0.2) about(o);
      }
      low = L * 0.16;                                // its fins may go out at the top and the bottom, but not its body
      if (room(o) < L * o.edge && Math.abs(o.yaw - o.to) < 0.2) turn(o);
      all.forEach(function (t) {                     // and none of them through each other
        if (t === o || Math.abs(t.d - o.d) > 0.4) return;
        d = (L + length(t)) * 0.45;
        if (Math.abs(t.x - o.x) > (L + length(t)) * 0.9 || Math.abs(t.y - o.y) > d * 1.1) return;
        if (t.dir === o.dir) give *= ((t.x - o.x) * o.dir || o.seed - t.seed) > 0 ? 0.6 : 1.2;      // the one behind lets the other go on
        else if ((t.x - o.x) * o.dir > 0 && o.shy < 0 && t.shy < 2.5 && room(o) < room(t) && Math.abs(o.yaw - o.to) < 0.2) { about(o); o.shy = 3; }       // and of two that meet, one turns back
        a = (o.y - t.y || o.seed - t.seed) < 0 ? -1 : 1;
        if (t.y + a * d > H - low || t.y + a * d < low) a = -a;          // no room on that side
        want = a < 0 ? Math.min(want, t.y - d) : Math.max(want, t.y + d);
      });
      /* those in front keep off a face, all the way to the ends of their fins:
         they see it coming, and go over or under */
      if (face && o.d >= 0.5) {
        reach = face.r * 1.05 + L * 0.45;
        a = (face.x - o.x) * o.dir;                  // how far ahead it is
        if (a > L * 2.4 + face.r || a < -L * 1.5 - face.r) o.side = 0;
        else {                                       // and having chosen, it keeps to its side
          v = face.y - reach >= low; d = face.y + reach <= H - low;                          // is there room over it, and under
          if (o.swap) { if (o.side < 0 ? d : v) o.side = -o.side; o.swap = false; }
          if (!o.side) o.side = v === d ? (o.y < face.y ? -1 : 1) : v ? -1 : 1;
          want = o.side < 0 ? Math.min(want, face.y - reach) : Math.max(want, face.y + reach);
          if (a < L * 0.9 + face.r && (o.y - face.y) * o.side < reach) o.y += o.side * L * 0.6 * dt;
        }
      }

      want = clamp(want, low, H - low);
      a = clamp((o.y - want) / L, -0.6, 0.6);
      o.pitch += (a - o.pitch) * (1 - Math.exp(-dt / 0.55));
      o.yaw += clamp(o.to - o.yaw, -2.5 * dt, 2.5 * dt);
      o.bend += ((o.yaw - was) / Math.max(dt, 0.001) * 0.42 - o.bend) * (1 - Math.exp(-dt / 0.2));
      o.dart *= Math.exp(-dt / 0.7);
      v = L * (0.34 * o.pace * (0.8 + 0.2 * Math.sin(o.age * 1.3 + o.seed)) + 1.7 * o.dart) * (calm ? 0.45 : 1) * (lure ? 0.75 : front ? 1 : 1.5) * clamp(give, 0.4, 1.4);
      if (-Math.cos(o.yaw) * (o.x < W / 2 ? -1 : 1) > 0) v *= clamp(Math.min(o.x, W - o.x) / (L * 0.5), 0.35, 1);      // it slows for the glass
      o.x -= Math.cos(o.yaw) * v * dt; o.y -= Math.sin(o.pitch) * v * dt * 1.2;
      o.lash = 0.62 + 0.4 * clamp(v / L - 0.25, 0, 1.4);
      o.phase += (3.2 + 7.5 * v / L) * dt * (calm ? 0.5 : 1); o.beat += (3.4 + 3 * v / L) * dt * (calm ? 0.5 : 1);
      o.y = clamp(o.y, low * 0.8, H - low * 0.8);
    }

    s.step = function (dt, face, tips) {
      crowd += (clamp(1.12 - 0.06 * all.length, 0.68, 1) - crowd) * (1 - Math.exp(-dt / 0.8));     // many of them are each a little smaller
      all.forEach(function (o) {
        o.age += dt;
        if (o.going) { o.going += dt / 0.6; if (o.going >= 1) o.gone = true; }
        if (o.held) {                                // it struggles, a little
          o.phase += 13 * dt; o.beat += 9 * dt; o.lash = 1; o.pitch *= Math.exp(-dt / 0.2); o.bend = 0.4 * Math.sin(o.age * 4); o.yaw += (o.to + 0.3 * Math.sin(o.age * 2) - o.yaw) * (1 - Math.exp(-dt / 0.2));
        } else swim(o, dt, face, tips);
      });
      all = all.filter(function (o) { return !o.gone; });
    };

    /* one on its way behind you or back fades over you, and does not jump */
    function show(g, alpha, front) {                 // whether there were any
      var some = all.filter(function (o) { return front ? o.d > 0.45 : o.d < 0.55; });
      some.sort(function (a, b) { return a.d - b.d; }).forEach(function (o) {
        o.length = length(o);
        /* a little off the side view, so it can be seen that it is solid */
        var yaw = o.yaw, off = 0.2 * Math.sin(o.age * 0.4 + o.seed);
        o.yaw = yaw + off; o.roll = 0.06 * Math.sin(o.age * 0.7 + o.seed);
        o.far = o.held ? 0 : clamp(0.4 - o.d, 0, 0.24);
        draw(g, o, alpha * (1 - smooth(o.going)) * (front ? smooth((o.d - 0.45) / 0.1) : 1));
        o.yaw = yaw;
      });
      return some.length > 0;
    }
    s.behind = function (g, alpha) { return show(g, alpha, false); };
    s.front = function (g, alpha) { show(g, alpha, true); };
    return s;
  }

  win.Goldfish = { open: open, draw: draw, works: works };
})(window);
