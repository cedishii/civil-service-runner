import { APP_DISPLAY_NAME } from "../config";

/** The branded loading screen (matches the instant boot splash in index.html, then shows progress). */
export function Splash({ progress }: { progress: number }) {
  return (
    <div className="splash" aria-label="Loading">
      <div className="splash-sky" aria-hidden="true">
        <span className="splash-island a" />
        <span className="splash-island b" />
        <span className="splash-cloud c1" />
        <span className="splash-cloud c2" />
      </div>
      <div className="splash-logo">{APP_DISPLAY_NAME}</div>
      <div className="splash-sub">Run · Learn · Level up</div>
      <div className="splash-runner" aria-hidden="true"><span /></div>
      <div className="splash-bar"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>
    </div>
  );
}
