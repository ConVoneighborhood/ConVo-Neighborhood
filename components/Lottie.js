'use client';
// Plays a Lottie from /public/lottie. Pass `segment` to loop part of it and `play` to run another part once.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

const Lottie = forwardRef(function Lottie({ name, loop = true, segment, className, style, onComplete }, ref) {
  const box = useRef(null);
  const anim = useRef(null);
  const done = useRef(onComplete);
  done.current = onComplete;

  useImperativeHandle(ref, () => ({
    play(seg) {
      const a = anim.current;
      if (!a) { done.current?.(); return; }
      a.loop = false;
      if (seg) a.playSegments(seg, true); else a.goToAndPlay(0, true);
    },
  }));

  useEffect(() => {
    let stop = false;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (stop || !box.current) return;
      const a = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop, autoplay: false, path: `/lottie/${name}.json` });
      anim.current = a;
      a.addEventListener('DOMLoaded', () => {
        if (still) return a.goToAndStop(segment ? segment[0] : 20, true);
        if (segment) a.playSegments(segment, true); else a.play();
      });
      a.addEventListener('complete', () => done.current?.());
    }).catch(() => {});
    return () => { stop = true; anim.current?.destroy(); anim.current = null; };
  }, [name, loop, segment?.[0], segment?.[1]]);

  return <div ref={box} className={className} style={style} aria-hidden="true" />;
});

export default Lottie;
