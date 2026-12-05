import { useCallback, useEffect, useRef, useState } from "react";

type Track = { name: string; url: string };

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
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [toast, setToast] = useState("");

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
      const k = e.key.toLowerCase();
      const step = 30;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === "w") setPos((p) => ({ ...p, y: p.y - step }));
      else if (k === "s") setPos((p) => ({ ...p, y: p.y + step }));
      else if (k === "a") setPos((p) => ({ ...p, x: p.x - step }));
      else if (k === "d") setPos((p) => ({ ...p, x: p.x + step }));
      else if (k === "m") setMuted((m) => (flash(m ? "SOUND ON" : "MUTED"), !m));
      else if (k === "k") toggle();
      else if (k === "arrowup") setVolume((v) => { const n = Math.min(1, +(v + 0.1).toFixed(2)); flash(`VOL ${Math.round(n * 100)}`); return n; });
      else if (k === "arrowdown") setVolume((v) => { const n = Math.max(0, +(v - 0.1).toFixed(2)); flash(`VOL ${Math.round(n * 100)}`); return n; });
      else if (k === "arrowright") { go(1); flash("NEXT >>"); }
      else if (k === "arrowleft") { go(-1); flash("<< PREV"); }
    };
    const onMove = (e: MouseEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      setTilt({ x: -ny * 30, y: nx * 30 });
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousemove", onMove);
    };
  }, [toggle, go]);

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
      className="relative flex min-h-screen items-center justify-center overflow-hidden p-6"
      style={{ perspective: "1200px" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}
    >
      <div aria-hidden className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full glass-panel opacity-60" />
      <div aria-hidden className="pointer-events-none absolute bottom-10 right-10 h-48 w-48 rounded-full glass-panel opacity-50" />

      <section
        aria-label="MP3 player"
        className="glass-panel relative w-[380px] rounded-[48px] p-6 transition-transform duration-150 ease-out"
        style={{
          transform: `translate(${pos.x}px, ${pos.y}px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: "preserve-3d",
        }}
      >
        <div className="mb-3 flex items-center justify-between px-2 text-xs font-extrabold tracking-[0.3em] text-primary">
          <span>GLASS·TUNES</span><span>2000</span>
        </div>

        <div className="lcd-screen relative overflow-hidden rounded-3xl border-4 border-[var(--glass-edge)] p-4" style={{ transform: "translateZ(30px)" }}>
          <div className="flex justify-between text-lg">
            <span>{playing ? "▶ PLAY" : "❚❚ PAUSE"}</span>
            <span>{muted ? "MUTE" : `VOL ${Math.round(volume * 100)}`}</span>
          </div>
          <div className="my-2 h-7 overflow-hidden whitespace-nowrap text-2xl">
            <div className="marquee inline-block">
              {current ? `${String(idx + 1).padStart(2, "0")}. ${current.name}` : "INSERT MP3 TO BEGIN ✦"}
            </div>
          </div>
          <canvas ref={canvasRef} width={300} height={70} className="h-[70px] w-full" />
          <input
            aria-label="Seek"
            type="range" min={0} max={dur || 0} step={0.1} value={time}
            onChange={(e) => { if (audioRef.current) audioRef.current.currentTime = +e.target.value; }}
            className="mt-2 w-full accent-[var(--lcd-glow)]"
          />
          <div className="flex justify-between text-lg"><span>{fmt(time)}</span><span>{fmt(dur)}</span></div>
          {toast && <div className="absolute inset-0 flex items-center justify-center bg-[var(--lcd)]/80 text-4xl">{toast}</div>}
        </div>

        <div className="mt-6 flex items-center justify-center gap-4" style={{ transform: "translateZ(20px)" }}>
          <button aria-label="Previous" onClick={() => go(-1)} className="aqua-btn h-14 w-14 rounded-full text-xl">⏮</button>
          <button aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="aqua-btn h-20 w-20 rounded-full text-3xl">{playing ? "❚❚" : "▶"}</button>
          <button aria-label="Next" onClick={() => go(1)} className="aqua-btn h-14 w-14 rounded-full text-xl">⏭</button>
        </div>

        <div className="mt-5 flex gap-3">
          <button onClick={() => fileRef.current?.click()} className="aqua-btn flex-1 rounded-full py-2 text-xs font-extrabold tracking-widest">+ ADD MP3s</button>
          <button aria-label={muted ? "Unmute" : "Mute"} onClick={() => setMuted((m) => !m)} className="aqua-btn rounded-full px-4 text-xs font-extrabold">{muted ? "🔇" : "🔊"}</button>
        </div>
        <input ref={fileRef} type="file" accept=".mp3,audio/mpeg" multiple hidden onChange={(e) => onFiles(e.target.files)} />

        {tracks.length > 0 && (
          <ol className="mt-4 max-h-40 overflow-y-auto rounded-2xl glass-panel p-2 text-xs">
            {tracks.map((t, i) => (
              <li key={t.url}>
                <button onClick={() => setIdx(i)} className={`w-full truncate rounded-xl px-3 py-1.5 text-left ${i === idx ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-background/40"}`}>
                  {i + 1}. {t.name}
                </button>
              </li>
            ))}
          </ol>
        )}

        <p className="mt-4 text-center text-[10px] leading-relaxed tracking-wider text-muted-foreground">
          WASD move · K play/pause · M mute · ↑↓ volume · ←→ skip · mouse tilts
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
