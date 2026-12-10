import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, AssetCategory } from '../../core/models/api';
import { CategoryPayload } from '../../core/models/api-payloads';

@Injectable({ providedIn: 'root' })
export class CategoryApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/categoriaActivo`;

  categories() {
    return this.http.get<ApiResponse<AssetCategory[]>>(this.url);
  }
  category(id: number) {
    return this.http.get<ApiResponse<AssetCategory>>(`${this.url}/${id}`);
  }
  createCategory(category: CategoryPayload) {
    return this.http.post<ApiResponse<AssetCategory>>(this.url, category);
  }
  updateCategory(id: number, category: Partial<CategoryPayload>) {
    return this.http.put<ApiResponse<AssetCategory>>(`${this.url}/${id}`, category);
  }
  deleteCategory(id: number) {
    return this.http.delete<ApiResponse<AssetCategory>>(`${this.url}/${id}`);
  }
}
