export interface AuthUser {
  id: number;
  rolId: number;
  nombreCompleto: string;
  correo: string;
  rol: {
    id: number;
    nombre: string;
  };
}

export interface LoginResponse {
  token: string;
  tokenType: 'Bearer';
  expiresIn: number;
  usuario: AuthUser;
}
