'use client';
// The portal backdrop, filling the whole page behind the workstation panel:
//   Workstation (the first page after sign-in): the neighborhood, animated
//   sign-in and sign-up: the CVN creative studio (a still picture)
//   every other portal page: the engineer at his wall of computers, animated
// The still picture shows until the animation loads, and stays for visitors who prefer reduced motion.
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const SCENES = {
  neighborhood: { still: '/portal-scenes/portal-neighborhood.webp', anim: '/portal-scenes/portal-neighborhood.json' },
  workstation: { still: '/portal-scenes/portal-workstation.webp', anim: '/portal-scenes/portal-workstation.json' },
  studio: { still: '/images/cvn-studio.svg' },
};

function sceneFor(path) {
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return 'neighborhood';
  if (/^\/(login|register|auth)(\/|$)/.test(path)) return 'studio';
  return 'workstation';
}

export default function HoodStrip() {
  const key = sceneFor(usePathname() || '/');
  const scene = SCENES[key];
  const box = useRef(null);
  useEffect(() => {
    if (!scene.anim || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let anim, stop = false;
    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (stop || !box.current) return;
      anim = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop: true, autoplay: true,
        path: scene.anim, rendererSettings: { preserveAspectRatio: 'xMidYMid slice' } });
    });
    return () => { stop = true; anim?.destroy(); };
  }, [scene.anim]);
  return (
    <div className={`hood-strip scene-${key}`} aria-hidden="true">
      <div className="hood-frame" style={{ backgroundImage: `url('${scene.still}')` }}>
        <div ref={box} key={key} className="hood-anim" />
      </div>
    </div>
  );
}
