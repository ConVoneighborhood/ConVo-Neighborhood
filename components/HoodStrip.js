'use client';
// The city strip under the portal header: a neon night city with real Rolls-Royces driving in
// two-way traffic. The still photo shows until the animation loads (and for reduced motion).
import { useEffect, useRef } from 'react';

export default function HoodStrip() {
  const box = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let anim, stop = false;
    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (stop || !box.current) return;
      anim = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop: true, autoplay: true,
        path: '/lottie/neighborhood-portal-hood.json', rendererSettings: { preserveAspectRatio: 'xMidYMid slice' } });
    });
    return () => { stop = true; anim?.destroy(); };
  }, []);
  return <div className="hood-strip" aria-hidden="true"><div className="hood-frame"><div ref={box} className="hood-anim" /></div></div>;
}
