import { DecimalPipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { MatTableModule } from '@angular/material/table';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { PartApi } from './part-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { Part } from '../../core/models/api';

@Component({
  selector: 'app-part-list',
  imports: [
    DecimalPipe,
    MatTableModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    PageIntro,
    ViewState,
  ],
  templateUrl: './part-list.html',
})
export class PartList {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly columns = [
    'codigo',
    'nombre',
    'unidad',
    'actual',
    'minimo',
    'bajo',
    'faltante',
    'cantidad',
    'acciones',
  ];
  private readonly api = inject(PartApi);
  private readonly errors = inject(HttpErrorService);
  readonly parts = signal<Part[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly lowStock = signal(false);
  readonly empty = computed(() => !this.loading() && !this.error() && this.parts().length === 0);
  constructor() {
    this.load();
  }
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const request = this.lowStock() ? this.api.lowStockParts() : this.api.parts();
    request.subscribe({
      next: ({ data }) => {
        this.parts.set(data);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(this.errors.message(e));
        this.loading.set(false);
      },
    });
  }
  toggleLowStock(value: boolean): void {
    this.lowStock.set(value);
    this.load();
  }
}
