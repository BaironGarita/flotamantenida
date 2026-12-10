import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { form, FormField, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { catchError, firstValueFrom, map, of, Subject, switchMap } from 'rxjs';
import { Part } from '../../core/models/api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { PartApi } from '../../features/repuestos/part-api';
import { ViewState } from '../../shared/components/view-state/view-state';
import { integerIssue, localCalendarDate, nonFutureDateIssue, textIssue } from '../../shared/form-validation';
import { OrdenApi, OrderAssignment, OrderDetail, OrderSupplier, PendingStock } from './orden-api';

type ExecutionTask =
  | { kind: 'technician' }
  | { kind: 'hours'; technician: OrderAssignment['tecnico'] }
  | { kind: 'part' }
  | { kind: 'resume' };

export interface ExecutionDialogData {
  task: ExecutionTask;
  order: OrderDetail;
}

const labels: Record<ExecutionTask['kind'], string> = {
  technician: 'Asignar técnico',
  hours: 'Registrar horas',
  part: 'Registrar repuesto',
  resume: 'Reanudar ejecución',
};

@Component({
  selector: 'app-order-execution-dialog',
  imports: [CurrencyPipe, DecimalPipe, FormField, MatDialogModule, MatButtonModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, ViewState],
  templateUrl: './order-execution-dialog.html',
  styles: `
    .execution-fields { display: grid; gap: 12px; }
    .execution-option { margin: 0; padding: 10px 12px; border-radius: 8px; }
    .stock-warning { background: var(--warning-soft); color: var(--warning); }
    .execution-error { color: var(--danger); background: var(--danger-soft); padding: 10px 12px; border-radius: 8px; }
    .stock-check { padding-inline-start: 20px; }
    .stock-check li { margin-block: 8px; }
  `,
})
export class OrderExecutionDialog {
  readonly data = inject<ExecutionDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<OrderExecutionDialog, OrderDetail>);
  private readonly api = inject(OrdenApi);
  private readonly partApi = inject(PartApi);
  private readonly errors = inject(HttpErrorService);
  private readonly partChanges = new Subject<number>();
  readonly task = this.data.task;
  readonly title = labels[this.task.kind];
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly technicians = signal<OrderAssignment['tecnico'][]>([]);
  readonly parts = signal<Part[]>([]);
  readonly pending = signal<PendingStock[]>([]);
  readonly suppliers = signal<OrderSupplier[]>([]);
  readonly suppliersLoading = signal(false);
  readonly supplierError = signal<string | null>(null);
  readonly model = signal({
    tecnicoId: 0, fechaAsignacion: localCalendarDate(), horasTrabajadas: 0,
    repuestoId: 0, proveedorId: 0, cantidad: 1, observacion: '',
  });
  readonly selectedPart = computed(() => this.parts().find(part => part.id === this.model().repuestoId));
  readonly willWait = computed(() => {
    const stock = this.selectedPart()?.stockActual;
    return stock !== undefined && this.model().cantidad > stock;
  });
  readonly optionsUnavailable = computed(() => {
    switch (this.task.kind) {
      case 'technician': return this.technicians().length === 0;
      case 'part': return this.parts().length === 0 || this.suppliersLoading() || this.suppliers().length === 0;
      case 'resume': return this.pending().some(row => !row.disponible);
      case 'hours': return false;
    }
  });
  readonly fields = form(this.model, path => {
    validate(path.tecnicoId, ({ value }) => this.task.kind === 'technician'
      && !this.technicians().some(technician => technician.id === value())
      ? { kind: 'choice', message: 'Seleccioná un técnico elegible.' } : undefined);
    validate(path.fechaAsignacion, ({ value }) => this.task.kind === 'technician' ? nonFutureDateIssue(value()) : undefined);
    validate(path.horasTrabajadas, ({ value }) => {
      const hours = value();
      if (this.task.kind !== 'hours') return undefined;
      return !Number.isFinite(hours) || hours <= 0 || hours > 9999.99 || Number(hours.toFixed(2)) !== hours
        ? { kind: 'hours', message: 'Ingresá entre 0,01 y 9 999,99 horas, con hasta dos decimales.' } : undefined;
    });
    validate(path.repuestoId, ({ value }) => this.task.kind === 'part' && !this.parts().some(part => part.id === value())
      ? { kind: 'choice', message: 'Seleccioná un repuesto.' } : undefined);
    validate(path.proveedorId, ({ value }) => this.task.kind === 'part'
      && !this.suppliers().some(supplier => supplier.proveedorId === value())
      ? { kind: 'choice', message: 'Seleccioná un proveedor activo.' } : undefined);
    validate(path.cantidad, ({ value }) => this.task.kind === 'part' ? integerIssue(value(), 1, 4294967295) : undefined);
    validate(path.observacion, ({ value }) => this.task.kind === 'resume' ? textIssue(value(), 3, 500, true) : undefined);
  });

  constructor() {
    if (this.task.kind !== 'hours') void this.load();
    this.partChanges.pipe(
      switchMap(id => this.api.suppliersForPart(this.data.order.id, id).pipe(
        map(({ data }) => ({ data, error: null })),
        catchError(error => of({ data: [], error: this.errors.message(error) })),
      )),
      takeUntilDestroyed(),
    ).subscribe(({ data, error }) => {
      this.suppliers.set(data);
      this.supplierError.set(error);
      this.suppliersLoading.set(false);
      this.model.update(value => ({
        ...value, proveedorId: data.find(supplier => supplier.recomendado)?.proveedorId ?? 0,
      }));
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const id = this.data.order.id;
      switch (this.task.kind) {
        case 'technician':
          this.technicians.set((await firstValueFrom(this.api.eligibleTechnicians(id))).data);
          break;
        case 'part':
          this.parts.set((await firstValueFrom(this.partApi.parts())).data.filter(part => part.activo));
          break;
        case 'resume':
          this.pending.set((await firstValueFrom(this.api.pendingStock(id))).data);
          break;
      }
    } catch (error) {
      this.loadError.set(this.errors.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  selectPart(id: number): void {
    this.suppliers.set([]);
    this.supplierError.set(null);
    this.suppliersLoading.set(true);
    this.model.update(value => ({ ...value, repuestoId: id, proveedorId: 0 }));
    this.partChanges.next(id);
  }

  async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.loading() || this.loadError() || this.optionsUnavailable()) return;
    this.error.set(null);
    await submit(this.fields, async () => {
      this.saving.set(true);
      this.ref.disableClose = true;
      try {
        const { id } = this.data.order;
        const { tecnicoId, fechaAsignacion, horasTrabajadas, repuestoId, proveedorId, cantidad, observacion } = this.model();
        const task = this.task;
        const request = (() => {
          switch (task.kind) {
            case 'technician': return this.api.assignTechnician(id, tecnicoId, fechaAsignacion);
            case 'hours': return this.api.recordHours(id, task.technician.id, horasTrabajadas);
            case 'part': return this.api.recordPart(id, repuestoId, proveedorId, cantidad);
            case 'resume': return this.api.transition(id, 'reanudar', { observacion: observacion.trim() || undefined });
          }
        })();
        this.ref.close((await firstValueFrom(request)).data);
      } catch (error) {
        const fields = this.errors.validationErrors(error);
        this.error.set(fields.length ? fields.map(issue => issue.message).join(' · ') : this.errors.message(error));
        if (this.task.kind === 'resume') await this.load();
      } finally {
        this.saving.set(false);
        this.ref.disableClose = false;
      }
    });
  }
}
