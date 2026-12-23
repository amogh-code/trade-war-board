// The sea. Depth is the distance to the nearest coast, tinted and contoured like a chart.
// Ripples lift the sea floor for a moment, so the contour lines themselves ripple.
const RINGS = 14;
const SHADER = `#version 300 es
precision highp float;
uniform sampler2D deep; uniform vec2 board, shift; uniform float zoom, now; uniform vec4 ring[${RINGS}]; uniform vec3 tone;
out vec4 ink;
float line(float v, float at, float w) { float f = fwidth(v); return 1. - smoothstep(w * f, (w + 1.) * f, abs(v - at)); }
void main() {
  vec2 p = (vec2(gl_FragCoord.x, -gl_FragCoord.y) + shift) / zoom, c = clamp(p, vec2(0), board);
  float d = texture(deep, c / board).r * 64. + distance(p, c), h = 0.;
  for (int k = 0; k < ${RINGS}; k++) {
    float age = now - ring[k].z; if (ring[k].w == 0. || age < 0. || age > 3.4) continue;
    float r = distance(p, ring[k].xy), front = age * 105., x = (r - front) / 30.;
    h += ring[k].w * exp(-x * x) * sin((r - front) * .17) * exp(-age * 1.05);
  }
  float e = d + h * 8.;
  vec3 sea = mix(vec3(.655,.808,.878), vec3(.773,.875,.918), smoothstep(5., 5.6, e));
  sea = mix(sea, vec3(.867,.925,.941), smoothstep(13., 13.6, e));
  sea = mix(sea, vec3(.945,.953,.929), smoothstep(26., 26.8, e));
  sea = mix(sea, tone, clamp(h * .5, 0., .34));
  float l = max(max(line(e, 5., .3), line(e, 13., .3)), line(e, 26., .3)) * .34;
  l = max(l, line(h, .14, .5) * .5 * smoothstep(.002, .01, fwidth(h) * zoom));
  ink = vec4(mix(sea, mix(vec3(.16,.28,.36), tone, clamp(abs(h) * 3., 0., .9)), l), 1.);
}`;

export class Water {
  constructor(canvas) {
    this.canvas = canvas; this.rings = []; this.tone = [.68, .07, .43];
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return;
    const make = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0,1);}')); gl.attachShader(p, make(gl.FRAGMENT_SHADER, SHADER));
    gl.linkProgram(p); gl.useProgram(p); this.at = n => gl.getUniformLocation(p, n);
  }
  /** depth: bytes, 64 chart units = 255 */
  floor(depth, w, h, board) {
    const { gl } = this; this.board = board; if (!gl) return;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D, this.tex ||= gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, depth);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  drop(x, y, size, now) { this.rings.push([x, y, now, size]); if (this.rings.length > RINGS) this.rings.shift(); }
  busy(now) { return this.rings.some(r => now - r[2] < 3.4); }
  draw(view, now, ratio) {
    const { gl, canvas } = this, W = Math.round(canvas.clientWidth * ratio), H = Math.round(canvas.clientHeight * ratio); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    if (!gl) { canvas.style.background = '#e4eef0'; return; }
    gl.viewport(0, 0, W, H); gl.uniform2f(this.at('board'), ...this.board); gl.uniform1f(this.at('zoom'), view.zoom * ratio);
    gl.uniform2f(this.at('shift'), -view.x * ratio, H - view.y * ratio); gl.uniform1f(this.at('now'), now); gl.uniform3f(this.at('tone'), ...this.tone);
    const flat = new Float32Array(RINGS * 4); this.rings.forEach((r, i) => flat.set(r, i * 4)); gl.uniform4fv(this.at('ring'), flat);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/** Distance to the nearest marked cell, in cells (Felzenszwalb and Huttenlocher, 2012). */
export function distances(mark, w, h) {
  const FAR = 1e9, g = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < g.length; i++) g[i] = mark[i] >= 0 ? 0 : FAR;
  const pass = (at, step, len) => {
    for (let q = 0; q < len; q++) f[q] = g[at + q * step];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) { let s; do s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); while (s <= z[k] && --k >= 0); v[++k] = q; z[k] = s; z[k + 1] = Infinity; }
    for (let q = 0, i = 0; q < len; q++) { while (z[i + 1] < q) i++; g[at + q * step] = (q - v[i]) ** 2 + f[v[i]]; }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  return g.map(Math.sqrt);
}
