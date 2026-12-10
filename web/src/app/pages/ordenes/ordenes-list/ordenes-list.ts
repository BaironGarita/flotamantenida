import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, forkJoin, map, of, startWith, Subject, switchMap, tap } from 'rxjs';
import { NamedRecord, Vehicle } from '../../../core/models/api';
import { AuthService } from '../../../core/services/auth.service';
import { HttpErrorService } from '../../../core/services/http-error.service';
import { PageIntro } from '../../../shared/components/page-intro/page-intro';
import { StatusBadge } from '../../../shared/components/status-badge/status-badge';
import { ViewState } from '../../../shared/components/view-state/view-state';
import { optionalDateRangeError } from '../../../shared/forms/optional-date-range';
import { MaintenanceType, OrderFilters, OrdenApi } from '../orden-api';
import { orderStateTone } from '../order-state';

const emptyFilters: OrderFilters = {
  estadoOrdenId: '', tipoMantenimientoId: '', prioridadId: '', activoId: '',
  fechaInicio: '', fechaFin: '',
};
const loadingPage = { loading: true, error: null, data: null };

function idParam(value: string | null): string {
  return value && /^[1-9]\d*$/.test(value) && Number(value) <= 2147483647 ? value : '';
}

@Component({
  selector: 'app-ordenes-list',
  imports: [DatePipe, FormField, MatButtonModule, MatFormFieldModule, MatInputModule, PageIntro, RouterLink, ViewState, StatusBadge],
  templateUrl: './ordenes-list.html',
  styleUrl: './ordenes-list.css',
})
export class OrdenesList {
  private readonly api = inject(OrdenApi);
  private readonly errors = inject(HttpErrorService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new Subject<void>();
  private readonly model = signal({ ...emptyFilters });
  readonly filters = form(this.model);
  readonly states = signal<NamedRecord[]>([]);
  readonly types = signal<MaintenanceType[]>([]);
  readonly priorities = signal<NamedRecord[]>([]);
  readonly assets = signal<Vehicle[]>([]);
  readonly loadingFilters = signal(true);
  readonly filterError = signal<string | null>(null);
  readonly dateError = signal<string | null>(null);
  readonly costReportAllowed = computed(() =>
    ['Administrador', 'Coordinador/Técnico'].includes(this.auth.usuario()?.rol.nombre ?? ''),
  );
  readonly canRequest = computed(() =>
    ['Administrador', 'Solicitante/Consulta'].includes(this.auth.usuario()?.rol.nombre ?? ''),
  );
  readonly tone = orderStateTone;
  private readonly query = this.route.queryParamMap.pipe(
    map(params => ({
      filters: {
        estadoOrdenId: idParam(params.get('estadoOrdenId')),
        tipoMantenimientoId: idParam(params.get('tipoMantenimientoId')),
        prioridadId: idParam(params.get('prioridadId')),
        activoId: idParam(params.get('activoId')),
        fechaInicio: params.get('fechaInicio') ?? '',
        fechaFin: params.get('fechaFin') ?? '',
      },
      page: Number(idParam(params.get('page'))) || 1,
    })),
    tap(({ filters }) => this.model.set(filters)),
  );
  readonly list = toSignal(combineLatest([this.query, this.refresh.pipe(startWith(undefined))]).pipe(
    switchMap(([{ filters, page }]) => this.api.list(filters, page).pipe(
      map(data => ({ loading: false, error: null, data })),
      catchError((error: unknown) => of({ loading: false, error: this.errors.message(error), data: null })),
      startWith(loadingPage),
    )),
  ), { initialValue: loadingPage });

  constructor() {
    this.loadFilters();
  }

  loadFilters(): void {
    this.loadingFilters.set(true);
    this.filterError.set(null);
    forkJoin({
      states: this.api.states(),
      types: this.api.types(),
      priorities: this.api.priorities(),
      assets: this.api.assets(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ states, types, priorities, assets }) => {
        this.states.set(states.data);
        this.types.set(types.data);
        this.priorities.set(priorities.data);
        this.assets.set(assets.sort((a, b) => a.codigo.localeCompare(b.codigo)));
        this.loadingFilters.set(false);
      },
      error: (error: unknown) => {
        this.filterError.set(this.errors.message(error));
        this.loadingFilters.set(false);
      },
    });
  }

  applyFilters(event: SubmitEvent): void {
    event.preventDefault();
    const filters = this.model();
    const error = optionalDateRangeError(filters.fechaInicio, filters.fechaFin);
    this.dateError.set(error);
    if (error) return;
    const queryParams = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }

  clearFilters(): void {
    this.model.set({ ...emptyFilters });
    this.dateError.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { page: page === 1 ? null : page },
    });
  }

  retry(): void {
    this.refresh.next();
  }
}
