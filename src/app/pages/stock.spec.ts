import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Stock } from './stock';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Stock', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Stock],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows a retryable error state when candle loading fails and applies quick quantity chips', async () => {
    const f = TestBed.createComponent(Stock);
    const ctl = TestBed.inject(HttpTestingController);
    f.componentRef.setInput('symbol', 'OAK');
    f.detectChanges();

    ctl.expectOne('/api/oms/v1/holdings').flush({ holdings: [] });
    ctl.expectOne('/api/marketdata/v1/instruments/OAK').flush({
      symbol: 'OAK',
      name: 'Oakwood Corp',
      type: 'EQUITY',
      tickSize: 0.05,
      tradable: true,
    });
    ctl.expectOne('/api/marketdata/v1/candles/OAK?interval=1m&limit=300').flush(
      { title: 'Unavailable', detail: 'Candles offline', status: 503, code: 'UPSTREAM_UNAVAILABLE' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await tick();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Candles offline');
    expect(el.textContent).not.toContain('Not enough history to draw a chart yet.');

    const retryBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Try again')!;
    retryBtn.click();

    ctl.expectOne('/api/marketdata/v1/candles/OAK?interval=1m&limit=300').flush({
      candles: [
        { ts: '2026-11-02T09:15:00+05:30', open: 100, high: 102, low: 99, close: 101, volume: 10, complete: true },
        { ts: '2026-11-02T09:16:00+05:30', open: 101, high: 105, low: 100, close: 104, volume: 12, complete: true },
      ],
    });
    await tick();
    f.detectChanges();

    expect(el.querySelector('app-line-chart')).not.toBeNull();
    expect(el.textContent).not.toContain('Candles offline');

    const chip10 = Array.from(el.querySelectorAll<HTMLButtonElement>('.quick-chip')).find((b) => b.textContent?.trim() === '10')!;
    chip10.click();
    f.detectChanges();
    expect((el.querySelector('#qty') as HTMLInputElement).value).toBe('10');
  });
});
