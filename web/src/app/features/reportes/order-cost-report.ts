import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HttpErrorService } from '../../core/services/http-error.service';
import { OrderCostsReport } from '../../core/models/api';
import { ViewState } from '../../shared/components/view-state/view-state';
import { ReportApi } from './report-api';

@Component({
  selector: 'app-order-cost-report',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink, MatButtonModule, MatIconModule, ViewState],
  templateUrl: './order-cost-report.html',
  styleUrl: './order-cost-report.css',
})
export class OrderCostReport {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ReportApi);
  private readonly errors = inject(HttpErrorService);
  readonly report = signal<OrderCostsReport | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    const rawId = this.route.snapshot.paramMap.get('id') ?? '';
    const orderId = Number(rawId);
    this.error.set(null);
    if (!/^\d+$/.test(rawId) || !Number.isInteger(orderId) || orderId <= 0 || orderId > 2147483647) {
      this.error.set('El identificador de la orden no es válido.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.api.costsByOrder(orderId).subscribe({
      next: ({ data }) => {
        this.report.set(data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }

  comparisonTone(withinTolerance: boolean | null): 'success' | 'warning' | 'neutral' {
    if (withinTolerance === true) return 'success';
    if (withinTolerance === false) return 'warning';
    return 'neutral';
  }

  comparisonLabel(withinTolerance: boolean | null): string {
    if (withinTolerance === true) return 'Dentro del rango';
    if (withinTolerance === false) return 'Fuera del rango';
    return 'No calculable';
  }
}
