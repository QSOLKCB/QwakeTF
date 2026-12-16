// Solo records count simulated ticks from first spawn through capture, including deaths.
export function runTime(ticks) {
  if (ticks == null) return '—';
  const cs = Math.round(ticks * 100 / 60);
  return Math.floor(cs / 6000) + ':' + String(Math.floor(cs / 100) % 60).padStart(2, '0') +
    '.' + String(cs % 100).padStart(2, '0');
}

export class FlagRun {
  constructor(map, team, cls) {
    this.key = `qwaketf.run.v1.${map}.${team}.${cls}`;
    this.start = this.split = this.finish = this.best = null;
    this.record = false;
    try {
      const ticks = Number(localStorage.getItem(this.key));
      if (Number.isSafeInteger(ticks) && ticks > 0) this.best = ticks;
    } catch {} // Private browsing and file URLs may deny storage.
  }

  elapsed(tick) {
    return this.finish ?? (this.start == null ? 0 : tick - this.start);
  }

  event({ type, tick }) {
    if (this.finish != null) return;
    if (type === 'spawn') this.start ??= tick;
    if (this.start == null) return;
    if (type === 'flagtake') this.split ??= tick - this.start;
    if (type !== 'capture' || this.split == null) return;
    this.finish = tick - this.start;
    if (this.best == null || this.finish < this.best) {
      this.record = true;
      this.best = this.finish;
      try { localStorage.setItem(this.key, String(this.best)); } catch {}
    }
  }
}
