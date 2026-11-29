import { describe, expect, it } from "vitest";
import { renderRich } from "../src/components/RichText";

describe("rich text", () => {
  it("keeps multiplication asterisks and renders emphasis around words", () => {
    expect(renderRich("(Decrease / Original) * 100% = (20 / 80) * 100%")).toContain("* 100%");
    expect(renderRich("this is *important* here")).toContain("<em>important</em>");
    expect(renderRich("**Bold** text")).toContain("<strong>Bold</strong>");
  });
  it("escapes HTML and renders LaTeX", () => {
    expect(renderRich("<script>x</script>")).not.toContain("<script>");
    expect(renderRich("$\frac{1}{2}$")).toContain("katex");
  });
});
