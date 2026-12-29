import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import * as THREE from 'three/webgpu';
import Bottle, { Loaded, preload, type BottleData } from './bottle/Bottle';
import { lite } from './bottle/device';
import Rig, { type Actors, type Motion, type View } from './bottle/Rig';

export type { BottleData };

type Props = { bottles: BottleData[]; stage?: string; label?: string };

const TAN = Math.tan((22.6 * Math.PI) / 360);

function Fit({ hero, view }: { hero: boolean; view: RefObject<View> }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  useEffect(() => {
    const wide = innerWidth >= 640;
    const focus = hero ? (size.width / 1.4) * (wide ? 0.52 : 0.62) * 1.6 : size.width;
    const distance = Math.max(9.2, 5.2 / (focus / size.height));
    camera.position.set(0, 1.55 + distance * 0.04, distance);
    camera.lookAt(0, 1.52, 0);
    camera.updateProjectionMatrix();
    const span = 2 * distance * TAN * (size.width / size.height);
    view.current = hero
      ? { slot: (span / 1.4) * (wide ? 0.38 : 0.4), side: 0.5, dim: 0.55, reach: 1 }
      : { slot: span * 0.45, side: 0.75, dim: 1, reach: 2 };
  }, [camera, size, hero, view]);
  return null;
}

export default function BottleStage({ bottles, stage, label }: Props) {
  const hero = stage === 'hero';
  const first = bottles[0]!.id;
  const [active, setActive] = useState(first);
  const [shown, setShown] = useState(first);
  const [cast, setCast] = useState([first]);
  const actors = useRef<Actors>(new Map());
  const view = useRef<View>({ slot: 1, side: 0.5, dim: 0.55, reach: 1 });
  const direction = useRef(0);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const motion = useRef<Motion>({ drag: 0, velocity: 0, dragging: false, x: 0, tilt: 0 });
  const find = (id: string) => bottles.find((item) => item.id === id) ?? bottles[0]!;
  const bottle = find(shown);
  const offset = (id: string) => {
    const total = bottles.length;
    const from = bottles.findIndex((item) => item.id === shown);
    const to = bottles.findIndex((item) => item.id === id);
    return ((to - from + total + 3) % total) - 3;
  };
  const place = useRef(offset);
  place.current = hero ? offset : (id: string) => (id === shown ? 0 : -direction.current * 2.5);

  useEffect(() => {
    const wanted = bottles.filter((item) => (hero ? Math.abs(place.current(item.id)) <= (ready ? 2 : 1) : item.id === shown)).map((item) => item.id);
    const add = () => setCast((list) => (wanted.every((id) => list.includes(id)) ? list : [...new Set([...list, ...wanted])]));
    const near = wanted.filter((id) => Math.abs(place.current(id)) <= 1);
    if (!lite || !ready || near.some((id) => !actors.current.has(id))) return add();
    const later = setTimeout(add, 1700);
    return () => clearTimeout(later);
  }, [bottles, hero, shown, ready]);

  const swap = useCallback((id: string) => setShown(id), []);
  const drop = useCallback((id: string) => setCast((list) => (list.includes(id) && Math.abs(place.current(id)) > 2 ? list.filter((item) => item !== id) : list)), []);
  const started = useCallback(() => {
    setReady(true);
    if (hero) host.current?.closest('[data-hero]')?.setAttribute('data-live', '');
  }, [hero]);

  useEffect(() => {
    if (ready && !lite) bottles.forEach(preload);
  }, [ready, bottles]);

  useEffect(() => {
    const change = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string; stage?: string; direction?: number }>).detail;
      if (detail.stage !== stage || !bottles.some((item) => item.id === detail.id)) return;
      direction.current = detail.direction ?? 1;
      setActive(detail.id);
    };
    addEventListener('flavor', change);
    return () => removeEventListener('flavor', change);
  }, [bottles, stage]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry!.isIntersecting), { rootMargin: '150px' });
    observer.observe(host.current!);
    const point = (event: PointerEvent) => (motion.current.tilt = (event.clientX / innerWidth - 0.5) * 0.07);
    addEventListener('pointermove', point, { passive: true });
    return () => {
      observer.disconnect();
      removeEventListener('pointermove', point);
    };
  }, []);

  const release = () => (motion.current.dragging = false);
  const turn = (amount: number) => (motion.current.velocity += amount * 0.08);

  return (
    <div
      ref={host}
      role="img"
      tabIndex={0}
      aria-label={label ?? `Botella de Jack Daniel's ${bottle.name}. Arrastra o usa las flechas para girarla.`}
      className="relative size-full [container-type:size] cursor-grab touch-pan-y rounded-3xl select-none active:cursor-grabbing"
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') turn(-0.35);
        if (event.key === 'ArrowRight') turn(0.35);
      }}
      onPointerDown={(event) => {
        motion.current.dragging = true;
        motion.current.x = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const m = motion.current;
        if (!m.dragging) return;
        m.velocity = (event.clientX - m.x) * 0.012;
        m.drag += m.velocity;
        m.x = event.clientX;
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span aria-hidden="true" className={`absolute bottom-[2%] h-[7%] rounded-[50%] bg-black/70 blur-xl ${hero ? 'inset-x-[34%]' : 'inset-x-[12%]'}`} />
      <span aria-hidden="true" className={`absolute bottom-[1%] h-[5%] rounded-[50%] bg-glow/45 blur-2xl ${hero ? 'inset-x-[38%]' : 'inset-x-[22%]'}`} />
      <img
        src={bottle.poster}
        alt=""
        draggable={false}
        fetchPriority="high"
        className={`poster ${hero ? 'poster-hero' : ''}`}
        style={{ '--h': bottle.posterHeight, '--y': bottle.posterShift, opacity: ready ? 0 : 1 } as CSSProperties}
      />
      <Canvas
        aria-hidden="true"
        className={`pointer-events-none ${hero ? '[mask-image:linear-gradient(90deg,transparent_13%,#000_21%,#000_79%,transparent_87%)] sm:[mask-image:linear-gradient(90deg,transparent_4%,#000_17%,#000_83%,transparent_96%)]' : '[mask-image:linear-gradient(90deg,transparent,#000_20%,#000_80%,transparent)]'}`}
        style={{ position: 'absolute', left: hero ? '-20%' : '-30%', top: '-3%', width: hero ? '140%' : '160%', height: '106%', opacity: ready ? 1 : 0, transition: 'opacity 0.6s ease' }}
        dpr={lite ? [1, 1.25] : [1, 1.75]}
        resize={{ offsetSize: true }}
        frameloop={visible ? 'always' : 'never'}
        camera={{ fov: 22.6, position: [0, 1.9, 8.4] }}
        gl={async (props) => {
          const renderer = new THREE.WebGPURenderer({ ...(props as object), antialias: true, alpha: true });
          await renderer.init();
          return renderer;
        }}
        onCreated={({ gl }) => (gl.toneMapping = THREE.NeutralToneMapping)}
      >
        <Fit hero={hero} view={view} />
        <directionalLight position={[-3, 4, 5]} intensity={0.9} color="#fff0da" />
        <directionalLight position={[4, 2, -2]} intensity={1.6} color="#ffd9a0" />
        {cast.map((id) => (
          <Suspense key={id} fallback={null}>
            <Bottle bottle={find(id)} actors={actors} />
          </Suspense>
        ))}
        <Rig actors={actors} place={place} view={view} direction={direction} motion={motion} need={hero ? 3 : 1} onReady={started} onGone={drop} />
        <Suspense fallback={null}>
          <Loaded key={active} bottle={find(active)} onLoad={swap} />
        </Suspense>
      </Canvas>
    </div>
  );
}
