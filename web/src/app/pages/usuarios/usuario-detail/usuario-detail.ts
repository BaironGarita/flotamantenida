import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { PublicUser } from '../../../core/models/api';
import { HttpErrorService } from '../../../core/services/http-error.service';
import { UsuarioApi } from '../usuario-api';
import { PageIntro } from '../../../shared/components/page-intro/page-intro';

@Component({
  selector: 'app-usuario-detail',
  imports: [DatePipe, RouterLink, MatButtonModule, PageIntro],
  templateUrl: './usuario-detail.html',
})
export class UsuarioDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(UsuarioApi);
  private readonly errors = inject(HttpErrorService);
  private readonly routeId = this.route.snapshot.paramMap.get('id');
  readonly user = signal<PublicUser | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    const id = Number(this.routeId);
    if (!/^\d+$/.test(this.routeId ?? '') || !Number.isInteger(id) || id <= 0 || id > 2147483647) {
      this.error.set('El identificador del usuario no es válido.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.api.user(id).subscribe({
      next: response => {
        this.user.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }
}
