import { DecimalPipe, DatePipe, CurrencyPipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';

import { MatTableModule } from '@angular/material/table';
import { Component, computed, inject, signal } from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { form, FormField, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { TechnicianApi } from './technician-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';
import { ConfirmationService } from '../../shared/services/confirmation.service';
import { formIssues, integerIssue, nonFutureDateIssue } from '../../shared/form-validation';
import { Specialty, Technician, NamedRecord } from '../../core/models/api';
@Component({
  selector: 'app-technician-detail',
  imports: [
    DecimalPipe,
    MatTableModule,
    DatePipe,
    CurrencyPipe,
    RouterLink,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    PageIntro,
    ViewState,
    StatusBadge,
  ],
  templateUrl: './technician-detail.html',
})
export class TechnicianDetail {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly relationColumns = computed(() => ['especialidad', 'certificacion', 'fecha', 'antiguedad', ...(this.canEdit() ? ['acciones'] : [])]);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(TechnicianApi);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmation = inject(ConfirmationService);
  readonly technician = signal<Technician | null>(null);
  readonly specialties = signal<Specialty[]>([]);
  readonly levels = signal<NamedRecord[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly associationError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly associating = signal(false);
  readonly removing = signal<number | null>(null);
  readonly associationOpen = signal(false);
  readonly model = signal({ especialidadId: 0, nivelCertificacionId: 0, fechaCertificacion: '' });
  readonly associationForm = form(this.model, (path) => {
    validate(path.especialidadId, ({ value }) => integerIssue(value(), 1, 2147483647));
    validate(path.nivelCertificacionId, ({ value }) => integerIssue(value(), 1, 2147483647));
    required(path.fechaCertificacion, { message: 'La fecha es obligatoria.' });
    validate(path.fechaCertificacion, ({ value }) => nonFutureDateIssue(value()));
  });
  readonly pendingFields = computed(() =>
    formIssues([
      { label: 'Especialidad', state: this.associationForm.especialidadId() },
      { label: 'Certificación', state: this.associationForm.nivelCertificacionId() },
      { label: 'Fecha', state: this.associationForm.fechaCertificacion() },
    ]),
  );
  readonly availableSpecialties = computed(() => {
    const assigned = new Set(
      (this.technician()?.especialidades ?? []).map((item) => item.especialidadId),
    );
    return this.specialties().filter((item) => !assigned.has(item.id));
  });
  constructor() {
    void this.load();
  }
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const id = Number(this.route.snapshot.paramMap.get('id'));
      if (!Number.isInteger(id) || id <= 0) {
        this.error.set('El identificador del técnico no es válido.');
        return;
      }
      const result = await firstValueFrom(
        forkJoin({
          technician: this.api.technician(id),
          specialties: this.api.specialties(),
          levels: this.api.certificationLevels(),
        }),
      );
      this.technician.set(result.technician.data);
      this.specialties.set(result.specialties.data);
      this.levels.set(result.levels.data);
    } catch (error: unknown) {
      this.error.set(this.errors.message(error));
    } finally {
      this.loading.set(false);
    }
  }
  cancelAssociation(): void {
    if (this.associating()) return;
    this.associationOpen.set(false);
    this.associationError.set(null);
    this.fieldErrors.set({});
    this.model.set({ especialidadId: 0, nivelCertificacionId: 0, fechaCertificacion: '' });
  }
  async associate(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const item = this.technician();
    if (!item || this.loading() || this.associating() || this.removing() !== null) return;
    this.associationError.set(null);
    this.fieldErrors.set({});
    await submit(this.associationForm, async () => {
      this.associating.set(true);
      try {
        await firstValueFrom(this.api.associateTechnicianSpecialty(item.id, this.model()));
        this.notifications.success('Especialidad asociada correctamente.');
        this.associationOpen.set(false);
        this.model.set({ especialidadId: 0, nivelCertificacionId: 0, fechaCertificacion: '' });
        await this.load();
      } catch (error: unknown) {
        this.associationError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(
            this.errors.validationErrors(error).map(({ field, message }) => [field, message]),
          ),
        );
      } finally {
        this.associating.set(false);
      }
    });
  }
  remove(specialtyId: number, name: string): void {
    const item = this.technician();
    if (!item || this.removing() !== null || this.associating()) return;
    this.associationError.set(null);
    this.removing.set(specialtyId);
    this.confirmation
      .confirm({
        title: 'Desasociar especialidad',
        message: `¿Quitar la especialidad "${name}" del técnico "${item.nombreCompleto}"?`,
        confirmLabel: 'Desasociar',
        destructive: true,
      })
      .subscribe(async (confirmed) => {
        try {
          if (!confirmed) return;
          await firstValueFrom(this.api.removeTechnicianSpecialty(item.id, specialtyId));
          this.notifications.success('Especialidad desasociada correctamente.');
          await this.load();
        } catch (error: unknown) {
          this.associationError.set(this.errors.message(error));
        } finally {
          this.removing.set(null);
        }
      });
  }
}
