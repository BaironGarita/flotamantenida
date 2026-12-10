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
import { SupplierApi } from './supplier-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';
import { formIssues, textIssue, integerIssue, moneyIssue } from '../../shared/form-validation';

interface SupplierModel {
  cedulaJuridica: string;
  nombre: string;
  contacto: string;
  telefono: string;
  correo: string;
  direccion: string;
  condicionesGenerales: string;
  activo: boolean;
}
@Component({
  selector: 'app-supplier-form',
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
  templateUrl: './supplier-form.html',
})
export class SupplierForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SupplierApi);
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

  readonly model = signal<SupplierModel>({
    cedulaJuridica: '',
    nombre: '',
    contacto: '',
    telefono: '',
    correo: '',
    direccion: '',
    condicionesGenerales: '',
    activo: true,
  });
  readonly supplierForm = form(this.model, (path) => {
    required(path.cedulaJuridica, { message: 'Cédula jurídica es obligatorio.' });
    validate(path.cedulaJuridica, ({ value }) => textIssue(value(), 1, 20, false));
    required(path.nombre, { message: 'Nombre es obligatorio.' });
    validate(path.nombre, ({ value }) => textIssue(value(), 2, 150, false));
    required(path.contacto, { message: 'Contacto es obligatorio.' });
    validate(path.contacto, ({ value }) => textIssue(value(), 2, 150, false));
    required(path.telefono, { message: 'Teléfono es obligatorio.' });
    validate(path.telefono, ({ value }) => textIssue(value(), 3, 30, false));
    required(path.correo, { message: 'Correo es obligatorio.' });
    validate(path.correo, ({ value }) => textIssue(value(), 1, 150, false));
    email(path.correo, { message: 'Ingrese un correo válido.' });
    required(path.direccion, { message: 'Dirección es obligatorio.' });
    validate(path.direccion, ({ value }) => textIssue(value(), 3, 255, false));
    required(path.condicionesGenerales, { message: 'Condiciones generales es obligatorio.' });
    validate(path.condicionesGenerales, ({ value }) => textIssue(value(), 1, 500, false));
  });
  readonly pendingFields = computed(() =>
    formIssues([
      { label: 'Cédula jurídica', state: this.supplierForm.cedulaJuridica() },
      { label: 'Nombre', state: this.supplierForm.nombre() },
      { label: 'Contacto', state: this.supplierForm.contacto() },
      { label: 'Teléfono', state: this.supplierForm.telefono() },
      { label: 'Correo', state: this.supplierForm.correo() },
      { label: 'Dirección', state: this.supplierForm.direccion() },
      { label: 'Condiciones generales', state: this.supplierForm.condicionesGenerales() },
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
        const { data } = await firstValueFrom(this.api.supplier(this.editingId));
        this.model.set({
          cedulaJuridica: data.cedulaJuridica ?? '',
          nombre: data.nombre ?? '',
          contacto: data.contacto ?? '',
          telefono: data.telefono ?? '',
          correo: data.correo ?? '',
          direccion: data.direccion ?? '',
          condicionesGenerales: data.condicionesGenerales ?? '',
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
    await submit(this.supplierForm, async () => {
      this.saving.set(true);
      try {
        const payload = {
          ...this.model(),
          cedulaJuridica: this.model().cedulaJuridica.trim(),
          nombre: this.model().nombre.trim(),
          contacto: this.model().contacto.trim(),
          telefono: this.model().telefono.trim(),
          correo: this.model().correo.trim(),
          direccion: this.model().direccion.trim(),
          condicionesGenerales: this.model().condicionesGenerales.trim(),
        };
        const { data } = await firstValueFrom(
          this.editingId === null
            ? this.api.createSupplier(payload)
            : this.api.updateSupplier(this.editingId, payload),
        );
        this.notifications.success('Datos de proveedor guardados correctamente.');
        await this.router.navigate(['/proveedores', data.id]);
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
