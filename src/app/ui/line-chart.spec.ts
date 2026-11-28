import { TestBed } from '@angular/core/testing';
import { LineChart, clampRatio, formatScrubTime, lookupScrubPoint, scrubIndexForRatio } from './line-chart';

describe('LineChart scrubber helpers', () => {
  it('clamps ratios and maps them to nearest point index', () => {
    expect(clampRatio(-0.4)).toBe(0);
    expect(clampRatio(1.7)).toBe(1);
    expect(clampRatio(Number.NaN)).toBe(0);

    expect(scrubIndexForRatio(0, 5)).toBe(0);
    expect(scrubIndexForRatio(0.5, 5)).toBe(2);
    expect(scrubIndexForRatio(0.24, 5)).toBe(1);
    expect(scrubIndexForRatio(1, 5)).toBe(4);
    expect(scrubIndexForRatio(0.5, 1)).toBe(0);
  });

  it('looks up price, formatted time and coordinates for an index', () => {
    const points = [100, 120, 110, 140];
    const times = [
      '2026-11-02T09:15:00+05:30',
      '2026-11-02T09:30:00+05:30',
      '2026-11-02T09:45:00+05:30',
      '2026-11-02T10:00:00+05:30',
    ];

    const point = lookupScrubPoint(points, times, 2, 'day');
    expect(point).not.toBeNull();
    expect(point!.index).toBe(2);
    expect(point!.price).toBe(110);
    expect(point!.time).toBe(formatScrubTime(times[2], 'day', times));
    expect(point!.xPct).toBeCloseTo((2 / 3) * 100, 5);
    expect(point!.yPct).toBeGreaterThan(0);
    expect(point!.yPct).toBeLessThan(100);

    expect(lookupScrubPoint(points, times, 99, 'day')?.index).toBe(3);
    expect(lookupScrubPoint(points, times, -5, 'day')?.index).toBe(0);
    expect(lookupScrubPoint([100], ['2026-11-02T09:15:00+05:30'], 0)).toBeNull();
  });

  it('adapts time formatting when timestamps span multiple days', () => {
    const times = ['2026-10-01T15:30:00+05:30', '2026-10-10T15:30:00+05:30'];
    const formatted = formatScrubTime(times[0], 'auto', times);
    expect(formatted).toContain('Oct');
  });
});

describe('LineChart component', () => {
  it('supports keyboard arrow-key scrubbing and Escape dismissal', () => {
    const f = TestBed.createComponent(LineChart);
    f.componentRef.setInput('points', [100, 115, 130]);
    f.componentRef.setInput('times', [
      '2026-11-02T09:15:00+05:30',
      '2026-11-02T09:16:00+05:30',
      '2026-11-02T09:17:00+05:30',
    ]);
    f.componentRef.setInput('unit', 'OAK');
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const stage = el.querySelector('.chart-stage') as HTMLElement;
    expect(stage).not.toBeNull();
    expect(el.querySelector('.scrub-pill')).toBeNull();

    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    f.detectChanges();
    expect(el.querySelector('.scrub-pill')?.textContent).toContain('₹100.00');

    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    f.detectChanges();
    expect(el.querySelector('.scrub-pill')?.textContent).toContain('₹115.00');

    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    f.detectChanges();
    expect(el.querySelector('.scrub-pill')?.textContent).toContain('₹130.00');

    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    f.detectChanges();
    expect(el.querySelector('.scrub-pill')?.textContent).toContain('₹115.00');

    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    f.detectChanges();
    expect(el.querySelector('.scrub-pill')).toBeNull();
  });

  it('scrubs on pointer down and clears on mouse leave', () => {
    const f = TestBed.createComponent(LineChart);
    f.componentRef.setInput('points', [100, 150, 200]);
    f.componentRef.setInput('times', [
      '2026-11-02T09:15:00+05:30',
      '2026-11-02T09:16:00+05:30',
      '2026-11-02T09:17:00+05:30',
    ]);
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const stage = el.querySelector('.chart-stage') as HTMLElement;
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 200,
      top: 0,
      height: 180,
      right: 200,
      bottom: 180,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    stage.dispatchEvent(new PointerEvent('pointerdown', { clientX: 100, button: 0, pointerType: 'mouse' }));
    f.detectChanges();
    expect(el.querySelector('.scrub-pill')?.textContent).toContain('₹150.00');

    stage.dispatchEvent(new PointerEvent('pointerup', { clientX: 100, pointerType: 'mouse' }));
    stage.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    f.detectChanges();
    expect(el.querySelector('.scrub-pill')).toBeNull();
  });
});
