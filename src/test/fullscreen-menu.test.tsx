import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Player } from "@/components/Player";

const originalRequestFullscreen = Object.getOwnPropertyDescriptor(Element.prototype, "requestFullscreen");

function restore(target: object, key: string, original: PropertyDescriptor | undefined) {
  if (original) Object.defineProperty(target, key, original);
  else Reflect.deleteProperty(target, key);
}

describe("Fullscreen menu row", () => {
  let nativeElement: Element | null = null;

  const requestFullscreen = vi.fn(() => {
    nativeElement = document.documentElement;
    return Promise.resolve();
  });
  const exitFullscreen = vi.fn(() => {
    nativeElement = null;
    return Promise.resolve();
  });

  beforeEach(() => {
    nativeElement = null;
    requestFullscreen.mockClear();
    exitFullscreen.mockClear();
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => nativeElement });
    Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exitFullscreen });
    Object.defineProperty(Element.prototype, "requestFullscreen", { configurable: true, value: requestFullscreen });
    Element.prototype.scrollIntoView = () => {};
  });

  afterEach(() => {
    restore(document, "fullscreenElement", undefined);
    restore(document, "exitFullscreen", undefined);
    restore(Element.prototype, "requestFullscreen", originalRequestFullscreen);
  });

  it("lists a fullscreen option in the player's own menu", () => {
    render(<Player />);

    expect(screen.getByRole("button", { name: "Fullscreen" })).toBeTruthy();
  });

  it("enters and exits fullscreen from that menu row", async () => {
    render(<Player />);

    fireEvent.click(screen.getByRole("button", { name: "Fullscreen" }));
    const row = await screen.findByRole("button", { name: "Exit Fullscreen" });
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.querySelector("main")?.className).toContain("is-fullscreen"));

    fireEvent.click(row);
    await screen.findByRole("button", { name: "Fullscreen" });
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.querySelector("main")?.className).not.toContain("is-fullscreen"));
  });
});
