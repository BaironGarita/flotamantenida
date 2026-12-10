import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="status-badge" [class]="tone()">{{ label() }}</span>`,
  styles: `
    .status-badge {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
    }
    .status-badge {
      transition:
        box-shadow 180ms ease,
        transform 180ms ease;
    }
    .status-badge:hover {
      transform: translateY(-1px);
      box-shadow: 0 0 14px rgba(98, 208, 191, 0.2);
    }
    .success {
      background: var(--accent-soft);
      color: var(--success-text);
    }
    .warning {
      background: var(--warning-soft);
      color: var(--warning);
    }
    .danger {
      background: var(--danger-soft);
      color: var(--danger);
    }
    .neutral {
      background: var(--lavender);
      color: var(--muted);
    }
  `,
})
export class StatusBadge {
  label = input.required<string>();
  tone = input<'success' | 'warning' | 'danger' | 'neutral'>('neutral');
}
