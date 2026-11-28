import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Rewards } from './rewards';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Rewards', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Rewards],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('requires a second inline click before redeeming an item', async () => {
    const f = TestBed.createComponent(Rewards);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/rewards/v1/vault').flush({
      balance: { habitPoints: 500, referralPoints: 0, spent: 0, available: 500, pending: 0 },
      items: [{ code: 'CHAI', name: 'Chai voucher', brand: 'Monsoon Chai', kind: 'VOUCHER', points: 200, affordable: true }],
    });
    ctl.expectOne('/api/rewards/v1/redemptions').flush({ redemptions: [] });
    ctl.expectOne('/api/rewards/v1/referrals/me').flush({ code: 'SPR-1', friends: [], pointsEarned: 0 });
    await tick();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const redeemBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Redeem')!;
    redeemBtn.click();
    f.detectChanges();

    ctl.expectNone('/api/rewards/v1/redemptions');
    expect(el.textContent).toContain('Redeem Chai voucher for 200 points?');

    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Confirm redeem')!.click();
    const post = ctl.expectOne('/api/rewards/v1/redemptions');
    expect(post.request.body).toEqual({ itemCode: 'CHAI' });
    post.flush({ id: 'red-1', itemCode: 'CHAI', name: 'Chai voucher', points: 200, voucherCode: 'CHAI-99', at: '2026-11-02T10:00:00Z' });
    await tick();

    ctl.expectOne('/api/rewards/v1/vault').flush({
      balance: { habitPoints: 500, referralPoints: 0, spent: 200, available: 300, pending: 0 },
      items: [{ code: 'CHAI', name: 'Chai voucher', brand: 'Monsoon Chai', kind: 'VOUCHER', points: 200, affordable: true }],
    });
    ctl.expectOne('/api/rewards/v1/redemptions').flush({
      redemptions: [{ id: 'red-1', itemCode: 'CHAI', name: 'Chai voucher', points: 200, voucherCode: 'CHAI-99', at: '2026-11-02T10:00:00Z' }],
    });
    await tick();
    f.detectChanges();
    expect(el.textContent).toContain('CHAI-99');
  });
});
