import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { enterFullscreen, exitFullscreen, fullscreenActive } from "@/lib/fullscreen";

type Track = { name: string; url: string };
type Theme = "y2k" | "midnight" | "walkman";

const THEME_OPTIONS: Array<{ id: Theme; label: string }> = [
  { id: "y2k", label: "Y2K Glass" },
  { id: "midnight", label: "Black / Red" },
  { id: "walkman", label: "80s Walkman" },
];

const fmt = (s: number) =>
  Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00";

export function Player() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.7);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [sel, setSel] = useState(0);
  const [themeSel, setThemeSel] = useState(0);
  const [view, setView] = useState<"list" | "now" | "themes">("list");
  const wheelAngle = useRef<number | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState<Theme>("y2k");
  const [full, setFull] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("glass-tunes-theme");
      if (saved === "y2k" || saved === "midnight" || saved === "walkman") setTheme(saved);
    } catch {
      // The player still works when storage is unavailable.
    }
  }, []);

  const chooseTheme = useCallback((next: Theme) => {
    setTheme(next);
    try {
      window.localStorage.setItem("glass-tunes-theme", next);
    } catch {
      // Theme selection remains available for this session.
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (fullscreenActive()) {
      await exitFullscreen();
      setFull(false);
      flash("FULLSCREEN OFF");
      return;
    }
    if (full) {
      setFull(false);
      flash("FULLSCREEN OFF");
      return;
    }
    // False on iOS Safari, where the in-page full-viewport mode takes over.
    await enterFullscreen();
    setFull(true);
    flash("FULLSCREEN ON");
  }, [full]);

  useEffect(() => {
    const sync = () => setFull(fullscreenActive());
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  const flash = (t: string) => {
    setToast(t);
    window.clearTimeout((flash as unknown as { t?: number }).t);
    (flash as unknown as { t?: number }).t = window.setTimeout(() => setToast(""), 900);
  };

  const ensureAudioGraph = () => {
    const a = audioRef.current;
    if (!a || ctxRef.current) return;
    const ctx = new AudioContext();
    const src = ctx.createMediaElementSource(a);
    const an = ctx.createAnalyser();
    an.fftSize = 64;
    src.connect(an);
    an.connect(ctx.destination);
    ctxRef.current = ctx;
    analyserRef.current = an;
  };

  const current = tracks[idx];

  const play = useCallback(async () => {
    const a = audioRef.current;
    if (!a || !a.src) return;
    ensureAudioGraph();
    await ctxRef.current?.resume();
    await a.play().catch(() => {});
  }, []);

  const toggle = useCallback(() => {
    const a = audioRef.current;
    if (!a || !tracks.length) return;
    if (a.paused) void play();
    else a.pause();
  }, [play, tracks.length]);

  const go = useCallback(
    (d: number) => {
      if (!tracks.length) return;
      setIdx((i) => (i + d + tracks.length) % tracks.length);
    },
    [tracks.length],
  );

  const openThemes = useCallback(() => {
    setThemeSel(Math.max(0, THEME_OPTIONS.findIndex((option) => option.id === theme)));
    setView("themes");
  }, [theme]);

  const scroll = useCallback(
    (d: number) => {
      if (view === "themes") {
        setThemeSel((s) => Math.max(0, Math.min(THEME_OPTIONS.length - 1, s + d)));
        return;
      }
      if (view === "now") { setView("list"); setSel(Math.min(idx + 1, tracks.length + 2)); return; }
      setSel((s) => Math.max(0, Math.min(tracks.length + 2, s + d)));
    },
    [tracks.length, view, idx],
  );

  const select = useCallback(() => {
    if (view === "themes") {
      const next = THEME_OPTIONS[themeSel];
      if (next) chooseTheme(next.id);
      return;
    }
    if (view === "now") { toggle(); return; }
    if (sel === 0) { fileRef.current?.click(); return; }
    if (sel === tracks.length + 1) { openThemes(); return; }
    if (sel === tracks.length + 2) { void toggleFullscreen(); return; }
    const track = sel - 1;
    if (track < 0 || track >= tracks.length) return;
    if (track === idx && audioRef.current?.src) { void play(); } else { setIdx(track); setTimeout(() => void play(), 0); }
    setView("now");
  }, [view, tracks.length, sel, idx, play, toggle, themeSel, chooseTheme, openThemes, toggleFullscreen]);

  useEffect(() => {
    const id = view === "themes" ? `theme-${themeSel}` : `track-${sel}`;
    document.getElementById(id)?.scrollIntoView({ block: "nearest" });
  }, [sel, themeSel, view]);

  const onWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelAngle.current === null) return;
    const r = e.currentTarget.getBoundingClientRect();
    const a = (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
    let d = a - wheelAngle.current;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    if (Math.abs(d) > 25) { scroll(d > 0 ? 1 : -1); wheelAngle.current = a; }
  };
  const onWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    wheelAngle.current = (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
  };

  // load track on index change
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !current) return;
    const wasPlaying = playing || a.src === "";
    a.src = current.url;
    if (wasPlaying) void play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.url]);

  useEffect(() => {
    const a = audioRef.current;
    if (a) {
      a.volume = volume;
      a.muted = muted;
    }
  }, [volume, muted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if ((k === "d" || k === "enter" || k === "k" || k === " " || k === "m") && e.repeat) return;
      if (k === "enter" || k === " ") e.preventDefault();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === "w") scroll(-1);
      else if (k === "s") scroll(1);
      else if (k === "a" || k === "escape" || k === "backspace") setView("list");
      else if (k === "d" || k === "enter") select();
      else if (k === "m") setMuted((m) => (flash(m ? "SOUND ON" : "MUTED"), !m));
      else if (k === "k" || k === " ") toggle();
      else if (k === "arrowup") setVolume((v) => { const n = Math.min(1, +(v + 0.1).toFixed(2)); flash(`VOL ${Math.round(n * 100)}`); return n; });
      else if (k === "arrowdown") setVolume((v) => { const n = Math.max(0, +(v - 0.1).toFixed(2)); flash(`VOL ${Math.round(n * 100)}`); return n; });
      else if (k === "arrowright") { go(1); flash("NEXT >>"); }
      else if (k === "arrowleft") { go(-1); flash("<< PREV"); }
    };
    const onMove = (e: MouseEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      setTilt({ x: -ny * 40, y: nx * 40 });
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousemove", onMove);
    };
  }, [toggle, go, scroll, select]);

  // visualizer
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvasRef.current;
      const g = c?.getContext("2d");
      if (c && g) {
        const css = getComputedStyle(c);
        const color = css.color;
        g.clearRect(0, 0, c.width, c.height);
        const an = analyserRef.current;
        const data = new Uint8Array(32);
        if (an) an.getByteFrequencyData(data);
        const bw = c.width / data.length;
        g.fillStyle = color;
        g.shadowColor = color;
        g.shadowBlur = 8;
        data.forEach((v, i) => {
          const h = Math.max(2, (v / 255) * c.height);
          for (let y = c.height - 3; y > c.height - h; y -= 5) g.fillRect(i * bw + 1, y, bw - 3, 3);
        });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files)
      .filter((f) => f.type.includes("audio") || f.name.toLowerCase().endsWith(".mp3"))
      .map((f) => ({ name: f.name.replace(/\.mp3$/i, ""), url: URL.createObjectURL(f) }));
    if (list.length) setTracks((t) => [...t, ...list]);
  };

  return (
    <main
      className={`player-stage relative flex min-h-screen items-center justify-center overflow-hidden p-6${full ? " is-fullscreen" : ""}`}
      data-theme={theme}
      style={{ perspective: "1200px" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}
    >
      <div aria-hidden className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full glass-panel opacity-60" />
      <div aria-hidden className="pointer-events-none absolute bottom-10 right-10 h-48 w-48 rounded-full glass-panel opacity-50" />

      <section
        aria-label="MP3 player"
        className="ipod-front relative flex w-[330px] flex-col items-center rounded-[44px] p-6 transition-transform duration-150 ease-out"
        style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transformStyle: "preserve-3d" }}
      >
        {Array.from({ length: 14 }, (_, i) => (
          <div key={i} aria-hidden className="ipod-slab pointer-events-none absolute inset-0 rounded-[44px]"
            style={{ transform: `translateZ(${-(i + 1) * 2}px)`, opacity: 1 - i * 0.03 }} />
        ))}
        <div aria-hidden className="ipod-glare pointer-events-none absolute inset-0 rounded-[44px]"
          style={{ background: `radial-gradient(circle at ${50 + tilt.y * 2}% ${50 - tilt.x * 2}%, oklch(1 0 0 / 0.55), transparent 45%)`, transform: "translateZ(1px)" }} />
        {theme !== "y2k" && (
          <div className="device-detail relative z-10 flex w-full items-center justify-between" aria-hidden>
            <span>{theme === "midnight" ? "DIGITAL MP3" : "PORTABLE STEREO"}</span>
            <span className="device-detail-lines" />
          </div>
        )}
        <div className="lcd-screen relative h-[230px] w-full overflow-hidden rounded-2xl border-4 border-[var(--glass-edge)]" style={{ transform: "translateZ(30px)" }}>
          <div className="flex items-center justify-between border-b border-[var(--lcd-glow)]/40 px-3 py-1 text-lg">
            <span>{view === "list" ? "Songs" : view === "themes" ? "Themes" : "Now Playing"}</span>
            <span>{playing ? "▶" : "❚❚"} {muted ? "MUTE" : `${Math.round(volume * 100)}%`}</span>
          </div>
          {view === "list" ? (
            <ul className="h-[190px] overflow-y-auto text-xl">
              <li id="track-0">
                <button
                  aria-label="Add MP3s"
                  onClick={() => { setSel(0); fileRef.current?.click(); }}
                  className={`flex w-full justify-between gap-2 px-3 py-0.5 text-left ${sel === 0 ? "bg-[var(--lcd-glow)] text-[var(--lcd)] [text-shadow:none]" : ""}`}
                >
                  <span>Add MP3s</span>
                  <span aria-hidden>＋</span>
                </button>
              </li>
              {tracks.length === 0 && <li className="px-3 py-1 text-base opacity-70">No songs yet · D on Add MP3s</li>}
              {tracks.map((t, i) => (
                <li key={t.url} id={`track-${i + 1}`}>
                  <button
                    onClick={() => { setSel(i + 1); setIdx(i); setView("now"); setTimeout(() => void play(), 0); }}
                    className={`flex w-full justify-between gap-2 px-3 py-0.5 text-left ${i + 1 === sel ? "bg-[var(--lcd-glow)] text-[var(--lcd)] [text-shadow:none]" : ""}`}
                  >
                    <span className="truncate">{t.name}</span>
                    <span>{i === idx && playing ? "♪" : "›"}</span>
                  </button>
                </li>
              ))}
              <li id={`track-${tracks.length + 1}`}>
                <button
                  onClick={() => { setSel(tracks.length + 1); openThemes(); }}
                  className={`flex w-full justify-between gap-2 px-3 py-0.5 text-left ${sel === tracks.length + 1 ? "bg-[var(--lcd-glow)] text-[var(--lcd)] [text-shadow:none]" : ""}`}
                >
                  <span>Themes</span>
                  <span aria-hidden>›</span>
                </button>
              </li>
              <li id={`track-${tracks.length + 2}`}>
                <button
                  aria-pressed={full}
                  onClick={() => { setSel(tracks.length + 2); void toggleFullscreen(); }}
                  className={`flex w-full justify-between gap-2 px-3 py-0.5 text-left ${sel === tracks.length + 2 ? "bg-[var(--lcd-glow)] text-[var(--lcd)] [text-shadow:none]" : ""}`}
                >
                  <span>{full ? "Exit Fullscreen" : "Fullscreen"}</span>
                  <span aria-hidden>{full ? "●" : "›"}</span>
                </button>
              </li>
            </ul>
          ) : view === "themes" ? (
            <ul className="h-[190px] overflow-y-auto pt-2 text-xl" aria-label="Player themes">
              {THEME_OPTIONS.map((option, i) => (
                <li key={option.id} id={`theme-${i}`}>
                  <button
                    data-theme-choice={option.id}
                    aria-pressed={theme === option.id}
                    onClick={() => { setThemeSel(i); chooseTheme(option.id); }}
                    className={`flex w-full justify-between gap-2 px-3 py-2 text-left ${i === themeSel ? "bg-[var(--lcd-glow)] text-[var(--lcd)] [text-shadow:none]" : ""}`}
                  >
                    <span>{option.label}</span>
                    <span aria-hidden>{theme === option.id ? "●" : "›"}</span>
                  </button>
                </li>
              ))}
              <li className="px-3 pt-3 text-center text-base">D select · A back</li>
            </ul>
          ) : (
            <div className="px-3 pt-1">
              <div className="text-center text-base">{idx + 1} of {tracks.length}</div>
              <div className="h-7 overflow-hidden whitespace-nowrap text-2xl"><div className="marquee inline-block">{current?.name ?? "—"}</div></div>
              <canvas ref={canvasRef} width={260} height={70} className="h-[70px] w-full" />
              <input aria-label="Seek" type="range" min={0} max={dur || 0} step={0.1} value={time}
                onChange={(e) => { if (audioRef.current) audioRef.current.currentTime = +e.target.value; }}
                className="w-full accent-[var(--lcd-glow)]" />
              <div className="flex justify-between text-lg"><span>{fmt(time)}</span><span>-{fmt(dur - time)}</span></div>
            </div>
          )}
          {view !== "now" && <canvas ref={canvasRef} width={1} height={1} className="hidden" />}
          {toast && <div className="absolute inset-0 flex items-center justify-center bg-[var(--lcd)]/80 text-4xl">{toast}</div>}
        </div>

        <div
          className="ipod-wheel relative mt-7 h-[210px] w-[210px] touch-none select-none rounded-full"
          style={{ transform: "translateZ(20px)" }}
          onPointerDown={onWheelDown}
          onPointerMove={onWheelMove}
          onPointerUp={() => (wheelAngle.current = null)}
          onPointerLeave={() => (wheelAngle.current = null)}
          onWheel={(e) => scroll(e.deltaY > 0 ? 1 : -1)}
        >
          <button aria-label="Menu" onClick={() => setView("list")} className="absolute left-1/2 top-3 -translate-x-1/2 px-3 text-xs font-extrabold tracking-widest text-primary">MENU</button>
          <button aria-label="Previous" onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 px-2 text-lg text-primary">⏮</button>
          <button aria-label="Next" onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 px-2 text-lg text-primary">⏭</button>
          <button aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 text-lg text-primary">▶❚❚</button>
          <button aria-label="Select" onPointerDown={(e) => e.stopPropagation()} onClick={select} className="aqua-btn absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full" />
        </div>

        <input ref={fileRef} type="file" accept=".mp3,audio/mpeg" multiple hidden onChange={(e) => onFiles(e.target.files)} />

        <p className="mt-3 text-center text-[10px] leading-relaxed tracking-wider text-muted-foreground">
          W/S scroll · D or Enter select · A or Esc back · K or Space pause · M mute · ↑↓ vol · ←→ skip · spin the wheel
        </p>

        <audio
          ref={audioRef}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
          onEnded={() => go(1)}
        />
      </section>
    </main>
  );
}
