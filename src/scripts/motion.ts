import gsap from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { applyTheme, pageTheme, type Theme } from './theme';

gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin);
ScrollTrigger.config({ ignoreMobileResize: true });

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)').matches;
const enter = touch ? 'top 98%' : 'top 92%';
const pace = touch ? 0.6 : 1;
let lenis: Lenis | undefined;
let context: gsap.Context | undefined;
let watcher: IntersectionObserver | undefined;

if (!reduced.matches) {
  lenis = new Lenis({ lerp: 0.1, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

const all = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];

function reveal() {
  all('[data-split]').forEach((el) => {
    const chars = el.dataset.split === 'chars';
    gsap.set(el, { visibility: 'visible' });
    SplitText.create(el, {
      type: chars ? 'words,chars' : 'words,lines',
      mask: chars ? 'words' : 'lines',
      linesClass: 'split-line',
      wordsClass: 'split-word',
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(chars ? self.chars : self.lines, {
          yPercent: 135,
          rotate: chars ? 8 : 0,
          duration: 0.9 * pace,
          ease: 'expo.out',
          stagger: (chars ? 0.028 : 0.08) * pace,
          scrollTrigger: { trigger: el, start: touch ? 'top 98%' : 'top 90%', toggleActions: 'play none none reverse' },
        }),
    });
  });

  const from: Record<string, gsap.TweenVars> = {
    up: { y: 48, autoAlpha: 0 },
    left: { x: -64, autoAlpha: 0 },
    right: { x: 64, autoAlpha: 0 },
    scale: { scale: 0.86, autoAlpha: 0 },
    clip: { clipPath: 'inset(100% 0 0 0)', autoAlpha: 0 },
  };
  all('[data-reveal]').forEach((el) => {
    const kind = el.dataset.reveal || 'up';
    gsap.fromTo(el, from[kind] ?? from.up!, {
      x: 0,
      y: 0,
      scale: 1,
      autoAlpha: 1,
      ...(kind === 'clip' && { clipPath: 'inset(0% 0 0 0)' }),
      duration: pace,
      delay: Number(el.dataset.delay ?? 0) * (touch ? 0.3 : 1),
      ease: 'expo.out',
      scrollTrigger: { trigger: el, start: enter, toggleActions: touch ? 'play none none none' : 'play none none reverse' },
    });
  });
}

function scrubbed() {
  all('[data-parallax]').forEach((el) => {
    const amount = Number(el.dataset.parallax) * 100;
    gsap.fromTo(el, { yPercent: amount }, {
      yPercent: -amount,
      ease: 'none',
      scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });

  all('[data-slide]').forEach((el) => {
    const direction = Number(el.dataset.slide);
    gsap.fromTo(el, { xPercent: direction > 0 ? -28 : 0 }, {
      xPercent: direction > 0 ? 0 : -28,
      ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
    });
  });

  all('[data-draw]').forEach((svg) => {
    gsap.fromTo(svg.querySelectorAll('path, line, circle, rect'), { drawSVG: '0%' }, {
      drawSVG: '100%',
      ease: 'none',
      stagger: 0.1,
      scrollTrigger: { trigger: svg, start: 'top 85%', end: 'center 45%', scrub: 0.5 },
    });
  });

  all('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const value = { n: 0 };
    gsap.to(value, {
      n: end,
      duration: 1.6,
      ease: 'power3.out',
      onUpdate: () => (el.textContent = String(Math.round(value.n))),
      scrollTrigger: { trigger: el, start: 'top 92%' },
    });
  });

  all('[data-meter]').forEach((el) => {
    gsap.from(el.children, {
      scaleX: 0,
      transformOrigin: 'left',
      stagger: 0.08,
      duration: 0.6,
      ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 94%' },
    });
  });

  gsap.to('[data-progress]', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
}

function worlds() {
  const home = pageTheme();
  all('[data-world]').forEach((el) => {
    const track = el.closest('[data-track]');
    if (track && getComputedStyle(track).display === 'flex') return;
    const enter = () => {
      applyTheme(JSON.parse(el.dataset.world!) as Theme);
      if (el.dataset.flavor) window.dispatchEvent(new CustomEvent('flavor', { detail: { id: el.dataset.flavor, stage: el.dataset.stage } }));
      all('[data-world]').forEach((other) => other.toggleAttribute('data-active', other === el));
    };
    ScrollTrigger.create({
      trigger: el,
      start: 'top 55%',
      end: 'bottom 55%',
      onEnter: enter,
      onEnterBack: enter,
      onLeaveBack: () => el.dataset.first !== undefined && home && applyTheme(home),
    });
  });
}

function watch() {
  watcher?.disconnect();
  watcher = new IntersectionObserver(
    (entries) => entries.forEach((entry) => entry.target.toggleAttribute('data-offscreen', !entry.isIntersecting)),
    { rootMargin: '100px' },
  );
  all('[data-live]').forEach((el) => watcher!.observe(el));
}

function setup() {
  context?.revert();
  watch();
  const theme = pageTheme();
  if (theme) applyTheme(theme);
  lenis?.resize();
  if (reduced.matches) {
    worlds();
    all('[data-count]').forEach((el) => (el.textContent = el.dataset.count!));
    return;
  }
  context = gsap.context(() => {
    reveal();
    scrubbed();
    worlds();
  });
  document.fonts.ready.then(() => ScrollTrigger.refresh());
}

const spots = new Map<string, number>();
let returning = false;

document.addEventListener('astro:before-preparation', (event) => {
  spots.set(event.from.pathname, scrollY);
  returning = event.navigationType === 'traverse';
  const load = event.loader;
  event.loader = async () => {
    await load();
    const posters = [...event.newDocument.querySelectorAll<HTMLImageElement>('img.poster')].map((poster) => {
      const image = new Image();
      image.src = poster.getAttribute('src')!;
      return image.decode();
    });
    await Promise.race([Promise.allSettled(posters), new Promise((done) => setTimeout(done, 400))]);
  };
});

function resume() {
  if (!returning) return;
  returning = false;
  const top = spots.get(location.pathname);
  if (top === undefined) return;
  requestAnimationFrame(() => {
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    if (!lenis) return scrollTo(0, top);
    lenis.resize();
    lenis.scrollTo(top, { immediate: true, force: true });
    ScrollTrigger.update();
  });
}

document.addEventListener('astro:page-load', setup);
document.addEventListener('astro:page-load', resume);
document.addEventListener('astro:before-swap', () => {
  watcher?.disconnect();
  context?.revert();
  context = undefined;
  lenis?.stop();
});
document.addEventListener('astro:after-swap', () => {
  lenis?.start();
  lenis?.scrollTo(scrollY, { immediate: true, force: true });
});
document.addEventListener('lock-scroll', () => lenis?.stop());
document.addEventListener('unlock-scroll', () => lenis?.start());
