import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, Technician, TechnicianSpecialty, NamedRecord } from '../../core/models/api';
import type { TechnicianPayload, TechnicianSpecialtyPayload } from '../../core/models/api-payloads';
import { SpecialtyApi } from '../especialidades/specialty-api';
@Injectable({ providedIn: 'root' })
export class TechnicianApi {
  private readonly http = inject(HttpClient);
  private readonly specialtyApi = inject(SpecialtyApi);
  specialties() {
    return this.specialtyApi.specialties();
  }
  technicians(filters: { especialidadId?: number; disponible?: boolean } = {}) {
    const params: Record<string, string | number | boolean> = {};
    if (filters.especialidadId !== undefined) params['especialidadId'] = filters.especialidadId;
    if (filters.disponible !== undefined) params['disponible'] = filters.disponible;
    return this.http.get<ApiResponse<Technician[]>>(`${environment.apiUrl}/tecnico`, { params });
  }
  technician(id: number) {
    return this.http.get<ApiResponse<Technician>>(`${environment.apiUrl}/tecnico/${id}`);
  }
  createTechnician(technician: TechnicianPayload) {
    return this.http.post<ApiResponse<Technician>>(`${environment.apiUrl}/tecnico`, technician);
  }
  updateTechnician(id: number, technician: Partial<TechnicianPayload>) {
    return this.http.put<ApiResponse<Technician>>(
      `${environment.apiUrl}/tecnico/${id}`,
      technician,
    );
  }
  certificationLevels() {
    return this.http.get<ApiResponse<NamedRecord[]>>(`${environment.apiUrl}/nivelCertificacion`);
  }
  associateTechnicianSpecialty(id: number, association: TechnicianSpecialtyPayload) {
    return this.http.post<ApiResponse<TechnicianSpecialty>>(
      `${environment.apiUrl}/tecnico/${id}/especialidades`,
      association,
    );
  }
  removeTechnicianSpecialty(id: number, specialtyId: number) {
    return this.http.delete<ApiResponse<unknown>>(
      `${environment.apiUrl}/tecnico/${id}/especialidades/${specialtyId}`,
    );
  }
}
