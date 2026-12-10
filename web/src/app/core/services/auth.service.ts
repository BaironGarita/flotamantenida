import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api';
import { AuthUser, LoginResponse } from '../models/auth';

interface LoginCredentials {
  correo: string;
  contrasena: string;
}

interface StoredSession {
  token: string;
  usuario: AuthUser;
}

const SESSION_KEY = 'flota-mantenida.session';

function isValidToken(token: string): boolean {
  try {
    const payload = token.split('.')[1];
    if (!payload) return false;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as { exp?: unknown };
    return typeof claims.exp === 'number' && claims.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly browser = isPlatformBrowser(this.platformId);
  private readonly tokenState = signal<string | null>(null);
  readonly usuario = signal<AuthUser | null>(null);
  readonly esAdministrador = computed(() => this.usuario()?.rol.nombre === 'Administrador');
  readonly consultaCatalogos = computed(() => this.esAdministrador() || this.usuario()?.rol.nombre === 'Coordinador/Técnico');
  readonly autenticado = computed(() => {
    const token = this.tokenState();
    return token !== null && isValidToken(token) && this.usuario() !== null;
  });

  constructor() {
    if (!this.browser) return;
    const stored = sessionStorage.getItem(SESSION_KEY);
    if (!stored) return;
    try {
      const session = JSON.parse(stored) as StoredSession;
      if (session.token && session.usuario && isValidToken(session.token)) {
        this.tokenState.set(session.token);
        this.usuario.set(session.usuario);
        return;
      }
    } catch {
      // Discard malformed or expired browser session data.
    }
    sessionStorage.removeItem(SESSION_KEY);
  }

  login(credentials: LoginCredentials): Observable<ApiResponse<LoginResponse>> {
    return this.http.post<ApiResponse<LoginResponse>>(
      `${environment.apiUrl}/auth/login`,
      credentials,
    ).pipe(tap(({ data }) => this.setSession(data)));
  }

  accessToken(): string | null {
    return this.autenticado() ? this.tokenState() : null;
  }

  cerrarSesion(): void {
    this.tokenState.set(null);
    this.usuario.set(null);
    if (this.browser) sessionStorage.removeItem(SESSION_KEY);
  }

  private setSession(session: LoginResponse): void {
    const stored: StoredSession = { token: session.token, usuario: session.usuario };
    this.tokenState.set(session.token);
    this.usuario.set(session.usuario);
    if (this.browser) sessionStorage.setItem(SESSION_KEY, JSON.stringify(stored));
  }
}
