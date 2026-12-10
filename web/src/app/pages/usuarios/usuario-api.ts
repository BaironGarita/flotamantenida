import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse, NamedRecord, PublicUser } from '../../core/models/api';

export interface CreateUserPayload {
  nombreCompleto: string;
  correo: string;
  rolId: number;
  contrasena: string;
}

export interface UpdateUserPayload {
  nombreCompleto?: string;
  rolId?: number;
  contrasena?: string;
}

@Injectable({ providedIn: 'root' })
export class UsuarioApi {
  private readonly http = inject(HttpClient);
  private readonly usersUrl = `${environment.apiUrl}/usuario`;
  private readonly rolesUrl = `${environment.apiUrl}/rol`;

  users() {
    return this.http.get<ApiResponse<PublicUser[]>>(this.usersUrl);
  }

  user(id: number) {
    return this.http.get<ApiResponse<PublicUser>>(`${this.usersUrl}/${id}`);
  }

  roles() {
    return this.http.get<ApiResponse<NamedRecord[]>>(this.rolesUrl);
  }

  createUser(payload: CreateUserPayload) {
    return this.http.post<ApiResponse<PublicUser>>(this.usersUrl, payload);
  }

  updateUser(id: number, payload: UpdateUserPayload) {
    return this.http.put<ApiResponse<PublicUser>>(`${this.usersUrl}/${id}`, payload);
  }

  setUserActive(id: number, activo: boolean) {
    return this.http.patch<ApiResponse<PublicUser>>(`${this.usersUrl}/${id}/estado`, { activo });
  }
}
