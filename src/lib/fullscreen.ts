// Fullscreen helpers used by the player's on-screen menu.
//
// iOS Safari has no element Fullscreen API, so the caller falls back to an
// in-page full-viewport mode when `enterFullscreen` reports that nothing
// happened.

type WebkitFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type WebkitFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

export function fullscreenActive(): boolean {
  const doc = document as WebkitFullscreenDocument;
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/** Returns true when the browser took the page fullscreen itself. */
export async function enterFullscreen(): Promise<boolean> {
  const el = document.documentElement as WebkitFullscreenElement;
  try {
    if (typeof el.requestFullscreen === "function") {
      await el.requestFullscreen({ navigationUI: "hide" });
      return true;
    }
    if (typeof el.webkitRequestFullscreen === "function") {
      await el.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // The caller falls back to the in-page full-viewport mode.
  }
  return false;
}

export async function exitFullscreen(): Promise<void> {
  const doc = document as WebkitFullscreenDocument;
  try {
    if (typeof doc.exitFullscreen === "function") {
      await doc.exitFullscreen();
      return;
    }
    if (typeof doc.webkitExitFullscreen === "function") {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Exiting is best-effort: the caller clears its own state either way.
  }
}
