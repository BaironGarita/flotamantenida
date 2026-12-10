import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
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
import { SpecialtyApi } from './specialty-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';
import { formIssues, textIssue, integerIssue, moneyIssue } from '../../shared/form-validation';

interface SpecialtyModel {
  nombre: string;
  descripcion: string;
  activo: boolean;
}
@Component({
  selector: 'app-specialty-form',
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
  templateUrl: './specialty-form.html',
})
export class SpecialtyForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SpecialtyApi);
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

  readonly model = signal<SpecialtyModel>({ nombre: '', descripcion: '', activo: true });
  readonly specialtyForm = form(this.model, (path) => {
    required(path.nombre, { message: 'Nombre es obligatorio.' });
    validate(path.nombre, ({ value }) => textIssue(value(), 2, 100, false));
    required(path.descripcion, { message: 'Descripción es obligatorio.' });
    validate(path.descripcion, ({ value }) => textIssue(value(), 1, 255, false));
  });
  readonly pendingFields = computed(() =>
    formIssues([
      { label: 'Nombre', state: this.specialtyForm.nombre() },
      { label: 'Descripción', state: this.specialtyForm.descripcion() },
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
        const { data } = await firstValueFrom(this.api.specialty(this.editingId));
        this.model.set({
          nombre: data.nombre ?? '',
          descripcion: data.descripcion ?? '',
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
    await submit(this.specialtyForm, async () => {
      this.saving.set(true);
      try {
        const payload = {
          ...this.model(),
          nombre: this.model().nombre.trim(),
          descripcion: this.model().descripcion.trim(),
        };
        const { data } = await firstValueFrom(
          this.editingId === null
            ? this.api.createSpecialty(payload)
            : this.api.updateSpecialty(this.editingId, payload),
        );
        this.notifications.success('Datos de especialidad guardados correctamente.');
        await this.router.navigate(['/especialidades', data.id]);
      } catch (error: unknown) {
        this.formError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(
            this.errors.validationErrors(error).map(({ field, message }) => [field, message]),
          ),
        );
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.fieldErrors.update((fields) => ({ ...fields, nombre: this.errors.message(error) }));
        }
      } finally {
        this.saving.set(false);
      }
    });
  }
}
