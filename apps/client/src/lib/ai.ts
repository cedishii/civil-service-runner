import { FREE_PROVIDERS, HttpLlmClient, OpenAiCompatibleClient, type LlmClient } from "@app/reviewer";
import type { Settings } from "./store";

/** The AI client for the current settings, or undefined when AI is off or not configured. */
export function aiClient(s: Settings): (LlmClient & { answer?: OpenAiCompatibleClient["answer"] }) | undefined {
  if (s.aiMode === "proxy" && s.aiEndpoint) return new HttpLlmClient(s.aiEndpoint);
  if (s.aiMode === "free" && s.freeApiKey) {
    const preset = s.freeProvider === "custom" ? null : FREE_PROVIDERS[s.freeProvider];
    const baseUrl = preset?.baseUrl ?? s.freeBaseUrl;
    if (!baseUrl) return undefined;
    return new OpenAiCompatibleClient({ baseUrl, apiKey: s.freeApiKey, model: s.freeModel || preset?.model || "gpt-oss-120b", minIntervalMs: preset?.minIntervalMs ?? 3000 });
  }
  return undefined;
}

export function aiLabel(s: Settings): string {
  if (s.aiMode === "proxy") return s.aiEndpoint ? "your AI server" : "off (no server URL set)";
  if (s.aiMode === "free") return s.freeApiKey ? (s.freeProvider === "custom" ? "your free API" : FREE_PROVIDERS[s.freeProvider].label.split(" (")[0]!) : "off (no key set)";
  return "off (built-in generator)";
}
