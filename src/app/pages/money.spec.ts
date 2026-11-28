import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Money } from './money';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Money', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ cardTopUp: 'ct-return-1' }) } },
        },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('syncs returning card top-up and displays converted USD top-ups', async () => {
    const f = TestBed.createComponent(Money);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/oms/v1/funds').flush({
      availableToTrade: '8500.00',
      cash: '8500.00',
      blocked: '0.00',
      unsettled: '0.00',
      dues: '0.00',
    });
    ctl.expectOne('/api/bank/v1/accounts/me').flush({
      vpa: 'a@sprout',
      holderName: 'A',
      balance: '100000.00',
      openedAt: '2026-11-01T10:00:00Z',
    });
    ctl.expectOne('/api/bank/v1/transactions').flush({ transactions: [] });
    ctl.expectOne('/api/payments/v1/deposits').flush({ deposits: [] });
    ctl.expectOne('/api/payments/v1/withdrawals').flush({ withdrawals: [] });
    ctl.expectOne('/api/bank/v1/merchants').flush({ merchants: [] });
    ctl.expectOne('/api/payments/v1/mandates/me').flush({}, { status: 404, statusText: 'Not Found' });

    // Both Money and child AddMoney check config on init
    const configs = ctl.match('/api/payments/v1/card-topups/config');
    expect(configs.length).toBe(2);
    configs.forEach((r) => r.flush({ enabled: true }));
    await tick();

    ctl.expectOne('/api/payments/v1/card-topups/ct-return-1/sync').flush({
      id: 'ct-return-1',
      amount: '8500.00',
      usdAmount: '102.00',
      conversionRate: '0.0120000',
      status: 'COMPLETED',
      createdAt: '2026-11-02T10:00:00Z',
      updatedAt: '2026-11-02T10:01:00Z',
    });
    await tick();

    // Sync triggers refresh of funds/deposits/withdrawals + loads card top-ups list
    ctl.expectOne('/api/oms/v1/funds').flush({
      availableToTrade: '8500.00',
      cash: '8500.00',
      blocked: '0.00',
      unsettled: '0.00',
      dues: '0.00',
    });
    ctl.expectOne('/api/payments/v1/deposits').flush({ deposits: [] });
    ctl.expectOne('/api/payments/v1/withdrawals').flush({ withdrawals: [] });
    ctl.expectOne('/api/payments/v1/card-topups').flush({
      topUps: [
        {
          id: 'ct-return-1',
          amount: '8500.00',
          usdAmount: '102.00',
          conversionRate: '0.0120000',
          status: 'COMPLETED',
          createdAt: '2026-11-02T10:00:00Z',
          updatedAt: '2026-11-02T10:01:00Z',
        },
      ],
    });
    await tick();
    f.detectChanges();

    const text = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('₹8,500.00 added by card.');
    expect(text).toContain('Added by card');
    expect(text).toContain('$102.00 USD');
  });

  it('shows an empty state instead of an empty table when bank activity is empty', async () => {
    const f = TestBed.createComponent(Money);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/oms/v1/funds').flush({
      availableToTrade: '0.00',
      cash: '0.00',
      blocked: '0.00',
      unsettled: '0.00',
      dues: '0.00',
    });
    ctl.expectOne('/api/bank/v1/accounts/me').flush({
      vpa: 'a@sprout',
      holderName: 'A',
      balance: '100000.00',
      openedAt: '2026-11-01T10:00:00Z',
    });
    ctl.expectOne('/api/bank/v1/transactions').flush({ transactions: [] });
    ctl.expectOne('/api/payments/v1/deposits').flush({ deposits: [] });
    ctl.expectOne('/api/payments/v1/withdrawals').flush({ withdrawals: [] });
    ctl.expectOne('/api/bank/v1/merchants').flush({ merchants: [] });
    ctl.expectOne('/api/payments/v1/mandates/me').flush({}, { status: 404, statusText: 'Not Found' });
    ctl.match('/api/payments/v1/card-topups/config').forEach((r) => r.flush({ enabled: false }));
    await tick();
    ctl.expectOne('/api/payments/v1/card-topups/ct-return-1/sync').flush({
      id: 'ct-return-1',
      amount: '100.00',
      status: 'FAILED',
      createdAt: '2026-11-02T10:00:00Z',
      updatedAt: '2026-11-02T10:01:00Z',
    });
    await tick();
    ctl.expectOne('/api/oms/v1/funds').flush({
      availableToTrade: '0.00',
      cash: '0.00',
      blocked: '0.00',
      unsettled: '0.00',
      dues: '0.00',
    });
    ctl.expectOne('/api/payments/v1/deposits').flush({ deposits: [] });
    ctl.expectOne('/api/payments/v1/withdrawals').flush({ withdrawals: [] });
    ctl.expectOne('/api/payments/v1/card-topups').flush({ topUps: [] });
    await tick();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('table')).toBeNull();
    expect(el.textContent).toContain('No bank activity yet.');
    expect(el.textContent).toContain('No deposits or withdrawals yet.');
  });
});
