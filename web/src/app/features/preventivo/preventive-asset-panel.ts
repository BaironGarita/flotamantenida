import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormField, form, max, min, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { HttpErrorService } from '../../core/services/http-error.service';
import { AuthService } from '../../core/services/auth.service';
import { PreventiveApi } from './preventive-api';
import { PreventiveAssetData, PreventiveState, PreventiveType } from '../../core/models/api';
import { ConfirmationService } from '../../shared/services/confirmation.service';
import { NotificationService } from '../../shared/services/notification.service';
import { ViewState } from '../../shared/components/view-state/view-state';
import { localCalendarDate, nonFutureDateIssue } from '../../shared/form-validation';
import { firstValueFrom } from 'rxjs';

interface ReadingFormModel {
  kilometraje: number;
  fechaLectura: string;
}

@Component({
  selector: 'app-preventive-asset-panel',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    ViewState,
  ],
  templateUrl: './preventive-asset-panel.html',
  styleUrl: './preventive-asset-panel.css',
})
export class PreventiveAssetPanel {
  readonly assetId = input.required<number>();
  private readonly api = inject(PreventiveApi);
  private readonly errors = inject(HttpErrorService);
  private readonly auth = inject(AuthService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  readonly data = signal<PreventiveAssetData | null>(null);
  readonly types = signal<PreventiveType[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly typeError = signal<string | null>(null);
  readonly readingError = signal<string | null>(null);
  readonly orderError = signal<string | null>(null);
  readonly savingReading = signal(false);
  readonly creatingOrder = signal(false);
  readonly selectedTypeId = signal<number | null>(null);
  readonly readingModel = signal<ReadingFormModel>({ kilometraje: 0, fechaLectura: localCalendarDate() });
  readonly readingForm = form(this.readingModel, (path) => {
    min(path.kilometraje, 0, { message: 'El kilometraje no puede ser negativo.' });
    max(path.kilometraje, 4294967295, { message: 'El valor supera el máximo permitido.' });
    validate(path.kilometraje, ({ value }) =>
      !Number.isInteger(value()) ? { kind: 'integer', message: 'Ingrese un número entero.' } : undefined,
    );
    required(path.fechaLectura, { message: 'Ingresá la fecha de la lectura.' });
    validate(path.fechaLectura, ({ value }) => nonFutureDateIssue(value()));
  });
  readonly canManage = computed(() =>
    this.auth.usuario()?.rol.nombre === 'Administrador'
      && ![3, 4].includes(this.data()?.activo.estadoActivoId ?? 0),
  );
  readonly canCreateOrder = computed(() => {
    const data = this.data();
    const result = data?.ultimaEvaluacion;
    return !!data
      && this.canManage()
      && data.activo.estadoActivoId === 1
      && !data.ordenPreventivaAbierta
      && !data.reinicioPorCierre
      && !!result
      && !result.necesitaEvaluacion
      && ['PROXIMO', 'VENCIDO'].includes(result.estado)
      && this.types().length > 0;
  });

  constructor() {
    effect(() => this.load(this.assetId()));
  }

  load(assetId = this.assetId()): void {
    this.loading.set(true);
    this.error.set(null);
    this.typeError.set(null);
    this.api.asset(assetId).subscribe({
      next: ({ data }) => {
        this.data.set(data);
        const latest = Math.max(data.activo.kilometrajeActual, data.ultimaLectura?.kilometraje ?? 0);
        this.readingModel.set({ kilometraje: latest, fechaLectura: localCalendarDate() });
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
    if (this.auth.usuario()?.rol.nombre === 'Administrador') {
      this.api.types().subscribe({
        next: ({ data }) => this.types.set(data),
        error: (error: unknown) => this.typeError.set(this.errors.message(error)),
      });
    }
  }

  statusLabel(status: PreventiveState | undefined): string {
    switch (status) {
      case 'SIN_LECTURAS': return 'Sin lecturas';
      case 'AL_DIA': return 'Al día';
      case 'PROXIMO': return 'Próximo';
      case 'VENCIDO': return 'Vencido';
      default: return 'Pendiente de evaluación';
    }
  }

  statusTone(status: PreventiveState | undefined): 'success' | 'warning' | 'danger' | 'neutral' {
    if (status === 'AL_DIA') return 'success';
    if (status === 'PROXIMO') return 'warning';
    if (status === 'VENCIDO') return 'danger';
    return 'neutral';
  }

  async saveReading(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const data = this.data();
    if (!data || !this.canManage() || this.savingReading()) return;
    this.readingError.set(null);
    const { kilometraje: reading, fechaLectura } = this.readingModel();
    const minimum = Math.max(data.activo.kilometrajeActual, data.ultimaLectura?.kilometraje ?? 0);
    if (reading < minimum) {
      this.readingError.set(`La lectura debe ser al menos ${minimum.toLocaleString('es-CR')} km.`);
      return;
    }
    const success = await submit(this.readingForm, async () => {
      this.savingReading.set(true);
      try {
        await firstValueFrom(this.api.recordReading(data.activo.id, reading, fechaLectura));
        this.notifications.success('Lectura preventiva registrada.');
        this.load(data.activo.id);
      } catch (error: unknown) {
        this.readingError.set(this.errors.message(error));
      } finally {
        this.savingReading.set(false);
      }
    });
    if (!success) this.readingError.set('Revisá el kilometraje y la fecha antes de continuar.');
  }

  createOrder(): void {
    const data = this.data();
    const typeId = this.selectedTypeId();
    const evaluation = data?.ultimaEvaluacion;
    const suggestion = evaluation?.sugerenciaOrden;
    if (!data || !evaluation || !suggestion || typeId === null || !this.canCreateOrder() || this.creatingOrder()) return;
    this.orderError.set(null);
    this.confirmation.confirm({
      title: 'Generar orden preventiva',
      message: `¿Generar una orden preventiva para ${data.activo.codigo} · ${data.activo.nombre}? Estado ${this.statusLabel(evaluation.estado)}. Prioridad ${suggestion.prioridad}. ${suggestion.motivo}.`,
      confirmLabel: 'Generar orden',
    }).subscribe((confirmed) => {
      if (!confirmed) return;
      this.creatingOrder.set(true);
      this.api.createOrder(data.activo.id, typeId).subscribe({
        next: ({ data: order }) => {
          this.notifications.success('Orden preventiva generada.');
          this.creatingOrder.set(false);
          if (order) void this.router.navigate(['/ordenes', order.id]);
          else this.load(data.activo.id);
        },
        error: (error: unknown) => {
          this.orderError.set(this.errors.message(error));
          this.creatingOrder.set(false);
        },
      });
    });
  }
}
