import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

@Component({
  selector: 'app-view-state',
  imports: [MatButtonModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <div class="view-state loading-state" role="status" aria-live="polite">
        <mat-spinner diameter="38" />
        <p><strong>Cargando información</strong><span>Estamos preparando los datos para vos.</span></p>
      </div>
    } @else if (error()) {
      <div class="view-state" role="alert">
        <p>{{ error() }}</p>
        <button mat-stroked-button type="button" (click)="retry.emit()">Reintentar</button>
      </div>
    } @else if (empty()) {
      <div class="view-state">
        <p>{{ emptyMessage() }}</p>
      </div>
    }
  `,
  styles: `
    .view-state {
      position: relative;
      display: grid;
      place-items: center;
      gap: 12px;
      min-height: 180px;
      color: var(--muted);
      text-align: center;
    }
    .loading-state::before {
      content: '';
      position: absolute;
      width: 76px;
      height: 76px;
      border: 1px solid var(--accent);
      border-radius: 50%;
      opacity: 0.35;
      animation: loading-glow 1.8s ease-in-out infinite;
    }
    .loading-state::after {
      content: '';
      position: absolute;
      bottom: 42px;
      width: 110px;
      height: 4px;
      border-radius: 999px;
      background: linear-gradient(90deg, transparent, var(--accent), transparent);
      background-size: 220% 100%;
      animation: loading-shimmer 1.4s linear infinite;
    }
    .loading-state mat-spinner,
    .loading-state p {
      position: relative;
      z-index: 1;
    }
    .view-state p {
      margin: 0;
      display: grid;
      gap: 4px;
    }
    .view-state strong {
      color: var(--ink);
      font-size: 14px;
    }
    .view-state span {
      font-size: 12px;
    }
    @keyframes loading-glow {
      0%,
      100% {
        transform: scale(0.82);
        box-shadow: 0 0 0 0 rgba(98, 208, 191, 0);
      }
      50% {
        transform: scale(1.08);
        box-shadow: 0 0 28px 8px rgba(98, 208, 191, 0.18);
      }
    }
    @keyframes loading-shimmer {
      from {
        background-position: 100% 0;
      }
      to {
        background-position: -100% 0;
      }
    }
  `,
})
export class ViewState {
  loading = input(false);
  error = input<string | null>(null);
  empty = input(false);
  emptyMessage = input('No hay registros para mostrar.');
  retry = output<void>();
}
