import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three/webgpu';
import { createBlur, type Layer } from './blur';
import { lite } from './device';

export type Motion = { drag: number; velocity: number; dragging: boolean; x: number; tilt: number };
export type View = { slot: number; side: number; dim: number; reach: number };

type Uniforms = { time: { value: number }; ripple: { value: number }; dim: { value: number }; slosh: { value: THREE.Vector2 } };

export type Actor = {
  node: THREE.Group;
  uniforms: Uniforms;
  papers: THREE.MeshPhysicalNodeMaterial[];
  place: number;
  goal: number | null;
  last: number | null;
  speed: number;
  angle: number;
  wait: number;
  turned: number | null;
  x: number;
  slosh: THREE.Vector2;
  wobble: THREE.Vector2;
};

export type Actors = Map<string, Actor>;

const MIDDLE = 1.52;
const CIRCLE = Math.PI * 2;

export const createActor = (node: THREE.Group, uniforms: Uniforms, papers: THREE.MeshPhysicalNodeMaterial[]): Actor => ({
  node,
  uniforms,
  papers,
  place: 0,
  goal: null,
  last: null,
  speed: 0,
  angle: 0,
  wait: 0,
  turned: null,
  x: 0,
  slosh: new THREE.Vector2(),
  wobble: new THREE.Vector2(),
});

type Props = {
  actors: RefObject<Actors>;
  place: RefObject<(id: string) => number>;
  view: RefObject<View>;
  direction: RefObject<number>;
  motion: RefObject<Motion>;
  need: number;
  onReady: () => void;
  onGone: (id: string) => void;
};

export default function Rig({ actors, place, view, direction, motion, need, onReady, onGone }: Props) {
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), []);
  const blur = useMemo(() => createBlur(), []);
  const state = useRef({ time: 0, started: false, skip: false });
  useEffect(() => () => blur.dispose(), [blur]);

  useFrame(({ gl, scene, camera }, frameDelta) => {
    const delta = Math.min(frameDelta, 1 / 20);
    const m = motion.current;
    const still = calm.matches;
    const s = state.current;
    const v = view.current;
    if (!m.dragging) {
      m.drag += m.velocity;
      m.velocity *= 0.92;
    }
    const dragged = m.drag;
    m.drag = 0;
    if (!still) s.time += delta;
    const layers: Layer[] = [];
    let centred = false;

    actors.current.forEach((actor, id) => {
      const target = place.current(id);
      const lead = target === 0;
      if (actor.goal !== target) {
        const first = actor.goal === null;
        if (first) actor.place = s.started ? target + direction.current * v.reach : target;
        const moving = gsap.isTweening(actor);
        gsap.killTweensOf(actor);
        actor.goal = target;
        if (still || Math.abs(target - actor.place) > 3.5) actor.place = target;
        else if (actor.place !== target) gsap.to(actor, { place: target, duration: moving ? 1.2 : 1.6, ease: moving ? 'power3.out' : 'power3.inOut' });
      }
      const away = Math.abs(actor.place);
      const { node } = actor;
      if (Math.abs(target) > 2 && away > 1.9) {
        node.visible = false;
        onGone(id);
        return;
      }

      const focus = Math.max(0, 1 - away);
      const scale = v.side + (1 - v.side) * focus;
      const dim = v.dim + (1 - v.dim) * focus;

      if (lead && away < 0.06) {
        actor.wait += delta;
        const pace = still ? 0 : THREE.MathUtils.clamp((actor.wait - 3.5) / 3, 0, 1);
        actor.angle += delta * pace * (0.1 + (1 - Math.cos(actor.angle)) * 0.07);
      } else {
        actor.wait = 0;
        const front = Math.round(actor.angle / CIRCLE) * CIRCLE;
        actor.angle += (front - actor.angle) * (1 - Math.exp(-delta * 6));
      }
      if (lead && dragged) {
        actor.angle += dragged;
        actor.wait = 0;
      }

      node.visible = away < 2.4;
      const moving = Math.sin(Math.min(away, 1) * Math.PI);
      node.position.set(actor.place * v.slot, (1 - scale) * MIDDLE, (lead ? 0.9 : -0.9) * moving);
      node.scale.setScalar(scale);
      node.rotation.y = actor.angle - direction.current * moving * 0.55;
      node.rotation.z += ((still ? 0 : -m.tilt * focus) - node.rotation.z) * 0.06;

      const turn = actor.turned === null ? 0 : THREE.MathUtils.clamp(node.rotation.y - actor.turned, -0.3, 0.3);
      const shift = actor.turned === null ? 0 : node.position.x - actor.x;
      const speed = actor.last === null ? 0 : (actor.place - actor.last) / delta;
      const push = THREE.MathUtils.clamp(speed - actor.speed, -0.6, 0.6);
      actor.turned = node.rotation.y;
      actor.x = node.position.x;
      actor.last = actor.place;
      actor.speed = speed;

      if (!still) {
        const idleX = Math.sin(s.time * 1.5) * 1.9 + Math.sin(s.time * 2.4 + 1) * 0.8;
        const idleY = Math.cos(s.time * 1.2) * 1.5;
        actor.wobble.x += (-actor.slosh.x * 95 - actor.wobble.x * 1.7 + idleX) * delta + turn * 0.45 - push * 0.5;
        actor.wobble.y += (-actor.slosh.y * 78 - actor.wobble.y * 1.7 + idleY) * delta + turn * 0.27;
        actor.slosh.addScaledVector(actor.wobble, delta).clampScalar(-0.17, 0.17);
      }
      actor.uniforms.time.value = s.time;
      actor.uniforms.ripple.value = Math.min(0.6, actor.wobble.length() * 0.8);
      actor.uniforms.slosh.value.copy(actor.slosh);
      actor.uniforms.dim.value = dim;
      actor.papers.forEach((paper) => paper.color.setScalar(dim));

      if (lead) centred = true;
      if (node.visible) layers.push({ node, turn: still ? 0 : turn, shift: still ? 0 : shift });
    });

    const busy = m.dragging || layers.some((layer) => Math.abs(layer.turn) > 0.004 || Math.abs(layer.shift) > 0.002);
    s.skip = lite && !busy && !s.skip;
    if (!s.skip) blur.render(gl as unknown as THREE.WebGPURenderer, scene as unknown as THREE.Scene, camera, lite ? [] : layers);
    if (!s.started && centred && actors.current.size >= need) {
      s.started = true;
      onReady();
    }
  }, 1);

  return null;
}
