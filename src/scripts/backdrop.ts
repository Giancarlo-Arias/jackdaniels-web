import type { Theme } from './theme';

const vertex = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const fragment = `
precision mediump float;
uniform vec2 res;
uniform float time, scroll;
uniform vec3 bg, deep, glow;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.02 + 11.3; a *= 0.5; }
  return v;
}

float motes(vec2 p, float scale, float speed, float size, float seed) {
  vec2 cell = p * scale + vec2(sin(time * 0.2 + seed) * 0.4, -time * speed - scroll * scale * 0.6);
  vec2 id = floor(cell);
  float h = hash(id + seed);
  vec2 off = (vec2(hash(id + seed + 7.0), hash(id + seed + 13.0)) - 0.5) * (0.9 - 2.0 * size);
  off += 0.05 * vec2(sin(time * 0.7 + h * 20.0), cos(time * 0.5 + h * 31.0));
  return step(0.9, h) * smoothstep(size, 0.0, length(fract(cell) - 0.5 - off)) * (0.65 + 0.35 * sin(time * 1.6 + h * 30.0));
}

void main() {
  vec2 uv = gl_FragCoord.xy / res;
  vec2 p = (gl_FragCoord.xy - 0.5 * res) / res.y;
  float t = time * 0.06;
  vec2 q = vec2(fbm(p * 1.6 + t), fbm(p * 1.6 - t + 4.0));
  float smoke = fbm(p * 2.2 + q * 1.8 + vec2(0.0, -t * 2.0 + scroll));
  vec3 color = mix(deep, bg, smoothstep(0.15, 0.85, uv.y * 0.5 + smoke * 0.8));

  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float wave = sin(p.x * (1.7 + k * 0.55) + time * (0.22 + k * 0.07) + k * 1.9 + scroll * 3.0) * (0.09 + k * 0.015)
               + (q.x - 0.5) * 0.35;
    float y = p.y + 0.12 + k * 0.1 - wave;
    float line = 0.0022 / (abs(y) + 0.008);
    color += glow * line * (0.42 - k * 0.07);
    color = mix(color, color * 0.86, smoothstep(0.0, -0.22, y) * 0.35);
  }

  vec2 c1 = vec2(sin(time * 0.13) * 0.45, 0.12 + cos(time * 0.17) * 0.18);
  vec2 c2 = vec2(cos(time * 0.11 + 2.0) * 0.7, -0.35 + sin(time * 0.09) * 0.15);
  color += glow * exp(-dot(p - c1, p - c1) * 4.5) * 0.3;
  color += glow * exp(-dot(p - c2, p - c2) * 7.0) * 0.2;

  color += glow * (motes(p, 9.0, 0.35, 0.09, 0.0) * 0.7 + motes(p, 19.0, 0.2, 0.1, 3.0) * 0.4 + motes(p, 4.0, 0.55, 0.26, 9.0) * 0.16);

  color *= 1.0 - dot(p, p) * 0.22;
  color += (hash(gl_FragCoord.xy + fract(time)) - 0.5) * 0.022;
  gl_FragColor = vec4(color, 1.0);
}`;

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;

export function startBackdrop(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const u = { res: uniform('res'), time: uniform('time'), scroll: uniform('scroll'), bg: uniform('bg'), deep: uniform('deep'), glow: uniform('glow') };
  const colors = { bg: rgb('#14100d'), deep: rgb('#050403'), glow: rgb('#d0791c') };
  const target = { ...colors };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lite = matchMedia('(pointer: coarse), (max-width: 40rem)').matches;
  let time = 8;
  let last = 0;
  let pending = 60;

  const resize = () => {
    const scale = lite ? 0.45 : Math.min(devicePixelRatio, 1.5) * 0.55;
    canvas.width = Math.round(innerWidth * scale);
    canvas.height = Math.round(innerHeight * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    pending = 60;
  };
  resize();
  addEventListener('resize', resize, { passive: true });
  addEventListener('theme', (event) => {
    const theme = (event as CustomEvent<Theme>).detail;
    target.bg = rgb(theme.bg);
    target.deep = rgb(theme.deep);
    target.glow = rgb(theme.glow);
    pending = 60;
  });

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (now - last < (lite ? 66 : 40) || (reduced.matches && pending <= 0)) return;
    pending--;
    const delta = Math.min(now - last, 100) / 1000;
    last = now;
    if (!reduced.matches) time += delta;
    for (const key of ['bg', 'deep', 'glow'] as const) {
      colors[key] = colors[key].map((v, i) => v + (target[key][i]! - v) * 0.09) as Rgb;
      gl.uniform3fv(u[key], colors[key]);
    }
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.scroll, scrollY / Math.max(innerHeight, 1) * 0.12);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  requestAnimationFrame(frame);
}
