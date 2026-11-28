import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AddMoney, NAVIGATE } from './add-money';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('AddMoney', () => {
  let visited: string[];

  beforeEach(() => {
    localStorage.clear();
    visited = [];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NAVIGATE, useValue: (url: string) => visited.push(url) },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('hides the card option when cardrail is not configured', async () => {
    const f = TestBed.createComponent(AddMoney);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/payments/v1/card-topups/config').flush({ enabled: false });
    await tick();
    f.detectChanges();

    const text = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Add money by card');
    expect(text).toContain('Add money');
  });

  it('previews converted USD for an INR amount and opens hosted checkout with Idempotency-Key', async () => {
    const f = TestBed.createComponent(AddMoney);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/payments/v1/card-topups/config').flush({ enabled: true });
    await tick();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const cardBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Add money by card'))!;
    expect(cardBtn).toBeTruthy();
    cardBtn.click();
    f.detectChanges();

    const input = el.querySelector('#amount') as HTMLInputElement;
    input.value = '8500';
    input.dispatchEvent(new Event('input'));
    await tick(200);

    const quoteReq = ctl.expectOne('/api/payments/v1/card-topups/quote?amount=8500.00');
    quoteReq.flush({
      enabled: true,
      inrAmount: '8500.00',
      usdAmount: '102.00',
      conversionRate: '0.0120000',
      markupBps: 200,
    });
    await tick();
    f.detectChanges();

    const summary = el.querySelector('.quote-box')?.textContent ?? '';
    expect(summary).toContain('₹8,500.00');
    expect(summary).toContain('$102.00 USD');
    expect(summary).toContain('0.0120000');

    // First submit returns 503 -> retry keeps the same Idempotency-Key
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await tick();
    const first = ctl.expectOne('/api/payments/v1/card-topups');
    const key = first.request.headers.get('Idempotency-Key');
    expect(key).toBeTruthy();
    first.flush({}, { status: 503, statusText: 'Unavailable' });
    await tick();
    f.detectChanges();

    form.dispatchEvent(new Event('submit'));
    await tick();
    const retry = ctl.expectOne('/api/payments/v1/card-topups');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush(
      {
        id: 'ct_123',
        amount: '8500.00',
        usdAmount: '102.00',
        conversionRate: '0.0120000',
        status: 'PENDING',
        checkoutUrl: 'http://127.0.0.1:8201/hosted/checkout/cs_123',
        createdAt: '2026-11-02T10:00:00Z',
        updatedAt: '2026-11-02T10:00:00Z',
      },
      { status: 201, statusText: 'Created' },
    );
    await tick();
    f.detectChanges();

    expect(visited).toEqual(['http://127.0.0.1:8201/hosted/checkout/cs_123']);
  });
});
