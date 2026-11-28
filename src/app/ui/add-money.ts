import { ChangeDetectionStrategy, Component, InjectionToken, OnDestroy, OnInit, inject, output, signal } from '@angular/core';
import { Api } from '../core/api';
import { amountToApi, inr, usd } from '../core/money';
import { codeOf, messageOf, problemOf } from '../core/problem';
import { Toasts } from '../core/toast';
import { CardTopUp, CardTopUpConfig, CardTopUpQuote, CollectRequest, Deposit } from '../core/types';
import { value } from './dom';

/** Top-level navigation hook so hosted checkout redirects can be tested without triggering JSDOM navigation errors. */
export const NAVIGATE = new InjectionToken<(url: string) => void>('NAVIGATE', {
  factory: () => (url: string) => globalThis.location.assign(url),
});

/** Match a pending Sprout Bank collect request to the created deposit by ID, never by guessing amount. */
export function matchCollectRequest(
  requests: readonly CollectRequest[],
  deposit: Pick<Deposit, 'id' | 'bankRequestId'>,
): CollectRequest | undefined {
  if (deposit.bankRequestId) {
    return requests.find((r) => r.id === deposit.bankRequestId);
  }
  return requests.find((r) => r.reference === deposit.id);
}

/**
 * Adding money works in two ways:
 * - UPI via Sprout Bank (two-step collect request + UPI PIN approval)
 * - Card via Railpay (optional: shown only when cardrail is configured in Sprout Payments; previews the
 *   INR->USD quote and redirects the customer to Railpay's hosted card form).
 *
 * The Idempotency-Key is generated per attempt, kept across uncertain retries, and rotated when the
 * person edits the amount or gets a terminal refusal.
 */
@Component({
  selector: 'app-add-money',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (step()) {
      @case ('amount') {
        @if (cardEnabled()) {
          <div class="methods" role="group" aria-label="Funding method">
            <button type="button" class="pill" [class.on]="method() === 'upi'" [attr.aria-pressed]="method() === 'upi'" (click)="setMethod('upi')">UPI (Sprout Bank)</button>
            <button type="button" class="pill" [class.on]="method() === 'card'" [attr.aria-pressed]="method() === 'card'" (click)="setMethod('card')">Add money by card</button>
          </div>
        }
        <form (submit)="$event.preventDefault(); ask()" novalidate>
          <div class="field">
            <label for="amount">Amount to add (₹1 to ₹1,00,000)</label>
            <input id="amount" inputmode="decimal" placeholder="5,000" [value]="amount()" (input)="onAmount($event)" />
            <div class="quick-chips" role="group" aria-label="Quick amounts">
              @for (a of quickAmounts; track a) {
                <button
                  type="button"
                  class="quick-chip num"
                  [class.on]="amount() === '' + a"
                  [attr.aria-pressed]="amount() === '' + a"
                  (click)="pickAmount(a)"
                >{{ inr(a, true) }}</button>
              }
            </div>
          </div>
          @if (cardEnabled() && method() === 'card') {
            @if (quoteLoading()) {
              <p class="small muted" role="status">Checking USD card exchange rate…</p>
            } @else if (quote(); as q) {
              <div class="card soft quote-box">
                <p class="label">USD card conversion (Railpay)</p>
                <p>Add <strong class="num">{{ inr(q.inrAmount) }}</strong> · Your card will be charged <strong class="num">{{ usd(q.usdAmount) }} USD</strong></p>
                @if (q.conversionRate) {
                  <p class="small muted">Rate 1 INR = <span class="mono">{{ q.conversionRate }}</span> USD@if (q.markupBps) { · {{ (q.markupBps / 100).toFixed(2) }}% FX spread }</p>
                }
              </div>
            } @else if (quoteError()) {
              <p class="small muted">{{ quoteError() }}</p>
            } @else {
              <p class="small muted">Enter an amount in INR to preview what your USD card will be charged.</p>
            }
          }
          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <button class="btn" type="submit" [disabled]="busy()">
            @if (method() === 'card' && cardEnabled()) {
              {{ busy() ? 'Opening card checkout…' : 'Continue to card payment' }}
            } @else {
              {{ busy() ? 'Asking your bank…' : 'Add money' }}
            }
          </button>
        </form>
      }
      @case ('approve') {
        <form (submit)="$event.preventDefault(); approve()" novalidate>
          <div class="card soft">
            <p class="label">Sprout Bank, your bank</p>
            <p><strong>{{ request()?.payeeName }}</strong> is asking for <span class="num">{{ inr(request()?.amount) }}</span>.</p>
            <p class="small muted">Approve it with your UPI PIN. It waits for you for a few minutes.</p>
          </div>
          <div class="field" style="margin-top:var(--space-3)">
            <label for="pin">UPI PIN</label>
            <input id="pin" class="mono" type="password" inputmode="numeric" autocomplete="off" maxlength="6" [value]="pin()" (input)="pin.set(digits($event))" />
          </div>
          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <div class="row wrap">
            <button class="btn" type="submit" [disabled]="busy()">{{ busy() ? 'Paying…' : 'Pay ' + inr(request()?.amount) }}</button>
            <button class="btn secondary" type="button" [disabled]="busy()" (click)="decline()">Decline</button>
          </div>
        </form>
      }
      @case ('redirecting') {
        <div class="stack">
          <p role="status">Taking you to Railpay’s hosted card checkout…</p>
          @if (quote(); as q) {
            <p class="small muted">Adding <span class="num">{{ inr(q.inrAmount) }}</span> (charged <span class="num">{{ usd(q.usdAmount) }} USD</span>).</p>
          }
          <div class="row wrap">
            <a class="btn" [href]="checkoutUrl()">Open card checkout</a>
            <button class="btn secondary small" type="button" (click)="again()">Start over</button>
          </div>
        </div>
      }
      @case ('waiting') {
        <p role="status">Paid. Waiting for Sprout to credit your balance…</p>
      }
      @case ('done') {
        <p role="status"><strong>Added.</strong> The money is in your Sprout balance.</p>
        <button class="btn secondary small" type="button" (click)="again()">Add more</button>
      }
    }
  `,
  styles: `
    .wrap { flex-wrap: wrap; gap: var(--space-2); }
    .methods { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
    .pill {
      appearance: none;
      cursor: pointer;
      font: 600 var(--text-sm)/1 var(--text);
      padding: var(--space-2) var(--space-4);
      min-height: 36px;
      border-radius: var(--radius-full);
      border: 1px solid var(--line);
      background: transparent;
      color: var(--ink-soft);
      transition: background var(--duration-fast) ease, color var(--duration-fast) ease, border-color var(--duration-fast) ease;
    }
    .pill.on {
      background: var(--leaf-soft);
      color: var(--leaf-text);
      border-color: color-mix(in srgb, var(--leaf) 35%, var(--line));
    }
    .quote-box { margin-bottom: var(--space-4); }
  `,
})
export class AddMoney implements OnInit, OnDestroy {
  private readonly api = inject(Api);
  private readonly toasts = inject(Toasts);
  private readonly navigate = inject(NAVIGATE);

  /** Fires once the money has reached the Sprout balance. */
  readonly added = output<void>();

  protected readonly cardEnabled = signal(false);
  protected readonly method = signal<'upi' | 'card'>('upi');
  protected readonly step = signal<'amount' | 'approve' | 'redirecting' | 'waiting' | 'done'>('amount');
  protected readonly amount = signal('');
  protected readonly quickAmounts = [500, 1000, 5000, 10000] as const;
  protected readonly pin = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly request = signal<CollectRequest | null>(null);
  protected readonly quote = signal<CardTopUpQuote | null>(null);
  protected readonly quoteLoading = signal(false);
  protected readonly quoteError = signal('');
  protected readonly checkoutUrl = signal('');
  protected readonly inr = inr;
  protected readonly usd = usd;
  protected readonly text = value;
  protected readonly digits = (e: Event) => value(e).replace(/\D/g, '').slice(0, 6);

  private key = Api.key();
  private deposit: Deposit | null = null;
  private quoteTimer: ReturnType<typeof setTimeout> | null = null;
  private quoteSeq = 0;

  ngOnInit(): void {
    void this.loadCardConfig();
  }

  ngOnDestroy(): void {
    if (this.quoteTimer !== null) {
      clearTimeout(this.quoteTimer);
    }
  }

  private async loadCardConfig(): Promise<void> {
    try {
      const cfg = await this.api.get<CardTopUpConfig>('/payments/v1/card-topups/config');
      this.cardEnabled.set(Boolean(cfg?.enabled));
    } catch {
      this.cardEnabled.set(false);
    }
  }

  protected setMethod(m: 'upi' | 'card'): void {
    if (this.method() === m) {
      return;
    }
    this.method.set(m);
    this.error.set('');
    this.quote.set(null);
    this.quoteError.set('');
    this.key = Api.key();
    if (m === 'card') {
      this.scheduleQuote(this.amount());
    }
  }

  protected pickAmount(valueInr: number): void {
    this.setAmountValue(String(valueInr));
  }

  protected onAmount(e: Event): void {
    this.setAmountValue(this.text(e));
  }

  private setAmountValue(next: string): void {
    this.amount.set(next);
    this.error.set('');
    this.key = Api.key();
    if (this.method() === 'card' && this.cardEnabled()) {
      this.scheduleQuote(next);
    }
  }

  private scheduleQuote(raw: string): void {
    if (this.quoteTimer !== null) {
      clearTimeout(this.quoteTimer);
      this.quoteTimer = null;
    }
    const apiAmount = amountToApi(raw);
    this.quoteSeq++;
    const seq = this.quoteSeq;
    this.quoteError.set('');
    if (apiAmount === null || Number(apiAmount) < 1 || Number(apiAmount) > 100000) {
      this.quote.set(null);
      this.quoteLoading.set(false);
      return;
    }
    this.quoteLoading.set(true);
    this.quoteTimer = setTimeout(() => {
      this.quoteTimer = null;
      void this.fetchQuote(apiAmount, seq);
    }, 150);
  }

  private async fetchQuote(apiAmount: string, seq: number): Promise<void> {
    try {
      const q = await this.api.get<CardTopUpQuote>('/payments/v1/card-topups/quote', { amount: apiAmount });
      if (seq === this.quoteSeq && this.method() === 'card') {
        this.quote.set(q);
      }
    } catch (e) {
      if (seq === this.quoteSeq && this.method() === 'card') {
        this.quote.set(null);
        this.quoteError.set(messageOf(e));
      }
    } finally {
      if (seq === this.quoteSeq) {
        this.quoteLoading.set(false);
      }
    }
  }

  protected async ask(): Promise<void> {
    const amount = amountToApi(this.amount());
    if (amount === null || Number(amount) < 1 || Number(amount) > 100000) {
      this.error.set('Enter an amount between ₹1 and ₹1,00,000.');
      return;
    }
    if (this.method() === 'card' && this.cardEnabled()) {
      await this.startCardTopUp(amount);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      this.deposit = await this.api.post<Deposit>('/payments/v1/deposits', { amount }, this.key);
      if (this.deposit.status === 'FAILED') {
        this.error.set(this.deposit.failureReason ?? 'Your bank couldn’t be reached. Nothing was taken; try again.');
        this.key = Api.key();   // a new attempt, a new key
        return;
      }
      const waiting = await this.api.get<{ requests: CollectRequest[] }>('/bank/v1/requests', { status: 'PENDING' });
      const mine = matchCollectRequest(waiting.requests, this.deposit);
      if (!mine) {
        this.error.set('Your bank hasn’t received the request yet. Wait a moment and try again.');
        return;
      }
      this.request.set(mine);
      this.step.set('approve');
    } catch (e) {
      this.error.set(messageOf(e));
    } finally {
      this.busy.set(false);
    }
  }

  private async startCardTopUp(amount: string): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const topUp = await this.api.post<CardTopUp>('/payments/v1/card-topups', { amount }, this.key);
      if (topUp.status === 'FAILED' || topUp.status === 'EXPIRED') {
        this.error.set(topUp.failureReason ?? 'Card checkout could not be started. Try again.');
        this.key = Api.key();
        return;
      }
      if (topUp.status === 'COMPLETED') {
        this.step.set('done');
        this.toasts.show(`${inr(topUp.amount)} added to your balance.`);
        this.added.emit();
        this.key = Api.key();
        return;
      }
      if (!topUp.checkoutUrl) {
        this.error.set('Card checkout link was missing. Try again.');
        this.key = Api.key();
        return;
      }
      this.key = Api.key();
      this.checkoutUrl.set(topUp.checkoutUrl);
      this.step.set('redirecting');
      this.navigate(topUp.checkoutUrl);
    } catch (e) {
      this.error.set(messageOf(e));
      if (Api.refused(e)) {
        this.key = Api.key();
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async approve(): Promise<void> {
    const r = this.request();
    if (!r) {
      return;
    }
    if (this.pin().length < 4) {
      this.error.set('Your UPI PIN is 4 or 6 digits.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.post(`/bank/v1/requests/${r.id}/approve`, { upiPin: this.pin() });
      this.pin.set('');
      this.step.set('waiting');
      await this.untilCredited();
    } catch (e) {
      const p = problemOf(e);
      this.pin.set('');
      this.error.set(
        codeOf(e) === 'INVALID_PIN' && p?.attemptsLeft !== undefined ? `That PIN is wrong. ${p.attemptsLeft} tries left before approvals lock.` : messageOf(e),
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async decline(): Promise<void> {
    const r = this.request();
    if (r) {
      try {
        await this.api.post(`/bank/v1/requests/${r.id}/decline`);
      } catch {
        // it will lapse by itself
      }
    }
    this.reset();
  }

  protected again(): void {
    this.reset();
  }

  /** The bank tells Sprout, and Sprout credits the balance, a moment after the approval. */
  private async untilCredited(): Promise<void> {
    for (let i = 0; i < 25; i++) {
      const d = await this.api.get<Deposit>(`/payments/v1/deposits/${this.deposit!.id}`);
      if (d.status === 'COMPLETED') {
        this.step.set('done');
        this.toasts.show(`${inr(d.amount)} added to your balance.`);
        this.added.emit();
        return;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    this.step.set('done');   // the money is safe either way: Sprout keeps checking with the bank
    this.toasts.show('Paid. Your balance will update in a moment.');
    this.added.emit();
  }

  private reset(): void {
    if (this.quoteTimer !== null) {
      clearTimeout(this.quoteTimer);
      this.quoteTimer = null;
    }
    this.step.set('amount');
    this.amount.set('');
    this.pin.set('');
    this.error.set('');
    this.request.set(null);
    this.quote.set(null);
    this.quoteError.set('');
    this.quoteLoading.set(false);
    this.checkoutUrl.set('');
    this.key = Api.key();
  }
}
