import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  FormField,
  disabled,
  form,
  max,
  maxLength,
  min,
  minLength,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { firstValueFrom, forkJoin } from 'rxjs';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { AssetApi } from './asset-api';
import { CategoryApi } from '../categorias/category-api';
import { ImageService } from '../../core/services/image.service';
import { AuthenticatedImageDirective } from '../../core/directives/authenticated-image.directive';
import { HttpErrorService } from '../../core/services/http-error.service';
import { NotificationService } from '../../shared/services/notification.service';
import { AssetPayload, AssetCategory, NamedRecord } from '../../core/models/api';
import { nonFutureDateIssue } from '../../shared/form-validation';

interface AssetFormModel extends AssetPayload {
  descripcion: string;
}

@Component({
  selector: 'app-asset-form',
  imports: [
    RouterLink,
    FormField,
    AuthenticatedImageDirective,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PageIntro,
  ],
  templateUrl: './asset-form.html',
  styleUrl: './asset-form.css',
})
export class AssetForm implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(AssetApi);
  private readonly categoryApi = inject(CategoryApi);
  private readonly images = inject(ImageService);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  readonly editingId = this.route.snapshot.paramMap.has('id')
    ? Number(this.route.snapshot.paramMap.get('id'))
    : null;
  readonly editing = this.editingId !== null;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly categories = signal<AssetCategory[]>([]);
  readonly models = signal<(NamedRecord & { marca?: NamedRecord })[]>([]);
  readonly fuels = signal<NamedRecord[]>([]);
  readonly criticalities = signal<NamedRecord[]>([]);
  readonly savedId = signal<number | null>(null);
  readonly imageError = signal<string | null>(null);
  readonly imagePreview = signal<string | null>(null);
  readonly currentImage = signal<string | null>(null);
  private selectedImage: File | null = null;
  readonly model = signal<AssetFormModel>({
    codigo: '',
    nombre: '',
    descripcion: '',
    placa: '',
    modeloId: 0,
    anio: new Date().getFullYear(),
    tipoCombustibleId: 0,
    categoriaId: 0,
    nivelCriticidadId: 0,
    fechaAdquisicion: '',
    valorReferencia: 0,
    kilometrajeRegistro: 0,
    kilometrajeActual: 0,
  });
  readonly availableCategories = computed(() =>
    this.categories().filter((item) => item.activo || item.id === this.model().categoriaId),
  );
  readonly serverErrors = computed(() =>
    Object.entries(this.fieldErrors()).map(([field, message]) => ({
      field,
      label:
        (
          {
            codigo: 'Código',
            placa: 'Placa',
            nombre: 'Nombre',
            descripcion: 'Descripción',
            modeloId: 'Modelo',
            anio: 'Año',
            tipoCombustibleId: 'Combustible',
            categoriaId: 'Categoría',
            nivelCriticidadId: 'Criticidad',
            fechaAdquisicion: 'Fecha de adquisición',
            valorReferencia: 'Valor de referencia',
            kilometrajeRegistro: 'Kilometraje de registro',
            kilometrajeActual: 'Kilometraje actual',
            imagenUrl: 'Imagen',
            body: 'Formulario',
          } as Record<string, string>
        )[field] ?? 'Formulario',
      message,
    })),
  );
  readonly assetForm = form(this.model, (path) => {
    required(path.codigo, { message: 'El código es obligatorio.' });
    disabled(path.codigo, { when: () => this.editing });
    validate(path.codigo, ({ value }) =>
      /^[A-Z]{2,5}-\d{4}$/.test(value().trim())
        ? undefined
        : {
            kind: 'pattern',
            message: 'Use de 2 a 5 letras mayúsculas, guion y 4 números. Ejemplo: PRU-9001.',
          },
    );
    required(path.nombre, { message: 'El nombre es obligatorio.' });
    minLength(path.nombre, 3, { message: 'Ingrese al menos 3 caracteres.' });
    maxLength(path.nombre, 100, { message: 'Máximo 100 caracteres.' });
    validate(path.nombre, ({ value }) =>
      value().trim().length < 3
        ? { kind: 'trimmed', message: 'Ingrese al menos 3 caracteres distintos de espacios.' }
        : undefined,
    );
    maxLength(path.descripcion, 500, { message: 'Máximo 500 caracteres.' });
    validate(path.descripcion, ({ value }) =>
      value().trim().length > 0 && value().trim().length < 10
        ? { kind: 'length', message: 'Escriba al menos 10 caracteres o deje la descripción vacía.' }
        : undefined,
    );
    required(path.placa, { message: 'La placa es obligatoria.' });
    minLength(path.placa, 3, { message: 'Ingrese al menos 3 caracteres.' });
    maxLength(path.placa, 20, { message: 'Máximo 20 caracteres.' });
    validate(path.placa, ({ value }) =>
      value().trim().length < 3
        ? { kind: 'trimmed', message: 'Ingrese una placa válida de al menos 3 caracteres.' }
        : undefined,
    );
    min(path.modeloId, 1, { message: 'Seleccione un modelo.' });
    min(path.tipoCombustibleId, 1, { message: 'Seleccione un combustible.' });
    min(path.categoriaId, 1, { message: 'Seleccione una categoría.' });
    min(path.nivelCriticidadId, 1, { message: 'Seleccione la criticidad.' });
    min(path.anio, 1900, { message: 'El año mínimo es 1900.' });
    max(path.anio, new Date().getFullYear() + 1, {
      message: 'El año no puede superar el próximo año.',
    });
    validate(path.anio, ({ value }) =>
      !Number.isInteger(value())
        ? { kind: 'integer', message: 'Ingrese un año entero.' }
        : undefined,
    );
    min(path.valorReferencia, 0, { message: 'No puede ser negativo.' });
    max(path.valorReferencia, 999999999999.99, { message: 'El valor supera el máximo permitido.' });
    validate(path.valorReferencia, ({ value }) =>
      !Number.isFinite(value()) || Number(value().toFixed(2)) !== value()
        ? { kind: 'decimal', message: 'Ingrese un monto con máximo dos decimales.' }
        : undefined,
    );
    min(path.kilometrajeRegistro, 0, { message: 'No puede ser negativo.' });
    max(path.kilometrajeRegistro, 4294967295, { message: 'Supera el kilometraje máximo.' });
    validate(path.kilometrajeRegistro, ({ value }) =>
      !Number.isInteger(value())
        ? { kind: 'integer', message: 'Ingrese kilómetros enteros.' }
        : undefined,
    );
    min(path.kilometrajeActual, 0, { message: 'No puede ser negativo.' });
    max(path.kilometrajeActual, 4294967295, { message: 'Supera el kilometraje máximo.' });
    validate(path.kilometrajeActual, ({ value, valueOf }) =>
      !Number.isInteger(value()) || value() < valueOf(path.kilometrajeRegistro)
        ? {
            kind: 'kilometraje',
            message: 'Ingrese kilómetros enteros, iguales o mayores al kilometraje de registro.',
          }
        : undefined,
    );
    required(path.fechaAdquisicion, { message: 'La fecha es obligatoria.' });
    validate(path.fechaAdquisicion, ({ value }) => nonFutureDateIssue(value()));
  });

  readonly pendingFields = computed(() => {
    const fields = [
      { label: 'Código', state: this.assetForm.codigo() },
      { label: 'Placa', state: this.assetForm.placa() },
      { label: 'Nombre', state: this.assetForm.nombre() },
      { label: 'Descripción', state: this.assetForm.descripcion() },
      { label: 'Modelo', state: this.assetForm.modeloId() },
      { label: 'Categoría', state: this.assetForm.categoriaId() },
      { label: 'Combustible', state: this.assetForm.tipoCombustibleId() },
      { label: 'Criticidad', state: this.assetForm.nivelCriticidadId() },
      { label: 'Año', state: this.assetForm.anio() },
      { label: 'Fecha de adquisición', state: this.assetForm.fechaAdquisicion() },
      { label: 'Valor de referencia', state: this.assetForm.valorReferencia() },
      { label: 'Kilometraje de registro', state: this.assetForm.kilometrajeRegistro() },
      { label: 'Kilometraje actual', state: this.assetForm.kilometrajeActual() },
    ];
    return fields
      .filter(({ state }) => state.invalid())
      .map(({ label, state }) => ({
        label,
        message: state.errors()[0]?.message ?? 'Revisá el valor ingresado.',
      }));
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      if (this.editingId !== null && (!Number.isInteger(this.editingId) || this.editingId <= 0))
        throw new Error('invalidId');
      const catalogs = await firstValueFrom(
        forkJoin({
          categories: this.categoryApi.categories(),
          models: this.api.models(),
          fuels: this.api.fuelTypes(),
          criticalities: this.api.criticalityLevels(),
        }),
      );
      this.categories.set(catalogs.categories.data);
      this.models.set(catalogs.models.data);
      this.fuels.set(catalogs.fuels.data);
      this.criticalities.set(catalogs.criticalities.data);
      if (this.editingId !== null) {
        const { data } = await firstValueFrom(this.api.asset(this.editingId));
        this.model.set({
          codigo: data.codigo,
          nombre: data.nombre,
          descripcion: data.descripcion ?? '',
          placa: data.placa,
          modeloId: data.modeloId ?? 0,
          anio: data.anio,
          tipoCombustibleId: data.tipoCombustibleId ?? 0,
          categoriaId: data.categoriaId ?? 0,
          nivelCriticidadId: data.nivelCriticidadId ?? 0,
          fechaAdquisicion: data.fechaAdquisicion?.slice(0, 10) ?? '',
          valorReferencia: Number(data.valorReferencia ?? 0),
          kilometrajeRegistro: data.kilometrajeRegistro ?? 0,
          kilometrajeActual: data.kilometrajeActual,
        });
        this.currentImage.set(this.images.imageUrl(data.imagenUrl));
      }
    } catch (error: unknown) {
      this.loadError.set(
        error instanceof Error && error.message === 'invalidId'
          ? 'El identificador del activo no es válido.'
          : this.errors.message(error),
      );
    } finally {
      this.loading.set(false);
    }
  }

  selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.clearImage();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      this.imageError.set('Seleccione una imagen JPG, PNG o WEBP.');
    else if (file.size > 2 * 1024 * 1024) this.imageError.set('La imagen no puede superar 2 MB.');
    else {
      this.selectedImage = file;
      this.imagePreview.set(URL.createObjectURL(file));
    }
    input.value = '';
  }

  clearImage(): void {
    const preview = this.imagePreview();
    if (preview) URL.revokeObjectURL(preview);
    this.imagePreview.set(null);
    this.selectedImage = null;
    this.imageError.set(null);
  }

  async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (
      this.saving() ||
      this.loading() ||
      this.loadError() ||
      this.savedId() !== null ||
      this.imageError()
    )
      return;
    this.formError.set(null);
    this.fieldErrors.set({});
    await submit(this.assetForm, async () => {
      this.saving.set(true);
      try {
        const payload: AssetPayload = {
          ...this.model(),
          codigo: this.model().codigo.trim(),
          nombre: this.model().nombre.trim(),
          placa: this.model().placa.trim(),
          descripcion: this.model().descripcion.trim() || null,
        };
        const { data } = await firstValueFrom(
          this.editingId === null
            ? this.api.createAsset(payload)
            : this.api.updateAsset(this.editingId, payload),
        );
        this.savedId.set(data.id);
        this.notifications.success(
          this.editing ? 'Datos del activo actualizados.' : 'Activo registrado correctamente.',
        );
        await this.finishImage(data.id);
      } catch (error: unknown) {
        this.formError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(
            this.errors.validationErrors(error).map(({ field, message }) => [field, message]),
          ),
        );
        if (
          error instanceof HttpErrorResponse &&
          error.status === 409 &&
          /código|codigo/i.test(this.errors.message(error))
        )
          this.fieldErrors.update((fields) => ({ ...fields, codigo: this.errors.message(error) }));
      } finally {
        this.saving.set(false);
      }
    });
  }

  private async finishImage(id: number): Promise<void> {
    if (this.selectedImage) {
      try {
        await firstValueFrom(this.api.uploadAssetImage(id, this.selectedImage));
      } catch (error: unknown) {
        this.imageError.set(
          `Los datos ya se guardaron, pero la imagen no: ${this.errors.message(error)}`,
        );
        return;
      }
    }
    await this.router.navigate(['/vehiculos', id]);
  }

  async retryImage(): Promise<void> {
    const id = this.savedId();
    if (id === null || !this.selectedImage || this.saving()) return;
    this.saving.set(true);
    this.imageError.set(null);
    try {
      await this.finishImage(id);
    } finally {
      this.saving.set(false);
    }
  }

  ngOnDestroy(): void {
    this.clearImage();
  }
}
