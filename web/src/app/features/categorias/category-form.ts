import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { form, FormField, min, max, minLength, maxLength, required, submit, validate } from '@angular/forms/signals';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { CategoryApi } from './category-api';
import { CategoryPayload } from '../../core/models/api-payloads';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';

interface CategoryFormModel {
  nombre: string;
  descripcion: string;
  intervaloKm: number;
  porcentajeAviso: number;
  variablePreventiva: 'kilometraje';
  activo: boolean;
}

@Component({
  selector: 'app-category-form',
  imports: [RouterLink, FormField, MatButtonModule, MatFormFieldModule, MatInputModule, PageIntro],
  templateUrl: './category-form.html',
  styleUrl: './category-form.css',
})
export class CategoryForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(CategoryApi);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  private readonly routeId = this.route.snapshot.paramMap.get('id');
  readonly editingId = this.routeId === null ? null : Number(this.routeId);
  readonly editing = this.editingId !== null;
  readonly loading = signal(this.editing);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly model = signal<CategoryFormModel>({
    nombre: '',
    descripcion: '',
    intervaloKm: 1,
    porcentajeAviso: 80,
    variablePreventiva: 'kilometraje',
    activo: true,
  });
  readonly categoryForm = form(this.model, (path) => {
    required(path.nombre, { message: 'El nombre es obligatorio.' });
    minLength(path.nombre, 2, { message: 'Ingrese al menos 2 caracteres.' });
    maxLength(path.nombre, 100, { message: 'No puede superar 100 caracteres.' });
    required(path.descripcion, { message: 'La descripción es obligatoria.' });
    maxLength(path.descripcion, 255, { message: 'No puede superar 255 caracteres.' });
    validate(path.nombre, ({ value }) => value().trim().length < 2 ? { kind: 'trimmed', message: 'Ingrese al menos 2 caracteres distintos de espacios.' } : undefined);
    validate(path.descripcion, ({ value }) => !value().trim() ? { kind: 'trimmed', message: 'La descripción es obligatoria.' } : undefined);
    min(path.intervaloKm, 1, { message: 'Debe ser mayor que 0.' });
    min(path.porcentajeAviso, 1, { message: 'Debe ser al menos 1%.' });
    max(path.intervaloKm, 4294967295, { message: 'El valor supera el máximo permitido.' });
    max(path.porcentajeAviso, 100, { message: 'No puede superar 100%.' });
    validate(path.intervaloKm, ({ value }) => !Number.isInteger(value()) ? { kind: 'integer', message: 'Ingrese un número entero.' } : undefined);
    validate(path.porcentajeAviso, ({ value }) => !Number.isInteger(value()) ? { kind: 'integer', message: 'Ingrese un número entero.' } : undefined);
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loadError.set(null);
    if (this.editingId !== null && (!/^\d+$/.test(this.routeId ?? '') || !Number.isInteger(this.editingId)
      || this.editingId <= 0 || this.editingId > 2147483647)) {
      this.loadError.set('El identificador de la categoría no es válido. Volvé al listado.');
      this.loading.set(false);
      return;
    }
    if (this.editingId !== null) {
      this.loading.set(true);
      this.loadError.set(null);
      this.api.category(this.editingId).subscribe({
        next: ({ data }) => {
          this.model.set({
            nombre: data.nombre,
            descripcion: data.descripcion ?? '',
            intervaloKm: data.intervaloKm,
            porcentajeAviso: data.porcentajeAviso ?? 80,
            variablePreventiva: data.variablePreventiva ?? 'kilometraje',
            activo: data.activo,
          });
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(this.errors.message(error));
          this.loading.set(false);
        },
      });
    }
  }

  async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.loading() || this.loadError()) return;
    this.formError.set(null);
    this.fieldErrors.set({});
    const success = await submit(this.categoryForm, async () => {
      this.saving.set(true);
      try {
        const payload: CategoryPayload = {
          ...this.model(),
          nombre: this.model().nombre.trim(),
          descripcion: this.model().descripcion.trim(),
        };
        const request = this.editingId === null
          ? this.api.createCategory(payload)
          : this.api.updateCategory(this.editingId, payload);
        const response = await firstValueFrom(request);
        this.notifications.success(this.editing ? 'Categoría actualizada correctamente.' : 'Categoría creada correctamente.');
        await this.router.navigate(['/categorias', response.data.id]);
      } catch (error: unknown) {
        this.formError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(this.errors.validationErrors(error).map(({ field, message }) => [field, message])),
        );
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.fieldErrors.update(fields => ({ ...fields, nombre: this.errors.message(error) }));
        }
      } finally {
        this.saving.set(false);
      }
    });
    if (!success) {
      this.formError.set(this.formError() ?? 'Revisa los campos marcados antes de continuar.');
    }
  }
}
