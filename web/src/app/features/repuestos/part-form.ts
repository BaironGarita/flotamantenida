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
import { PartApi } from './part-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';
import { formIssues, textIssue, integerIssue, moneyIssue } from '../../shared/form-validation';
import { NamedRecord } from '../../core/models/api';
interface PartModel {
  codigo: string;
  nombre: string;
  descripcion: string;
  unidadMedidaId: number;
  stockActual: number;
  stockMinimo: number;
  activo: boolean;
}
@Component({
  selector: 'app-part-form',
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
  templateUrl: './part-form.html',
})
export class PartForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PartApi);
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
  readonly units = signal<NamedRecord[]>([]);
  readonly stockWarning = computed(() => this.model().stockActual < this.model().stockMinimo);
  readonly model = signal<PartModel>({
    codigo: '',
    nombre: '',
    descripcion: '',
    unidadMedidaId: 0,
    stockActual: 0,
    stockMinimo: 0,
    activo: true,
  });
  readonly partForm = form(this.model, (path) => {
    required(path.codigo, { message: 'Código es obligatorio.' });
    disabled(path.codigo, { when: () => this.editing });
    validate(path.codigo, ({ value }) => textIssue(value(), 1, 20, false));
    required(path.nombre, { message: 'Nombre es obligatorio.' });
    validate(path.nombre, ({ value }) => textIssue(value(), 2, 150, false));
    validate(path.descripcion, ({ value }) => textIssue(value(), 0, 255, true));
    required(path.unidadMedidaId, { message: 'Unidad de medida es obligatorio.' });
    validate(path.unidadMedidaId, ({ value }) => integerIssue(value(), 1, 2147483647));
    required(path.stockActual, { message: 'Stock actual es obligatorio.' });
    validate(path.stockActual, ({ value }) => integerIssue(value(), 0, 4294967295));
    required(path.stockMinimo, { message: 'Stock mínimo es obligatorio.' });
    validate(path.stockMinimo, ({ value }) => integerIssue(value(), 0, 4294967295));
  });
  readonly pendingFields = computed(() =>
    formIssues([
      { label: 'Código', state: this.partForm.codigo() },
      { label: 'Nombre', state: this.partForm.nombre() },
      { label: 'Descripción', state: this.partForm.descripcion() },
      { label: 'Unidad de medida', state: this.partForm.unidadMedidaId() },
      { label: 'Stock actual', state: this.partForm.stockActual() },
      { label: 'Stock mínimo', state: this.partForm.stockMinimo() },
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
      this.units.set((await firstValueFrom(this.api.units())).data);
      if (this.editingId !== null) {
        const { data } = await firstValueFrom(this.api.part(this.editingId));
        this.model.set({
          codigo: data.codigo ?? '',
          nombre: data.nombre ?? '',
          descripcion: data.descripcion ?? '',
          unidadMedidaId: Number(data.unidadMedidaId ?? 0),
          stockActual: Number(data.stockActual ?? 0),
          stockMinimo: Number(data.stockMinimo ?? 0),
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
    await submit(this.partForm, async () => {
      this.saving.set(true);
      try {
        const payload = {
          ...this.model(),
          codigo: this.model().codigo.trim(),
          nombre: this.model().nombre.trim(),
          descripcion: this.model().descripcion.trim(),
        };
        const { data } = await firstValueFrom(
          this.editingId === null
            ? this.api.createPart(payload)
            : this.api.updatePart(this.editingId, payload),
        );
        this.notifications.success('Datos de repuesto guardados correctamente.');
        await this.router.navigate(['/repuestos', data.id]);
      } catch (error: unknown) {
        this.formError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(
            this.errors.validationErrors(error).map(({ field, message }) => [field, message]),
          ),
        );
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.fieldErrors.update((fields) => ({ ...fields, codigo: this.errors.message(error) }));
        }
      } finally {
        this.saving.set(false);
      }
    });
  }
}
