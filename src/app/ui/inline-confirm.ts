import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Two-step inline confirmation for destructive or irreversible actions, replacing native confirm(). */
@Component({
  selector: 'app-inline-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="confirm-inline"
      role="group"
      [attr.aria-label]="prompt()"
      (keydown.escape)="$event.stopPropagation(); cancel.emit()"
    >
      <span class="small muted confirm-text">{{ prompt() }}</span>
      <div class="row confirm-actions">
        <button
          class="btn small"
          [class.danger]="danger()"
          type="button"
          [disabled]="busy()"
          (click)="confirm.emit()"
        >
          {{ busy() ? busyLabel() : confirmLabel() }}
        </button>
        <button
          class="btn secondary small"
          type="button"
          [disabled]="busy()"
          (click)="cancel.emit()"
        >
          Cancel
        </button>
      </div>
    </div>
  `,
  styles: `
    .confirm-inline {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-3);
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md);
      border: 1px solid var(--line);
      background: color-mix(in srgb, var(--danger-soft) 24%, var(--card));
      margin-top: var(--space-2);
    }
    .confirm-text {
      flex: 1 1 12rem;
      min-width: 0;
    }
    .confirm-actions {
      gap: var(--space-2);
      flex-shrink: 0;
    }
  `,
})
export class InlineConfirm {
  readonly prompt = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly busyLabel = input('Working…');
  readonly danger = input(true);
  readonly busy = input(false);
  readonly confirm = output<void>();
  readonly cancel = output<void>();
}
