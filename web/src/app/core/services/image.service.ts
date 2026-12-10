import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ImageService {
  imageUrl(name: string | null): string | null {
    if (!name) return null;
    const fileName = name.replace(/^uploads\/activos\//, '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(fileName)) return null;
    return `${environment.imagesUrl}/` + encodeURIComponent(fileName);
  }
}
