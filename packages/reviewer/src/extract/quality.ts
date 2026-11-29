/**
 * Heuristic extraction quality 0..1: share of letters, share of word-like tokens,
 * and how many garbled characters appear. Empty pages score 0.
 */
export function textQuality(text: string): number {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 20) return 0;
  const chars = [...t.replace(/\s/g, "")];
  const letters = chars.filter((c) => /\p{L}/u.test(c)).length;
  const digits = chars.filter((c) => /\p{N}/u.test(c)).length;
  const garbled = chars.filter((c) => /[�□\u0000-\u0008]/.test(c)).length;
  const tokens = t.split(" ");
  const wordy = tokens.filter((w) => /^[\p{L}][\p{L}'’-]{0,24}[.,;:!?)]*$/u.test(w) && /[aeiouy]/i.test(w)).length;
  const letterShare = (letters + digits * 0.7) / chars.length;
  const wordShare = wordy / tokens.length;
  const garbledPenalty = Math.min(1, (garbled / chars.length) * 20);
  const score = 0.5 * letterShare + 0.5 * Math.min(1, wordShare * 1.25) - garbledPenalty;
  return Math.max(0, Math.min(1, Math.round(score * 100) / 100));
}
