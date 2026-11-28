import { ChangeDetectionStrategy, Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';
import { inr } from '../core/money';

export interface ScrubPoint {
  index: number;
  price: number;
  time: string;
  xPct: number;
  yPct: number;
}

/** Clamp a pointer ratio to [0, 1]. */
export function clampRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) {
    return 0;
  }
  return Math.min(1, Math.max(0, ratio));
}

/** Map a normalized horizontal ratio [0, 1] onto the nearest point index. */
export function scrubIndexForRatio(ratio: number, count: number): number {
  if (count <= 1) {
    return 0;
  }
  return Math.round(clampRatio(ratio) * (count - 1));
}

/** Format a candle timestamp for the scrubber pill, adapting to intraday vs multi-day ranges. */
export function formatScrubTime(iso: string | undefined, granularity: 'day' | 'days' | 'auto' = 'auto', allTimes: readonly string[] = []): string {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  let showDate = granularity === 'days';
  if (granularity === 'auto' && allTimes.length >= 2) {
    const first = new Date(allTimes[0]);
    const last = new Date(allTimes[allTimes.length - 1]);
    if (!Number.isNaN(first.getTime()) && !Number.isNaN(last.getTime())) {
      const spanHours = Math.abs(last.getTime() - first.getTime()) / 3_600_000;
      showDate = spanHours > 24;
    }
  }
  if (showDate) {
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  }
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

/** Look up the price, formatted time, and percentage coordinates for a scrubbed index. */
export function lookupScrubPoint(
  points: readonly number[],
  times: readonly string[],
  index: number,
  granularity: 'day' | 'days' | 'auto' = 'auto',
): ScrubPoint | null {
  if (points.length < 2) {
    return null;
  }
  const clamped = Math.min(points.length - 1, Math.max(0, Math.round(index)));
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const span = hi - lo || 1;
  const price = points[clamped];
  const xPct = (clamped / (points.length - 1)) * 100;
  const ySvg = 170 - ((price - lo) / span) * 160;
  const yPct = (ySvg / 180) * 100;
  return {
    index: clamped,
    price,
    time: formatScrubTime(times[clamped], granularity, times),
    xPct,
    yPct,
  };
}

/** A price line with an interactive pointer/touch and keyboard scrubber, plus low/high markers. */
@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shape(); as s) {
      <div
        #stage
        class="chart-stage"
        tabindex="0"
        role="slider"
        [attr.aria-label]="s.label + ' Use left and right arrow keys to inspect prices.'"
        aria-valuemin="0"
        [attr.aria-valuemax]="points().length - 1"
        [attr.aria-valuenow]="activeIndex() ?? points().length - 1"
        [attr.aria-valuetext]="ariaValueText()"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerEnd($event)"
        (pointercancel)="onPointerEnd($event)"
        (pointerleave)="onPointerLeave($event)"
        (keydown)="onKeydown($event)"
        (blur)="clearScrub()"
      >
        <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true" class="chart">
          <polygon [attr.points]="s.area" [attr.fill]="s.up ? 'var(--gain)' : 'var(--loss)'" opacity=".12" />
          <polyline [attr.points]="s.line" fill="none" [attr.stroke]="s.up ? 'var(--gain)' : 'var(--loss)'" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
        </svg>

        @if (scrub(); as p) {
          <div class="scrub-line" [style.left.%]="p.xPct" aria-hidden="true"></div>
          <div
            class="scrub-dot"
            [class.up]="s.up"
            [class.down]="!s.up"
            [style.left.%]="p.xPct"
            [style.top.%]="p.yPct"
            aria-hidden="true"
          ></div>
          <div
            class="scrub-pill"
            [style.left.%]="pillLeftPct(p.xPct)"
            role="status"
            aria-live="polite"
          >
            <strong class="num">{{ inr(p.price) }}</strong>
            @if (p.time) {
              <span class="muted"> · {{ p.time }}</span>
            }
          </div>
        }
      </div>
      <div class="row between small muted">
        <span>Low <span class="num">{{ s.low }}</span></span>
        <span>High <span class="num">{{ s.high }}</span></span>
      </div>
    } @else {
      <p class="muted small">Not enough history to draw a chart yet.</p>
    }
  `,
  styles: `
    .chart-stage {
      position: relative;
      width: 100%;
      height: 180px;
      touch-action: pan-y;
      user-select: none;
      -webkit-user-select: none;
      cursor: crosshair;
      border-radius: var(--radius-sm);
    }
    .chart {
      width: 100%;
      height: 180px;
      display: block;
    }
    .scrub-line {
      position: absolute;
      top: 6px;
      bottom: 6px;
      width: 1px;
      background: var(--ink-soft);
      opacity: 0.45;
      pointer-events: none;
      transform: translateX(-0.5px);
    }
    .scrub-dot {
      position: absolute;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--card);
      border: 2.5px solid var(--gain);
      pointer-events: none;
      transform: translate(-50%, -50%);
    }
    .scrub-dot.down {
      border-color: var(--loss);
    }
    .scrub-pill {
      position: absolute;
      top: 4px;
      transform: translateX(-50%);
      padding: 2px var(--space-2);
      border-radius: var(--radius-full);
      background: var(--card);
      border: 1px solid var(--line);
      box-shadow: var(--shadow);
      font-size: var(--text-xs);
      white-space: nowrap;
      pointer-events: none;
      z-index: 2;
    }
  `,
})
export class LineChart {
  readonly points = input<number[]>([]);
  readonly times = input<string[]>([]);
  readonly unit = input('');
  readonly granularity = input<'day' | 'days' | 'auto'>('auto');

  private readonly stageEl = viewChild<ElementRef<HTMLElement>>('stage');
  protected readonly inr = inr;
  protected readonly activeIndex = signal<number | null>(null);
  private dragging = false;

  protected readonly shape = computed(() => {
    const p = this.points();
    if (p.length < 2) {
      return null;
    }
    const lo = Math.min(...p);
    const hi = Math.max(...p);
    const span = hi - lo || 1;
    const xy = p.map((v, i) => `${((i / (p.length - 1)) * 600).toFixed(1)},${(170 - ((v - lo) / span) * 160).toFixed(1)}`);
    const up = p[p.length - 1] >= p[0];
    return {
      line: xy.join(' '),
      area: `0,180 ${xy.join(' ')} 600,180`,
      up,
      low: inr(lo),
      high: inr(hi),
      label: `Price ${this.unit()} went from ${inr(p[0])} to ${inr(p[p.length - 1])}, between ${inr(lo)} and ${inr(hi)}.`,
    };
  });

  protected readonly scrub = computed(() => {
    const idx = this.activeIndex();
    if (idx === null) {
      return null;
    }
    return lookupScrubPoint(this.points(), this.times(), idx, this.granularity());
  });

  protected readonly ariaValueText = computed(() => {
    const p = this.scrub();
    if (p) {
      return p.time ? `${inr(p.price)} at ${p.time}` : inr(p.price);
    }
    const pts = this.points();
    if (pts.length === 0) {
      return '';
    }
    const lastIdx = pts.length - 1;
    const lastTime = formatScrubTime(this.times()[lastIdx], this.granularity(), this.times());
    return lastTime ? `${inr(pts[lastIdx])} at ${lastTime}` : inr(pts[lastIdx]);
  });

  protected pillLeftPct(xPct: number): number {
    // Keep the floating readout inside the stage bounds on narrow screens.
    return Math.min(82, Math.max(18, xPct));
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button > 0) {
      return;
    }
    this.dragging = true;
    const target = event.currentTarget as HTMLElement | null;
    if (target && typeof target.setPointerCapture === 'function') {
      try {
        target.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic test events may lack an active pointer id.
      }
    }
    this.updateFromClientX(event.clientX);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.dragging && event.pointerType === 'touch') {
      return;
    }
    this.updateFromClientX(event.clientX);
  }

  protected onPointerEnd(event: PointerEvent): void {
    this.dragging = false;
    const target = event.currentTarget as HTMLElement | null;
    if (target && typeof target.hasPointerCapture === 'function' && target.hasPointerCapture(event.pointerId)) {
      try {
        target.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if already released.
      }
    }
    if (event.pointerType === 'touch') {
      this.activeIndex.set(null);
    }
  }

  protected onPointerLeave(event: PointerEvent): void {
    if (!this.dragging && event.pointerType !== 'touch') {
      this.activeIndex.set(null);
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    const len = this.points().length;
    if (len < 2) {
      return;
    }
    const step = event.shiftKey ? Math.max(1, Math.round(len / 10)) : 1;
    const current = this.activeIndex();

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.activeIndex.set(current === null ? 0 : Math.min(len - 1, current + step));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.activeIndex.set(current === null ? len - 1 : Math.max(0, current - step));
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.activeIndex.set(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      this.activeIndex.set(len - 1);
    } else if (event.key === 'Escape' && current !== null) {
      event.preventDefault();
      this.activeIndex.set(null);
    }
  }

  protected clearScrub(): void {
    this.dragging = false;
    this.activeIndex.set(null);
  }

  private updateFromClientX(clientX: number): void {
    const el = this.stageEl()?.nativeElement;
    const len = this.points().length;
    if (!el || len < 2) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const ratio = (clientX - rect.left) / rect.width;
    this.activeIndex.set(scrubIndexForRatio(ratio, len));
  }
}
