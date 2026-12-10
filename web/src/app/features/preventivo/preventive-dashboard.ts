import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { HttpErrorService } from '../../core/services/http-error.service';
import { AuthService } from '../../core/services/auth.service';
import { PreventiveEvaluation, PreventiveResult, PreventiveState } from '../../core/models/api';
import { ViewState } from '../../shared/components/view-state/view-state';
import { NotificationService } from '../../shared/services/notification.service';
import { PreventiveApi } from './preventive-api';
import { PreventiveOrderDialog } from './preventive-order-dialog';

const stateOrder: PreventiveState[] = ['SIN_LECTURAS', 'AL_DIA', 'PROXIMO', 'VENCIDO'];

@Component({
  selector: 'app-preventive-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink, MatButtonModule, MatIconModule, ViewState],
  templateUrl: './preventive-dashboard.html',
  styleUrl: './preventive-dashboard.css',
})
export class PreventiveDashboard {
  private readonly api = inject(PreventiveApi);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  readonly canEvaluate = computed(() => this.auth.usuario()?.rol.nombre === 'Administrador');
  readonly evaluation = signal<PreventiveEvaluation | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly evaluating = signal(false);
  readonly evaluationError = signal<string | null>(null);
  readonly stateOrder = stateOrder;

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.latestEvaluation().subscribe({
      next: ({ data }) => {
        this.evaluation.set(data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }

  evaluate(): void {
    if (!this.canEvaluate() || this.evaluating()) return;
    this.evaluationError.set(null);
    this.evaluating.set(true);
    this.api.evaluate().subscribe({
      next: ({ data }) => {
        this.evaluation.set(data);
        this.evaluating.set(false);
        this.notifications.success('Evaluación preventiva completada.');
      },
      error: (error: unknown) => {
        this.evaluationError.set(this.errors.message(error));
        this.evaluating.set(false);
      },
    });
  }

  createOrder(result: PreventiveResult): void {
    if (!this.canEvaluate() || result.ordenPreventivaAbierta || result.necesitaEvaluacion
      || result.activo.estadoActivo.id !== 1 || !result.sugerenciaOrden) return;
    this.dialog.open<PreventiveOrderDialog, PreventiveResult, number>(
      PreventiveOrderDialog, { data: result, width: 'min(500px, 92vw)' },
    ).afterClosed().subscribe(orderId => {
      if (!orderId) return;
      this.notifications.success('Orden preventiva generada.');
      void this.router.navigate(['/ordenes', orderId]);
    });
  }

  statusLabel(status: PreventiveState): string {
    switch (status) {
      case 'SIN_LECTURAS': return 'Sin lecturas';
      case 'AL_DIA': return 'Al día';
      case 'PROXIMO': return 'Próximo';
      case 'VENCIDO': return 'Vencido';
    }
  }

  statusTone(status: PreventiveState): 'success' | 'warning' | 'danger' | 'neutral' {
    if (status === 'AL_DIA') return 'success';
    if (status === 'PROXIMO') return 'warning';
    if (status === 'VENCIDO') return 'danger';
    return 'neutral';
  }
}
