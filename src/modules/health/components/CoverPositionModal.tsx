"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import SubFormModal from "./SubFormModal";

// With object-fit: cover only the overflowing axis can move.
export function coverObjectPosition(position: number) {
  return `${position}% ${position}%`;
}

export default function CoverPositionModal({
  src,
  name,
  initial,
  onSave,
  onClose,
}: {
  src: string;
  name: string;
  initial: number;
  onSave: (position: number) => Promise<void>;
  onClose: () => void;
}) {
  const [position, setPosition] = useState(initial);
  const [ratio, setRatio] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const drag = useRef<{
    start: number;
    position: number;
    overflow: number;
  } | null>(null);
  const horizontal = ratio > 2;

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      await onSave(position);
      onClose();
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <SubFormModal
      open
      title={`Reposition cover for ${name}`}
      onClose={() => {
        if (!saving) onClose();
      }}
      onSave={save}
      saving={saving}
    >
      <div
        className="relative aspect-[2/1] w-full touch-none select-none overflow-hidden rounded-xl bg-zinc-900 cursor-grab active:cursor-grabbing"
        onPointerDown={(event) => {
          if (saving || !event.isPrimary || event.button !== 0) return;
          const frame = event.currentTarget;
          const { width, height } = frame.getBoundingClientRect();
          const overflow = horizontal
            ? height * ratio - width
            : width / ratio - height;
          if (overflow < 1) return;
          frame.setPointerCapture(event.pointerId);
          drag.current = {
            start: horizontal ? event.clientX : event.clientY,
            position,
            overflow,
          };
        }}
        onPointerMove={(event) => {
          if (
            !drag.current ||
            !event.currentTarget.hasPointerCapture(event.pointerId)
          )
            return;
          const delta =
            (horizontal ? event.clientX : event.clientY) - drag.current.start;
          setPosition(
            Math.round(
              Math.max(
                0,
                Math.min(
                  100,
                  drag.current.position - (100 * delta) / drag.current.overflow,
                ),
              ),
            ),
          );
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <Image
          src={src}
          alt={`Cover preview for ${name}`}
          fill
          unoptimized
          draggable={false}
          className="pointer-events-none object-cover"
          style={{ objectPosition: coverObjectPosition(position) }}
          onLoad={(event) =>
            setRatio(
              event.currentTarget.naturalWidth /
                event.currentTarget.naturalHeight,
            )
          }
        />
      </div>
      {ratio === 2 ? (
        <p className="text-sm text-zinc-300">
          The entire photo already fits the cover.
        </p>
      ) : (
        <>
          <p className="text-sm text-zinc-300">
            Drag the photo or use the slider to frame the cover. The original
            photo stays unchanged.
          </p>
          <div>
            <input
              type="range"
              aria-label="Cover position"
              className="h-8 w-full accent-accent"
              disabled={saving}
              min={0}
              max={100}
              value={position}
              onChange={(event) => setPosition(event.target.valueAsNumber)}
            />
            <div className="flex items-center justify-between text-sm text-zinc-300">
              <span>{horizontal ? "Left" : "Top"}</span>
              <button
                disabled={saving}
                className="min-h-11 px-3 font-semibold hover:underline"
                onClick={() => setPosition(50)}
              >
                Center
              </button>
              <span>{horizontal ? "Right" : "Bottom"}</span>
            </div>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          Couldn’t save the cover position. Try again.
        </p>
      )}
    </SubFormModal>
  );
}
