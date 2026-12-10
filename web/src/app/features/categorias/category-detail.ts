import { DecimalPipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { MatTableModule } from '@angular/material/table';
import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { CategoryApi } from './category-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { AssetCategory } from '../../core/models/api';
import { ConfirmationService } from '../../shared/services/confirmation.service';
import { NotificationService } from '../../shared/services/notification.service';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';

@Component({
  selector: 'app-category-detail',
  imports: [
    StatusBadge,
    DecimalPipe,
    MatTableModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    PageIntro,
    ViewState,
  ],
  templateUrl: './category-detail.html',
  styleUrl: './category-detail.css',
})
export class CategoryDetail {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly relationColumns = ['codigo', 'nombre', 'estado'];
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(CategoryApi);
  private readonly errors = inject(HttpErrorService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly notifications = inject(NotificationService);
  readonly category = signal<AssetCategory | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly deleteError = signal<string | null>(null);
  readonly deleting = signal(false);
  readonly confirming = signal(false);

  constructor() {
    this.load();
  }

  load(): void {
    const routeId = this.route.snapshot.paramMap.get('id');
    const id = Number(routeId);
    if (
      routeId === null ||
      !/^\d+$/.test(routeId) ||
      !Number.isInteger(id) ||
      id <= 0 ||
      id > 2147483647
    ) {
      this.error.set('El identificador de la categoría no es válido. Volvé al listado.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.category(id).subscribe({
      next: (response) => {
        this.category.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.error.set('La categoría solicitada no existe.');
        } else {
          this.error.set(this.errors.message(error));
        }
        this.loading.set(false);
      },
    });
  }

  delete(): void {
    const item = this.category();
    if (!item || this.deleting() || this.confirming()) return;
    this.deleteError.set(null);
    if (item.cantidadActivos > 0) {
      this.deleteError.set('No se puede eliminar esta categoría porque tiene activos asociados.');
      return;
    }
    this.confirming.set(true);
    this.confirmation
      .confirm({
        title: 'Eliminar categoría',
        message: `¿Deseas eliminar la categoría "${item.nombre}"? Se eliminará definitivamente de la base de datos.`,
        confirmLabel: 'Eliminar',
        destructive: true,
      })
      .subscribe((confirmed) => {
        this.confirming.set(false);
        if (!confirmed) return;
        this.deleting.set(true);
        this.api.deleteCategory(item.id).subscribe({
          next: () => {
            this.notifications.success('Categoría eliminada correctamente.');
            void this.router.navigate(['/categorias']);
          },
          error: (error: unknown) => {
            this.deleteError.set(this.errors.message(error));
            this.deleting.set(false);
          },
        });
      });
  }
}
