import { topicMastery } from "@app/learning";
import { store } from "./store";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  track: "game" | "learning";
  reward: number; // coins
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-run", title: "First steps", description: "Finish your first run", track: "game", reward: 20 },
  { id: "run-1km", title: "Kilometre courier", description: "Run 1,000 m in one run", track: "game", reward: 50 },
  { id: "run-3km", title: "Long haul", description: "Run 3,000 m in one run", track: "game", reward: 150 },
  { id: "guardian", title: "Guardian slayer", description: "Defeat a guardian", track: "game", reward: 75 },
  { id: "answer-50", title: "Warming up", description: "Answer 50 questions", track: "learning", reward: 30 },
  { id: "answer-500", title: "Question machine", description: "Answer 500 questions", track: "learning", reward: 200 },
  { id: "streak-3", title: "On a roll", description: "Study 3 days in a row", track: "learning", reward: 40 },
  { id: "streak-7", title: "Week of focus", description: "Study 7 days in a row", track: "learning", reward: 120 },
  { id: "master-topic", title: "Topic master", description: "Reach Mastered in any topic", track: "learning", reward: 150 },
  { id: "first-import", title: "Bring your own book", description: "Import a document", track: "learning", reward: 30 },
];

/** How far along each achievement is: [current, target]. */
export function achievementProgress(): Record<string, [number, number]> {
  const s = store.state;
  const runs = s.runs;
  const best = Math.max(0, ...runs.map((r) => r.distanceM));
  const streak = bestStreak();
  return {
    "first-run": [runs.length, 1],
    "run-1km": [best, 1000],
    "run-3km": [best, 3000],
    guardian: [s.profile.achievements.guardian ? 1 : 0, 1],
    "answer-50": [s.events.length, 50],
    "answer-500": [s.events.length, 500],
    "streak-3": [streak, 3],
    "streak-7": [streak, 7],
    "master-topic": [s.profile.achievements["master-topic"] ? 1 : 0, 1],
    "first-import": [s.documents.length, 1],
  };
}
function bestStreak(): number {
  const days = [...new Set(store.state.events.map((e) => e.answeredAt.slice(0, 10)))].sort();
  let best = 0;
  let cur = 0;
  let prev: string | null = null;
  for (const d of days) {
    cur = prev && (Date.parse(d) - Date.parse(prev)) / 86_400_000 === 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d;
  }
  return best;
}
/** Older profiles were paid on unlock, so for them every unlocked achievement counts as claimed. */
export const isClaimed = (id: string) => {
  const p = store.state.profile;
  return p.claimed ? !!p.claimed[id] : !!p.achievements[id];
};
export const toClaim = () => ACHIEVEMENTS.filter((a) => store.state.profile.achievements[a.id] && !isClaimed(a.id)).length;
/** Pays an unlocked achievement's coin reward once. */
export async function claim(id: string) {
  const p = store.state.profile;
  if (!p.achievements[id] || isClaimed(id)) return;
  const reward = ACHIEVEMENTS.find((a) => a.id === id)?.reward ?? 0;
  await store.updateProfile({ claimed: { ...(p.claimed ?? {}), [id]: new Date().toISOString() }, quills: p.quills + reward });
}

/** Unlocks any newly earned achievements (their rewards are claimed on the Achievements screen). */
export async function checkAchievements(): Promise<Achievement[]> {
  const s = store.state;
  const have = s.profile.achievements;
  const runs = s.runs;
  const days = [...new Set(s.events.map((e) => e.answeredAt.slice(0, 10)))].sort();
  let best = 0;
  let cur = 0;
  let prev: string | null = null;
  for (const d of days) {
    cur = prev && (Date.parse(d) - Date.parse(prev)) / 86_400_000 === 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d;
  }
  const mastered = () => topicMastery(store.activePool(null), s.cards, s.events, store.scheduler, new Date()).some((t) => t.level === "Mastered");
  const earned: Record<string, () => boolean> = {
    "first-run": () => runs.length > 0,
    "run-1km": () => runs.some((r) => r.distanceM >= 1000),
    "run-3km": () => runs.some((r) => r.distanceM >= 3000),
    guardian: () => false, // granted by RunFlow via grant()
    "answer-50": () => s.events.length >= 50,
    "answer-500": () => s.events.length >= 500,
    "streak-3": () => best >= 3,
    "streak-7": () => best >= 7,
    "master-topic": mastered,
    "first-import": () => s.documents.length > 0,
  };
  const fresh = ACHIEVEMENTS.filter((a) => !have[a.id] && earned[a.id]?.());
  if (fresh.length) await grant(fresh.map((a) => a.id));
  return fresh;
}

export async function grant(ids: string[]) {
  const p = store.state.profile;
  const now = new Date().toISOString();
  const achievements = { ...p.achievements };
  for (const id of ids) if (!achievements[id]) achievements[id] = now;
  // a profile from before claiming existed gets an explicit record, so new unlocks wait to be claimed
  const claimed = p.claimed ?? Object.fromEntries(Object.keys(p.achievements).map((k) => [k, p.achievements[k]!]));
  await store.updateProfile({ achievements, claimed });
}
