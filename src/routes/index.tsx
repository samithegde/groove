import { createFileRoute } from "@tanstack/react-router";
import { Player } from "@/components/Player";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Glass Tunes 2000 — Y2K MP3 Player" },
      { name: "description", content: "A liquid glass Y2K MP3 player. Upload your songs and play them with keyboard controls." },
      { property: "og:title", content: "Glass Tunes 2000" },
      { property: "og:description", content: "A liquid glass Y2K MP3 player for your own MP3s." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <Player />;
}
