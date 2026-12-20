"use client";
import { useState } from "react";
import { SlideViewer } from "./Viewer";
import DeckCard from "./DeckCard";
import type { DeckItem } from "./types";

export default function SlidesPublicView({ items }: { items: unknown[] }) {
  const data = (items as DeckItem[]).filter((deck) => deck.is_public);
  const [index, open] = useState<number | null>(null);
  if (!data.length)
    return (
      <p className="py-20 text-center text-zinc-400">No decks shared yet.</p>
    );
  return (
    <>
      <div className="grid gap-4 text-zinc-50 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((deck, i) => (
          <DeckCard key={deck._id} deck={deck} present={() => open(i)} />
        ))}
      </div>
      {index !== null && (
        <SlideViewer
          decks={data}
          startIndex={index}
          onClose={() => open(null)}
          publicOnly
        />
      )}
    </>
  );
}
