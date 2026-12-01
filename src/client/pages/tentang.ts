import '../styles/app.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { startMotion } from '../lib/motion';
import { initTheme } from '../lib/theme';

/*
 * "Tentang" page: what SIMPEG Lite is for, in pictures. Public, no API calls.
 * Motion: hero enters, problem/solution pairs play in order, the flow line draws while scrolling and lights the steps,
 * sections fade up. prefers-reduced-motion: nothing moves and every element is shown in its final state.
 */
gsap.registerPlugin(ScrollTrigger);

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const all = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];

initTheme();
startMotion();
initTabs();
if (!reduced()) animate();

/** Screenshot gallery: accessible tabs (arrow keys, Home/End). */
function initTabs() {
  const tabs = all<HTMLButtonElement>('.ab-tab');
  const select = (tab: HTMLButtonElement, focus: boolean) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls') ?? '');
      if (!panel) continue;
      panel.hidden = !on;
      if (on && !reduced()) gsap.from(panel, { opacity: 0, y: 12, duration: 0.35, ease: 'power2.out', clearProps: 'opacity,transform' });
    }
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (e) => {
      const last = tabs.length - 1;
      const next = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(tabs[next]!, true);
    });
  });
}

function animate() {
  // Hero: text, then the app window, the phone, and the two figures.
  gsap.from('.ab-hero-text > *', { opacity: 0, y: 18, duration: 0.55, stagger: 0.08, ease: 'power2.out', clearProps: 'opacity,transform' });
  gsap.from('.ab-hero-visual .ab-device', { opacity: 0, y: 40, scale: 0.96, duration: 0.8, delay: 0.15, ease: 'power3.out', clearProps: 'opacity,transform' });
  gsap.from('.ab-phone', { opacity: 0, x: 30, y: 30, duration: 0.8, delay: 0.45, ease: 'power3.out', clearProps: 'opacity,transform' });
  gsap.from('.ab-float', {
    opacity: 0,
    scale: 0.8,
    duration: 0.5,
    delay: 0.75,
    stagger: 0.15,
    ease: 'back.out(1.7)',
    clearProps: 'opacity,transform',
    onComplete: () => {
      gsap.to('.ab-float', { y: -6, duration: 2.2, ease: 'sine.inOut', repeat: -1, yoyo: true, stagger: 0.6 });
    },
  });

  // Problem -> solution: "before" card, arrow, then the answer.
  for (const pair of all('.ab-pair')) {
    gsap
      .timeline({ scrollTrigger: { trigger: pair, start: 'top 85%', once: true } })
      .from(pair.querySelector('.ab-before'), { opacity: 0, y: 16, duration: 0.4, ease: 'power2.out' })
      .from(pair.querySelector('.ab-arrow'), { opacity: 0, scale: 0, rotate: -90, duration: 0.35, ease: 'back.out(2)' })
      .from(pair.querySelector('.ab-after'), { opacity: 0, y: 16, duration: 0.45, ease: 'power2.out' });
  }

  // Flow: the line draws with the scroll (horizontal on wide screens, vertical on phones); each step lights up when reached.
  const steps = all('.ab-step');
  const mm = gsap.matchMedia();
  mm.add({ wide: '(min-width: 768px)', narrow: '(max-width: 767.98px)' }, (ctx) => {
    const wide = Boolean(ctx.conditions?.wide);
    const span = Math.max(steps.length - 1, 1);
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.ab-flow', start: 'top 78%', end: wide ? 'bottom 60%' : 'bottom 65%', scrub: 0.6 } });
    tl.fromTo('.ab-flow-fill', wide ? { scaleX: 0 } : { scaleY: 0 }, { ...(wide ? { scaleX: 1 } : { scaleY: 1 }), ease: 'none', duration: span });
    steps.forEach((step, i) => {
      const at = Math.max(i - 0.35, 0);
      tl.from(step, { opacity: 0, y: 20, duration: 0.5, ease: 'power2.out' }, at);
      tl.from(step.querySelector('.ab-step-ico'), { scale: 0.6, duration: 0.5, ease: 'back.out(2)' }, at);
    });
  });

  // Everything else fades up in small batches.
  const items = all('.ab-reveal');
  gsap.set(items, { opacity: 0, y: 24 });
  ScrollTrigger.batch(items, {
    start: 'top 90%',
    once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: 'power2.out', clearProps: 'opacity,transform' }),
  });
}
