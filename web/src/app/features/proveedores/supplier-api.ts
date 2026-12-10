import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, Supplier } from '../../core/models/api';
import type { SupplierPayload } from '../../core/models/api-payloads';

@Injectable({ providedIn: 'root' })
export class SupplierApi {
  private readonly http = inject(HttpClient);
  suppliers() {
    return this.http.get<ApiResponse<Supplier[]>>(`${environment.apiUrl}/proveedor`);
  }
  supplier(id: number) {
    return this.http.get<ApiResponse<Supplier>>(`${environment.apiUrl}/proveedor/${id}`);
  }
  createSupplier(supplier: SupplierPayload) {
    return this.http.post<ApiResponse<Supplier>>(`${environment.apiUrl}/proveedor`, supplier);
  }
  updateSupplier(id: number, supplier: Partial<SupplierPayload>) {
    return this.http.put<ApiResponse<Supplier>>(`${environment.apiUrl}/proveedor/${id}`, supplier);
  }
}
