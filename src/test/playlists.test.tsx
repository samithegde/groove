import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { Player } from "@/components/Player";

describe("Playlists", () => {
  beforeEach(() => { Element.prototype.scrollIntoView = () => {}; });

  it("keeps music and playlists as separate menus and adds songs to a playlist", () => {
    const { container } = render(<Player />);
    fireEvent.click(screen.getByRole("button", { name: "Music" }));
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["x"], "song-a.mp3", { type: "audio/mpeg" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByRole("button", { name: "song-a" })).toBeTruthy();

    fireEvent.keyDown(window, { key: "a" });
    fireEvent.click(screen.getByRole("button", { name: "Playlists" }));
    fireEvent.click(screen.getByRole("button", { name: "New Playlist" }));
    expect(screen.queryByRole("button", { name: "song-a" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add Songs" }));
    fireEvent.click(screen.getByRole("button", { name: "song-a" }));
    fireEvent.keyDown(window, { key: "a" });
    expect(screen.getByRole("button", { name: "song-a" })).toBeTruthy();
  });
});
