import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { PageIntro } from '../../../shared/components/page-intro/page-intro';
import { PublicUser } from '../../../core/models/api';
import { ViewState } from '../../../shared/components/view-state/view-state';
import { HttpErrorService } from '../../../core/services/http-error.service';
import { UsuarioApi } from '../usuario-api';
import { ConfirmationService } from '../../../shared/services/confirmation.service';
import { NotificationService } from '../../../shared/services/notification.service';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom, forkJoin } from 'rxjs';

@Component({
  selector: 'app-usuarios-list',
  imports: [RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PageIntro, ViewState],
  templateUrl: './usuarios-list.html',
  styleUrl: './usuarios-list.css',
})
export class UsuariosList {
  private readonly api = inject(UsuarioApi);
  private readonly errors = inject(HttpErrorService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly notifications = inject(NotificationService);
  readonly users = signal<PublicUser[]>([]);
  readonly roles = signal<{ id: number; nombre: string }[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly search = signal('');
  readonly roleFilter = signal('');
  readonly statusFilter = signal('all');
  readonly updatingId = signal<number | null>(null);
  readonly visibleUsers = computed(() => {
    const search = this.search().trim().toLocaleLowerCase();
    return this.users().filter(user => {
      const matchesSearch = !search
        || user.nombreCompleto.toLocaleLowerCase().includes(search)
        || user.correo.toLocaleLowerCase().includes(search);
      const matchesRole = !this.roleFilter() || user.rolId === Number(this.roleFilter());
      const matchesStatus = this.statusFilter() === 'all'
        || user.activo === (this.statusFilter() === 'active');
      return matchesSearch && matchesRole && matchesStatus;
    });
  });
  readonly empty = computed(() => !this.loading() && !this.error() && this.users().length === 0);
  readonly noResults = computed(() => !this.loading() && !this.error()
    && this.users().length > 0 && this.visibleUsers().length === 0);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({ users: this.api.users(), roles: this.api.roles() }).subscribe({
      next: response => {
        this.users.set(response.users.data);
        this.roles.set(response.roles.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }

  setSearch(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.search.set(event.target.value);
  }

  async toggleActive(user: PublicUser): Promise<void> {
    if (this.updatingId() !== null) return;
    const nextActive = !user.activo;
    const confirmed = await firstValueFrom(this.confirmation.confirm({
      title: nextActive ? 'Activar usuario' : 'Desactivar usuario',
      message: `¿${nextActive ? 'Activar' : 'Desactivar'} a ${user.nombreCompleto}?${nextActive ? '' : ' No podrá iniciar sesión mientras esté inactivo.'}`,
      confirmLabel: nextActive ? 'Activar' : 'Desactivar',
      destructive: !nextActive,
    }));
    if (!confirmed) return;
    this.updatingId.set(user.id);
    try {
      const response = await firstValueFrom(this.api.setUserActive(user.id, nextActive));
      this.users.update(users => users.map(current => current.id === user.id ? response.data : current));
      this.notifications.success(`Usuario ${nextActive ? 'activado' : 'desactivado'} correctamente.`);
    } catch (error: unknown) {
      this.notifications.error(this.errors.message(error));
    } finally {
      this.updatingId.set(null);
    }
  }
}
