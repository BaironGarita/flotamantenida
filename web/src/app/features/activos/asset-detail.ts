import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';

import { MatTableModule } from '@angular/material/table';
import { Component, computed, inject, signal } from '@angular/core';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { AssetApi } from './asset-api';
import { ImageService } from '../../core/services/image.service';
import { AuthenticatedImageDirective } from '../../core/directives/authenticated-image.directive';
import { HttpErrorService } from '../../core/services/http-error.service';
import { AuthService } from '../../core/services/auth.service';
import { AssetDetail } from '../../core/models/api';
import { ConfirmationService } from '../../shared/services/confirmation.service';
import { NotificationService } from '../../shared/services/notification.service';
import { PreventiveAssetPanel } from '../preventivo/preventive-asset-panel';

@Component({
  selector: 'app-asset-detail',
  imports: [
    CurrencyPipe,
    MatTableModule,
    DatePipe,
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    PageIntro,
    ViewState,
    StatusBadge,
    AuthenticatedImageDirective,
    PreventiveAssetPanel,
  ],
  templateUrl: './asset-detail.html',
  styleUrl: './asset-detail.css',
})
export class AssetDetailPage {
  readonly relationColumns = ['codigo', 'fecha', 'tipo', 'prioridad', 'estado'];
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(AssetApi);
  readonly images = inject(ImageService);
  private readonly errors = inject(HttpErrorService);
  private readonly auth = inject(AuthService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly notifications = inject(NotificationService);
  readonly asset = signal<AssetDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly imageError = signal<string | null>(null);
  readonly imageLoading = signal(false);
  readonly imagePreview = signal<string | null>(null);
  readonly states = signal<{ id: number; nombre: string }[]>([]);
  readonly selectedStateId = signal<number | null>(null);
  readonly availableStates = computed(() =>
    this.states().filter(
      (state) => [3, 4].includes(state.id) && state.id !== this.asset()?.estadoActivoId,
    ),
  );
  readonly stateError = signal<string | null>(null);
  readonly updatingState = signal(false);
  readonly deleteError = signal<string | null>(null);
  readonly deleting = signal(false);
  readonly canEdit = this.auth.esAdministrador;
  readonly canReadCatalogs = this.auth.consultaCatalogos;

  constructor() {
    if (this.canEdit()) this.loadStates();
    this.load();
  }

  loadStates(): void {
    this.stateError.set(null);
    this.api.assetStates().subscribe({
      next: ({ data }) => this.states.set(data),
      error: (error: unknown) => this.stateError.set(this.errors.message(error)),
    });
  }

  load(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.error.set('El identificador del activo no es válido.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.asset(id).subscribe({
      next: ({ data }) => {
        this.asset.set(data);
        this.selectedStateId.set(null);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }

  updateState(): void {
    const item = this.asset();
    const stateId = this.selectedStateId();
    if (!item || stateId === null || stateId === item.estadoActivoId) return;
    this.stateError.set(null);
    if (this.updatingState() || ![3, 4].includes(stateId)) return;
    this.updatingState.set(true);
    this.confirmation
      .confirm({
        title: 'Cambiar estado administrativo',
        message: `¿Cambiar el activo ${item.codigo} — ${item.nombre}, actualmente ${item.estadoActivo.nombre}, a ${this.states().find((state) => state.id === stateId)?.nombre}?`,
        confirmLabel: 'Cambiar estado',
        destructive: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          this.updatingState.set(false);
          return;
        }
        this.api.updateAssetState(item.id, stateId).subscribe({
          next: ({ data }) => {
            this.asset.set(data);
            this.selectedStateId.set(null);
            this.updatingState.set(false);
            this.notifications.success('Estado administrativo actualizado.');
          },
          error: (error: unknown) => {
            this.stateError.set(this.errors.message(error));
            this.updatingState.set(false);
          },
        });
      });
  }

  delete(): void {
    const item = this.asset();
    if (!item || this.deleting() || this.updatingState()) return;
    this.deleteError.set(null);
    this.deleting.set(true);
    this.confirmation
      .confirm({
        title: 'Dar de baja activo',
        message: `¿Dar de baja lógica el activo ${item.codigo} — ${item.nombre}? El registro no se elimina físicamente.`,
        confirmLabel: 'Dar de baja',
        destructive: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          this.deleting.set(false);
          return;
        }
        this.deleting.set(true);
        this.api.deleteAsset(item.id).subscribe({
          next: ({ data }) => {
            this.notifications.success('Activo dado de baja correctamente.');
            this.asset.set(data);
            this.deleting.set(false);
          },
          error: (error: unknown) => {
            this.deleteError.set(this.errors.message(error));
            this.deleting.set(false);
          },
        });
      });
  }

  statusTone(name: string | undefined): 'success' | 'warning' | 'danger' | 'neutral' {
    if (name === 'Operativo') return 'success';
    if (name === 'En Mantenimiento') return 'warning';
    if (name === 'Fuera de Servicio' || name === 'Dado de Baja') return 'danger';
    return 'neutral';
  }

  selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.imageError.set(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.imageError.set('Seleccione una imagen JPG, PNG o WEBP.');
      input.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      this.imageError.set('La imagen no puede superar 2 MB.');
      input.value = '';
      return;
    }
    const preview = URL.createObjectURL(file);
    this.imagePreview.set(preview);
    const id = this.asset()?.id;
    if (!id) return;
    this.imageLoading.set(true);
    this.api.uploadAssetImage(id, file).subscribe({
      next: ({ data }) => {
        this.asset.update(current => current?.id === id ? { ...current, imagenUrl: data.imagenUrl } : current);
        this.imagePreview.set(null);
        this.imageLoading.set(false);
      },
      error: (error: unknown) => {
        this.imageError.set(this.errors.message(error));
        this.imageLoading.set(false);
      },
    });
  }
}
