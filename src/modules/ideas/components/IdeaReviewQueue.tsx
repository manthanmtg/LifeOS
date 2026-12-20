"use client";
import { cn } from "@/lib/utils";
import type { IdeaRecord } from "../shared";
import { panel } from "../ui";
import { CardBody, type Actions } from "./IdeaKanban";

interface Props {
  reviewQueue: IdeaRecord[];
  reviewCount: number;
  actions: Actions;
}
export default function IdeaReviewQueue({
  reviewQueue,
  reviewCount,
  actions,
}: Props) {
  const more = reviewCount - reviewQueue.length;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight">Review queue</h2>
      <p className="text-sm text-zinc-400">
        Highest priority first. Move an idea to Exploring to develop it, or
        archive it to finish reviewing.
      </p>
      <div className={cn(panel, "divide-y divide-zinc-800 overflow-hidden")}>
        {reviewQueue.map((idea, i) => (
          <article
            key={idea._id}
            className="min-w-0 py-3 @2xl:flex @2xl:items-center @2xl:pl-4"
          >
            <span className="hidden w-6 text-sm tabular-nums text-zinc-400 @2xl:block">
              {i + 1}
            </span>
            <CardBody idea={idea} actions={actions} compact />
          </article>
        ))}
      </div>
      {more > 0 && <p>{more} more review candidates</p>}
    </section>
  );
}
