import { MatTableModule } from '@angular/material/table';
import { AuthService } from '../../core/services/auth.service';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { SupplierApi } from './supplier-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { Supplier } from '../../core/models/api';

@Component({
  selector: 'app-supplier-list',
  imports: [MatTableModule, RouterLink, MatButtonModule, MatIconModule, PageIntro, ViewState],
  templateUrl: './supplier-list.html',
})
export class SupplierList {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly columns = [
    'nombre',
    'cedula',
    'contacto',
    'correo',
    'direccion',
    'condiciones',
    'acciones',
  ];
  private readonly api = inject(SupplierApi);
  private readonly errors = inject(HttpErrorService);
  readonly suppliers = signal<Supplier[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly empty = computed(
    () => !this.loading() && !this.error() && this.suppliers().length === 0,
  );
  constructor() {
    this.load();
  }
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.suppliers().subscribe({
      next: ({ data }) => {
        this.suppliers.set(data);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(this.errors.message(e));
        this.loading.set(false);
      },
    });
  }
}
