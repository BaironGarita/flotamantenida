import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  PreventiveAssetData,
  PreventiveEvaluation,
  PreventiveType,
  MaintenanceOrder,
  PreventiveReading,
} from '../../core/models/api';

@Injectable({ providedIn: 'root' })
export class PreventiveApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/preventivo`;

  types() {
    return this.http.get<ApiResponse<PreventiveType[]>>(`${this.url}/tipos`);
  }

  latestEvaluation() {
    return this.http.get<ApiResponse<PreventiveEvaluation | null>>(`${this.url}/ultima-evaluacion`);
  }

  evaluate() {
    return this.http.post<ApiResponse<PreventiveEvaluation>>(`${this.url}/evaluar`, {});
  }

  asset(assetId: number) {
    return this.http.get<ApiResponse<PreventiveAssetData>>(`${this.url}/activos/${assetId}`);
  }

  recordReading(assetId: number, kilometraje: number, fechaLectura: string) {
    return this.http.post<ApiResponse<PreventiveReading>>(
      `${this.url}/activos/${assetId}/lecturas`,
      { kilometraje, fechaLectura },
    );
  }

  createOrder(assetId: number, tipoMantenimientoId: number) {
    return this.http.post<ApiResponse<MaintenanceOrder | null>>(
      `${this.url}/activos/${assetId}/ordenes`,
      { tipoMantenimientoId },
    );
  }
}
