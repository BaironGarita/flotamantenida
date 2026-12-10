# Patrón de estado con Signals

Cada pantalla de listado mantiene su estado local con tres Signals:

```ts
data = signal<Registro[]>([]);
loading = signal(false);
error = signal<string | null>(null);
```

Los valores derivados se exponen con `computed`, sin duplicar estado:

```ts
empty = computed(() => !this.loading() && !this.error() && this.data().length === 0);
```

Las cargas deben establecer `loading` antes de llamar a la API, limpiar el
`error`, actualizar `data` en `next` y guardar un mensaje comprensible en
`error` en `error`. El componente de estados compartido recibe estos Signals
en la plantilla y su acción de reintento vuelve a ejecutar la carga.
