import { DecimalPipe, DatePipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';

import { MatTableModule } from '@angular/material/table';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { SpecialtyApi } from './specialty-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { Specialty } from '../../core/models/api';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';

@Component({
  selector: 'app-specialty-detail',
  imports: [
    DecimalPipe,
    MatTableModule,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    PageIntro,
    ViewState,
    StatusBadge,
  ],
  templateUrl: './specialty-detail.html',
})
export class SpecialtyDetail {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly relationColumns = ['tecnico', 'disponibilidad', 'nivel', 'fecha', 'antiguedad'];
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SpecialtyApi);
  private readonly errors = inject(HttpErrorService);
  readonly specialty = signal<Specialty | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  constructor() {
    this.load();
  }
  load(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.error.set('El identificador de la especialidad no es válido.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.specialty(id).subscribe({
      next: ({ data }) => {
        this.specialty.set(data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }
}
