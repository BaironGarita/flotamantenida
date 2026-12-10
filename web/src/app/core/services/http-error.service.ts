import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ApiValidationError } from '../models/api';
import { apiErrorMessage, apiValidationErrors } from './api-error-message';

@Injectable({ providedIn: 'root' })
export class HttpErrorService {
  message(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'Ocurrió un error inesperado. Intente nuevamente.';
    }

    return apiErrorMessage(error.status, error.error);
  }

  validationErrors(error: unknown): ApiValidationError[] {
    if (!(error instanceof HttpErrorResponse)) {
      return [];
    }
    return apiValidationErrors(error.status, error.error);
  }
}
