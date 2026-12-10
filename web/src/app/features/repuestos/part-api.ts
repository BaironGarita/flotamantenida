import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, Part, PartSupplier, NamedRecord } from '../../core/models/api';
import type { PartPayload, PartSupplierPayload } from '../../core/models/api-payloads';
import { SupplierApi } from '../proveedores/supplier-api';
@Injectable({ providedIn: 'root' })
export class PartApi {
  private readonly http = inject(HttpClient);
  private readonly supplierApi = inject(SupplierApi);
  suppliers() {
    return this.supplierApi.suppliers();
  }
  units() {
    return this.http.get<ApiResponse<(NamedRecord & { abreviatura?: string })[]>>(
      `${environment.apiUrl}/unidadMedida`,
    );
  }
  parts(stockBajo?: boolean) {
    const params: Record<string, boolean> = {};
    if (stockBajo !== undefined) params['stockBajo'] = stockBajo;
    return this.http.get<ApiResponse<Part[]>>(`${environment.apiUrl}/repuesto`, { params });
  }
  lowStockParts() {
    return this.http.get<ApiResponse<Part[]>>(`${environment.apiUrl}/repuesto/stock-bajo`);
  }
  part(id: number) {
    return this.http.get<ApiResponse<Part>>(`${environment.apiUrl}/repuesto/${id}`);
  }
  createPart(part: PartPayload) {
    return this.http.post<ApiResponse<Part>>(`${environment.apiUrl}/repuesto`, part);
  }
  updatePart(id: number, part: Partial<PartPayload>) {
    return this.http.put<ApiResponse<Part>>(`${environment.apiUrl}/repuesto/${id}`, part);
  }
  associatePartSupplier(id: number, relation: PartSupplierPayload) {
    return this.http.post<ApiResponse<PartSupplier>>(
      `${environment.apiUrl}/repuesto/${id}/proveedores`,
      relation,
    );
  }
  updatePartSupplier(
    id: number,
    supplierId: number,
    relation: Omit<PartSupplierPayload, 'proveedorId'>,
  ) {
    return this.http.put<ApiResponse<PartSupplier>>(
      `${environment.apiUrl}/repuesto/${id}/proveedores/${supplierId}`,
      relation,
    );
  }
}
