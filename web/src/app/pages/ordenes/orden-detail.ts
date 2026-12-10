import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, combineLatest, map, startWith, switchMap, tap } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { HttpErrorService } from '../../core/services/http-error.service';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { ViewState } from '../../shared/components/view-state/view-state';
import { NotificationService } from '../../shared/services/notification.service';
import { OrdenApi, OrderDetail, OrderTransition } from './orden-api';
import { orderStateTone } from './order-state';
import { OrderTransitionDialog, OrderTransitionDialogData, transitionLabels } from './order-transition-dialog';
import { ExecutionDialogData, OrderExecutionDialog } from './order-execution-dialog';

const transitionMessages: Record<OrderTransition, string> = {
  diagnosticar: 'Diagnóstico guardado.',
  aprobar: 'Orden aprobada.',
  rechazar: 'Orden rechazada.',
  iniciar: 'Ejecución iniciada.',
  completar: 'Orden completada.',
  cancelar: 'Orden cancelada.',
};

@Component({
  selector: 'app-orden-detail',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, MatButtonModule, RouterLink, PageIntro, StatusBadge, ViewState],
  templateUrl: './orden-detail.html',
  styleUrl: './orden-pages.css',
})
export class OrdenDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(OrdenApi);
  private readonly errors = inject(HttpErrorService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationService);
  private readonly reload = new Subject<void>();
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly tone = orderStateTone;
  readonly transitionLabels = transitionLabels;
  private readonly coordinator = computed(() => this.auth.usuario()?.rol.nombre === 'Coordinador/Técnico');
  readonly canViewCosts = computed(() => ['Administrador', 'Coordinador/Técnico'].includes(this.auth.usuario()?.rol.nombre ?? ''));
  readonly order = toSignal(combineLatest([this.route.paramMap, this.reload.pipe(startWith(undefined))]).pipe(
    switchMap(([params]) => {
      const id = Number(params.get('id'));
      this.loading.set(true);
      this.error.set(null);
      if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        this.loading.set(false);
        this.error.set('El identificador de la orden no es válido.');
        return EMPTY;
      }
      return this.api.detail(id).pipe(
        map(response => response.data),
        tap(() => this.loading.set(false)),
        catchError(error => {
          this.error.set(this.errors.message(error));
          this.loading.set(false);
          return EMPTY;
        }),
      );
    }),
    takeUntilDestroyed(),
  ));
  readonly actions = computed<OrderTransition[]>(() => {
    const state = this.order()?.estadoOrden.id;
    const role = this.auth.usuario()?.rol.nombre;
    if (state === undefined || ![1, 2, 3, 5, 6].includes(state)
        || (role !== 'Administrador' && role !== 'Coordinador/Técnico')) {
      return [];
    }
    const actions: OrderTransition[] = [];
    if (role === 'Coordinador/Técnico') {
      if (state === 1) actions.push('diagnosticar');
      if (state === 3) actions.push('iniciar');
      if (state === 5) actions.push('completar');
    } else if (state === 2) {
      actions.push('aprobar', 'rechazar');
    }
    actions.push('cancelar');
    return actions;
  });
  readonly completionBlockers = computed(() => {
    const order = this.order();
    if (!order || !this.actions().includes('completar')) return [];
    const blockers: string[] = [];
    if (!order.tecnicos.some(assignment => Number(assignment.horasTrabajadas) > 0)) {
      blockers.push('Registrá horas para al menos un técnico.');
    }
    if (order.repuestos.some(part => part.pendiente)) {
      blockers.push('Resolvé los repuestos pendientes.');
    }
    return blockers;
  });
  readonly canRecordExecution = computed(() => this.coordinator() && this.order()?.estadoOrden.id === 5);
  readonly canResume = computed(() => this.coordinator() && this.order()?.estadoOrden.id === 6);
  readonly steps = computed(() => {
    const order = this.order();
    if (!order) return [];
    const visited = new Set(order.historial.map(event => event.estadoNuevo.id));
    const steps = [
      { id: 1, name: 'Solicitada' }, { id: 2, name: 'Diagnosticada' },
      { id: 3, name: 'Aprobada' }, { id: 5, name: 'En Ejecución' }, { id: 7, name: 'Completada' },
    ];
    if (order.estadoOrden.id === 4 || order.estadoOrden.id === 8) {
      return [...steps.filter(step => visited.has(step.id)),
        { id: order.estadoOrden.id, name: order.estadoOrden.nombre }];
    }
    if (order.estadoOrden.id === 6) steps.splice(4, 0, { id: 6, name: 'En Espera de Repuesto' });
    return steps;
  });

  load(): void {
    this.reload.next();
  }

  openTransition(action: OrderTransition): void {
    const order = this.order();
    if (!order || !this.actions().includes(action)
        || (action === 'completar' && this.completionBlockers().length > 0)) return;
    this.dialog.open<OrderTransitionDialog, OrderTransitionDialogData, boolean>(
      OrderTransitionDialog,
      { data: { action, order }, width: '540px', maxWidth: 'calc(100vw - 32px)' },
    ).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(saved => {
      if (!saved) return;
      this.notifications.success(transitionMessages[action]);
      if (this.order()?.id === order.id) this.load();
    });
  }

  openExecution(task: ExecutionDialogData['task']): void {
    const order = this.order();
    const allowed = task.kind === 'resume' ? this.canResume() : this.canRecordExecution();
    if (!order || !allowed) return;
    this.dialog.open<OrderExecutionDialog, ExecutionDialogData, OrderDetail>(
      OrderExecutionDialog,
      { data: { task, order }, width: '620px', maxWidth: 'calc(100vw - 32px)' },
    ).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(updated => {
      if (!updated) return;
      const messages = {
        technician: 'Técnico asignado.',
        hours: 'Horas registradas.',
        part: updated.estadoOrden.id === 6
          ? 'Repuesto pendiente. La orden quedó En Espera de Repuesto por stock insuficiente.'
          : 'Repuesto registrado y stock actualizado.',
        resume: 'Ejecución reanudada. El stock y los repuestos pendientes se actualizaron.',
      };
      this.notifications.success(messages[task.kind]);
      if (this.order()?.id === order.id) this.load();
    });
  }
}
