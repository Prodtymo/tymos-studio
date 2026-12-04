import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Pause, Play } from "lucide-react";
import { decodePeaks, peaksFromAudio } from "../lib/peaks";
import type { Marker } from "../lib/note-colors";

// Voice-note style player: round play button, a bar waveform that fills the width, white where it
// has played and grey where it hasn't. Click, tap or drag the bars to jump around.

// Only one player makes noise at a time (a review page lists several versions).
let activeAudio: HTMLAudioElement | null = null;

// Only used for uploads made before waveforms were stored; skip huge files so phones aren't punished.
const FALLBACK_DECODE_LIMIT = 25 * 1024 * 1024;

export type PlayerLabels = { play: string; pause: string; seek: string };

export type PlayerHandle = {
  /** Jump to a time in the song, optionally starting playback. */
  seek: (seconds: number, play?: boolean) => void;
};

export type PlayerTick = { time: number; playing: boolean };

// Room above the bars for note markers.
const MARKER_STRIP = 12;

type Props = {
  src: string;
  peaks: string | null;
  size: number;
  labels: PlayerLabels;
  large?: boolean;
  /** Called once, after a few seconds of real playback (not when the page merely loads). */
  onListened?: () => void;
  /** Notes, drawn as coloured dots above the waveform; hovering a dot shows the note. Pass [] to reserve the space without any. */
  markers?: Marker[];
  /** Playhead position, reported while playing, on pause and on every seek. */
  onTick?: (tick: PlayerTick) => void;
};

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
};

export const WaveformPlayer = forwardRef<PlayerHandle, Props>(function WaveformPlayer(
  { src, peaks, size, labels, large = false, onListened, markers, onTick },
  handle,
) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barsRef = useRef<Uint8Array | null>(null);
  const widthRef = useRef(0);
  const frameRef = useRef(0);
  const dragging = useRef(false);
  const listened = useRef({ seconds: 0, last: 0, reported: false });
  const onListenedRef = useRef(onListened);
  const colors = useRef({ played: "#f5f5f7", idle: "#7d7d8a" });
  const markersRef = useRef<Marker[] | undefined>(markers);
  const onTickRef = useRef(onTick);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fallback, setFallback] = useState<Uint8Array | null>(null);
  const [hover, setHover] = useState<{ x: number; marker: Marker } | null>(null);

  const barsHeight = large ? 96 : 64;
  const strip = markers ? MARKER_STRIP : 0;
  const height = barsHeight + strip; // whole canvas
  const stored = useMemo(() => decodePeaks(peaks), [peaks]);
  const bars = stored ?? fallback;

  useEffect(() => {
    onListenedRef.current = onListened;
    onTickRef.current = onTick;
  });

  const tick = useCallback((audio: HTMLAudioElement) => {
    onTickRef.current?.({ time: audio.currentTime, playing: !audio.paused });
  }, []);

  // Same bar layout for drawing and for finding which dot the mouse is over.
  const layout = (width: number) => {
    const barWidth = width < 480 ? 2 : 3;
    const gap = 2;
    const pitch = barWidth + gap;
    const count = Math.max(1, Math.floor((width + gap) / pitch));
    const span = count * pitch - gap;
    return { barWidth, gap, pitch, count, span, offset: (width - span) / 2 };
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const width = widthRef.current;
    if (!canvas || !context || width <= 0) return;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    // As many bars as fit: slimmer on phones, chunkier on big screens.
    const { barWidth, pitch, count, offset, span } = layout(width);

    const audio = audioRef.current;
    const length = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const playedBars = length ? Math.min(1, (audio?.currentTime ?? 0) / length) * count : 0;
    const data = barsRef.current;

    for (let i = 0; i < count; i++) {
      let value = 28; // flat placeholder until the real bars are known
      if (data) {
        const from = Math.floor((i * data.length) / count);
        const to = Math.max(from + 1, Math.floor(((i + 1) * data.length) / count));
        value = 0;
        for (let k = from; k < to && k < data.length; k++) if (data[k] > value) value = data[k];
      }
      // A power below 1 lifts quiet sections so intros and breakdowns stay visible.
      const barHeight = Math.max(3, Math.pow(value / 255, 0.7) * (barsHeight - 6));
      context.fillStyle = i + 0.5 <= playedBars ? colors.current.played : colors.current.idle;
      const x = offset + i * pitch;
      const y = strip + (barsHeight - barHeight) / 2;
      if (context.roundRect) {
        context.beginPath();
        context.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        context.fill();
      } else context.fillRect(x, y, barWidth, barHeight);
    }

    // Note markers: a dot above the spot each note points at.
    const marks = markersRef.current;
    if (marks?.length && length) {
      for (const mark of marks) {
        const x = offset + Math.min(1, Math.max(0, mark.time / length)) * span;
        context.fillStyle = mark.color;
        context.beginPath();
        context.arc(x, 4.5, 3.5, 0, Math.PI * 2);
        context.fill();
      }
    }
  }, [height, barsHeight, strip]);

  // Site colours, read once so the canvas follows the design tokens.
  useEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    colors.current = {
      played: styles.getPropertyValue("--color-ink").trim() || "#f5f5f7",
      idle: styles.getPropertyValue("--color-ink-faint").trim() || "#7d7d8a",
    };
    draw();
  }, [draw]);

  useEffect(() => {
    barsRef.current = bars;
    draw();
  }, [bars, draw]);

  const markersKey = markers ? markers.map((m) => `${m.id}:${m.time}:${m.color}`).join(",") : "";
  useEffect(() => {
    markersRef.current = markers;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markersKey, draw]);

  // Keep the canvas sharp and full width whenever its box changes size.
  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      widthRef.current = element.clientWidth;
      draw();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [draw]);

  // Older uploads have no stored bars: work them out here instead (small files only).
  useEffect(() => {
    if (stored || size > FALLBACK_DECODE_LIMIT) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(src);
        const result = await peaksFromAudio(await response.arrayBuffer());
        if (!cancelled) setFallback(result);
      } catch {
        /* keep the flat placeholder */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stored, size, src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const loop = () => {
      draw();
      frameRef.current = requestAnimationFrame(loop);
    };
    const onPlay = () => {
      if (activeAudio && activeAudio !== audio) activeAudio.pause();
      activeAudio = audio;
      listened.current.last = audio.currentTime;
      setPlaying(true);
      cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(loop);
    };
    const onStop = () => {
      cancelAnimationFrame(frameRef.current);
      setPlaying(false);
      setCurrent(audio.currentTime);
      draw();
      tick(audio);
    };
    const onTime = () => {
      setCurrent(audio.currentTime);
      tick(audio);
      // Count only real playback: skips (big jumps) and pauses add nothing.
      const state = listened.current;
      const delta = audio.currentTime - state.last;
      state.last = audio.currentTime;
      if (!audio.paused && delta > 0 && delta < 1.5) state.seconds += delta;
      const needed = Math.min(10, Math.max(3, (Number.isFinite(audio.duration) ? audio.duration : 0) * 0.5));
      if (!state.reported && state.seconds >= needed && onListenedRef.current) {
        state.reported = true;
        onListenedRef.current();
      }
    };
    const onMeta = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      draw();
    };
    const onSeeked = () => {
      listened.current.last = audio.currentTime;
      setCurrent(audio.currentTime);
      draw();
      tick(audio);
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onStop);
    audio.addEventListener("ended", onStop);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("durationchange", onMeta);
    audio.addEventListener("seeked", onSeeked);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onStop);
      audio.removeEventListener("ended", onStop);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("durationchange", onMeta);
      audio.removeEventListener("seeked", onSeeked);
      cancelAnimationFrame(frameRef.current);
      if (activeAudio === audio) activeAudio = null;
      audio.pause();
    };
  }, [draw, tick]);

  useImperativeHandle(
    handle,
    () => ({
      seek(seconds, play = false) {
        const audio = audioRef.current;
        if (!audio) return;
        const ready = Number.isFinite(audio.duration) && audio.duration > 0;
        audio.currentTime = ready ? Math.min(audio.duration, Math.max(0, seconds)) : Math.max(0, seconds);
        if (play) void audio.play().catch(() => {});
      },
    }),
    [],
  );

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => {});
    else audio.pause();
  };

  const seekBy = (seconds: number) => {
    const audio = audioRef.current;
    if (audio && Number.isFinite(audio.duration)) audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + seconds));
  };

  const seekToFraction = (fraction: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    audio.currentTime = Math.min(1, Math.max(0, fraction)) * audio.duration;
    setCurrent(audio.currentTime);
    draw();
    tick(audio);
  };

  const fractionAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return (event.clientX - rect.left) / rect.width;
  };

  // Which note dot (if any) is under the pointer: only the strip above the bars counts.
  const markerAt = (event: PointerEvent<HTMLDivElement>) => {
    const marks = markersRef.current;
    const audio = audioRef.current;
    const length = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    if (!marks?.length || !length) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (y > strip + 6) return null;
    const { offset, span } = layout(rect.width);
    let best: { x: number; marker: Marker } | null = null;
    let bestDistance = 10;
    for (const marker of marks) {
      const mx = offset + Math.min(1, Math.max(0, marker.time / length)) * span;
      const distance = Math.abs(mx - x);
      if (distance <= bestDistance) {
        best = { x: mx, marker };
        bestDistance = distance;
      }
    }
    return best;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (event.key === " " || event.key === "Enter") toggle();
    else if (event.key === "ArrowRight") seekBy(5);
    else if (event.key === "ArrowLeft") seekBy(-5);
    else if (event.key === "Home" && audio) audio.currentTime = 0;
    else if (event.key === "End" && audio && Number.isFinite(audio.duration)) audio.currentTime = Math.max(0, audio.duration - 0.1);
    else return;
    event.preventDefault();
  };

  return (
    <div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? labels.pause : labels.play}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-ink transition-[background-color,transform] duration-200 hover:bg-white/25 active:scale-95 sm:h-14 sm:w-14"
        >
          {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 translate-x-px fill-current" />}
        </button>
        <div className="min-w-0 flex-1">
          <div
            ref={wrapRef}
            role="slider"
            tabIndex={0}
            aria-label={labels.seek}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(current)}
            aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
              dragging.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              seekToFraction(fractionAt(event));
            }}
            onPointerMove={(event) => {
              if (dragging.current) seekToFraction(fractionAt(event));
              else if (event.pointerType === "mouse") setHover(markerAt(event));
            }}
            onPointerLeave={() => setHover(null)}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
            style={{ height }}
            className="relative w-full cursor-pointer touch-pan-y select-none rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-soft"
          >
            <canvas ref={canvasRef} className="block h-full w-full" />
            {hover && (
              <div
                role="tooltip"
                style={{ left: Math.min(Math.max(hover.x, 110), Math.max(110, widthRef.current - 110)), borderColor: hover.marker.color }}
                className="pointer-events-none absolute bottom-full z-20 mb-1.5 w-max max-w-[13.5rem] -translate-x-1/2 rounded-lg border bg-surface px-3 py-2 text-[13px] leading-snug text-ink shadow-lg"
              >
                <span className="mb-0.5 block text-[11px] font-semibold tabular-nums" style={{ color: hover.marker.color }}>
                  {formatTime(hover.marker.time)}
                </span>
                <span className="line-clamp-4 whitespace-pre-wrap break-words">{hover.marker.text}</span>
              </div>
            )}
          </div>
          <div className="mt-1.5 flex justify-between text-[12px] tabular-nums text-ink-faint">
            <span>{formatTime(current)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      </div>
      <audio ref={audioRef} src={src} preload="metadata" />
    </div>
  );
});
