"use client";
import { useCallback, useMemo, useState } from "react";
import Gallery from "./Gallery";
import Workspace from "./Workspace";
import type { Board } from "./library";

export default function WhiteboardPublicView({
  items,
}: {
  items: Record<string, unknown>[];
}) {
  const boards = useMemo(
    () => (items as unknown as Board[]).filter((b) => b.is_public),
    [items],
  );
  const [current, open] = useState<Board | null>(null);
  const close = useCallback(() => open(null), []);
  return (
    <>
      <div inert={!!current} className="@container">
        <Gallery boards={boards} openBoard={open} />
      </div>
      {current && <Workspace board={current} close={close} />}
    </>
  );
}
