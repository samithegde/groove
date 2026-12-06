import { useEffect, useRef } from "react";

const INTERACTIVE =
  "a, button, input, select, textarea, label, [role='button'], [data-cursor='pointer']";

/**
 * A translucent liquid cursor that stretches, squishes and wobbles with movement.
 * Touch devices and reduced-motion users keep a calm, accessible experience.
 */
export function Cursor() {
  const layerRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;
    root.classList.add("has-glass-cursor");

    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const blob = { ...target };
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
    const onMove = (event: MouseEvent) => {
      target.x = event.clientX;
      target.y = event.clientY;
      show();
    };
    const onOut = (event: MouseEvent) => {
      if (!event.relatedTarget) hide();
    };
    const onOver = (event: Event) => {
      const element = event.target as HTMLElement | null;
      hoverTarget =
        element && typeof element.closest === "function" && element.closest(INTERACTIVE) ? 1 : 0;
    };
    const onDown = (event: MouseEvent) => {
      const ripple = rippleRef.current;
      if (!ripple || typeof ripple.animate !== "function") return;
      ripple.animate(
        [
          {
            transform: `translate3d(${event.clientX}px, ${event.clientY}px, 0) scale(0.3)`,
            opacity: 0.7,
          },
          {
            transform: `translate3d(${event.clientX}px, ${event.clientY}px, 0) scale(2.4)`,
            opacity: 0,
          },
        ],
        { duration: 540, easing: "cubic-bezier(0.22, 0.7, 0.3, 1)" },
      );
    };

    const frame = (time: number) => {
      const ease = reduce ? 1 : 0.22;
      blob.x += (target.x - blob.x) * ease;
      blob.y += (target.y - blob.y) * ease;

      const dx = target.x - blob.x;
      const dy = target.y - blob.y;
      const lag = Math.hypot(dx, dy);
      speed += (lag - speed) * 0.18;
      if (lag > 0.4) angle = Math.atan2(dy, dx);
      hover += (hoverTarget - hover) * (reduce ? 1 : 0.16);

      const stretch = reduce ? 0 : Math.min(speed * 0.05, 0.7);
      const pulse = reduce ? 0 : Math.sin(time * 0.008) * 0.035;
      const hoverScale = 1 + hover * 0.22;
      const scaleX = (1 + stretch + pulse) * hoverScale;
      const scaleY = (1 / (1 + stretch * 0.75) - pulse) * hoverScale;
      const element = blobRef.current;

      if (element) {
        element.style.transform =
          `translate3d(${blob.x}px, ${blob.y}px, 0) rotate(${angle}rad) ` +
          `scale(${scaleX}, ${scaleY})`;
        const wobble = reduce ? 0 : Math.sin(time * 0.006) * 8;
        element.style.borderRadius = `${48 + wobble}% ${52 - wobble}% ${55 + wobble * 0.5}% ${45 - wobble * 0.5}% / ${52 - wobble * 0.5}% ${46 + wobble * 0.5}% ${54 - wobble * 0.5}% ${48 + wobble * 0.5}%`;
        element.style.opacity = String(0.78 + hover * 0.2);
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
      <div ref={rippleRef} className="cursor-ripple" />
      <div ref={blobRef} className="cursor-blob" />
    </div>
  );
}
