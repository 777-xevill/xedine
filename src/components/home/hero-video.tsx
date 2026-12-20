'use client';

import { Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export type HeroFilm = {
  /** 1080p for wide screens. */
  wide: string;
  /** 720p for phones and small screens. */
  small: string;
  poster: string;
};

type Words = { withSound: string; mute: string; unmute: string; play: string; label: string };

type Connection = { saveData?: boolean; effectiveType?: string; downlink?: number };
const connection = () => (navigator as Navigator & { connection?: Connection }).connection;

/** Data Saver or a 2G/3G link: wait for a tap instead of starting by itself. */
function holdBack() {
  const c = connection();
  return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType ?? ''));
}

/**
 * The small file (720p, about 0.4 Mbps) on small screens or a link under 3 Mbps, else 1080p (about 0.8 Mbps).
 * Set once, so a later tap keeps what is playing.
 */
function pickSource(video: HTMLVideoElement, film: HeroFilm) {
  if (video.getAttribute('src')) return;
  const slow = (connection()?.downlink ?? 10) < 3;
  video.src = slow || window.matchMedia('(max-width: 768px)').matches ? film.small : film.wide;
}

/**
 * The hero's film (ADR 0073), with the founder's music and voice. Browsers never start sound by themselves,
 * so the film starts muted once the page is up, with a big "Play with sound" button that starts it again
 * from the top with sound; after that a small button mutes and unmutes. Nothing of it loads with the page:
 * the poster shows first, then the 720p file on small screens or the 1080p one on wide ones. On Data Saver,
 * a 2G/3G link or reduced motion it waits on its poster with a play button.
 */
export function HeroVideo({ film, words }: { film: HeroFilm; words: Words }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [started, setStarted] = useState(false);
  const [heard, setHeard] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // A slow or careful visit keeps the poster and the play button.
    if (holdBack() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    pickSource(video, film);
    video.muted = true;
    video
      .play()
      .then(() => setStarted(true))
      .catch(() => undefined);
  }, [film]);

  const playWithSound = () => {
    const video = ref.current;
    if (!video) return;
    pickSource(video, film);
    video.muted = false;
    video.currentTime = 0;
    void video.play().then(() => {
      setStarted(true);
      setMuted(false);
      setHeard(true);
    });
  };

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  };

  return (
    <>
      <video
        ref={ref}
        className="absolute inset-0 h-full w-full object-cover"
        poster={film.poster}
        aria-label={words.label}
        loop
        playsInline
        preload="none"
      />
      {!started ? (
        <button
          type="button"
          onClick={playWithSound}
          aria-label={words.play}
          className="home-film-play absolute inset-0 m-auto grid size-20 place-items-center rounded-full sm:size-24"
        >
          <Play className="ms-1 size-8 fill-current sm:size-10" aria-hidden />
        </button>
      ) : null}
      {started && !heard ? (
        <button
          type="button"
          onClick={playWithSound}
          className="home-btn home-btn-solid home-film-sound absolute start-3 bottom-3 min-h-10 px-4 text-sm sm:start-5 sm:bottom-5 sm:min-h-12 sm:text-base"
        >
          <Volume2 className="size-4 sm:size-5" aria-hidden />
          {words.withSound}
        </button>
      ) : null}
      {heard ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={muted ? words.unmute : words.mute}
          aria-pressed={!muted}
          className="home-film-toggle absolute end-3 bottom-3 grid size-10 place-items-center rounded-full sm:end-5 sm:bottom-5 sm:size-11"
        >
          {muted ? (
            <VolumeX className="size-5" aria-hidden />
          ) : (
            <Volume2 className="size-5" aria-hidden />
          )}
        </button>
      ) : null}
    </>
  );
}
