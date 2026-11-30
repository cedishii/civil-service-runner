import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
await page.setContent(`<video id=v muted playsinline style="width:400px" src="file:///C:/Users/cedri/Downloads/2d43c3d7-7580-445d-b8ba-afec7f245704.mp4"></video>`);
const dur = await page.evaluate(() => new Promise((r) => { const v = document.getElementById("v"); v.onloadedmetadata = () => r(v.duration); v.onerror = () => r(-1); }));
console.log("duration", dur);
const out = "C:/Users/cedri/AppData/Local/Temp/claude/fa739e47ae76869f/f506c660-d689-45a5-807f-9b4403228287/scratchpad/vid";
for (let i = 0; i < 8; i++) {
  const t = (dur * (i + 0.5)) / 8;
  await page.evaluate((t) => new Promise((r) => { const v = document.getElementById("v"); v.onseeked = () => r(); v.currentTime = t; }), t);
  await page.locator("#v").screenshot({ path: `${out}/f${i}.png` });
}
await browser.close();
