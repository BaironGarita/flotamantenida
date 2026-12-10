import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'system';
const STORAGE_KEY = 'flota-mantenida.theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;
  private readonly media = this.window?.matchMedia('(prefers-color-scheme: dark)');
  private readonly selected = signal<ThemePreference>(this.readPreference());
  private readonly systemDark = signal(this.media?.matches ?? false);
  readonly preference = this.selected.asReadonly();
  readonly effectiveTheme = computed(() =>
    this.preference() === 'system' ? (this.systemDark() ? 'dark' : 'light') : this.preference(),
  );
  readonly options: readonly { value: ThemePreference; label: string; icon: string }[] = [
    { value: 'light', label: 'Claro', icon: 'light_mode' },
    { value: 'dark', label: 'Oscuro', icon: 'dark_mode' },
    { value: 'system', label: 'Sistema', icon: 'brightness_auto' },
  ];
  readonly currentOption = computed(() =>
    this.options.find((option) => option.value === this.preference())!,
  );

  constructor() {
    const onSystemChange = (event: MediaQueryListEvent) => this.systemDark.set(event.matches);
    const onStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) this.selected.set(this.readPreference());
    };
    this.media?.addEventListener('change', onSystemChange);
    this.window?.addEventListener('storage', onStorageChange);
    inject(DestroyRef).onDestroy(() => {
      this.media?.removeEventListener('change', onSystemChange);
      this.window?.removeEventListener('storage', onStorageChange);
    });
    effect(() => {
      const theme = this.effectiveTheme();
      this.document.documentElement.dataset['theme'] = theme;
      this.document.documentElement.style.colorScheme = theme;
    });
  }

  setPreference(preference: ThemePreference): void {
    this.selected.set(preference);
    try {
      this.window?.localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // El selector sigue funcionando si el navegador bloquea el almacenamiento.
    }
  }

  private readPreference(): ThemePreference {
    try {
      const value = this.window?.localStorage.getItem(STORAGE_KEY);
      if (value === 'light' || value === 'dark' || value === 'system') return value;
    } catch {
      // Usar la preferencia del sistema cuando el almacenamiento no está disponible.
    }
    return 'system';
  }
}
