import { DecimalPipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { MatTableModule } from '@angular/material/table';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { SpecialtyApi } from './specialty-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { Specialty } from '../../core/models/api';

@Component({
  selector: 'app-specialty-list',
  imports: [
    DecimalPipe,
    MatTableModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    PageIntro,
    ViewState,
  ],
  templateUrl: './specialty-list.html',
})
export class SpecialtyList {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly columns = ['nombre', 'descripcion', 'cantidad', 'acciones'];
  private readonly api = inject(SpecialtyApi);
  private readonly errors = inject(HttpErrorService);
  readonly specialties = signal<Specialty[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly empty = computed(
    () => !this.loading() && !this.error() && this.specialties().length === 0,
  );

  constructor() {
    this.load();
  }
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.specialties().subscribe({
      next: ({ data }) => {
        this.specialties.set(data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }
}
