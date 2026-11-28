import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from '../core/auth';
import { Presence } from '../core/presence';
import { Icon, IconName } from './icon';
import { Logo } from './logo';
import { StatusStrip } from './status-strip';
import { Tour, TourService } from './tour';

interface Link {
  path: string;
  label: string;
  icon: IconName;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The signed-in frame: header and navigation (a tab bar on phones with a More sheet), around whichever page is showing. */
@Component({
  selector: 'app-shell',
  imports: [DatePipe, RouterOutlet, RouterLink, RouterLinkActive, Icon, Logo, StatusStrip, Tour],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.isDemo()) {
      <app-status-strip />
    }

    <header class="top">
      <a routerLink="/home" class="brand" aria-label="Sprout home"><app-logo [size]="30" /><span>Sprout</span></a>
      <nav class="desk" aria-label="Main">
        @for (l of links; track l.path) {
          <a [routerLink]="l.path" routerLinkActive="on">{{ l.label }}</a>
        }
      </nav>
      <div class="who">
        @if (auth.isDemo()) {
          <button class="btn quiet small tour-btn" type="button" (click)="tour.start()">Take the tour</button>
          <span class="chip plain demo-chip" title="You are trying Sprout with a demo account">Demo</span>
        }
        <button
          #menuBtn
          class="btn quiet small name-btn"
          type="button"
          (click)="toggleMenu($event)"
          [attr.aria-expanded]="menu()"
          aria-controls="more"
          [attr.title]="auth.name() || 'Menu'"
        >
          <span class="name-text">{{ auth.name() || 'Menu' }}</span>
          <app-icon name="chevron-down" [size]="14" />
        </button>
      </div>
    </header>

    @if (menu()) {
      <div class="sheet-backdrop" aria-hidden="true" (click)="closeMenu()"></div>
      <div
        #sheetEl
        class="sheet card"
        id="more"
        role="dialog"
        aria-modal="true"
        aria-labelledby="more-title"
        tabindex="-1"
        (keydown)="onSheetKeydown($event)"
      >
        <div class="row between sheet-head">
          <h2 id="more-title" class="sheet-title">More</h2>
          <button
            class="btn quiet small sheet-close"
            type="button"
            aria-label="Close menu"
            (click)="closeMenu()"
          >
            <app-icon name="close" [size]="18" />
          </button>
        </div>

        @if (auth.isDemo()) {
          <button class="btn small" type="button" style="margin-bottom:var(--space-3); width:100%" (click)="startTour()">
            Take the tour
          </button>
          <p class="small muted">
            This is your own demo account
            @if (auth.demoEndsAt(); as ends) { , yours until {{ ends | date: 'shortTime' }}, when it is closed and cleared away }.
            Time runs fast in the demo market, so months of history build up in hours.
          </p>
        }

        <p class="label stat-label sheet-section-label">Sections</p>
        <nav class="more-links" aria-label="All sections">
          @for (l of moreLinks; track l.path) {
            <a [routerLink]="l.path" routerLinkActive="on" (click)="closeMenu()">
              <app-icon [name]="l.icon" [size]="16" />
              <span>{{ l.label }}</span>
            </a>
          }
        </nav>

        <div class="sheet-foot">
          <button class="btn secondary small" type="button" (click)="signOut()">Sign out</button>
        </div>
      </div>
    }

    <main><router-outlet /></main>

    <nav class="tabs" aria-label="Main">
      @for (l of tabs; track l.path) {
        <a class="tab-item" [routerLink]="l.path" routerLinkActive="on">
          <app-icon [name]="l.icon" [size]="20" />
          <span>{{ l.label }}</span>
        </a>
      }
      <button
        #moreTabBtn
        type="button"
        class="tab-item tab-btn"
        [class.on]="moreActive() || menu()"
        [attr.aria-expanded]="menu()"
        aria-controls="more"
        aria-label="More sections"
        (click)="toggleMenu($event)"
      >
        <app-icon name="more" [size]="20" />
        <span>More</span>
      </button>
    </nav>

    <app-tour />
  `,
  styles: `
    .top {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: calc(0.55rem + env(safe-area-inset-top, 0px)) calc(var(--space-4) + env(safe-area-inset-right, 0px)) 0.55rem calc(var(--space-4) + env(safe-area-inset-left, 0px));
      background: var(--chalk);
      border-bottom: 1px solid var(--line);
    }
    .brand { display: inline-flex; align-items: center; gap: var(--space-2); font: 700 1.25rem var(--display); color: var(--ink); text-decoration: none; flex-shrink: 0; }
    .desk { display: none; gap: var(--space-1); margin-left: var(--space-2); flex: 1; }
    .desk a, .more-links a, .tab-item {
      color: var(--ink-soft);
      text-decoration: none;
      touch-action: manipulation;
      user-select: none;
      -webkit-user-select: none;
    }
    .desk a, .more-links a {
      padding: var(--space-1) var(--space-3);
      border-radius: var(--radius-full);
      font: 600 var(--text-sm)/1.4 var(--text);
      transition: background var(--duration-fast) ease, color var(--duration-fast) ease;
    }
    .desk a.on, .more-links a.on { background: var(--leaf-soft); color: var(--leaf-text); }
    @media (hover: hover) and (pointer: fine) {
      .desk a:hover:not(.on), .more-links a:hover:not(.on) { background: color-mix(in srgb, var(--leaf-soft) 60%, transparent); color: var(--ink); }
    }
    .who { margin-left: auto; display: flex; gap: var(--space-2); align-items: center; min-width: 0; }
    .tour-btn { font-size: var(--text-xs); padding: var(--space-1) var(--space-2); min-height: 30px; flex-shrink: 0; }
    .name-btn { max-width: min(180px, 36vw); overflow: hidden; white-space: nowrap; flex-shrink: 1; gap: var(--space-1); }
    .name-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: min(150px, 28vw); }
    .sheet-backdrop { position: fixed; inset: 0; z-index: 29; background: rgb(20 24 51 / 38%); }
    .sheet {
      position: fixed;
      inset: auto 0 0 0;
      z-index: 30;
      width: 100%;
      max-height: 85dvh;
      overflow-y: auto;
      overscroll-behavior: contain;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
      padding-bottom: calc(var(--space-5) + env(safe-area-inset-bottom, 0px));
      box-shadow: var(--shadow);
      transform-origin: bottom center;
      transition: opacity var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
    }
    @starting-style { .sheet { opacity: 0; transform: translateY(16px); } }
    .sheet:focus { outline: none; }
    .sheet-head { margin-bottom: var(--space-3); }
    .sheet-title { margin: 0; font-size: var(--text-md); }
    .sheet-close { min-width: 44px; min-height: 44px; padding: var(--space-2); margin-right: calc(-1 * var(--space-2)); color: var(--ink-soft); }
    .sheet-section-label { margin-bottom: var(--space-2); }
    .more-links { display: grid; grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); gap: var(--space-2); margin: 0 0 var(--space-4); }
    .more-links a { display: inline-flex; align-items: center; gap: var(--space-2); min-height: 44px; padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); border: 1px solid var(--line); }
    .more-links a.on { border-color: color-mix(in srgb, var(--leaf) 35%, var(--line)); }
    .sheet-foot { border-top: 1px solid var(--line); padding-top: var(--space-3); }
    .tabs {
      position: fixed;
      inset: auto 0 0 0;
      z-index: 20;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      background: var(--card);
      border-top: 1px solid var(--line);
      padding: 0 env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
    }
    .tab-item {
      appearance: none;
      background: transparent;
      border: 0;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      min-height: 52px;
      padding: var(--space-2) 0 var(--space-1);
      font: 600 var(--text-xs)/1.2 var(--text);
      transition: color var(--duration-fast) ease, transform var(--duration-fast) var(--ease-out);
    }
    .tab-item:active { transform: scale(0.95); }
    .tab-item.on { color: var(--leaf-text); }
    @media (max-width: 400px) { .demo-chip { display: none; } }
    @media (min-width: 860px) {
      .desk { display: flex; }
      .tabs { display: none; }
      .sheet-backdrop { background: transparent; }
      .sheet {
        inset: calc(60px + env(safe-area-inset-top, 0px)) calc(12px + env(safe-area-inset-right, 0px)) auto auto;
        width: min(calc(100vw - 24px), 380px);
        max-height: calc(100dvh - 80px);
        border-radius: var(--radius-lg);
        padding-bottom: var(--space-4);
        transform-origin: top right;
      }
      @starting-style { .sheet { opacity: 0; transform: scale(0.96); } }
    }
  `,
})
export class Shell {
  protected readonly auth = inject(Auth);
  protected readonly tour = inject(TourService);
  protected readonly presence = inject(Presence);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly sheetEl = viewChild<ElementRef<HTMLElement>>('sheetEl');
  protected readonly menu = signal(false);

  private openerEl: HTMLElement | null = null;
  private focusTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly all: Link[] = [
    { path: '/home', label: 'Home', icon: 'home' },
    { path: '/markets', label: 'Markets', icon: 'markets' },
    { path: '/money', label: 'Money', icon: 'money' },
    { path: '/goals', label: 'Goals', icon: 'goals' },
    { path: '/habits', label: 'Habits', icon: 'habits' },
    { path: '/plans', label: 'Plans', icon: 'plans' },
    { path: '/orders', label: 'Orders', icon: 'orders' },
    { path: '/rewards', label: 'Rewards', icon: 'rewards' },
    { path: '/statements', label: 'Statements', icon: 'statements' },
  ];
  protected readonly links = this.all;
  protected readonly tabs = this.all.slice(0, 4);
  /** Secondary sections listed first in the sheet so mobile users spot what isn't in the bottom bar right away. */
  protected readonly moreLinks = [...this.all.slice(4), ...this.all.slice(0, 4)];
  private readonly secondaryPaths = this.all.slice(4).map((l) => l.path);

  protected readonly moreActive = computed(() => {
    const url = (this.currentUrl() || '').split('?')[0];
    return this.secondaryPaths.some((p) => url === p || url.startsWith(p + '/'));
  });

  constructor() {
    if (typeof document !== 'undefined') {
      document.body.classList.add('has-shell-tabs');
      this.destroyRef.onDestroy(() => document.body.classList.remove('has-shell-tabs'));
    }

    effect(() => {
      if (this.auth.isDemo() && !this.tour.isDismissed()) {
        void this.tour.start();
      }
      const session = this.auth.demoSession();
      if (this.auth.isDemo() && session) {
        this.presence.start(session);
      } else {
        this.presence.stop();
      }
    });

    effect(() => {
      if (this.menu()) {
        this.focusFirstInSheet();
      }
    });

    if (typeof document !== 'undefined') {
      const onDocKeydown = (event: KeyboardEvent) => {
        if (this.menu() && event.key === 'Escape') {
          event.preventDefault();
          this.closeMenu();
        }
      };
      const onDocClick = (event: MouseEvent) => {
        if (!this.menu()) {
          return;
        }
        const target = event.target as Node | null;
        const sheet = this.sheetEl()?.nativeElement;
        if (!target || !sheet) {
          return;
        }
        if (!sheet.contains(target) && !this.openerEl?.contains(target)) {
          this.closeMenu();
        }
      };
      document.addEventListener('keydown', onDocKeydown);
      document.addEventListener('click', onDocClick);
      this.destroyRef.onDestroy(() => {
        document.removeEventListener('keydown', onDocKeydown);
        document.removeEventListener('click', onDocClick);
        if (this.focusTimer !== null) {
          clearTimeout(this.focusTimer);
        }
      });
    }
  }

  protected toggleMenu(event?: Event): void {
    if (this.menu()) {
      this.closeMenu();
      return;
    }
    const trigger = (event?.currentTarget as HTMLElement | null) ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null);
    this.openerEl = trigger;
    this.menu.set(true);
  }

  protected closeMenu(restoreFocus = true): void {
    if (!this.menu()) {
      return;
    }
    if (this.focusTimer !== null) {
      clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
    this.menu.set(false);
    if (restoreFocus && this.openerEl && typeof this.openerEl.focus === 'function' && this.openerEl.isConnected) {
      this.openerEl.focus();
    }
    this.openerEl = null;
  }

  protected startTour(): void {
    this.closeMenu(false);
    void this.tour.start();
  }

  protected signOut(): void {
    this.closeMenu(false);
    void this.auth.signOut();   // it tells the sandbox the demo visitor left
  }

  protected onSheetKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeMenu();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const container = this.sheetEl()?.nativeElement;
    if (!container) {
      return;
    }
    const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    if (focusable.length === 0) {
      event.preventDefault();
      container.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (event.shiftKey && (active === first || active === container || !container.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !container.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusFirstInSheet(): void {
    if (this.focusTimer !== null) {
      clearTimeout(this.focusTimer);
    }
    this.focusTimer = setTimeout(() => {
      this.focusTimer = null;
      const container = this.sheetEl()?.nativeElement;
      if (!container || !this.menu()) {
        return;
      }
      const first = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (first ?? container).focus();
    }, 0);
  }
}
