import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Goals } from './goals';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Goals', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Goals],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('requires a second inline click before closing a goal', async () => {
    const f = TestBed.createComponent(Goals);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/goals/v1/pots').flush({
      pots: [
        {
          id: 'pot-1',
          name: 'Goa trip',
          symbol: 'OAK',
          target: '60000.00',
          status: 'OPEN',
          saved: '5000.00',
          invested: '4500.00',
          quantity: 3,
          value: '4600.00',
          uninvested: '400.00',
          progressPercent: 8,
        },
      ],
    });
    ctl.expectOne('/api/goals/v1/round-ups').flush({
      enabled: false,
      roundTo: 10,
      multiplier: 1,
      autoPay: 'NONE',
      waiting: '0.00',
      swept: '0.00',
      recent: [],
    });
    ctl.expectOne('/api/marketdata/v1/instruments').flush({ instruments: [] });
    await tick();
    f.detectChanges();
    ctl.expectOne('/api/payments/v1/mandates/me').flush({}, { status: 404, statusText: 'Not Found' });
    await tick();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const closeBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Close')!;
    closeBtn.click();
    f.detectChanges();

    ctl.expectNone('/api/goals/v1/pots/pot-1/close');
    expect(el.textContent).toContain('Close Goa trip?');

    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Close goal')!.click();
    const closeReq = ctl.expectOne('/api/goals/v1/pots/pot-1/close');
    expect(closeReq.request.method).toBe('POST');
    closeReq.flush({});
    await tick();

    ctl.expectOne('/api/goals/v1/pots').flush({ pots: [] });
    ctl.expectOne('/api/goals/v1/round-ups').flush({
      enabled: false,
      roundTo: 10,
      multiplier: 1,
      autoPay: 'NONE',
      waiting: '0.00',
      swept: '0.00',
      recent: [],
    });
    await tick();
    f.detectChanges();
    expect(el.textContent).not.toContain('Close Goa trip?');
  });
});
