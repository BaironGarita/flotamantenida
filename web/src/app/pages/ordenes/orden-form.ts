import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, min, maxLength, submit, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { NamedRecord, Vehicle } from '../../core/models/api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { ViewState } from '../../shared/components/view-state/view-state';
import { NotificationService } from '../../shared/services/notification.service';
import { MaintenanceType, OrdenApi, OrderRequest } from './orden-api';

@Component({
  selector: 'app-orden-form',
  imports: [FormField, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    RouterLink, PageIntro, ViewState],
  templateUrl: './orden-form.html',
  styleUrl: './orden-pages.css',
})
export class OrdenForm {
  private readonly api = inject(OrdenApi);
  private readonly router = inject(Router);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  readonly assets = signal<Vehicle[]>([]);
  readonly types = signal<MaintenanceType[]>([]);
  readonly priorities = signal<NamedRecord[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly model = signal<OrderRequest>({ activoId: 0, tipoMantenimientoId: 0, prioridadId: 0, motivo: '' });
  readonly maintenanceOnly = computed(() =>
    this.assets().find(asset => asset.id === this.model().activoId)?.estadoActivo.id === 2,
  );
  readonly availableTypes = computed(() => this.types().filter(type =>
    type.activo && (!this.maintenanceOnly() || type.clase.nombre === 'Emergencia'),
  ));
  readonly ready = computed(() =>
    this.assets().length > 0 && this.types().length > 0 && this.priorities().length > 0,
  );
  readonly fields = form(this.model, path => {
    min(path.activoId, 1, { message: 'Seleccioná un activo.' });
    min(path.tipoMantenimientoId, 1, { message: 'Seleccioná un tipo de mantenimiento.' });
    min(path.prioridadId, 1, { message: 'Seleccioná una prioridad.' });
    validate(path.tipoMantenimientoId, ({ value }) =>
      value() > 0 && !this.availableTypes().some(type => type.id === value())
        ? { kind: 'type', message: 'Seleccioná un tipo permitido para el activo.' }
        : undefined,
    );
    maxLength(path.motivo, 500, { message: 'El motivo no puede superar 500 caracteres.' });
    validate(path.motivo, ({ value }) => value().trim().length < 10
      ? { kind: 'length', message: 'Ingresá un motivo de al menos 10 caracteres.' }
      : undefined);
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const [assets, types, priorities] = await Promise.all([
        this.api.assets(), firstValueFrom(this.api.types()), firstValueFrom(this.api.priorities()),
      ]);
      this.assets.set(assets.filter(asset => asset.estadoActivo.id !== 4));
      this.types.set(types.data.filter(type => type.activo));
      this.priorities.set(priorities.data);
    } catch (error) {
      this.loadError.set(this.errors.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.loading() || !this.ready()) return;
    this.saveError.set(null);
    await submit(this.fields, async () => {
      this.saving.set(true);
      try {
        const body = this.model();
        const { data } = await firstValueFrom(this.api.create({ ...body, motivo: body.motivo.trim() }));
        this.notifications.success(`Solicitud ${data.codigo} registrada.`);
        await this.router.navigate(['/ordenes', data.id], { replaceUrl: true });
      } catch (error) {
        this.saveError.set(this.errors.message(error));
      } finally {
        this.saving.set(false);
      }
    });
  }
}
