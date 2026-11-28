import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Regions, SystemStatus } from '../core/regions';
import { RegionPill } from './region-pill';

describe('RegionPill', () => {
  it('renders the floating status pill with scoped classes and accessible labels', () => {
    const status = signal<SystemStatus | null>({
      overall: 'up',
      customersServed: true,
      summary: 'Both regions up',
      regions: [
        { id: 'a', name: 'Region A', status: 'up', detail: 'OK', lastSeenSeconds: 3 },
        { id: 'b', name: 'Region B', status: 'up', detail: 'OK', lastSeenSeconds: 4 },
      ],
      events: [],
      updated: 100,
    });

    TestBed.configureTestingModule({
      imports: [RegionPill],
      providers: [provideRouter([]), { provide: Regions, useValue: { status, watch: vi.fn() } }],
    });

    const f = TestBed.createComponent(RegionPill);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const link = el.querySelector('a.pill-link');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/status');
    expect(el.querySelector('.pill-label')?.textContent).toContain('All systems normal');
  });
});
