import { Component, computed, inject, signal } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import { form, FormField, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import { HttpErrorService } from '../../core/services/http-error.service';
import { PageIntro } from '../../shared/components/page-intro/page-intro';
import { formIssues } from '../../shared/form-validation';
import { ReportApi, ReportDateRange } from './report-api';

function dateIssue(value: string) {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
    ? { kind: 'date', message: 'Ingresá una fecha válida.' }
    : undefined;
}

@Component({
  selector: 'app-category-cost-report',
  imports: [
    A11yModule,
    OverlayModule,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatIconModule,
    PageIntro,
  ],
  providers: [provideNativeDateAdapter(), { provide: MAT_DATE_LOCALE, useValue: 'es-CR' }],
  templateUrl: './category-cost-report.html',
  styleUrl: './category-cost-report.css',
})
export class CategoryCostReport {
  private readonly api = inject(ReportApi);
  private readonly errors = inject(HttpErrorService);
  readonly calendarPositions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -8 },
  ];
  readonly activeCalendar = signal<keyof ReportDateRange | null>(null);
  readonly calendarDate = computed(() => {
    const field = this.activeCalendar();
    const value = field ? this.model()[field] : '';
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year!, month! - 1, day!);
  });
  readonly downloading = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly model = signal<ReportDateRange>({ fechaInicio: '', fechaFin: '' });
  readonly reportForm = form(this.model, (path) => {
    required(path.fechaInicio, { message: 'La fecha de inicio es obligatoria.' });
    required(path.fechaFin, { message: 'La fecha de fin es obligatoria.' });
    validate(path.fechaInicio, ({ value }) => dateIssue(value()));
    validate(path.fechaFin, ({ value }) => {
      const issue = dateIssue(value());
      if (issue) return issue;
      const start = this.model().fechaInicio;
      return start && value() && start > value()
        ? {
            kind: 'range',
            message: 'La fecha de fin debe ser igual o posterior a la fecha de inicio.',
          }
        : undefined;
    });
  });
  readonly pendingFields = computed(() =>
    formIssues([
      { label: 'Fecha de inicio', state: this.reportForm.fechaInicio() },
      { label: 'Fecha de fin', state: this.reportForm.fechaFin() },
    ]),
  );

  openCalendar(field: keyof ReportDateRange): void {
    this.activeCalendar.update((current) => (current === field ? null : field));
  }

  calendarKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.activeCalendar.set(null);
    }
  }

  selectDate(date: Date | null): void {
    const field = this.activeCalendar();
    if (!field || !date) return;
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    this.model.update((model) => ({ ...model, [field]: value }));
    this.activeCalendar.set(null);
  }

  async download(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.downloading()) return;
    this.error.set(null);
    this.success.set(null);
    await submit(this.reportForm, async () => {
      this.activeCalendar.set(null);
      this.downloading.set(true);
      const range = { ...this.model() };
      try {
        const blob = await firstValueFrom(this.api.costsByCategory(range));
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `costos-categoria-${range.fechaInicio}-${range.fechaFin}.xlsx`;
        document.body.appendChild(link);
        try {
          link.click();
        } finally {
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        this.success.set(
          'Descarga iniciada. Abrí el archivo para revisar el resumen y el detalle; si el período no tiene órdenes completadas, las hojas estarán vacías y el total será cero.',
        );
      } catch (error: unknown) {
        this.error.set(await this.downloadError(error));
      } finally {
        this.downloading.set(false);
      }
    });
  }

  private async downloadError(error: unknown): Promise<string> {
    if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
      try {
        const body: unknown = JSON.parse(await error.error.text());
        return this.errors.message(
          new HttpErrorResponse({
            error: body,
            status: error.status,
            statusText: error.statusText,
          }),
        );
      } catch {
        return this.errors.message(error);
      }
    }
    return this.errors.message(error);
  }
}
