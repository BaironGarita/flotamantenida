import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'formatBoolean' })
export class FormatBooleanPipe implements PipeTransform {
  transform(value: boolean | null | undefined): string {
    return value === true ? 'Sí' : value === false ? 'No' : '—';
  }
}
