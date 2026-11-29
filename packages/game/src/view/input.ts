import type { Intent } from "../sim/simulation";

/** Swipe + keyboard input. Returns a function that removes the listeners. */
export function attachInput(target: HTMLElement, onIntent: (i: Intent) => void, onPause: () => void): () => void {
  let start: { x: number; y: number; t: number; id: number } | null = null;
  const MIN_DIST = 30;
  const MAX_MS = 250;

  const down = (e: PointerEvent) => {
    start = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  };
  const move = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN_DIST) return;
    if (performance.now() - start.t > MAX_MS) {
      start = null;
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) onIntent(dx < 0 ? "left" : "right");
    else onIntent(dy < 0 ? "jump" : "slide");
    start = null; // one intent per swipe
  };
  let lastTap = 0;
  const up = (e: PointerEvent) => {
    // a quick tap (no swipe) twice within 300 ms rides the board
    if (start && e.pointerId === start.id && performance.now() - start.t < 200) {
      const now = performance.now();
      if (now - lastTap < 300) {
        onIntent("board");
        lastTap = 0;
      } else lastTap = now;
    }
    start = null;
  };
  const key = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const map: Record<string, Intent> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowUp: "jump",
      KeyW: "jump",
      Space: "jump",
      ArrowDown: "slide",
      KeyS: "slide",
      KeyB: "board",
    };
    const intent = map[e.code];
    if (intent) {
      e.preventDefault();
      onIntent(intent);
    } else if (e.code === "Escape" || e.code === "KeyP") onPause();
  };
  const visibility = () => {
    if (document.hidden) onPause();
  };

  target.addEventListener("pointerdown", down);
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", up);
  target.addEventListener("pointercancel", up);
  window.addEventListener("keydown", key);
  window.addEventListener("blur", onPause);
  document.addEventListener("visibilitychange", visibility);
  return () => {
    target.removeEventListener("pointerdown", down);
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", up);
    target.removeEventListener("pointercancel", up);
    window.removeEventListener("keydown", key);
    window.removeEventListener("blur", onPause);
    document.removeEventListener("visibilitychange", visibility);
  };
}
