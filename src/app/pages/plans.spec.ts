import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Plans } from './plans';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Plans', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Plans],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('requires a second inline click before stopping a plan', async () => {
    const f = TestBed.createComponent(Plans);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/plans/v1/plans').flush({
      plans: [
        {
          id: 'plan-1',
          symbol: 'OAK',
          amount: '2000.00',
          dayOfMonth: 5,
          status: 'ACTIVE',
          instalments: [],
        },
      ],
    });
    ctl.expectOne('/api/marketdata/v1/instruments').flush({ instruments: [] });
    await tick();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const stopBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Stop for good')!;
    stopBtn.click();
    f.detectChanges();

    // First click only shows inline confirmation; no DELETE yet
    ctl.expectNone('/api/plans/v1/plans/plan-1');
    expect(el.textContent).toContain('Stop the OAK plan for good?');

    // Cancel hides inline confirmation without calling DELETE
    const cancelBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cancel')!;
    cancelBtn.click();
    f.detectChanges();
    ctl.expectNone('/api/plans/v1/plans/plan-1');
    expect(el.textContent).not.toContain('Stop the OAK plan for good?');

    // Click Stop for good again, then confirm
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Stop for good')!.click();
    f.detectChanges();
    const confirmBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Stop plan')!;
    confirmBtn.click();

    const del = ctl.expectOne('/api/plans/v1/plans/plan-1');
    expect(del.request.method).toBe('DELETE');
    del.flush({});
    await tick();

    ctl.expectOne('/api/plans/v1/plans').flush({ plans: [] });
    await tick();
    f.detectChanges();
    expect(el.textContent).toContain('No plans yet.');
  });
});
