import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, OperationsDashboardData, OrderCostsReport } from '../../core/models/api';

export interface ReportDateRange {
  fechaInicio: string;
  fechaFin: string;
}

@Injectable({ providedIn: 'root' })
export class ReportApi {
  private readonly http = inject(HttpClient);

  costsByCategory(range: ReportDateRange) {
    return this.http.get(`${environment.apiUrl}/reportes/costos-categoria/excel`, {
      params: { fechaInicio: range.fechaInicio, fechaFin: range.fechaFin },
      responseType: 'blob',
    });
  }

  dashboardOrders(range?: ReportDateRange) {
    return this.http.get<ApiResponse<OperationsDashboardData['ordenesPorEstado']>>(
      `${environment.apiUrl}/reportes/dashboard/ordenes`,
      range ? { params: { ...range } } : {},
    );
  }

  dashboardPreventive() {
    return this.http.get<ApiResponse<OperationsDashboardData['evaluacionPreventiva']>>(
      `${environment.apiUrl}/reportes/dashboard/preventivo`,
    );
  }

  dashboardStock() {
    return this.http.get<ApiResponse<OperationsDashboardData['alertasStock']>>(
      `${environment.apiUrl}/reportes/dashboard/stock`,
    );
  }

  costsByOrder(orderId: number) {
    return this.http.get<ApiResponse<OrderCostsReport>>(
      `${environment.apiUrl}/reportes/ordenes/${orderId}/costos`,
    );
  }
}
