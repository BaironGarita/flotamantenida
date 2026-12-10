import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, Specialty } from '../../core/models/api';

@Injectable({ providedIn: 'root' })
export class SpecialtyApi {
  private readonly http = inject(HttpClient);
  specialties() {
    return this.http.get<ApiResponse<Specialty[]>>(`${environment.apiUrl}/especialidad`);
  }
  specialty(id: number) {
    return this.http.get<ApiResponse<Specialty>>(`${environment.apiUrl}/especialidad/${id}`);
  }
  createSpecialty(specialty: { nombre: string; descripcion?: string | null; activo?: boolean }) {
    return this.http.post<ApiResponse<Specialty>>(`${environment.apiUrl}/especialidad`, specialty);
  }
  updateSpecialty(
    id: number,
    specialty: Partial<{ nombre: string; descripcion: string | null; activo: boolean }>,
  ) {
    return this.http.put<ApiResponse<Specialty>>(
      `${environment.apiUrl}/especialidad/${id}`,
      specialty,
    );
  }
}
