import { Component, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { CategoryApi } from './category-api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { AssetCategory } from '../../core/models/api';

@Component({
  selector: 'app-category-list',
  imports: [DecimalPipe, RouterLink, MatButtonModule, MatIconModule, MatTableModule, PageIntro, ViewState],
  templateUrl: './category-list.html',
  styleUrl: './category-list.css',
})
export class CategoryList {
  readonly canEdit = inject(AuthService).esAdministrador;
  readonly columns = ['nombre', 'intervalo', 'aviso', 'cantidad', 'acciones'];
  private readonly api = inject(CategoryApi);
  private readonly errors = inject(HttpErrorService);
  readonly categories = signal<AssetCategory[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly empty = computed(() => !this.loading() && !this.error() && this.categories().length === 0);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.categories().subscribe({
      next: (response) => {
        this.categories.set(response.data.filter(category => category.activo));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }
}
