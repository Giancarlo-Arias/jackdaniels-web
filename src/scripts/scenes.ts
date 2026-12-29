import gsap from 'gsap';

let observer: IntersectionObserver | undefined;

function build(scene: HTMLElement) {
  const find = (name: string) => [...scene.querySelectorAll<HTMLElement>(`[data-${name}]`)];
  const timeline = gsap.timeline({ paused: true, delay: Number(scene.dataset.delay ?? 0), defaults: { ease: 'expo.out' } });
  timeline.from(scene, { y: 56, autoAlpha: 0, scale: 0.96, duration: 0.8 }, 0);

  find('num').forEach((el) => {
    const end = Number(el.dataset.num);
    const value = { n: Number(el.dataset.from ?? 0) };
    el.textContent = String(value.n);
    timeline.to(value, { n: end, duration: 1.5, ease: 'power3.out', onUpdate: () => (el.textContent = String(Math.round(value.n))) }, 0.25);
  });

  const parts: [string, gsap.TweenVars, number][] = [
    ['grow', { scaleX: 0, transformOrigin: 'left', duration: 0.8, stagger: 0.22 }, 0.4],
    ['wipe', { clipPath: 'inset(0 100% 0 0)', duration: 1.8, ease: 'power2.inOut' }, 0.35],
    ['line', { scaleX: 0, transformOrigin: 'left', duration: 0.9 }, 0.35],
    ['pop', { y: 18, autoAlpha: 0, duration: 0.7, stagger: 0.08 }, 0.3],
    ['zoom', { scale: 1.3, duration: 1.8 }, 0],
  ];
  parts.forEach(([name, vars, at]) => {
    const nodes = find(name);
    if (!nodes.length) return;
    const from = name === 'wipe' ? { ...vars, clipPath: 'inset(0 100% 0 0)' } : vars;
    if (name === 'wipe') timeline.fromTo(nodes, { clipPath: from.clipPath }, { clipPath: 'inset(0 0% 0 0)', duration: 1.8, ease: 'power2.inOut' }, at);
    else timeline.from(nodes, from, at);
  });
  return timeline;
}

function setup() {
  observer?.disconnect();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const timelines = new Map<Element, gsap.core.Timeline>();
  observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        timelines.get(entry.target)?.play();
        observer?.unobserve(entry.target);
      }),
    { threshold: 0.08, rootMargin: '0px 0px -12% 0px' },
  );
  document.querySelectorAll<HTMLElement>('[data-scene]').forEach((scene) => {
    timelines.set(scene, build(scene));
    observer!.observe(scene);
  });
}

document.addEventListener('astro:page-load', setup);
document.addEventListener('astro:before-swap', () => observer?.disconnect());
