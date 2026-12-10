import { DecimalPipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { Component, computed, inject, signal } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { AssetApi } from './asset-api';
import { CategoryApi } from '../categorias/category-api';
import { Vehicle, PaginationMeta, AssetCategory, NamedRecord } from '../../core/models/api';
import { ViewState } from '../../shared/components/view-state/view-state';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { AuthenticatedImageDirective } from '../../core/directives/authenticated-image.directive';
import { ImageService } from '../../core/services/image.service';
import { HttpErrorService } from '../../core/services/http-error.service';
@Component({
  selector: 'app-asset-list',
  imports: [
    DecimalPipe,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    PageIntro,
    ViewState,
    StatusBadge,
    AuthenticatedImageDirective,
    RouterLink,
  ],
  templateUrl: './asset-list.html',
  styleUrl: './asset-list.css',
})
export class AssetList {
  private readonly auth = inject(AuthService);
  readonly canEdit = this.auth.esAdministrador;
  readonly canReadCatalogs = this.auth.consultaCatalogos;
  readonly images = inject(ImageService);
  readonly columns = computed(() => ['codigo', 'nombre', 'categoria', 'placa', 'estado',
    ...(this.canReadCatalogs() ? ['preventivo'] : []), 'antiguedad', 'ordenes']);
  readonly preventiveLabels = { SIN_LECTURAS: 'Sin lecturas', AL_DIA: 'Al día', PROXIMO: 'Próximo', VENCIDO: 'Vencido' } as const;
  readonly preventiveTones = { SIN_LECTURAS: 'neutral', AL_DIA: 'success', PROXIMO: 'warning', VENCIDO: 'danger' } as const;
  preventiveState(vehicle: Vehicle) { return vehicle.estadoPreventivo; }
  private readonly api = inject(AssetApi);
  private readonly categoryApi = inject(CategoryApi);
  private readonly errors = inject(HttpErrorService);
  readonly filterError = signal<string | null>(null);
  vehicles = signal<Vehicle[]>([]);
  meta = signal<PaginationMeta | null>(null);
  loading = signal(false);
  error = signal<string | null>(null);
  empty = computed(() => !this.loading() && !this.error() && this.vehicles().length === 0);
  broken = signal<Set<number>>(new Set());
  categories = signal<AssetCategory[]>([]);
  states = signal<NamedRecord[]>([]);
  selectedCategoryId = signal<number | null>(null);
  selectedStateId = signal<number | null>(null);
  constructor() {
    this.loadFilters();
    this.load();
  }
  loadFilters(): void {
    this.filterError.set(null);
    forkJoin({
      categories: this.canReadCatalogs() ? this.categoryApi.categories() : of({ data: [] }),
      states: this.api.assetStates(),
    }).subscribe({
      next: ({ categories, states }) => {
        this.categories.set(categories.data);
        this.states.set(states.data);
      },
      error: (error: unknown) => this.filterError.set(this.errors.message(error)),
    });
  }
  load(page = 1) {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .assets({
        page,
        categoriaId: this.selectedCategoryId() ?? undefined,
        estadoActivoId: this.selectedStateId() ?? undefined,
      })
      .subscribe({
        next: (response) => {
          this.vehicles.set(response.data);
          this.meta.set(response.meta);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(
            'No se pudo consultar la flota. Verificá que la API esté iniciada y volvé a intentar.',
          );
          this.loading.set(false);
        },
      });
  }
  applyFilters(): void {
    this.load(1);
  }
  clearFilters(): void {
    this.selectedCategoryId.set(null);
    this.selectedStateId.set(null);
    this.load(1);
  }
  statusTone(name: string | undefined): 'success' | 'warning' | 'danger' | 'neutral' {
    if (name === 'Operativo') return 'success';
    if (name === 'En Mantenimiento') return 'warning';
    if (name === 'Fuera de Servicio' || name === 'Dado de Baja') return 'danger';
    return 'neutral';
  }
  imageFailed(id: number) {
    this.broken.update((ids) => new Set([...ids, id]));
  }
}
