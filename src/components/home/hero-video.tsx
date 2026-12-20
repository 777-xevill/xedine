'use client';

import { useEffect, useRef } from 'react';
import { isLiteVisit } from '@/components/landing-3d/lite';

/**
 * The hero's film (ADR 0073): muted and looping, always 16:9 so nothing is cut off on a phone. It loads only
 * its first frame with the page and plays once the page is up; on a slow link, Data Saver or a small phone
 * (`isLiteVisit`, the 3D day's rule) it stays on its poster, so the film never undoes the fast first view.
 */
export function HeroVideo({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || isLiteVisit()) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    video.preload = 'auto';
    void video.play().catch(() => undefined);
  }, []);
  return (
    <video
      ref={ref}
      className="absolute inset-0 h-full w-full object-cover"
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
    />
  );
}
