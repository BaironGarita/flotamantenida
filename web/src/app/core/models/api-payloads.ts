// Datos enviados a la API; los campos calculados pertenecen solo a las respuestas.
export interface CategoryPayload {
  nombre: string;
  descripcion: string;
  intervaloKm: number;
  porcentajeAviso: number;
  variablePreventiva?: 'kilometraje';
  activo?: boolean;
}
export interface TechnicianPayload {
  identificacion: string;
  nombreCompleto: string;
  telefono: string;
  correo: string;
  tarifaHora: number;
  disponible?: boolean;
  activo?: boolean;
}
export interface TechnicianSpecialtyPayload {
  especialidadId: number;
  nivelCertificacionId: number;
  fechaCertificacion: string;
}
export interface PartPayload {
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  unidadMedidaId: number;
  stockActual?: number;
  stockMinimo?: number;
  activo?: boolean;
}
export interface SupplierPayload {
  cedulaJuridica: string;
  nombre: string;
  contacto: string;
  telefono: string;
  correo: string;
  direccion: string;
  condicionesGenerales: string;
  activo?: boolean;
}
export interface PartSupplierPayload {
  proveedorId: number;
  precio: number;
  tiempoEntregaDias: number;
}
