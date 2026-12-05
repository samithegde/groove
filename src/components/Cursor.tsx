import { useEffect, useRef } from "react";

const SPARKS = 7;
const INTERACTIVE =
  "a, button, input, select, textarea, label, [role='button'], [data-cursor='pointer']";

/**
 * Eloquent glass cursor: a liquid bead that stretches along the direction of travel,
 * a lagging glass ring, and a shimmering comet tail of sparks.
 * Only mounts for fine pointers (real mice); touch and reduced-motion users keep the
 * plain pointer.
 */
export function Cursor() {
  const layerRef = useRef<HTMLDivElement>(null);
  const coreRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);
  const sparksRef = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;
    root.classList.add("has-glass-cursor");

    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const core = { ...target };
    const ring = { ...target };
    const sparks = Array.from({ length: SPARKS }, () => ({ ...target }));
    let speed = 0;
    let angle = 0;
    let hover = 0;
    let hoverTarget = 0;
    let shown = false;
    let raf = 0;

    const show = () => {
      if (shown) return;
      shown = true;
      if (layerRef.current) layerRef.current.style.opacity = "1";
    };
    const hide = () => {
      if (!shown) return;
      shown = false;
      if (layerRef.current) layerRef.current.style.opacity = "0";
    };

    const onMove = (e: MouseEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
      show();
    };
    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) hide();
    };
    const onOver = (e: Event) => {
      const el = e.target as HTMLElement | null;
      hoverTarget = el && typeof el.closest === "function" && el.closest(INTERACTIVE) ? 1 : 0;
    };
    const onDown = (e: MouseEvent) => {
      const el = rippleRef.current;
      if (!el || typeof el.animate !== "function") return;
      el.animate(
        [
          { transform: `translate3d(${e.clientX}px, ${e.clientY}px, 0) scale(0.3)`, opacity: 0.85 },
          { transform: `translate3d(${e.clientX}px, ${e.clientY}px, 0) scale(2.6)`, opacity: 0 },
        ],
        { duration: 540, easing: "cubic-bezier(0.22, 0.7, 0.3, 1)" },
      );
    };

    const frame = (t: number) => {
      const ease = reduce ? 1 : 0.24;
      core.x += (target.x - core.x) * ease;
      core.y += (target.y - core.y) * ease;

      const dx = target.x - core.x;
      const dy = target.y - core.y;
      const lag = Math.hypot(dx, dy);
      speed += (lag - speed) * 0.2;
      if (lag > 0.4) angle = Math.atan2(dy, dx);

      const ringEase = reduce ? 1 : 0.11;
      ring.x += (target.x - ring.x) * ringEase;
      ring.y += (target.y - ring.y) * ringEase;

      hover += (hoverTarget - hover) * (reduce ? 1 : 0.16);
      const stretch = Math.min(speed * 0.055, 0.75);

      const coreEl = coreRef.current;
      if (coreEl) {
        coreEl.style.transform =
          `translate3d(${core.x}px, ${core.y}px, 0) rotate(${angle}rad) ` +
          `scale(${(1 + stretch) * (1 - hover * 0.22)}, ${1 / (1 + stretch)} * 1)`;
        coreEl.style.opacity = String(1 - hover * 0.35);
      }

      const ringEl = ringRef.current;
      if (ringEl) {
        ringEl.style.transform = `translate3d(${ring.x}px, ${ring.y}px, 0) scale(${1 + hover * 0.6})`;
        ringEl.style.opacity = String(0.45 + hover * 0.55);
      }

      let prevX = core.x;
      let prevY = core.y;
      for (let i = 0; i < sparks.length; i += 1) {
        const s = sparks[i];
        const el = sparksRef.current[i];
        if (!s || !el) {
          prevX = s ? s.x : prevX;
          prevY = s ? s.y : prevY;
          continue;
        }
        const k = reduce ? 1 : 0.32;
        s.x += (prevX - s.x) * k;
        s.y += (prevY - s.y) * k;
        prevX = s.x;
        prevY = s.y;
        const fall = 1 - i / sparks.length;
        const pulse = reduce ? 1 : 0.82 + 0.18 * Math.sin(t * 0.006 + i * 1.7);
        el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) scale(${fall * pulse * (0.7 + hover * 0.5)})`;
        el.style.opacity = String(fall * (0.55 + hover * 0.45));
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseout", onOut);
    window.addEventListener("mousedown", onDown);
    document.addEventListener("pointerover", onOver);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseout", onOut);
      window.removeEventListener("mousedown", onDown);
      document.removeEventListener("pointerover", onOver);
      root.classList.remove("has-glass-cursor");
    };
  }, []);

  return (
    <div ref={layerRef} aria-hidden className="cursor-layer" style={{ opacity: 0 }}>
      <div ref={ringRef} className="cursor-ring" />
      {Array.from({ length: SPARKS }, (_, i) => (
        <div
          key={i}
          ref={(el) => {
            sparksRef.current[i] = el;
          }}
          className="cursor-spark"
        />
      ))}
      <div ref={coreRef} className="cursor-core" />
      <div ref={rippleRef} className="cursor-ripple" />
    </div>
  );
}
