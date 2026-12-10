export interface ApiResponse<T> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
}
export interface ApiValidationError {
  field: string;
  message: string;
}
export interface ApiError {
  success: false;
  statusCode: number;
  error: string;
  message: string;
  timestamp: string;
  path: string;
  validationErrors?: ApiValidationError[];
}
export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: PaginationMeta;
}
export interface NamedRecord {
  id: number;
  nombre: string;
}
export interface Vehicle {
  id: number;
  codigo: string;
  nombre: string;
  placa: string;
  anio: number;
  kilometrajeActual: number;
  imagenUrl: string | null;
  categoria: AssetCategory;
  estadoActivo: NamedRecord;
  modelo: NamedRecord & { marca: NamedRecord };
  antiguedadAnios?: number;
  cantidadOrdenes?: number;
  estadoPreventivo?: PreventiveState;
}
export interface AssetOrder {
  id: number;
  codigo?: string;
  fechaSolicitud?: string;
  tipoMantenimiento?: NamedRecord;
  prioridad?: NamedRecord | null;
  estadoOrden?: NamedRecord;
}
export interface AssetStateChange {
  id: number;
  fechaCambio: string;
  estadoAnterior: NamedRecord | null;
  estadoNuevo: NamedRecord;
  usuario: Pick<PublicUser, 'nombreCompleto' | 'rol'>;
  observacion: string | null;
  orden: Pick<MaintenanceOrder, 'id' | 'codigo'> | null;
}
export interface AssetDetail extends Vehicle {
  descripcion?: string | null;
  modeloId?: number;
  tipoCombustibleId?: number;
  categoriaId?: number;
  nivelCriticidadId?: number;
  estadoActivoId?: number;
  kilometrajeBasePreventivo?: number;
  fechaAdquisicion?: string;
  valorReferencia?: string;
  kilometrajeRegistro?: number;
  antiguedadAnios?: number;
  cantidadOrdenes?: number;
  tipoCombustible?: NamedRecord;
  nivelCriticidad?: NamedRecord;
  ordenes?: AssetOrder[];
  historial?: AssetStateChange[];
}
export interface AssetPayload {
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  placa: string;
  modeloId: number;
  anio: number;
  tipoCombustibleId: number;
  categoriaId: number;
  nivelCriticidadId: number;
  estadoActivoId?: number;
  fechaAdquisicion: string;
  valorReferencia: number;
  kilometrajeRegistro: number;
  kilometrajeActual: number;
  imagenUrl?: string | null;
}
export interface MaintenanceOrder {
  id: number;
  codigo: string;
  fechaSolicitud: string;
  activo: Pick<Vehicle, 'id' | 'codigo' | 'nombre'>;
  estadoOrden: NamedRecord;
  tipoMantenimiento: NamedRecord;
  prioridad: NamedRecord | null;
  diasTranscurridos?: number;
  usuarioSolicitante: PublicUser;
}
export interface PublicUser {
  id: number;
  rolId: number;
  nombreCompleto: string;
  correo: string;
  activo: boolean;
  fechaCreacion: string;
  ultimoAcceso: string | null;
  rol: NamedRecord;
}
export interface CategoryAsset {
  id: number;
  codigo?: string;
  nombre?: string;
  estadoActivo?: NamedRecord;
}
export interface AssetCategory {
  id: number;
  nombre: string;
  descripcion: string | null;
  intervaloKm: number;
  margenAlertaKm: number;
  porcentajeAviso: number;
  variablePreventiva?: 'kilometraje';
  unidadPreventiva?: string;
  activo: boolean;
  cantidadActivos: number;
  activos?: CategoryAsset[];
}

export type PreventiveState = 'SIN_LECTURAS' | 'AL_DIA' | 'PROXIMO' | 'VENCIDO';
export interface PreventiveReading {
  id: number;
  activoId: number;
  kilometraje: number;
  fechaLectura: string;
  usuario?: Pick<PublicUser, 'id' | 'nombreCompleto'>;
}
export interface PreventiveOrderLink {
  id: number;
  codigo: string;
  estadoOrdenId: number;
}
export interface PreventiveResult {
  id: number;
  activo: Pick<AssetDetail, 'id' | 'codigo' | 'nombre' | 'kilometrajeActual' | 'estadoActivo' | 'categoria'>;
  estado: PreventiveState;
  kilometrajeActual: number | null;
  kilometrajeBase: number;
  usoAcumuladoKm: number | null;
  umbralKm: number;
  porcentajeUso: number | null;
  porcentajeAviso: number;
  lectura: PreventiveReading | null;
  ultimaLectura: PreventiveReading | null;
  necesitaEvaluacion: boolean;
  ordenPreventivaAbierta: PreventiveOrderLink | null;
  sugerenciaOrden: { prioridadId: number; prioridad: string; motivo: string } | null;
}
export interface PreventiveEvaluation {
  id: number;
  ejecutadaEn: string;
  usuario: Pick<PublicUser, 'id' | 'nombreCompleto'>;
  resumen: Record<PreventiveState, number>;
  resultados: PreventiveResult[];
}
export interface PreventiveAssetData {
  activo: Pick<AssetDetail, 'id' | 'codigo' | 'nombre' | 'estadoActivoId' | 'kilometrajeActual' | 'kilometrajeBasePreventivo' | 'categoria' | 'estadoActivo'>;
  ultimaLectura: PreventiveReading | null;
  lecturas: PreventiveReading[];
  estadoActual: Pick<PreventiveResult, 'estado' | 'kilometrajeActual' | 'kilometrajeBase' | 'usoAcumuladoKm' | 'umbralKm' | 'porcentajeUso' | 'porcentajeAviso'>;
  reinicioPorCierre: (Pick<PreventiveResult, 'estado' | 'kilometrajeActual' | 'kilometrajeBase' | 'usoAcumuladoKm' | 'umbralKm' | 'porcentajeAviso' | 'necesitaEvaluacion'> & { fechaCierre: string }) | null;
  ultimaEvaluacion: (PreventiveResult & { ejecutadaEn: string }) | null;
  ordenPreventivaAbierta: (PreventiveOrderLink & { estadoOrden: NamedRecord }) | null;
}
export interface PreventiveType extends NamedRecord {
  especialidad: NamedRecord;
}

export interface TechnicianSpecialty {
  tecnicoId: number;
  especialidadId: number;
  nivelCertificacionId: number;
  fechaCertificacion: string;
  antiguedadAnios?: number;
  tecnico?: Technician;
  especialidad?: Specialty;
  nivelCertificacion?: NamedRecord;
}

export interface Specialty {
  id: number;
  nombre: string;
  descripcion?: string | null;
  activo?: boolean;
  cantidadTecnicos?: number;
  tecnicos?: TechnicianSpecialty[];
}

export interface Technician {
  id: number;
  identificacion: string;
  nombreCompleto: string;
  telefono: string;
  correo: string;
  tarifaHora: string | number;
  disponible: boolean;
  activo: boolean;
  cantidadEspecialidades?: number;
  especialidades?: TechnicianSpecialty[];
}

export interface PartSupplier {
  repuestoId: number;
  proveedorId: number;
  precio: string | number;
  tiempoEntregaDias: number;
  proveedor?: Supplier;
  repuesto?: Part;
}

export interface Part {
  id: number;
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  unidadMedidaId?: number;
  stockActual?: number;
  stockMinimo?: number;
  activo?: boolean;
  stockBajo?: boolean;
  faltanteStock?: number;
  cantidadProveedores?: number;
  unidadMedida?: NamedRecord & { abreviatura?: string };
  proveedores?: PartSupplier[];
}

export interface Supplier {
  id: number;
  cedulaJuridica: string;
  nombre: string;
  contacto: string;
  telefono: string;
  correo: string;
  direccion: string;
  condicionesGenerales?: string | null;
  activo?: boolean;
  repuestos?: PartSupplier[];
}

export interface DashboardOrderStatus {
  id: number;
  nombre: string;
  cantidad: number;
  costoTotal: string;
}

export interface DashboardPreventiveAlert {
  activo: Pick<AssetDetail, 'id' | 'codigo' | 'nombre' | 'categoria'>;
  estado: Extract<PreventiveState, 'PROXIMO' | 'VENCIDO'>;
  kilometrajeActual: number | null;
  kilometrajeBase: number;
  umbralKm: number;
  usoAcumuladoKm: number | null;
  porcentajeUso: number | null;
  porcentajeAviso: number;
  necesitaEvaluacion: boolean;
  ordenPreventivaAbierta: PreventiveOrderLink | null;
}

export interface DashboardStockAlert {
  id: number;
  codigo: string;
  nombre: string;
  stockActual: number;
  stockMinimo: number;
  faltanteStock: number;
  unidadMedida: NamedRecord & { abreviatura: string };
  proveedorRecomendado: {
    id: number;
    nombre: string;
    precio: string | number;
    tiempoEntregaDias: number;
    puntajeProveedor: number;
  } | null;
}

export interface OperationsDashboardData {
  ordenesPorEstado: DashboardOrderStatus[];
  evaluacionPreventiva: {
    ejecutadaEn: string;
    alertas: DashboardPreventiveAlert[];
  } | null;
  alertasStock: DashboardStockAlert[];
}

export interface OrderCostsReport {
  orden: {
    id: number;
    codigo: string;
    activo: Pick<AssetDetail, 'id' | 'codigo' | 'nombre'>;
    estadoOrden: NamedRecord;
    tipoMantenimiento: NamedRecord;
    prioridad: NamedRecord | null;
    fechaSolicitud: string;
    fechaCierre: string | null;
  };
  resumen: {
    costoRepuestosUtilizados: string;
    costoRepuestosPendientes: string;
    costoManoObra: string;
    costoActual: string;
    costoProyectado: string;
    proporciones: {
      repuestos: number;
      manoObra: number;
    };
  };
  repuestosUtilizados: OrderCostPart[];
  repuestosPendientes: OrderCostPart[];
  manoObra: {
    tecnico: Pick<Technician, 'id' | 'nombreCompleto'>;
    horasTrabajadas: string;
    tarifaHoraAplicada: string;
    costo: string;
  }[];
  comparacion: {
    cantidadOrdenes: number;
    costoPromedio: string | null;
    diferenciaPorcentual: number | null;
    dentroTolerancia: boolean | null;
    toleranciaPorcentaje: number;
  };
}

export interface OrderCostPart {
  id: number;
  repuesto: Pick<Part, 'id' | 'codigo' | 'nombre' | 'unidadMedida'>;
  proveedor: Pick<Supplier, 'id' | 'nombre'>;
  cantidad: number;
  costoUnitario: string;
  subtotal: string;
  fechaRegistro: string;
}
