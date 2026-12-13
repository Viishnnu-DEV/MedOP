import { useEffect, useRef, useState } from 'react';
import { GlassMark } from './GlassMark';
import type { mountChain } from './chainScene';

export function OrbitChain() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountChain>>();
  const [ready, setReady] = useState(false),
    [paused, setPaused] = useState(false);
  const [enabled, enable] = useState(
    () =>
      !matchMedia('(max-width: 760px), (prefers-reduced-motion: reduce)')
        .matches,
  );
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setPaused(preference.matches);
      scene.current?.pause(preference.matches);
    };
    const fallback = () => {
      scene.current?.dispose();
      scene.current = undefined;
      if (live) setReady(false);
    };
    preference.addEventListener('change', sync);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void import('./chainScene.js')
        .then(({ mountChain }) => {
          if (!live || !canvas.current) return;
          scene.current = mountChain(canvas.current, fallback);
          sync();
          setReady(true);
        })
        .catch(fallback);
    });
    if (canvas.current) observer.observe(canvas.current);
    return () => {
      live = false;
      observer.disconnect();
      preference.removeEventListener('change', sync);
      fallback();
    };
  }, [enabled]);
  return (
    <div className="orbit-showcase">
      <div className="orbit-stage">
        {!ready && <GlassMark />}
        <canvas
          ref={canvas}
          style={{ visibility: ready ? 'visible' : 'hidden' }}
          tabIndex={ready ? 0 : -1}
          role="img"
          aria-label="Three interlocked reflective chain links. Drag or use the left and right arrow keys to orbit."
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              scene.current?.turn(e.key === 'ArrowLeft' ? -0.2 : 0.2);
            }
          }}
        />
      </div>
      {!enabled ? (
        <div className="orbit-tools">
          <button onClick={() => enable(true)}>Explore in 3D</button>
        </div>
      ) : ready ? (
        <div className="orbit-tools">
          <span>Drag to orbit</span>
          <button
            type="button"
            onClick={() => {
              scene.current?.pause(!paused);
              setPaused(!paused);
            }}
          >
            {paused ? 'Play rotation' : 'Pause rotation'}
          </button>
        </div>
      ) : (
        <span className="object-caption">
          MediChain <b>/</b> Outpatient services
        </span>
      )}
    </div>
  );
}
