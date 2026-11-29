import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";

/**
 * Renders a small Markdown subset (bold, italic, inline code, line breaks, lists)
 * with $inline$ and $$display$$ LaTeX via KaTeX. Input is escaped first: no raw HTML.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => renderRich(text), [text]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function tex(src: string, display: boolean): string {
  try {
    return katex.renderToString(src, { displayMode: display, throwOnError: false, strict: "ignore", output: "html" });
  } catch {
    return `<code>${esc(src)}</code>`;
  }
}

export function renderRich(text: string): string {
  const parts: string[] = [];
  // split out math first so Markdown rules don't touch it
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    parts.push(inline(text.slice(last, m.index)));
    parts.push(m[1] !== undefined ? tex(m[1], true) : tex(m[2] ?? "", false));
    last = m.index + m[0].length;
  }
  parts.push(inline(text.slice(last)));
  return parts.join("");
}

function inline(s: string): string {
  let out = esc(s);
  out = out.replace(/```([\s\S]+?)```/g, (_, c: string) => `<pre><code>${c.replace(/^\n/, "")}</code></pre>`);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  // emphasis only around words, so "a * b * c" multiplication is left alone
  out = out.replace(/\*\*(\S(?:[^*\n]*\S)?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[\s(])\*([\p{L}][^*\n]*?[\p{L}.!?])\*(?=[\s).,;:!?]|$)/gu, "$1<em>$2</em>");
  out = out.replace(/(^|\n)[-•] (.+)/g, "$1• $2");
  out = out.replace(/\n/g, "<br/>");
  return out;
}
