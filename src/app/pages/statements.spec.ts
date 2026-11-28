import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Statements } from './statements';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Statements', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Statements],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows single-note errors separately without overwriting the contract notes list error', async () => {
    const f = TestBed.createComponent(Statements);
    const ctl = TestBed.inject(HttpTestingController);
    f.detectChanges();

    ctl.expectOne('/api/marketdata/v1/market').flush({
      mode: 'SYNTHETIC',
      state: 'OPEN',
      sessionDate: '2026-11-02',
      marketTime: '2026-11-02T10:00:00+05:30',
      speed: 1,
      source: 'test',
    });
    ctl.expectOne('/api/statements/v1/contract-notes').flush({
      contractNotes: [{ tradeDate: '2026-11-02', number: 'CN-001', trades: 1, net: '500.00' }],
    });
    await tick();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const viewBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'View')!;
    viewBtn.click();

    ctl.expectOne('/api/statements/v1/contract-notes/2026-11-02').flush(
      { title: 'Unavailable', detail: 'Note service down', status: 503, code: 'UPSTREAM_UNAVAILABLE' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await tick();
    f.detectChanges();

    // The list remains intact and a retryable note error is shown
    expect(el.textContent).toContain('CN-001');
    expect(el.textContent).toContain('Note service down');

    const retryBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Try again')!;
    retryBtn.click();

    ctl.expectOne('/api/statements/v1/contract-notes/2026-11-02').flush({
      number: 'CN-001',
      tradeDate: '2026-11-02',
      broker: { name: 'Sprout', registration: 'REG-1' },
      client: { name: 'Asha', clientCode: 'C1', panMasked: 'ABC**1234F' },
      trades: [],
      charges: { total: '1.00' },
      bought: '500.00',
      sold: '0.00',
      net: '500.00',
    });
    await tick();
    f.detectChanges();

    expect(el.textContent).toContain('Contract note CN-001');
    expect(el.textContent).not.toContain('Note service down');
  });
});
