import { DecimalPipe, CurrencyPipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';

import { MatTableModule } from '@angular/material/table';
import { Component, computed, inject, signal } from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { form, FormField, disabled, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { PartApi } from './part-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';
import { formIssues, integerIssue, moneyIssue } from '../../shared/form-validation';
import { Part, Supplier } from '../../core/models/api';
@Component({
  selector: 'app-part-detail',
  imports: [
    DecimalPipe,
    MatTableModule,
    CurrencyPipe,
    RouterLink,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PageIntro,
    ViewState,
  ],
  templateUrl: './part-detail.html',
})
export class PartDetail {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly relationColumns = computed(() => ['proveedor', 'precio', 'entrega', ...(this.canEdit() ? ['acciones'] : [])]);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PartApi);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  readonly part = signal<Part | null>(null);
  readonly suppliers = signal<Supplier[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly relationError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly savingRelation = signal(false);
  readonly relationOpen = signal(false);
  readonly editingSupplierId = signal<number | null>(null);
  readonly selectedSupplierName = computed(
    () =>
      this.part()?.proveedores?.find(
        (relation) => relation.proveedorId === this.editingSupplierId(),
      )?.proveedor?.nombre ?? 'Proveedor seleccionado',
  );
  readonly model = signal({ proveedorId: 0, precio: 0, tiempoEntregaDias: 0 });
  readonly relationForm = form(this.model, (path) => {
    disabled(path.proveedorId, { when: () => this.editingSupplierId() !== null });
    validate(path.proveedorId, ({ value }) => integerIssue(value(), 1, 2147483647));
    validate(path.precio, ({ value }) => moneyIssue(value(), 9999999999.99));
    validate(path.tiempoEntregaDias, ({ value }) => integerIssue(value(), 1, 65535));
  });
  readonly pendingFields = computed(() =>
    formIssues([
      { label: 'Proveedor', state: this.relationForm.proveedorId() },
      { label: 'Precio', state: this.relationForm.precio() },
      { label: 'Tiempo de entrega', state: this.relationForm.tiempoEntregaDias() },
    ]),
  );
  readonly availableSuppliers = computed(() => {
    const used = new Set((this.part()?.proveedores ?? []).map((relation) => relation.proveedorId));
    return this.suppliers().filter((supplier) => !used.has(supplier.id));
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
        this.error.set('El identificador del repuesto no es válido.');
        return;
      }
      const result = await firstValueFrom(
        forkJoin({ part: this.api.part(id), suppliers: this.api.suppliers() }),
      );
      this.part.set(result.part.data);
      this.suppliers.set(result.suppliers.data);
    } catch (error: unknown) {
      this.error.set(this.errors.message(error));
    } finally {
      this.loading.set(false);
    }
  }
  editRelation(relation: NonNullable<Part['proveedores']>[number]): void {
    if (this.savingRelation()) return;
    this.editingSupplierId.set(relation.proveedorId);
    this.model.set({
      proveedorId: relation.proveedorId,
      precio: Number(relation.precio),
      tiempoEntregaDias: relation.tiempoEntregaDias,
    });
    this.relationError.set(null);
    this.fieldErrors.set({});
    this.relationOpen.set(true);
  }
  cancelEdit(): void {
    if (this.savingRelation()) return;
    this.editingSupplierId.set(null);
    this.relationOpen.set(false);
    this.model.set({ proveedorId: 0, precio: 0, tiempoEntregaDias: 0 });
    this.relationError.set(null);
    this.fieldErrors.set({});
  }
  async saveRelation(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const item = this.part();
    if (!item || this.loading() || this.savingRelation()) return;
    this.relationError.set(null);
    this.fieldErrors.set({});
    await submit(this.relationForm, async () => {
      this.savingRelation.set(true);
      try {
        const supplierId = this.editingSupplierId();
        if (supplierId === null)
          await firstValueFrom(this.api.associatePartSupplier(item.id, this.model()));
        else
          await firstValueFrom(
            this.api.updatePartSupplier(item.id, supplierId, {
              precio: this.model().precio,
              tiempoEntregaDias: this.model().tiempoEntregaDias,
            }),
          );
        this.notifications.success('Condiciones del proveedor guardadas correctamente.');
        this.editingSupplierId.set(null);
        this.relationOpen.set(false);
        this.model.set({ proveedorId: 0, precio: 0, tiempoEntregaDias: 0 });
        await this.load();
      } catch (error: unknown) {
        this.relationError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(
            this.errors.validationErrors(error).map(({ field, message }) => [field, message]),
          ),
        );
      } finally {
        this.savingRelation.set(false);
      }
    });
  }
}
