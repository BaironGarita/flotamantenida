import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { form, FormField } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { catchError, combineLatest, map, Observable, of, startWith, Subject, switchMap, tap } from 'rxjs';
import { HttpErrorService } from '../../core/services/http-error.service';
import { ApiResponse, DashboardOrderStatus } from '../../core/models/api';
import { ViewState } from '../../shared/components/view-state/view-state';
import { optionalDateRangeError } from '../../shared/forms/optional-date-range';
import { ReportApi, ReportDateRange } from './report-api';

const emptyRange: ReportDateRange = { fechaInicio: '', fechaFin: '' };
const loadingBlock = { loading: true, error: null, data: null };

@Component({
  selector: 'app-operations-dashboard',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink, FormField, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, ViewState],
  templateUrl: './operations-dashboard.html',
  styleUrl: './operations-dashboard.css',
})
export class OperationsDashboard {
  private readonly api = inject(ReportApi);
  private readonly errors = inject(HttpErrorService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly refreshOrders = new Subject<void>();
  private readonly refreshPreventive = new Subject<void>();
  private readonly refreshStock = new Subject<void>();
  private readonly model = signal({ ...emptyRange });
  readonly dates = form(this.model);
  readonly dateError = signal<string | null>(null);
  private readonly query = this.route.queryParamMap.pipe(
    map(params => ({
      fechaInicio: params.get('fechaInicio') ?? '',
      fechaFin: params.get('fechaFin') ?? '',
    })),
    tap(range => this.model.set(range)),
  );
  readonly orders = toSignal(combineLatest([this.query, this.refreshOrders.pipe(startWith(undefined))]).pipe(
    switchMap(([range]) => this.block(this.api.dashboardOrders(range.fechaInicio || range.fechaFin ? range : undefined))
      .pipe(map(state => ({ ...state, range })))),
  ), { initialValue: { ...loadingBlock, range: emptyRange } });
  readonly preventive = toSignal(this.refreshPreventive.pipe(
    startWith(undefined), switchMap(() => this.block(this.api.dashboardPreventive())),
  ), { initialValue: loadingBlock });
  readonly stock = toSignal(this.refreshStock.pipe(
    startWith(undefined), switchMap(() => this.block(this.api.dashboardStock())),
  ), { initialValue: loadingBlock });
  readonly hasOrders = computed(() => this.orders().data?.some(status => status.cantidad > 0));

  private block<T>(request: Observable<ApiResponse<T>>) {
    return request.pipe(
      map(({ data }) => ({ loading: false, error: null, data })),
      catchError((error: unknown) => of({ loading: false, error: this.errors.message(error), data: null })),
      startWith(loadingBlock),
    );
  }

  applyDates(event: SubmitEvent): void {
    event.preventDefault();
    const range = this.model();
    const error = optionalDateRangeError(range.fechaInicio, range.fechaFin);
    this.dateError.set(error);
    if (error) return;
    const queryParams = range.fechaInicio ? range : {};
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }

  clearDates(): void {
    this.model.set({ ...emptyRange });
    this.dateError.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  load(): void {
    this.reloadOrders();
    this.reloadPreventive();
    this.reloadStock();
  }

  reloadOrders(): void { this.refreshOrders.next(); }
  reloadPreventive(): void { this.refreshPreventive.next(); }
  reloadStock(): void { this.refreshStock.next(); }

  orderTone(status: DashboardOrderStatus): 'success' | 'warning' | 'danger' | 'neutral' {
    if (status.nombre === 'Completada') return 'success';
    if (['Rechazada', 'Cancelada'].includes(status.nombre)) return 'danger';
    if (['Aprobada', 'En Espera de Repuesto'].includes(status.nombre)) return 'warning';
    return 'neutral';
  }

  preventiveStatus(status: string): string {
    return status === 'VENCIDO' ? 'Vencido' : 'Próximo';
  }

  preventiveTone(status: string): 'warning' | 'danger' {
    return status === 'VENCIDO' ? 'danger' : 'warning';
  }
}
