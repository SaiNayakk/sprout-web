import { TestBed } from '@angular/core/testing';
import { InlineConfirm } from './inline-confirm';

describe('InlineConfirm', () => {
  it('renders prompt and emits confirm or cancel without native dialogs', () => {
    const f = TestBed.createComponent(InlineConfirm);
    f.componentRef.setInput('prompt', 'Stop this plan?');
    f.componentRef.setInput('confirmLabel', 'Stop plan');
    let confirmed = 0;
    let cancelled = 0;
    f.componentInstance.confirm.subscribe(() => confirmed++);
    f.componentInstance.cancel.subscribe(() => cancelled++);
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Stop this plan?');

    const buttons = Array.from(el.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Stop plan', 'Cancel']);

    buttons[1].click();
    expect(cancelled).toBe(1);
    expect(confirmed).toBe(0);

    buttons[0].click();
    expect(confirmed).toBe(1);
  });

  it('emits cancel when Escape is pressed', () => {
    const f = TestBed.createComponent(InlineConfirm);
    f.componentRef.setInput('prompt', 'Close goal?');
    let cancelled = 0;
    f.componentInstance.cancel.subscribe(() => cancelled++);
    f.detectChanges();

    const group = (f.nativeElement as HTMLElement).querySelector('[role="group"]') as HTMLElement;
    group.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cancelled).toBe(1);
  });
});
