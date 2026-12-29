import * as Shading from 'three/tsl';
import * as THREE from 'three/webgpu';
import { lite } from './device';

const STEPS = lite ? 20 : 28;
const STRIDE = lite ? 0.04 : 0.028;
const REFINE = 5;

const {
  Break, Fn, If, Loop, abs, asin, atan, cameraPosition, clamp, cos, dot, exp, float, length, max, min, mix, modelWorldMatrix,
  modelWorldMatrixInverse, mx_noise_float, normalLocal, normalize, positionGeometry, positionLocal, positionWorld, pow, reflect, refract,
  sign, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4,
} = Shading as unknown as Record<string, any>;

type Node = any;

export type Settings = {
  level: number;
  floor: number;
  wall: number;
  top: number;
  chamfer: number;
  panel: [number, number, number, number];
  tint: THREE.Color;
  half: THREE.Vector2;
  slope: THREE.Vector2;
};

const WAVES = [
  { x: 0.97, z: 0.24, k: 14, a: 0.0085 },
  { x: -0.41, z: 0.91, k: 21, a: 0.0058 },
  { x: 0.66, z: -0.75, k: 33, a: 0.0034 },
  { x: -0.96, z: -0.29, k: 52, a: 0.0018 },
].map((wave) => ({ ...wave, speed: Math.sqrt(98 * wave.k) * 0.3 }));

const down = (from: Node, to: Node, value: Node) => smoothstep(to, from, value).oneMinus();
const local = (direction: Node) => modelWorldMatrixInverse.mul(vec4(direction, 0)).xyz;
const spin = (direction: Node) => modelWorldMatrix.mul(vec4(direction, 0)).xyz;

export function createMaterials(settings: Settings, profile: THREE.Texture, studio: THREE.Texture) {
  const u = {
    time: uniform(0),
    dim: uniform(1),
    ripple: uniform(0),
    slosh: uniform(new THREE.Vector2()),
    level: uniform(settings.level),
    floor: uniform(settings.floor),
    wall: uniform(settings.wall),
    top: uniform(settings.top),
    chamfer: uniform(settings.chamfer),
    panel: uniform(new THREE.Vector4(...settings.panel)),
    tint: uniform(settings.tint),
    half: uniform(settings.half),
    slope: uniform(settings.slope),
  };

  const strength = () => u.ripple.add(0.08);
  const phase = (wave: (typeof WAVES)[number], p: Node) => p.x.mul(wave.x).add(p.y.mul(wave.z)).mul(wave.k).sub(u.time.mul(wave.speed));
  const height = (p: Node) => WAVES.reduce((sum, wave) => sum.add(sin(phase(wave, p)).mul(wave.a)), float(0)).mul(strength()).add(dot(u.slosh, p));
  const drift = (p: Node) => WAVES.reduce((sum, wave) => sum.add(vec2(wave.x, wave.z).mul(cos(phase(wave, p)).mul(wave.a * 0.8))), vec2(0, 0)).mul(strength());
  const waveNormal = (p: Node) => {
    const gradient = WAVES.reduce((sum, wave) => sum.add(vec2(wave.x, wave.z).mul(cos(phase(wave, p)).mul(wave.a * wave.k))), vec2(0, 0)).mul(strength()).add(u.slosh);
    return normalize(vec3(gradient.x.negate(), 1, gradient.y.negate()));
  };

  const section = (y: Node) => texture(profile, vec2(clamp(y.div(u.top), 0, 1).mul(255 / 256).add(0.5 / 256), 0.5)).level(float(0)).xyz;
  const equirect = (d: Node) => vec2(atan(d.z, d.x).div(6.2831853).add(0.5), asin(clamp(d.y, -1, 1)).div(3.1415927).add(0.5));
  const room = (d: Node) => texture(studio, equirect(d)).level(float(0)).rgb;
  const strip = (r: Node, azimuth: number, width: number) => {
    const raw = atan(r.x, r.z).sub(azimuth);
    const angle = atan(sin(raw), cos(raw));
    return smoothstep(width * 0.62, width, abs(angle)).oneMinus().mul(smoothstep(-0.85, -0.25, r.y)).mul(down(0.92, 0.45, r.y));
  };
  const softboxes = (r: Node) =>
    vec3(1, 0.94, 0.86).mul(strip(r, -1.15, 0.13).mul(1.9))
      .add(vec3(1, 1, 1).mul(strip(r, 1.35, 0.18).mul(2.1)))
      .add(vec3(1, 0.78, 0.5).mul(strip(r, 2.75, 0.3).mul(1.1)))
      .add(vec3(1, 0.9, 0.74).mul(strip(r, -0.45, 0.035).mul(0.9)));

  const sideAt = Fn(([p, size, corner]: Node[]) => {
    const r = min(corner, min(size.x, size.y));
    const q = abs(p).sub(size).add(r);
    const rounded = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(r);
    const c = abs(p).sub(size);
    const flat = max(max(c.x, c.y), c.x.add(c.y).add(r).mul(0.7071));
    const k = clamp(r.div(min(size.x, size.y)).sub(0.45).div(0.55), 0, 1);
    return mix(rounded, mix(flat, rounded, k), u.chamfer);
  });

  const bounds = Fn(([p]: Node[]) => {
    const s = section(p.y);
    const side = sideAt(p.xz, s.xy.sub(u.wall), max(s.z.sub(u.wall), 0.04));
    return vec3(side, p.y.sub(u.level).sub(height(spin(p).xz)), u.floor.sub(p.y));
  });

  const distanceTo = (p: Node) => {
    const b = bounds(p).toVar();
    return max(b.x, max(b.y, b.z));
  };

  const march = Fn(([origin, dir]: Node[]) => {
    const inside = float(0.02).toVar();
    const t = float(0.02).toVar();
    Loop(STEPS, () => {
      const d = distanceTo(origin.add(dir.mul(t))).toVar();
      If(d.greaterThan(0), () => {
        Break();
      });
      inside.assign(t);
      t.addAssign(max(d.mul(-0.85), STRIDE));
    });
    Loop(REFINE, () => {
      const mid = inside.add(t).mul(0.5).toVar();
      If(distanceTo(origin.add(dir.mul(mid))).greaterThan(0), () => {
        t.assign(mid);
      }).Else(() => {
        inside.assign(mid);
      });
    });
    return inside;
  });

  const outward = Fn(([p]: Node[]) => {
    const b = bounds(p).toVar();
    const result = vec3(0, 1, 0).toVar();
    If(b.y.greaterThan(b.x).and(b.y.greaterThan(b.z)), () => {
      result.assign(vec3(0, 1, 0));
    }).ElseIf(b.z.greaterThan(b.x), () => {
      result.assign(vec3(0, -1, 0));
    }).Else(() => {
      const s = section(p.y).toVar();
      const size = s.xy.sub(u.wall);
      const corner = max(s.z.sub(u.wall), 0.04);
      const a = abs(p.xz);
      const gradient = vec2(
        sideAt(a.add(vec2(0.006, 0)), size, corner).sub(sideAt(a.sub(vec2(0.006, 0)), size, corner)),
        sideAt(a.add(vec2(0, 0.006)), size, corner).sub(sideAt(a.sub(vec2(0, 0.006)), size, corner)),
      );
      const slope = section(p.y.add(0.09)).xy.sub(section(p.y.sub(0.09)).xy).div(0.18);
      const g = normalize(gradient).mul(sign(p.xz)).toVar();
      result.assign(normalize(vec3(g.x, dot(abs(g), slope).negate(), g.y)));
    });
    return result;
  });

  const backdrop = (d: Node) => {
    const card = down(0.35, -0.75, d.z).mul(exp(d.x.mul(d.x).mul(-6)));
    const ground = down(0, -0.6, d.y);
    const sky = smoothstep(-0.2, 0.9, d.y).mul(0.4);
    const base = vec3(1, 0.93, 0.8).mul(card.mul(0.62).add(ground.mul(0.6)).add(sky.mul(0.1)).add(0.1));
    const shade = down(0.24, 0.05, abs(abs(d.x).sub(0.55))).mul(0.78).oneMinus();
    const line = down(0.07, 0, abs(abs(d.x).sub(0.3))).mul(down(0.1, -0.4, d.z));
    return base.mul(shade).add(line.mul(0.55)).add(softboxes(d).mul(0.55)).add(room(d).mul(0.14));
  };

  const surface = varying(step(0.9, normalLocal.y).mul(step(u.level.sub(0.02), positionGeometry.y)));
  const shellNormal = varying(normalLocal);

  const liquid = new THREE.NodeMaterial();
  liquid.positionNode = Fn(() => {
    const p = positionGeometry.toVar();
    const world = spin(p).toVar();
    const weight = max(0, abs(p.y.sub(u.level)).div(0.24).oneMinus());
    const lift = weight.mul(height(world.xz)).toVar();
    const top = step(0.9, normalLocal.y).mul(step(u.level.sub(0.02), p.y));
    const interior = smoothstep(0.55, 0.95, max(abs(p.x).div(u.half.x), abs(p.z).div(u.half.y))).oneMinus().mul(top);
    const flow = drift(world.xz);
    const shift = local(vec3(flow.x, 0, flow.y)).mul(interior);
    return vec3(
      p.x.mul(u.slope.x.mul(lift).div(u.half.x).add(1)).add(shift.x),
      p.y.add(lift),
      p.z.mul(u.slope.y.mul(lift).div(u.half.y).add(1)).add(shift.z),
    );
  })();

  liquid.fragmentNode = Fn(() => {
    const point = positionLocal.toVar();
    const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
    const ray = normalize(point.sub(eye)).toVar();
    const rippled = local(waveNormal(spin(point).xz));
    const n = normalize(mix(shellNormal, rippled, surface)).toVar();
    const facing = clamp(dot(n, ray.negate()), 0, 1);
    const dir = refract(ray, n, float(0.735)).toVar();
    If(dot(dir, dir).lessThan(0.5), () => {
      dir.assign(ray);
    });

    const travelled = march(point, dir).toVar();
    const hit = point.add(dir.mul(travelled)).toVar();
    const normalOut = outward(hit).toVar();
    const leave = refract(dir, normalOut.negate(), float(1.36)).toVar();
    const mirrored = float(0).toVar();
    If(dot(leave, leave).lessThan(0.5), () => {
      dir.assign(reflect(dir, normalOut.negate()));
      const second = march(hit, dir).toVar();
      travelled.addAssign(second);
      hit.addAssign(dir.mul(second));
      normalOut.assign(outward(hit));
      leave.assign(refract(dir, normalOut.negate(), float(1.36)));
      If(dot(leave, leave).lessThan(0.5), () => {
        leave.assign(reflect(dir, normalOut.negate()));
      });
      mirrored.assign(1);
    });

    const front = step(0.92, normalOut.z).mul(step(abs(hit.x), u.panel.x));
    const rear = step(0.92, normalOut.z.negate()).mul(step(abs(hit.x), u.panel.w));
    const paper = max(front, rear).mul(step(u.panel.y, hit.y)).mul(step(hit.y, u.panel.z));
    const seen = mix(backdrop(normalize(spin(leave))), vec3(0.5, 0.4, 0.27).mul(down(0.5, -0.5, hit.x).mul(0.45).add(0.55)), paper);

    const path = travelled.mul(smoothstep(u.level.sub(0.3), u.level, point.y).mul(0.2).oneMinus());
    const lateral = mix(abs(hit.z), abs(hit.x), step(abs(normalOut.x), abs(normalOut.z)));
    const rise = smoothstep(u.floor, u.level.sub(0.35), point.y);
    const depthLight = smoothstep(0.08, 0.42, lateral).mul(0.5).add(0.66).mul(mix(1.18, 0.72, rise));
    const color = seen.mul(depthLight).mul(pow(u.tint, vec3(path.mul(1.4).add(0.05))))
      .add(pow(u.tint, vec3(0.9)).mul(mirrored.mul(0.06).add(0.045))).toVar();
    const worldNormal = normalize(spin(n));
    const worldView = normalize(spin(ray.negate()));
    const r = reflect(worldView.negate(), worldNormal);
    const fresnel = pow(facing.oneMinus(), 5).mul(0.975).add(0.025);
    color.addAssign(room(r).mul(0.35).add(softboxes(r).mul(0.8)).mul(fresnel));

    const surfaceY = u.level.add(height(spin(point).xz));
    const meniscus = surface.oneMinus().mul(down(0.022, 0, abs(point.y.sub(surfaceY).add(0.01))));
    const shade = surface.oneMinus().mul(down(0.07, 0, abs(point.y.sub(surfaceY).add(0.075))));
    color.mulAssign(shade.mul(-0.22).add(1));
    color.addAssign(pow(u.tint, vec3(0.28)).mul(meniscus.mul(1.15)));
    return vec4(color.mul(u.dim), 1);
  })();

  const glassNormal = varying(spin(normalLocal));
  const glass = new THREE.NodeMaterial();
  glass.fragmentNode = Fn(() => {
    const n = normalize(glassNormal).toVar();
    const v = normalize(cameraPosition.sub(positionWorld)).toVar();
    const facing = abs(dot(n, v));
    const wear = mx_noise_float(positionLocal.mul(11)).mul(0.6).add(mx_noise_float(positionLocal.mul(47)).mul(0.4));
    const r = reflect(v.negate(), normalize(n.add(vec3(mx_noise_float(positionLocal.mul(23)), 0, mx_noise_float(positionLocal.mul(29))).mul(0.003))));
    const rim = pow(facing.oneMinus(), 3);
    const fresnel = rim.mul(0.96).add(0.04);
    const split = vec3(r.z.mul(0.02), 0, r.x.mul(-0.02));
    const boxes = vec3(softboxes(normalize(r.add(split))).r, softboxes(r).g, softboxes(normalize(r.sub(split))).b);
    const color = room(r).mul(fresnel.mul(0.6)).add(boxes.mul(rim.mul(0.85).add(0.13))).mul(wear.mul(0.08).add(1)).toVar();
    color.addAssign(vec3(1, 0.86, 0.62).mul(pow(facing.oneMinus(), 6).mul(0.45)));
    const alpha = rim.mul(0.4).add(0.02).add(max(wear, 0).mul(0.012)).toVar();
    const base = down(u.floor.add(0.02), u.floor.sub(0.04), positionLocal.y);
    const bent = refract(v.negate(), n, float(0.66));
    const lines = pow(sin(bent.x.mul(13).add(positionLocal.y.mul(55))).mul(0.5).add(0.5), 4);
    const body = mix(u.tint.mul(0.2), pow(u.tint, vec3(0.45)).mul(1.3), lines).add(softboxes(bent).mul(0.6));
    color.addAssign(body.mul(base).mul(0.8));
    alpha.addAssign(base.mul(0.55));
    return vec4(color.add(vec3(0.75, 0.8, 0.82).mul(alpha.mul(0.03))).mul(u.dim), clamp(alpha, 0, 1));
  })();
  Object.assign(glass, {
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });

  return { liquid, glass, uniforms: u };
}

export function createCap(wood: boolean, dim: Node) {
  const material = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, clearcoat: wood ? 0.25 : 0.4, clearcoatRoughness: 0.15 });
  const fine = mx_noise_float(positionLocal.mul(130));
  if (wood) {
    const rings = sin(length(positionLocal.xz).mul(230).add(positionLocal.y.mul(40)).add(mx_noise_float(positionLocal.mul(6)).mul(1.2))).mul(0.5).add(0.5);
    material.colorNode = mix(vec3(0.07, 0.03, 0.01), vec3(0.11, 0.05, 0.018), rings).mul(dim);
    material.roughnessNode = fine.mul(0.12).add(0.5);
  } else {
    material.colorNode = vec3(0.004, 0.004, 0.004);
    material.roughnessNode = fine.mul(0.09).add(mx_noise_float(positionLocal.mul(9)).mul(0.06)).add(0.27);
  }
  return material;
}

export function createPaper(map: THREE.Texture, normalMap: THREE.Texture, orm: THREE.Texture, coat: number) {
  return new THREE.MeshPhysicalNodeMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.3, -1.3),
    roughnessMap: orm,
    metalnessMap: orm,
    roughness: 1,
    metalness: 1,
    clearcoat: coat,
    clearcoatRoughness: 0.2,
    alphaTest: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}
