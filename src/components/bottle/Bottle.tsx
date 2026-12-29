import { useLoader, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import data from '@/assets/models/shapes.json';
import studioUrl from '@/assets/models/studio.hdr?url&no-inline';
import { LabelLoader } from './loader';
import { createActor, type Actor, type Actors } from './Rig';
import { createCap, createMaterials, createPaper } from './shaders';

const queues = new WeakMap<object, Promise<unknown>>();

export type BottleData = {
  id: string;
  name: string;
  shape: keyof typeof data;
  liquid: string;
  model: string;
  label: string;
  neck: string;
  labelNormal: string;
  labelOrm: string;
  neckNormal: string;
  neckOrm: string;
  poster: string;
  posterHeight: number;
  posterShift: number;
};

function tint(hex: string) {
  const color = new THREE.Color(hex);
  const peak = Math.max(color.r, color.g, color.b);
  return new THREE.Color().setRGB(0.28 + (0.66 * color.r) / peak, 0.045 + (0.8 * color.g) / peak, 0.004 + (0.3 * color.b) / peak);
}

function half(profile: number[][], z: number, axis: number) {
  for (let i = 0; i < profile.length - 1; i++) {
    const p = profile[i]!;
    const q = profile[i + 1]!;
    if (z >= p[0]! && z <= q[0]!) return p[axis]! + ((q[axis]! - p[axis]!) * (z - p[0]!)) / (q[0]! - p[0]! || 1);
  }
  return profile[profile.length - 1]![axis]!;
}

const PANELS: Record<keyof typeof data, [number, number, number, number]> = {
  square: [0.45, 0.31, 1.556, 0.35],
  gentleman: [0.49, 1.04, 1.6, 0],
  barrel: [0.46, 0.3, 1.2, 0],
};

function sections(profile: number[][]) {
  const count = 256;
  const top = profile[profile.length - 1]![0]!;
  const pixels = new Uint16Array(count * 4);
  for (let i = 0; i < count; i++) {
    const z = (top * i) / (count - 1);
    for (let axis = 0; axis < 3; axis++) pixels[i * 4 + axis] = THREE.DataUtils.toHalfFloat(half(profile, z, axis + 1));
  }
  const texture = new THREE.DataTexture(pixels, count, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, top };
}

const textures = (bottle: BottleData) => [bottle.label, bottle.neck, bottle.labelNormal, bottle.labelOrm, bottle.neckNormal, bottle.neckOrm];

export function preload(bottle: BottleData) {
  useLoader.preload(GLTFLoader, bottle.model);
  useLoader.preload(LabelLoader, textures(bottle));
}

export function Loaded({ bottle, onLoad }: { bottle: BottleData; onLoad: (id: string) => void }) {
  useLoader(GLTFLoader, bottle.model);
  useLoader(LabelLoader, textures(bottle));
  useEffect(() => onLoad(bottle.id), [bottle.id, onLoad]);
  return null;
}

type Props = { bottle: BottleData; actors: RefObject<Actors> };

export default function Bottle({ bottle, actors }: Props) {
  const gltf = useLoader(GLTFLoader, bottle.model);
  const maps = useLoader(LabelLoader, textures(bottle)) as THREE.Texture[];
  const studio = useLoader(HDRLoader, studioUrl);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const group = useRef<THREE.Group>(null);
  const shape = data[bottle.shape];

  useEffect(() => {
    studio.mapping = THREE.EquirectangularReflectionMapping;
    studio.minFilter = THREE.LinearFilter;
    scene.environment = studio;
    scene.environmentIntensity = 0.55;
    scene.environmentRotation.set(0, 2, 0);
  }, [studio, scene]);

  maps.forEach((map, index) => {
    map.colorSpace = index < 2 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.flipY = false;
    map.anisotropy = (gl as unknown as THREE.WebGPURenderer).getMaxAnisotropy();
  });

  const parts = useMemo(() => {
    const find = (name: string) => (gltf.scene.getObjectByName(name) as THREE.Mesh).geometry;
    return { glass: find('glass'), liquid: find('liquid'), label: find('label'), cap: find('cap'), neckband: find('neckband') };
  }, [gltf]);

  const profile = useMemo(() => sections(shape.profile), [shape]);
  useEffect(() => () => profile.texture.dispose(), [profile]);

  const materials = useMemo(() => {
    const level = shape.level;
    const inner = (axis: number, z: number) => half(shape.profile, z, axis) - shape.wall;
    return createMaterials(
      {
        level,
        floor: shape.floor,
        wall: shape.wall,
        top: profile.top,
        chamfer: 'chamfer' in shape && shape.chamfer ? 1 : 0,
        panel: PANELS[bottle.shape],
        tint: tint(bottle.liquid),
        half: new THREE.Vector2(inner(1, level), inner(2, level)),
        slope: new THREE.Vector2((inner(1, level + 0.04) - inner(1, level - 0.04)) / 0.08, (inner(2, level + 0.04) - inner(2, level - 0.04)) / 0.08),
      },
      profile.texture,
      studio,
    );
  }, [shape, profile, bottle.shape, bottle.liquid, studio]);

  const paper = useMemo(() => {
    const [labelMap, neckMap, labelNormal, labelOrm, neckNormal, neckOrm] = maps as [THREE.Texture, THREE.Texture, THREE.Texture, THREE.Texture, THREE.Texture, THREE.Texture];
    return { label: createPaper(labelMap, labelNormal, labelOrm, 0.03), neck: createPaper(neckMap, neckNormal, neckOrm, 0.14) };
  }, [maps]);
  const cap = useMemo(() => createCap(bottle.shape === 'barrel', materials.uniforms.dim), [bottle.shape, materials]);
  useEffect(() => () => [materials.liquid, materials.glass, paper.label, paper.neck, cap].forEach((material) => material.dispose()), [materials, paper, cap]);

  useEffect(() => {
    const list = actors.current;
    const node = group.current!;
    let actor: Actor | undefined;
    let alive = true;
    const join = () => {
      if (!alive) return;
      actor = createActor(node, materials.uniforms, [paper.label, paper.neck]);
      list.set(bottle.id, actor);
    };
    const next = (queues.get(gl) ?? Promise.resolve())
      .then(() => {
        if (!alive) return;
        node.visible = true;
        const compiled = (gl as unknown as THREE.WebGPURenderer).compileAsync(node, camera, scene as unknown as THREE.Scene);
        node.visible = false;
        return compiled;
      })
      .then(join, join);
    queues.set(gl, next);
    return () => {
      alive = false;
      if (!actor) return;
      gsap.killTweensOf(actor);
      list.delete(bottle.id);
    };
  }, [actors, bottle.id, materials, paper, gl, camera, scene]);

  return (
    <group ref={group} visible={false}>
      <mesh geometry={parts.liquid} material={materials.liquid} />
      <mesh geometry={parts.label} material={paper.label} />
      <mesh geometry={parts.cap} material={cap} />
      <mesh geometry={parts.neckband} material={paper.neck} />
      <mesh geometry={parts.glass} material={materials.glass} renderOrder={2} />
    </group>
  );
}
