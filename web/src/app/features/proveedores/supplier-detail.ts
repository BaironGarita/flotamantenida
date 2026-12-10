import { MatTableModule } from '@angular/material/table';
import { AuthService } from '../../core/services/auth.service';
import { Component, inject, signal } from '@angular/core';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { SupplierApi } from './supplier-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { Supplier } from '../../core/models/api';

@Component({
  selector: 'app-supplier-detail',
  imports: [
    DecimalPipe,
    MatTableModule,
    CurrencyPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    PageIntro,
    ViewState,
  ],
  templateUrl: './supplier-detail.html',
})
export class SupplierDetail {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly relationColumns = ['codigo', 'repuesto', 'precio', 'entrega'];
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SupplierApi);
  private readonly errors = inject(HttpErrorService);
  readonly supplier = signal<Supplier | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  constructor() {
    this.load();
  }
  load(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.error.set('El identificador del proveedor no es válido.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.supplier(id).subscribe({
      next: ({ data }) => {
        this.supplier.set(data);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(this.errors.message(e));
        this.loading.set(false);
      },
    });
  }
}
