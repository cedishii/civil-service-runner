import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@fontsource/fredoka/600.css";
import "@fontsource/fredoka/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/800.css";
import "./styles.css";
import "./theme.css";
import "./gameui.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// offline cache for the web build (the Android app already serves files locally)
const native = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
// the Android app draws edge to edge: reserve room for the status bar and gesture/nav bar
if (native) document.documentElement.classList.add("native");
if ("serviceWorker" in navigator && !native && import.meta.env.PROD) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("./sw.js"));
}

// test hook: lets the audio QA render the built-in scores offline
if (localStorage.getItem("e2e-hooks") === "1") void import("./lib/orchestra").then((m) => ((window as unknown as { __music: typeof m }).__music = m));
