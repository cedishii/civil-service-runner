import { useEffect, useRef, useState } from "react";

interface MathFieldElement extends HTMLElement {
  value: string;
  getValue(format: "ascii-math" | "latex"): string;
  mathVirtualKeyboardPolicy: string;
}

/** MathLive equation input with its on-screen math keyboard. Loaded only when used. */
export function MathField({ onChange, disabled }: { onChange: (ascii: string, latex: string) => void; disabled?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let el: MathFieldElement | null = null;
    let cancelled = false;
    void import("mathlive").then(() => {
      if (cancelled || !host.current) return;
      el = document.createElement("math-field") as MathFieldElement;
      el.mathVirtualKeyboardPolicy = "auto";
      el.style.cssText = "width:100%;font-size:1.3em;padding:8px;border-radius:12px;border:2px solid #EFE6D2;background:white;color:#14182B";
      el.addEventListener("input", () => onChange(el!.getValue("ascii-math"), el!.getValue("latex")));
      el.addEventListener("keydown", (e) => e.stopPropagation());
      host.current.replaceChildren(el);
      setReady(true);
      el.focus();
    });
    return () => {
      cancelled = true;
      el?.remove();
    };
    // mounted once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const el = host.current?.firstElementChild as HTMLElement | null;
    if (el) el.toggleAttribute("read-only", !!disabled);
  }, [disabled, ready]);
  return <div ref={host}>{!ready && <span className="small">Loading math keyboard…</span>}</div>;
}
