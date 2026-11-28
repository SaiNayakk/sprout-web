import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Shell } from './shell';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('Shell', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Shell],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    document.body.classList.remove('has-shell-tabs');
  });

  it('includes a More entry in mobile tabs that opens every secondary section', () => {
    const f = TestBed.createComponent(Shell);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;

    const moreBtn = el.querySelector('nav.tabs button.tab-btn') as HTMLButtonElement;
    expect(moreBtn).not.toBeNull();
    expect(moreBtn.textContent).toContain('More');

    moreBtn.click();
    f.detectChanges();

    const sheet = el.querySelector('#more') as HTMLElement;
    expect(sheet).not.toBeNull();
    const linksText = sheet.querySelector('.more-links')?.textContent ?? '';
    for (const section of ['Habits', 'Plans', 'Orders', 'Rewards', 'Statements']) {
      expect(linksText).toContain(section);
    }
  });

  it('closes the sheet on Escape and outside click, traps focus, and restores focus to opener', async () => {
    const f = TestBed.createComponent(Shell);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    document.body.appendChild(el);
    try {
      const opener = el.querySelector('nav.tabs button.tab-btn') as HTMLButtonElement;
      opener.focus();
      opener.click();
      f.detectChanges();
      await tick(10);

      const sheet = el.querySelector('#more') as HTMLElement;
      expect(sheet).not.toBeNull();
      expect(sheet.contains(document.activeElement)).toBe(true);

      // Focus trap: Shift+Tab on first focusable element wraps to last
      const focusable = Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      expect(focusable.length).toBeGreaterThan(1);
      focusable[0].focus();
      sheet.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
      expect(document.activeElement).toBe(focusable[focusable.length - 1]);

      // Tab on last focusable element wraps to first
      sheet.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      expect(document.activeElement).toBe(focusable[0]);

      // Escape closes and restores focus to opener
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      f.detectChanges();
      expect(el.querySelector('#more')).toBeNull();
      expect(document.activeElement).toBe(opener);

      // Re-open via header menu button, then outside click closes and restores focus to header opener
      const headerBtn = el.querySelector('.name-btn') as HTMLButtonElement;
      headerBtn.click();
      f.detectChanges();
      await tick(10);
      expect(el.querySelector('#more')).not.toBeNull();

      document.body.click();
      f.detectChanges();
      expect(el.querySelector('#more')).toBeNull();
      expect(document.activeElement).toBe(headerBtn);
    } finally {
      el.remove();
    }
  });
});
