import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiResponse, PublicUser } from '../models/api';
import { environment } from '../../../environments/environment';

// Consultas heredadas de pantallas adicionales; los catálogos tienen servicios por módulo.
@Injectable({ providedIn: 'root' })
export class FlotaApi {
  private readonly http = inject(HttpClient);
  users() {
    return this.http.get<ApiResponse<PublicUser[]>>(`${environment.apiUrl}/usuario`);
  }
}
