# Flota Mantenida — Angular

Frontend de Flota Mantenida: aplicación Angular standalone con Angular Material, estado mediante Signals y formularios reutilizados para creación y edición mediante Signal Forms. Integra autenticación, órdenes, preventivo, reportes, Activos, Categorías, Técnicos, Especialidades, Repuestos y Proveedores con la API propia.

## Ejecutar

1. En la carpeta api, ejecutar npm ci y npm run dev (puerto 3000).
2. En esta carpeta web, ejecutar npm ci y npm start (puerto 4200).
3. Abrir http://localhost:4200.

El proxy de desarrollo redirige /api y /images a localhost:3000. En producción se debe configurar la misma redirección en el servidor web. La URL base se define en src/environments. Todas las pantallas de catálogos consumen datos de la API y muestran estados de carga, error y vacío.

## Estructura

- src/app/core/models: respuestas e interfaces de entrada (api-payloads.ts), sin depender de los servicios HTTP.
- src/app/core/services: sesión, interceptor JWT, traducción de errores y construcción de URLs de imágenes. FlotaApi centraliza las consultas de módulos, órdenes, preventivo y reportes.
- src/app/layout: Header, Footer y MainLayout.
- src/app/features: una carpeta por módulo, con sus formularios, detalles, listados y servicio HTTP tipado. AssetApi administra activos, estados, imagen y sus catálogos; CategoryApi administra categorías. Los demás módulos siguen el mismo patrón.
- src/app/pages: Inicio, las consultas adicionales de órdenes/usuarios y la página 404. El listado de Activos vive junto a su detalle, formulario y servicio en features/activos.
- src/app/shared: componentes reutilizables.
- src/material-theme.scss y src/app/styles/_theme-colors.scss: tema Material 3.

Los módulos están protegidos por sesión y los menús se derivan del rol autenticado. Las acciones de órdenes, preventivo, usuarios y reportes también se validan en la API; el frontend solo oculta acciones no disponibles para mejorar la experiencia.

El recorrido de una operación es Componente → servicio del módulo → HttpClient → API → Prisma → base de datos. Los componentes no usan HttpClient directamente. Las relaciones utilizan el servicio del catálogo correspondiente: por ejemplo, el formulario de Activos consulta CategoryApi para poblar las categorías.

Las imágenes se leen de /images/nombre.ext. También se reconoce el prefijo uploads/activos del seed anterior. Las imágenes de muestra son ilustraciones de referencia, no fotos de los vehículos.

Los formatos de presentación utilizan la configuración regional es-CR y colones (CRC): moneda con dos decimales y cantidades enteras con separación de miles. Las fechas de adquisición y certificación conservan su día de calendario con UTC. Los listados y las tablas de relaciones utilizan Angular Material. Los errores del servidor y de red tienen mensajes genéricos; los errores de validación y de negocio conservan su explicación y campos correspondientes.

npm run build compila la aplicación. No se requiere instalar Angular CLI globalmente: npm start utiliza la versión local.


## Tema y estados visuales

La cabecera incluye un selector **Claro / Oscuro / Sistema**. La opción predeterminada es Sistema y sigue `prefers-color-scheme`. La elección se guarda en el navegador y se sincroniza entre pestañas del mismo origen; si el almacenamiento está bloqueado, el selector sigue funcionando durante la sesión. Los colores de superficies, errores, advertencias y estados usan variables compartidas para mantener el contraste. Las animaciones respetan `prefers-reduced-motion`.

Órdenes y usuarios utilizan `ViewState` para carga, error, vacío y reintento. La pantalla `/reportes/costos-categoria` mantiene los calendarios superpuestos y la descarga del libro con fórmulas y resultados iniciales. Los estilos de tablas de datos no se aplican al ancho ni al relleno de las celdas del calendario.
