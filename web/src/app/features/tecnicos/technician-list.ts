import { DecimalPipe, CurrencyPipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';

import { MatTableModule } from '@angular/material/table';
import { Component, computed, inject, signal } from '@angular/core';

import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { TechnicianApi } from './technician-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { Specialty, Technician } from '../../core/models/api';

@Component({
  selector: 'app-technician-list',
  imports: [
    DecimalPipe,
    MatTableModule,
    CurrencyPipe,
    RouterLink,
    MatButtonModule,
    MatSelectModule,
    PageIntro,
    ViewState,
    StatusBadge,
  ],
  templateUrl: './technician-list.html',
})
export class TechnicianList {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly columns = [
    'nombre',
    'identificacion',
    'contacto',
    'disponible',
    'tarifa',
    'cantidad',
    'acciones',
  ];
  private readonly api = inject(TechnicianApi);
  private readonly errors = inject(HttpErrorService);
  readonly technicians = signal<Technician[]>([]);
  readonly specialties = signal<Specialty[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly filterError = signal<string | null>(null);
  readonly selectedSpecialtyId = signal<number | null>(null);
  readonly selectedAvailability = signal<boolean | null>(null);
  readonly empty = computed(
    () => !this.loading() && !this.error() && this.technicians().length === 0,
  );
  constructor() {
    this.loadFilters();
    this.load();
  }
  loadFilters(): void {
    this.filterError.set(null);
    this.api.specialties().subscribe({
      next: ({ data }) => this.specialties.set(data),
      error: (error: unknown) => this.filterError.set(this.errors.message(error)),
    });
  }
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .technicians({
        especialidadId: this.selectedSpecialtyId() ?? undefined,
        disponible: this.selectedAvailability() ?? undefined,
      })
      .subscribe({
        next: ({ data }) => {
          this.technicians.set(data);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(this.errors.message(error));
          this.loading.set(false);
        },
      });
  }
  clearFilters(): void {
    this.selectedSpecialtyId.set(null);
    this.selectedAvailability.set(null);
    this.load();
  }
  availabilityTone(available: boolean): 'success' | 'danger' {
    return available ? 'success' : 'danger';
  }
}
