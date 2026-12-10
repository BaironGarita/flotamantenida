import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, MaintenanceOrder, NamedRecord, PaginatedResponse, PublicUser, Vehicle } from '../../core/models/api';

export interface OrderRequest {
  activoId: number;
  tipoMantenimientoId: number;
  prioridadId: number;
  motivo: string;
}

export interface OrderFilters {
  estadoOrdenId: string;
  tipoMantenimientoId: string;
  prioridadId: string;
  activoId: string;
  fechaInicio: string;
  fechaFin: string;
}

interface TransitionObservation {
  observacion?: string;
}

export interface OrderTransitionBodies {
  diagnosticar: TransitionObservation & { diagnostico: string; prioridadId: number };
  aprobar: TransitionObservation & { fechaProgramada: string };
  rechazar: TransitionObservation;
  iniciar: TransitionObservation;
  reanudar: TransitionObservation;
  completar: TransitionObservation;
  cancelar: { observacion: string };
}

export type OrderTransition = Exclude<keyof OrderTransitionBodies, 'reanudar'>;

export interface MaintenanceType extends NamedRecord {
  activo: boolean;
  clase: NamedRecord;
  especialidad: NamedRecord;
}

export interface OrderAssignment {
  tecnico: { id: number; nombreCompleto: string };
  fechaAsignacion: string;
  horasTrabajadas: string;
  tarifaHoraAplicada: string;
  costoManoObra: string;
}

export interface OrderSupplier {
  proveedorId: number;
  proveedor: NamedRecord;
  precio: string;
  tiempoEntregaDias: number;
  recomendado: boolean;
}

export interface PendingStock {
  repuesto: NamedRecord & { codigo: string; stockActual: number; activo: boolean };
  cantidad: number;
  disponible: boolean;
}

export interface OrderDetail extends MaintenanceOrder {
  activo: Vehicle;
  tipoMantenimiento: MaintenanceType;
  motivo: string;
  diagnostico: string | null;
  kilometrajeAlSolicitar: number;
  fechaProgramada: string | null;
  fechaInicio: string | null;
  fechaCierre: string | null;
  costoTotal: string;
  costoAcumulado?: string;
  resumenEjecucion: { horasTrabajadas: string; costoManoObra: string; costoRepuestos: string };
  historial: {
    id: number;
    fechaCambio: string;
    estadoAnterior: NamedRecord | null;
    estadoNuevo: NamedRecord;
    usuario: PublicUser;
    observacion: string | null;
  }[];
  tecnicos: OrderAssignment[];
  repuestos: {
    id: number;
    repuesto: NamedRecord & { codigo: string };
    proveedor: NamedRecord;
    cantidad: number;
    costoUnitario: string;
    subtotal: string;
    pendiente: boolean;
  }[];
}

@Injectable({ providedIn: 'root' })
export class OrdenApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;
  private readonly url = `${this.base}/orden`;

  list(filters: OrderFilters, page: number) {
    const params: Record<string, string | number> = { page };
    for (const [name, value] of Object.entries(filters)) {
      if (value) params[name] = value;
    }
    return this.http.get<PaginatedResponse<MaintenanceOrder>>(this.url, { params });
  }

  states() {
    return this.http.get<ApiResponse<NamedRecord[]>>(`${this.base}/estadoOrden`);
  }

  create(body: OrderRequest) {
    return this.http.post<ApiResponse<OrderDetail>>(this.url, body);
  }

  detail(id: number) {
    return this.http.get<ApiResponse<OrderDetail>>(`${this.url}/${id}`);
  }

  transition<Action extends keyof OrderTransitionBodies>(id: number, action: Action, body: OrderTransitionBodies[Action]) {
    return this.http.post<ApiResponse<OrderDetail>>(`${this.url}/${id}/${action}`, body);
  }

  eligibleTechnicians(id: number) {
    return this.http.get<ApiResponse<OrderAssignment['tecnico'][]>>(`${this.url}/${id}/tecnicos/elegibles`);
  }

  assignTechnician(id: number, tecnicoId: number, fechaAsignacion: string) {
    return this.http.post<ApiResponse<OrderDetail>>(`${this.url}/${id}/tecnicos`, { tecnicoId, fechaAsignacion });
  }

  recordHours(id: number, tecnicoId: number, horasTrabajadas: number) {
    return this.http.post<ApiResponse<OrderDetail>>(`${this.url}/${id}/tecnicos/${tecnicoId}/horas`, { horasTrabajadas });
  }

  suppliersForPart(id: number, partId: number) {
    return this.http.get<ApiResponse<OrderSupplier[]>>(`${this.url}/${id}/repuestos/${partId}/proveedores`);
  }

  recordPart(id: number, repuestoId: number, proveedorId: number, cantidad: number) {
    return this.http.post<ApiResponse<OrderDetail>>(`${this.url}/${id}/repuestos`, { repuestoId, proveedorId, cantidad });
  }

  pendingStock(id: number) {
    return this.http.get<ApiResponse<PendingStock[]>>(`${this.url}/${id}/repuestos-pendientes`);
  }

  types() {
    return this.http.get<ApiResponse<MaintenanceType[]>>(`${this.base}/tipoMantenimiento`);
  }

  priorities() {
    return this.http.get<ApiResponse<NamedRecord[]>>(`${this.base}/prioridad`);
  }

  async assets(): Promise<Vehicle[]> {
    const assets: Vehicle[] = [];
    let page = 1;
    while (true) {
      const response = await firstValueFrom(this.http.get<PaginatedResponse<Vehicle>>(
        `${this.base}/activo`, { params: { page, limit: 100 } },
      ));
      assets.push(...response.data);
      if (!response.meta.hasNextPage) return assets;
      page++;
    }
  }
}
