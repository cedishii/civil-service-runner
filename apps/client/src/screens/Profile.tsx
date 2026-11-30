import { useState } from "react";
import type { Nav } from "../App";
import { APP_DISPLAY_NAME, APP_VERSION } from "../config";
import { ACHIEVEMENTS, toClaim } from "../lib/achievements";
import { GameIcon } from "../components/GameIcon";
import { level } from "../lib/derived";
import { store, useStore, type Settings } from "../lib/store";
import { MRPH_ATTRIBUTION } from "@app/content-meta";
import { FREE_PROVIDERS } from "@app/reviewer";

export function Profile({ nav }: { nav: Nav }) {
  const profile = useStore((s) => s.profile);
  const settings = useStore((s) => s.settings);
  const runs = useStore((s) => s.runs);
  const [confirm, setConfirm] = useState(false);
  const lv = level(profile.xp);
  const set = (patch: Partial<Settings>) => void store.updateSettings(patch);

  const exportData = async () => {
    const json = await store.exportData();
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-runner-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="screen">
      <h1>Profile</h1>
      <div className="card">
        <div className="row spread">
          <div>
            <div className="big">Level {lv.lvl}</div>
            <div className="muted small">{profile.xp} XP · {lv.toNext} XP to next level</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ color: "var(--brass-500)", fontWeight: 800, fontSize: "1.3em" }}>🪙 {profile.quills}</div>
            <button className="btn small primary" onClick={() => nav({ name: "shop" })}>Shop</button>
          </div>
        </div>
        <div className="bar" style={{ marginTop: 8 }}><span style={{ width: `${lv.progress * 100}%`, background: "var(--violet-500)" }} /></div>
        <div className="muted small" style={{ marginTop: 8 }}>{profile.runs} runs · best {profile.bestDistance} m · {runs.reduce((s, r) => s + r.distanceM, 0)} m total</div>
      </div>

      <h2>Achievements</h2>
      <button className="card row spread" style={{ width: "100%", textAlign: "left", cursor: "pointer" }} onClick={() => nav({ name: "achievements" })}>
        <span className="row" style={{ gap: 10 }}>
          <GameIcon name="trophy" size={44} />
          <span>
            <strong>{ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length} of {ACHIEVEMENTS.length} unlocked</strong>
            <span className="muted small" style={{ display: "block" }}>{toClaim() > 0 ? `${toClaim()} reward${toClaim() > 1 ? "s" : ""} to claim!` : "See your goals and rewards"}</span>
          </span>
        </span>
        <span className="btn small primary">{toClaim() > 0 ? "Claim" : "Open"}</span>
      </button>

      <h2>Game settings</h2>
      <div className="card stack">
        <label className="lbl">Graphics quality</label>
        <select className="field" value={settings.quality} onChange={(e) => set({ quality: e.target.value as Settings["quality"] })}>
          <option value="low">Smooth: fastest, for older phones (no shadows, 1.5x resolution)</option>
          <option value="medium">Balanced: shadows and smooth edges (2x resolution)</option>
          <option value="high">Sharp: full detail (up to 2.5x resolution)</option>
        </select>
        <Toggle label="Calm mode: every question pauses the run" value={settings.calmMode} onChange={(v) => set({ calmMode: v })} />
        <Toggle label="On-screen control buttons" value={settings.onScreenButtons} onChange={(v) => set({ onScreenButtons: v })} />
        <Toggle label="Show FPS (performance test)" value={settings.showFps} onChange={(v) => set({ showFps: v })} />
      </div>

      <h2>Audio</h2>
      <div className="card stack">
        <label className="lbl">Master volume: {Math.round(settings.masterVolume * 100)}%</label>
        <input type="range" min={0} max={1} step={0.05} value={settings.masterVolume} onChange={(e) => set({ masterVolume: Number(e.target.value) })} style={{ width: "100%" }} />
        <label className="lbl">Music: {Math.round(settings.musicVolume * 100)}%</label>
        <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} onChange={(e) => set({ musicVolume: Number(e.target.value) })} style={{ width: "100%" }} />
        <label className="lbl">Sound effects: {Math.round(settings.sfxVolume * 100)}%</label>
        <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume} onChange={(e) => set({ sfxVolume: Number(e.target.value) })} style={{ width: "100%" }} />
        <Toggle label="Mute music" value={settings.musicMuted} onChange={(v) => set({ musicMuted: v })} />
        <Toggle label="Mute sound effects" value={settings.sfxMuted} onChange={(v) => set({ sfxMuted: v })} />
      </div>

      <h2>Study settings</h2>
      <div className="card stack">
        <label className="lbl">Daily goal: {settings.dailyGoal} questions</label>
        <input type="range" min={5} max={100} step={5} value={settings.dailyGoal} onChange={(e) => set({ dailyGoal: Number(e.target.value) })} style={{ width: "100%" }} />
        <label className="lbl">Target retention: {Math.round(settings.targetRetention * 100)}%</label>
        <input type="range" min={0.8} max={0.95} step={0.01} value={settings.targetRetention} onChange={(e) => set({ targetRetention: Number(e.target.value) })} style={{ width: "100%" }} />
        <p className="muted small">Higher retention means more frequent reviews.</p>
      </div>

      <h2>Accessibility</h2>
      <div className="card stack">
        <label className="lbl">Text size: {Math.round(settings.textScale * 100)}%</label>
        <input type="range" min={0.9} max={2} step={0.1} value={settings.textScale} onChange={(e) => set({ textScale: Number(e.target.value) })} style={{ width: "100%" }} />
        <Toggle label="Reduce motion" value={settings.reducedMotion} onChange={(v) => set({ reducedMotion: v })} />
      </div>

      <h2>AI questions (optional)</h2>
      <div className="card stack">
        <p className="muted small">Without AI, imports use the built-in generator. With a <strong>free</strong> AI key you get richer questions and written assistant answers.</p>
        <select className="field" value={settings.aiMode} onChange={(e) => set({ aiMode: e.target.value as Settings["aiMode"] })} aria-label="AI mode">
          <option value="offline">Off: built-in generator only</option>
          <option value="free">Free AI key (Groq, OpenRouter, Gemini…)</option>
          <option value="proxy">My own AI server (advanced)</option>
        </select>
        {settings.aiMode === "free" && (
          <>
            <label className="lbl">Provider</label>
            <select className="field" value={settings.freeProvider} onChange={(e) => set({ freeProvider: e.target.value as Settings["freeProvider"], freeModel: "" })}>
              {(Object.keys(FREE_PROVIDERS) as (keyof typeof FREE_PROVIDERS)[]).map((id) => <option key={id} value={id}>{FREE_PROVIDERS[id].label}</option>)}
              <option value="custom">Other OpenAI-compatible API</option>
            </select>
            {settings.freeProvider !== "custom" && (
              <p className="small">Get a free key: <a href={FREE_PROVIDERS[settings.freeProvider].keyUrl} target="_blank" rel="noreferrer">{FREE_PROVIDERS[settings.freeProvider].keyUrl}</a></p>
            )}
            {settings.freeProvider === "gemini" && <p className="small" style={{ color: "var(--brass-500)" }}>Google may use free-tier requests to improve its products. Don't use it for private material.</p>}
            {settings.freeProvider === "custom" && (
              <>
                <label className="lbl">Base URL (ends before /chat/completions)</label>
                <input className="field" placeholder="https://api.example.com/v1" value={settings.freeBaseUrl} onChange={(e) => set({ freeBaseUrl: e.target.value.trim() })} />
              </>
            )}
            <label className="lbl">API key</label>
            <input className="field" type="password" autoComplete="off" placeholder="paste your key" value={settings.freeApiKey} onChange={(e) => set({ freeApiKey: e.target.value.trim() })} />
            <label className="lbl">Model (optional)</label>
            <input className="field" placeholder={settings.freeProvider === "custom" ? "model name" : FREE_PROVIDERS[settings.freeProvider].model} value={settings.freeModel} onChange={(e) => set({ freeModel: e.target.value.trim() })} />
            <p className="muted small">Your key is stored only on this device and sent only to the provider you picked. It is left out of data exports. Free tiers have daily limits; when one is reached, imports fall back to the built-in generator.</p>
          </>
        )}
        {settings.aiMode === "proxy" && (
          <>
            <label className="lbl">Server URL</label>
            <input className="field" placeholder="https://<project>.supabase.co/functions/v1/generate" value={settings.aiEndpoint} onChange={(e) => set({ aiEndpoint: e.target.value.trim() })} />
            <p className="muted small">The API key stays on the server (see supabase/functions/generate).</p>
          </>
        )}
        {settings.aiMode !== "offline" && <Toggle label="Double-check each AI question (more accurate, uses more free quota)" value={settings.aiDoubleCheck} onChange={(v) => set({ aiDoubleCheck: v })} />}
      </div>

      <h2>Data and privacy</h2>
      <div className="card stack">
        <p className="small">Everything you import and every answer stays on this device (IndexedDB). Nothing is uploaded unless you turn on AI questions above; then only the text of the chapter being processed (or your assistant question with the matching passages) is sent to the AI provider you chose.</p>
        <button className="btn block" onClick={exportData}>Export my data (JSON)</button>
        {!confirm ? (
          <button className="btn danger block" onClick={() => setConfirm(true)}>Delete all my data</button>
        ) : (
          <div className="row">
            <button className="btn ghost grow" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="btn danger grow" onClick={async () => { await store.deleteAll(); setConfirm(false); }}>Yes, delete everything</button>
          </div>
        )}
      </div>

      <h2>About</h2>
      <div className="card small">
        <p>{APP_DISPLAY_NAME} {APP_VERSION} (working name). © 2026 Cedrick Kaneko. All rights reserved.</p>
        <p className="muted">{MRPH_ATTRIBUTION}</p>
        <p className="muted">Math rendering by KaTeX (MIT). Scheduling by ts-fsrs (MIT). 3D by three.js (MIT). PDF reading by PDF.js (Apache-2.0). DOCX reading by mammoth (BSD-2). OCR by Tesseract.js (Apache-2.0).</p>
        <p className="muted">Soundtrack composed for this game, played on instrument samples from the FluidR3_GM soundfont by Frank Wen (CC BY 3.0, via midi-js-soundfonts). 3D models, sound effects and jingles by Kenney (CC0).</p>
      </div>
    </div>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row spread" style={{ padding: "8px 0", minHeight: 44 }}>
      <span>{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} style={{ width: 22, height: 22 }} />
    </label>
  );
}
