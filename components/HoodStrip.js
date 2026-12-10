'use client';
// The city strip under the portal header: the neon night-city picture, full width, with real
// Rolls-Royces driving along its road. The still photo shows until the animation loads (and for reduced motion).
import { useEffect, useRef } from 'react';

export default function HoodStrip() {
  const box = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let anim, stop = false;
    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (stop || !box.current) return;
      anim = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop: true, autoplay: true,
        path: '/lottie/neighborhood-portal-hood.json', rendererSettings: { preserveAspectRatio: 'xMidYMax slice' } });
    });
    return () => { stop = true; anim?.destroy(); };
  }, []);
  return <div className="hood-strip" aria-hidden="true"><div className="hood-frame"><div ref={box} className="hood-anim" /></div></div>;
}
