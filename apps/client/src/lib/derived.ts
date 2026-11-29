import { useMemo } from "react";
import { overallMastery, studyStats, topicMastery } from "@app/learning";
import { store, useStore } from "./store";

/** Learning analytics for one reviewer (or all), memoised on the store state. */
export function useAnalytics(reviewerId: string | null) {
  const state = useStore((s) => s);
  return useMemo(() => {
    const now = new Date();
    const pool = store.activePool(reviewerId);
    const events = store.eventsOf(reviewerId);
    const topics = topicMastery(pool, state.cards, events, store.scheduler, now);
    const stats = studyStats(pool, state.cards, events, store.scheduler, now);
    const today = now.toISOString().slice(0, 10);
    const answeredToday = events.filter((e) => e.answeredAt.slice(0, 10) === today).length;
    return { pool, events, topics, stats, overall: overallMastery(topics), answeredToday };
  }, [state, reviewerId]);
}

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${Math.round(v * 100)}%`);

export function level(xp: number) {
  const lvl = Math.floor(Math.sqrt(xp / 100)) + 1;
  const cur = (lvl - 1) ** 2 * 100;
  const next = lvl ** 2 * 100;
  return { lvl, progress: (xp - cur) / (next - cur), toNext: next - xp };
}
