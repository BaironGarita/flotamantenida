import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiValidationError, NamedRecord } from '../../core/models/api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { localCalendarDate, textIssue } from '../../shared/form-validation';
import { ViewState } from '../../shared/components/view-state/view-state';
import { OrdenApi, OrderDetail, OrderTransition } from './orden-api';

export interface OrderTransitionDialogData {
  action: OrderTransition;
  order: OrderDetail;
}

export const transitionLabels: Record<OrderTransition, string> = {
  diagnosticar: 'Diagnosticar',
  aprobar: 'Aprobar',
  rechazar: 'Rechazar',
  iniciar: 'Iniciar ejecución',
  completar: 'Completar orden',
  cancelar: 'Cancelar orden',
};

const fieldLabels: Record<string, string> = {
  diagnostico: 'Diagnóstico y alcance',
  prioridadId: 'Prioridad',
  fechaProgramada: 'Fecha programada',
  observacion: 'Observación',
};

function scheduledDateIssue(value: string, now = new Date()) {
  if (!value) return undefined;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime())
      || parsed.toISOString().slice(0, 10) !== value) {
    return { kind: 'date', message: 'Ingresá una fecha válida.' };
  }
  return value < localCalendarDate(now)
    ? { kind: 'past', message: 'La fecha programada no puede ser anterior a hoy.' }
    : undefined;
}

@Component({
  selector: 'app-order-transition-dialog',
  imports: [CurrencyPipe, FormField, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, ViewState],
  templateUrl: './order-transition-dialog.html',
  styles: `
    .transition-fields { display: grid; gap: 12px; min-inline-size: 0; }
    .transition-fields mat-form-field { width: 100%; }
    .transition-error { padding: 10px 12px; border-radius: 8px; color: var(--danger); background: var(--danger-soft); }
    .transition-error ul { margin-block: 6px 0; padding-inline-start: 20px; }
    .completion-costs { margin-block: 16px; }
    .completion-costs div { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px 16px; padding-block: 6px; }
    .completion-costs dd { margin: 0; }
    .completion-total { border-top: 1px solid var(--line); font-weight: 700; }
  `,
})
export class OrderTransitionDialog {
  readonly data = inject<OrderTransitionDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<OrderTransitionDialog, boolean>);
  private readonly api = inject(OrdenApi);
  private readonly errors = inject(HttpErrorService);
  readonly label = transitionLabels[this.data.action];
  readonly fieldLabels = fieldLabels;
  readonly diagnosing = this.data.action === 'diagnosticar';
  readonly approving = this.data.action === 'aprobar';
  readonly cancelling = this.data.action === 'cancelar';
  readonly priorities = signal<NamedRecord[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly fieldErrors = signal<ApiValidationError[]>([]);
  readonly model = signal({
    diagnostico: '',
    prioridadId: this.data.order.prioridad?.id ?? 0,
    fechaProgramada: '',
    observacion: '',
  });
  readonly fields = form(this.model, path => {
    validate(path.diagnostico, ({ value }) => this.diagnosing ? textIssue(value(), 10, 1000) : undefined);
    validate(path.prioridadId, ({ value }) =>
      this.diagnosing && !this.priorities().some(priority => priority.id === value())
        ? { kind: 'priority', message: 'Seleccioná una prioridad.' }
        : undefined,
    );
    required(path.fechaProgramada, {
      when: () => this.approving,
      message: 'Seleccioná la fecha programada.',
    });
    validate(path.fechaProgramada, ({ value }) => this.approving ? scheduledDateIssue(value()) : undefined);
    required(path.observacion, {
      when: () => this.cancelling,
      message: 'Indicá el motivo de la cancelación.',
    });
    validate(path.observacion, ({ value }) => textIssue(value(), 3, 500, !this.cancelling || value() === ''));
  });

  constructor() {
    if (this.diagnosing) void this.loadPriorities();
  }

  async loadPriorities(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const { data } = await firstValueFrom(this.api.priorities());
      this.priorities.set(data);
    } catch (error) {
      this.loadError.set(this.errors.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.loading() || this.loadError()) return;
    this.saveError.set(null);
    this.fieldErrors.set([]);
    await submit(this.fields, async () => {
      this.saving.set(true);
      this.ref.disableClose = true;
      try {
        const { id } = this.data.order;
        const { action } = this.data;
        const value = this.model();
        const observacion = value.observacion.trim() || undefined;
        switch (action) {
          case 'diagnosticar':
            await firstValueFrom(this.api.transition(id, action, {
              diagnostico: value.diagnostico.trim(), prioridadId: value.prioridadId, observacion,
            }));
            break;
          case 'aprobar':
            await firstValueFrom(this.api.transition(id, action, { fechaProgramada: value.fechaProgramada, observacion }));
            break;
          case 'iniciar':
          case 'rechazar':
          case 'completar':
            await firstValueFrom(this.api.transition(id, action, { observacion }));
            break;
          case 'cancelar':
            await firstValueFrom(this.api.transition(id, action, { observacion: value.observacion.trim() }));
            break;
        }
        this.ref.close(true);
      } catch (error) {
        this.saveError.set(this.errors.message(error));
        this.fieldErrors.set(this.errors.validationErrors(error));
      } finally {
        this.saving.set(false);
        this.ref.disableClose = false;
      }
    });
  }
}
