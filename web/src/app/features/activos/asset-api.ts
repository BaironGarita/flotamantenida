import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, AssetDetail, AssetPayload, NamedRecord, PaginatedResponse, Vehicle } from '../../core/models/api';

export interface AssetFilters {
  page?: number;
  categoriaId?: number;
  estadoActivoId?: number;
}

@Injectable({ providedIn: 'root' })
export class AssetApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/activo`;

  assets(filters: AssetFilters = {}) {
    const params: Record<string, string | number> = { page: filters.page ?? 1, limit: 6 };
    if (filters.categoriaId !== undefined) params['categoriaId'] = filters.categoriaId;
    if (filters.estadoActivoId !== undefined) params['estadoActivoId'] = filters.estadoActivoId;
    return this.http.get<PaginatedResponse<Vehicle>>(this.url, { params });
  }
  asset(id: number) {
    return this.http.get<ApiResponse<AssetDetail>>(`${this.url}/${id}`);
  }
  createAsset(asset: AssetPayload) {
    return this.http.post<ApiResponse<AssetDetail>>(this.url, asset);
  }
  updateAsset(id: number, asset: Partial<AssetPayload>) {
    return this.http.put<ApiResponse<AssetDetail>>(`${this.url}/${id}`, asset);
  }
  updateAssetState(id: number, estadoActivoId: number) {
    return this.http.put<ApiResponse<AssetDetail>>(`${this.url}/${id}/estado`, { estadoActivoId });
  }
  deleteAsset(id: number) {
    return this.http.put<ApiResponse<AssetDetail>>(`${this.url}/${id}/baja`, {});
  }
  uploadAssetImage(id: number, image: File) {
    const body = new FormData();
    body.append('image', image);
    return this.http.put<ApiResponse<AssetDetail>>(`${this.url}/${id}/imagen`, body);
  }
  assetStates() {
    return this.http.get<ApiResponse<NamedRecord[]>>(`${environment.apiUrl}/estadoActivo`);
  }
  models() {
    return this.http.get<ApiResponse<(NamedRecord & { marca?: NamedRecord })[]>>(`${environment.apiUrl}/modelo`);
  }
  fuelTypes() {
    return this.http.get<ApiResponse<NamedRecord[]>>(`${environment.apiUrl}/tipoCombustible`);
  }
  criticalityLevels() {
    return this.http.get<ApiResponse<NamedRecord[]>>(`${environment.apiUrl}/nivelCriticidad`);
  }
}
