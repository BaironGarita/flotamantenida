# Flota Mantenida

Aplicación para gestionar una flota vehicular. Centraliza vehículos, inventario y técnicos, y permite dar seguimiento a las órdenes de mantenimiento desde la solicitud hasta el cierre. El frontend usa Angular 22 y Angular Material. La API usa Node.js, TypeScript, Express y Prisma 7 con MySQL o MariaDB.

## Funcionalidades

- Gestión de activos y categorías, filtros, estados administrativos, baja lógica e imágenes.
- Gestión de técnicos y especialidades, con asociación y desasociación.
- Gestión de repuestos y proveedores, condiciones por proveedor y consulta de stock bajo.
- Autenticación con JWT, autorización por rol y sesión frontend protegida.
- Solicitudes y ciclo de ejecución de órdenes: diagnóstico, aprobación, técnicos, horas,
  repuestos, espera por stock, cierre, cancelación e historiales.
- Mantenimiento preventivo bajo demanda y reportes de dashboard y costos por orden.
- Exportación a Excel de costos por categoría de activo mediante ExcelJS.

## Arranque local

### Requisitos

- Node.js 24 LTS y npm.
- MySQL o MariaDB iniciada; en el entorno local se utiliza MariaDB de XAMPP.
- Una base MySQL o MariaDB disponible. Para la demostración, usá una base vacía separada.

### Primera ejecución

1. En MySQL o MariaDB, creá una base vacía para la demostración. Usá un usuario con permisos sobre esa base.

```sql
CREATE DATABASE flota_avance3_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

2. Desde la raíz del repositorio, prepará la API.

```powershell
cd api
npm ci
if (-not (Test-Path -LiteralPath '.env')) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

   En `api/.env`, ajustá `DATABASE_URL` con el usuario, la contraseña y el nombre `flota_avance3_demo`. Copiá el valor generado en `JWT_SECRET`. Para el arranque local usá `PORT=3000`, `JWT_EXPIRES_IN=1h` y `CORS_ORIGINS="http://localhost:4200,http://127.0.0.1:4200"`.

3. Desde `api`, aplicá las migraciones y ejecutá el seed explícitamente antes de iniciar el servidor.

```powershell
npm run migrate:deploy
npm run seed
npm run dev
```

   **Reservá `npm run seed` para la base de demostración. El seed borra y vuelve a cargar sus registros.** Para actualizar una base existente que ya usa Prisma Migrate, hacé un respaldo y ejecutá únicamente `npm run migrate:deploy`.

4. En otra terminal, desde la raíz del repositorio, instalá e iniciá el frontend.

```powershell
cd web
npm ci
npm start
```

Abrir <http://localhost:4200>. La API utiliza <http://localhost:3000>. El proxy de desarrollo redirige `/api` e `/images` hacia la API; en producción esa redirección debe configurarse en el servidor web.

Para los siguientes arranques, iniciá MySQL/MariaDB y ejecutá `npm run dev` en `api` y `npm start` en `web`.

## Cuentas de demostración

Para la base local de demostración, el seed asigna la contraseña `Flota2026*` a las siguientes cuentas. Si configuraste `SEED_PASSWORD` antes de ejecutar el seed, usá ese valor.

| Rol | Correo |
| --- | --- |
| Administrador | `admin@example.com` |
| Coordinador/Técnico | `coordinador@example.com` |
| Solicitante/Consulta | `solicitante@example.com` |

La cuenta `inactivo@example.com` está desactivada para demostrar el rechazo en el inicio de sesión.

Los datos de contacto e identificación del seed son ficticios. Los correos usan el dominio reservado `example.com` y las placas llevan el prefijo `DEMO-`. Las instalaciones de prueba creadas con el seed anterior conservan sus cuentas hasta que se regeneran en una base de demostración. El seed se bloquea con `NODE_ENV=production`.

## Reportes

- **Dashboard general** para el Administrador en `/dashboard`.
- **Costos por orden** para el Administrador y el Coordinador/Técnico en `/ordenes/:id/costos`.

El dashboard agrupa órdenes por estado en MySQL, calcula el conteo y la suma de costos
con Prisma, y conserva las tarjetas de estados con cero órdenes. Su filtro opcional
usa la fecha de solicitud con ambos días incluidos en UTC. Cada tarjeta conserva el
rango al abrir el listado de órdenes. Las alertas muestran las condiciones vigentes.
Las órdenes, el preventivo y el inventario tienen carga, mensaje de error y reintento
independientes. Cada sección consulta su propio endpoint.
Para probar el filtro con el seed, usá del 1 al 31 de julio de 2026.

Costos por orden
agrupa las órdenes completadas comparables por tipo y prioridad, calcula el conteo
y el promedio en MySQL, y excluye la orden consultada. El detalle de cada orden usa
los precios y tarifas que quedaron registrados al agregar repuestos y asignar técnicos.

La orden preventiva `OM-2026-0005` del seed está En Ejecución, con una hora
registrada. Completala con Coordinación para mostrar el reinicio del intervalo de
`BUS-0002`. También podés revisar `OM-2026-0013` para mostrar una orden Aprobada.
La regla preventiva guarda la variable de control por categoría. En esta flota el
selector ofrece kilometraje (km), la variable real que se registra y evalúa.

## Colección de Postman

Importá `api/postman/Flota Mantenida Avance 3.postman_collection.json` y configurá `baseUrl` con la URL de la API y `contrasenaDemo` con la contraseña del seed. Ejecutá la colección en el orden de las carpetas sobre una base de demostración recién poblada. Las solicitudes de inicio de sesión guardan el token de cada rol para las pruebas siguientes.

## Exportación a Excel por categoría

Desde el menú **Consultas → Costos por categoría**, o en `/reportes/costos-categoria`, seleccionar las fechas mediante los campos o calendarios emergentes y pulsar **Descargar Excel**.

- Endpoint de la API: `GET /reportes/costos-categoria/excel?fechaInicio=YYYY-MM-DD&fechaFin=YYYY-MM-DD`.
- Incluye órdenes **Completadas**, filtradas por fecha de cierre con ambos días inclusivos en UTC.
- Calcula los costos de repuestos aplicados y las horas con tarifas históricas de los técnicos.
- Genera exactamente dos hojas: **Resumen por categoría** y **Detalle de órdenes**.
- Conserva fórmulas nativas y sus resultados iniciales para mostrar los totales desde la apertura.
- Resalta categorías cuyo costo total supera **₡600 000**. El umbral está definido en `api/src/services/reporte-excel.service.ts`.
- Un período sin órdenes genera las dos hojas y un total general en cero.
- El libro se construye en memoria y se escribe en la respuesta HTTP, sin archivos temporales en el servidor.
- El lockfile aplica versiones corregidas a las dependencias transitivas de ExcelJS.
  Para auditar el árbol instalado, ejecutá `npm audit` desde `api`.

Con los datos de demostración, el período `2026-06-01` a `2026-09-30` contiene cuatro órdenes por un total de **₡1 436 900**. El resultado puede cambiar si se modifican los datos. Editar el archivo descargado no actualiza la base de datos.

## Compilación y pruebas

Desde `api`:

```powershell
npm test
```

`npm test` compila la API y ejecuta las pruebas con consultas simuladas. Para comprobar solo el reporte, después de compilar:

```powershell
node --test tests/reportes.test.cjs
```

Desde `web`:

```powershell
npm run build
node --test --experimental-strip-types tests/*.test.mjs
```

## Documentación y estructura

- [API](api/README.md): rutas, reglas, respuestas, configuración y colección de Postman.
- [Frontend](web/README.md): organización, navegación y comunicación con la API.
- `api/prisma`: esquema, migraciones y seed.
- `api/src`: configuración, DTOs, rutas, controladores y servicios.
- `web/src/app/features`: módulos Angular y sus servicios HTTP.

Los archivos locales de configuración, las dependencias, las compilaciones, los logs y las imágenes cargadas por usuarios quedan fuera del control de versiones. Las imágenes del seed se incluyen para reproducir la demostración.

## Créditos

Desarrollado por Dereck Jara y Bairon Eduardo Garita Ballestero como proyecto del curso ISW-811 de la Universidad Técnica Nacional.
