import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  form,
  FormField,
  required,
  disabled,
  email,
  submit,
  validate,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { TechnicianApi } from './technician-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';
import { formIssues, textIssue, integerIssue, moneyIssue } from '../../shared/form-validation';

interface TechnicianModel {
  identificacion: string;
  nombreCompleto: string;
  telefono: string;
  correo: string;
  tarifaHora: number;
  disponible: boolean;
  activo: boolean;
}
@Component({
  selector: 'app-technician-form',
  imports: [
    RouterLink,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PageIntro,
    ViewState,
  ],
  templateUrl: './technician-form.html',
})
export class TechnicianForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(TechnicianApi);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  readonly editingId = this.route.snapshot.paramMap.has('id')
    ? Number(this.route.snapshot.paramMap.get('id'))
    : null;
  readonly editing = this.editingId !== null;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});

  readonly model = signal<TechnicianModel>({
    identificacion: '',
    nombreCompleto: '',
    telefono: '',
    correo: '',
    tarifaHora: 0,
    disponible: true,
    activo: true,
  });
  readonly technicianForm = form(this.model, (path) => {
    required(path.identificacion, { message: 'Identificación es obligatorio.' });
    disabled(path.identificacion, { when: () => this.editing });
    validate(path.identificacion, ({ value }) => textIssue(value(), 1, 20, false));
    required(path.nombreCompleto, { message: 'Nombre completo es obligatorio.' });
    validate(path.nombreCompleto, ({ value }) => textIssue(value(), 3, 150, false));
    required(path.telefono, { message: 'Teléfono es obligatorio.' });
    validate(path.telefono, ({ value }) => textIssue(value(), 3, 30, false));
    required(path.correo, { message: 'Correo es obligatorio.' });
    validate(path.correo, ({ value }) => textIssue(value(), 1, 150, false));
    email(path.correo, { message: 'Ingrese un correo válido.' });
    required(path.tarifaHora, { message: 'Tarifa por hora es obligatorio.' });
    validate(path.tarifaHora, ({ value }) => moneyIssue(value(), 99999999.99));
  });
  readonly pendingFields = computed(() =>
    formIssues([
      { label: 'Identificación', state: this.technicianForm.identificacion() },
      { label: 'Nombre completo', state: this.technicianForm.nombreCompleto() },
      { label: 'Teléfono', state: this.technicianForm.telefono() },
      { label: 'Correo', state: this.technicianForm.correo() },
      { label: 'Tarifa por hora', state: this.technicianForm.tarifaHora() },
      { label: 'Disponibilidad', state: this.technicianForm.disponible() },
    ]),
  );
  constructor() {
    void this.load();
  }
  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      if (this.editingId !== null && (!Number.isInteger(this.editingId) || this.editingId <= 0)) {
        this.loadError.set('El identificador no es válido. Volvé al listado.');
        return;
      }

      if (this.editingId !== null) {
        const { data } = await firstValueFrom(this.api.technician(this.editingId));
        this.model.set({
          identificacion: data.identificacion ?? '',
          nombreCompleto: data.nombreCompleto ?? '',
          telefono: data.telefono ?? '',
          correo: data.correo ?? '',
          tarifaHora: Number(data.tarifaHora ?? 0),
          disponible: data.disponible,
          activo: data.activo ?? true,
        });
      }
    } catch (error: unknown) {
      this.loadError.set(this.errors.message(error));
    } finally {
      this.loading.set(false);
    }
  }
  async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.loading() || this.loadError() || this.saving()) return;
    this.formError.set(null);
    this.fieldErrors.set({});
    await submit(this.technicianForm, async () => {
      this.saving.set(true);
      try {
        const payload = {
          ...this.model(),
          identificacion: this.model().identificacion.trim(),
          nombreCompleto: this.model().nombreCompleto.trim(),
          telefono: this.model().telefono.trim(),
          correo: this.model().correo.trim(),
        };
        const { data } = await firstValueFrom(
          this.editingId === null
            ? this.api.createTechnician(payload)
            : this.api.updateTechnician(this.editingId, payload),
        );
        this.notifications.success('Datos de técnico guardados correctamente.');
        await this.router.navigate(['/tecnicos', data.id]);
      } catch (error: unknown) {
        this.formError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(
            this.errors.validationErrors(error).map(({ field, message }) => [field, message]),
          ),
        );
      } finally {
        this.saving.set(false);
      }
    });
  }
}
