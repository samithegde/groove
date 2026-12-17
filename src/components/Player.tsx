import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { enterFullscreen, exitFullscreen, fullscreenActive } from "@/lib/fullscreen";

type Track = { name: string; url: string };
type Theme = "y2k" | "midnight" | "walkman";
type Playlist = { id: string; name: string; urls: string[] };
type View = "menu" | "music" | "playlists" | "playlist" | "pick" | "themes" | "now";
type Row = { key: string; label: string; right: string; run: () => void; pressed?: boolean };

const PARENT: Record<View, View> = { menu: "menu", music: "menu", playlists: "menu", themes: "menu", playlist: "playlists", pick: "playlist", now: "menu" };
const TITLES: Record<View, string> = { menu: "Menu", music: "Music", playlists: "Playlists", playlist: "Playlist", pick: "Add Songs", themes: "Themes", now: "Now Playing" };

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
  const [view, setViewRaw] = useState<View>("menu");
  const [backTo, setBackTo] = useState<View>("music");
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [openPl, setOpenPl] = useState<string | null>(null);
  const [queue, setQueue] = useState<string[] | null>(null);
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
    if (!a || ctxRef.current || typeof AudioContext === "undefined") return;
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
    try { await a.play(); } catch { // Autoplay can be blocked; the user can press play.
    }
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
      const order = (queue ?? tracks.map((t) => t.url)).filter((u) => tracks.some((t) => t.url === u));
      if (!order.length) return;
      setIdx((i) => {
        const pos = order.indexOf(tracks[i]?.url ?? "");
        const nextUrl = order[(pos + d + order.length) % order.length] ?? order[0];
        const n = tracks.findIndex((t) => t.url === nextUrl);
        return n < 0 ? i : n;
      });
    },
    [tracks, queue],
  );

  const setView = useCallback((v: View, at = 0) => { setViewRaw(v); setSel(at); }, []);
  const back = useCallback(() => {
    if (view === "now") setView(backTo);
    else setView(PARENT[view]);
  }, [view, backTo, setView]);

  const playFrom = useCallback((trackUrl: string, order: string[] | null, from: View) => {
    const n = tracks.findIndex((t) => t.url === trackUrl);
    if (n < 0) return;
    setQueue(order);
    setBackTo(from);
    if (n === idx && audioRef.current?.src) void play();
    else { setIdx(n); setTimeout(() => void play(), 0); }
    setViewRaw("now");
  }, [tracks, idx, play]);

  const playlist = playlists.find((p) => p.id === openPl);

  const rows: Row[] = (() => {
    const nowMark = (u: string) => (current?.url === u && playing ? "♪" : "›");
    switch (view) {
      case "menu":
        return [
          { key: "music", label: "Music", right: "›", run: () => setView("music") },
          { key: "playlists", label: "Playlists", right: "›", run: () => setView("playlists") },
          { key: "themes", label: "Themes", right: "›", run: () => setView("themes", Math.max(0, THEME_OPTIONS.findIndex((o) => o.id === theme))) },
          { key: "full", label: full ? "Exit Fullscreen" : "Fullscreen", right: full ? "●" : "›", pressed: full, run: () => void toggleFullscreen() },
        ];
      case "music":
        return [
          { key: "add", label: "Add MP3s", right: "＋", run: () => fileRef.current?.click() },
          ...tracks.map((t) => ({ key: t.url, label: t.name, right: nowMark(t.url), run: () => playFrom(t.url, null, "music") })),
        ];
      case "playlists":
        return [
          { key: "new", label: "New Playlist", right: "＋", run: () => {
            const pl = { id: `${Date.now()}`, name: `Playlist ${playlists.length + 1}`, urls: [] };
            setPlaylists((ps) => [...ps, pl]);
            setOpenPl(pl.id);
            setView("playlist");
          } },
          ...playlists.map((p) => ({ key: p.id, label: p.name, right: `${p.urls.length} ›`, run: () => { setOpenPl(p.id); setView("playlist"); } })),
        ];
      case "playlist": {
        if (!playlist) return [];
        const songs = playlist.urls.map((u) => tracks.find((t) => t.url === u)).filter((t): t is Track => !!t);
        return [
          { key: "add", label: "Add Songs", right: "＋", run: () => setView("pick") },
          ...songs.map((t) => ({ key: t.url, label: t.name, right: nowMark(t.url), run: () => playFrom(t.url, playlist.urls, "playlist") })),
          { key: "del", label: "Delete Playlist", right: "✕", run: () => {
            setPlaylists((ps) => ps.filter((p) => p.id !== playlist.id));
            setOpenPl(null);
            setView("playlists");
          } },
        ];
      }
      case "pick":
        if (!playlist) return [];
        return tracks.map((t) => {
          const inPl = playlist.urls.includes(t.url);
          return { key: t.url, label: t.name, right: inPl ? "✓" : "＋", pressed: inPl, run: () =>
            setPlaylists((ps) => ps.map((p) => p.id !== playlist.id ? p : { ...p, urls: inPl ? p.urls.filter((u) => u !== t.url) : [...p.urls, t.url] })) };
        });
      case "themes":
        return THEME_OPTIONS.map((o) => ({ key: o.id, label: o.label, right: theme === o.id ? "●" : "›", pressed: theme === o.id, run: () => chooseTheme(o.id) }));
      default:
        return [];
    }
  })();

  const scroll = useCallback(
    (d: number) => {
      if (view === "now") {
        const pos = rows.findIndex((r) => r.key === current?.url);
        setViewRaw(backTo);
        setSel(pos >= 0 ? pos : 0);
        return;
      }
      setSel((s) => Math.max(0, Math.min(rows.length - 1, s + d)));
    },
    // rows recompute each render; current values are read at call time
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, rows.length, backTo, current?.url],
  );

  const select = useCallback(() => {
    if (view === "now") { toggle(); return; }
    rows[sel]?.run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, sel, rows, toggle]);

  useEffect(() => {
    document.getElementById(`row-${sel}`)?.scrollIntoView({ block: "nearest" });
  }, [sel, view]);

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
      else if (k === "a" || k === "escape" || k === "backspace") back();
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
  }, [toggle, go, scroll, select, back]);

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
            <span className="truncate">{view === "playlist" || view === "pick" ? (playlist?.name ?? TITLES[view]) : TITLES[view]}</span>
            <span>{playing ? "▶" : "❚❚"} {muted ? "MUTE" : `${Math.round(volume * 100)}%`}</span>
          </div>
          {view !== "now" ? (
            <ul className="h-[190px] overflow-y-auto text-xl" aria-label={TITLES[view]}>
              {rows.map((r, i) => (
                <li key={r.key} id={`row-${i}`}>
                  <button
                    aria-label={r.label}
                    {...(r.pressed !== undefined ? { "aria-pressed": r.pressed } : {})}
                    {...(view === "themes" ? { "data-theme-choice": r.key } : {})}
                    onClick={() => { setSel(i); r.run(); }}
                    className={`flex w-full justify-between gap-2 px-3 py-0.5 text-left ${i === sel ? "bg-[var(--lcd-glow)] text-[var(--lcd)] [text-shadow:none]" : ""}`}
                  >
                    <span className="truncate">{r.label}</span>
                    <span aria-hidden className="shrink-0">{r.right}</span>
                  </button>
                </li>
              ))}
              {view === "music" && tracks.length === 0 && <li className="px-3 py-1 text-base opacity-70">No songs yet · D on Add MP3s</li>}
              {view === "playlists" && playlists.length === 0 && <li className="px-3 py-1 text-base opacity-70">No playlists yet</li>}
              {view === "pick" && tracks.length === 0 && <li className="px-3 py-1 text-base opacity-70">Add MP3s in Music first</li>}
              {view === "pick" && <li className="px-3 pt-2 text-center text-base">D toggle · A done</li>}
            </ul>
          ) : (
            <div className="px-3 pt-1">
              <div className="text-center text-base">{(() => { const order = queue ?? tracks.map((t) => t.url); return `${order.indexOf(current?.url ?? "") + 1} of ${order.length}`; })()}</div>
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
          <button aria-label="Menu" onClick={back} className="absolute left-1/2 top-3 -translate-x-1/2 px-3 text-xs font-extrabold tracking-widest text-primary">MENU</button>
          <button aria-label="Previous" onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 px-2 text-lg text-primary">⏮</button>
          <button aria-label="Next" onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 px-2 text-lg text-primary">⏭</button>
          <button aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 text-lg text-primary">▶❚❚</button>
          <button aria-label="Select" onPointerDown={(e) => e.stopPropagation()} onClick={select} className="aqua-btn absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full" />
        </div>

        <input ref={fileRef} type="file" accept=".mp3,audio/mpeg" multiple hidden onChange={(e) => onFiles(e.target.files)} />

        <img
          src="/groove.png"
          alt="Groove logo sticker"
          width={46}
          height={46}
          draggable={false}
          className="player-sticker"
        />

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
