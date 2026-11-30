import { test } from "@playwright/test";

// Which objects in view cost the most triangles (ART_QA=1). Groups visible meshes by name.
test.skip(!process.env.ART_QA, "QA only");
test.use({ viewport: { width: 390, height: 844 } });
for (const mode of (process.env.MODES ?? "city").split(",")) {
  test(`scene breakdown ${mode}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.addInitScript((m) => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", m); }, mode);
    await page.goto("/");
    await page.getByText("Daily goal").waitFor();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("button", { name: "Start run" }).click();
    await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 240_000 });
    await page.waitForTimeout(3000);
    const r = await page.evaluate(() => {
      const v = (window as any).__view;
      const groups = new Map<string, { tris: number; meshes: number; shadow: number }>();
      let total = 0;
      v.scene.traverseVisible((o: any) => {
        if (!o.isMesh || !o.geometry) return;
        const g = o.geometry;
        const count = g.index ? g.index.count : g.attributes.position.count;
        const tris = (count / 3) * (o.isInstancedMesh ? o.count : 1);
        total += tris;
        let p = o; let name = "";
        for (let i = 0; i < 4 && p && !name; i++) { name = p.name || ""; p = p.parent; }
        name = name || (o.material?.name ? `mat:${o.material.name}` : `geom:${g.uuid.slice(0, 4)}:${Math.round(count / 3)}`);
        const e = groups.get(name) ?? { tris: 0, meshes: 0, shadow: 0 };
        e.tris += tris; e.meshes++; if (o.castShadow) e.shadow += tris;
        groups.set(name, e);
      });
      return { total: Math.round(total), top: [...groups.entries()].sort((a, b) => b[1].tris - a[1].tris).slice(0, 18).map(([k, e]) => `${k}: ${Math.round(e.tris)} tris, ${e.meshes} meshes, shadow ${Math.round(e.shadow)}`) };
    });
    console.log(mode, "visible triangles", r.total);
    for (const l of r.top) console.log("  ", l);
  });
}
