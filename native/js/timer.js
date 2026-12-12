// Active study time accrual rules and browser session timer wrapper.

const IDLE_MS = 60_000;
const MAX_GAP_MS = 120_000;
const TICK_MS = 5_000;

export function accrue({ lastTick, now, visible, playing, lastInput }) {
  const delta = now - lastTick;
  if (!visible || delta <= 0 || delta > MAX_GAP_MS) {
    return 0;
  }
  if (!playing && now - lastInput > IDLE_MS) {
    return 0;
  }
  return delta / 1000;
}

export class ActiveTimer {
  constructor(activity, onAdd) {
    this.activity = activity;
    this.onAdd = onAdd;
    this.playing = false;
    this._lastTick = 0;
    this._lastInput = 0;
    this._wasVisible = false;
    this._timer = null;
    this._onVisibility = null;
    this._onInput = null;
  }

  setPlaying(playing) {
    this.playing = Boolean(playing);
  }

  _flush(visible) {
    const now = Date.now();
    const seconds = accrue({
      lastTick: this._lastTick,
      now,
      visible,
      playing: this.playing,
      lastInput: this._lastInput,
    });
    this._lastTick = now;
    if (seconds > 0) {
      this.onAdd(this.activity, seconds);
    }
  }

  start() {
    if (this._timer !== null) return;
    const now = Date.now();
    this._lastTick = now;
    this._lastInput = now;
    this._wasVisible = document.visibilityState === "visible";

    this._onInput = () => {
      this._lastInput = Date.now();
    };
    this._onVisibility = () => {
      this._flush(this._wasVisible);
      this._wasVisible = document.visibilityState === "visible";
    };

    document.addEventListener("visibilitychange", this._onVisibility);
    document.addEventListener("pointerdown", this._onInput);
    document.addEventListener("keydown", this._onInput);

    this._timer = setInterval(() => {
      const visible = this._wasVisible && document.visibilityState === "visible";
      this._flush(visible);
    }, TICK_MS);
  }

  stop() {
    if (this._timer === null) return;
    const visible = this._wasVisible && document.visibilityState === "visible";
    this._flush(visible);
    clearInterval(this._timer);
    this._timer = null;
    document.removeEventListener("visibilitychange", this._onVisibility);
    document.removeEventListener("pointerdown", this._onInput);
    document.removeEventListener("keydown", this._onInput);
    this._onVisibility = null;
    this._onInput = null;
  }
}
