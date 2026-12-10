# API de Flota Mantenida

API de Flota Mantenida en Node.js, Express y Prisma. Organiza las rutas por entidad, usa controladores para la capa HTTP y concentra las reglas de negocio en servicios.

## Desarrollo

El uso habitual del sistema conserva DATABASE_URL del archivo .env apuntando a la base principal. La base temporal se utilizó para verificar migraciones, seed y escrituras; no reemplaza la base principal ni es necesaria para el arranque diario.

Desde la carpeta api:

1. Instalar dependencias con npm ci.
2. Crear .env a partir de .env.example y configurar DATABASE_URL para la base del proyecto.
3. Iniciar MySQL/MariaDB. La base debe contener las tablas y datos del proyecto.
4. Ejecutar npm run dev y abrir http://localhost:3000.

PORT permite cambiar el puerto HTTP. El servidor, las migraciones y el seed usan DATABASE_URL.
CORS_ORIGINS define los orígenes autorizados del frontend, separados por comas (por ejemplo, http://localhost:4200,http://127.0.0.1:4200). Deben incluir protocolo y puerto, sin rutas, barra final ni comodines. Sin esta variable no se habilita acceso desde otros orígenes. Postman y las llamadas sin cabecera Origin siguen funcionando; CORS es una restricción del navegador, no autenticación.
JWT_SECRET debe configurarse con un secreto aleatorio de al menos 32 bytes. JWT_EXPIRES_IN define la vigencia del token con un valor como 15m, 1h o 7d (por defecto, 1h). Solo POST /auth/login es público; las rutas de negocio requieren Authorization: Bearer <token>. Los usuarios inactivos no pueden iniciar sesión. El frontend conserva la sesión en sessionStorage.
El cliente Prisma se genera automáticamente antes del desarrollo y la compilación.

## Consultas disponibles

Todos estos recursos tienen GET /recurso y GET /recurso/:id.

| Recurso | Ruta |
| --- | --- |
| Vehículos | /activo |
| Roles | /rol |
| Estados de vehículos | /estadoActivo |
| Estados de órdenes | /estadoOrden |
| Categorías de vehículos | /categoriaActivo |
| Clase de mantenimiento | /claseMantenimiento |
| Prioridad | /prioridad |
| Nivel de criticidad | /nivelCriticidad |
| Tipo de combustible | /tipoCombustible |
| Unidad de medida | /unidadMedida |
| Nivel de certificación | /nivelCertificacion |
| Marca | /marca |
| Modelo | /modelo |
| Especialidad | /especialidad |
| Tipo de mantenimiento | /tipoMantenimiento |
| Técnico | /tecnico |
| Repuesto | /repuesto |
| Proveedor | /proveedor |
| Usuario | /usuario |
| Orden de mantenimiento | /orden |
| Historial de vehículo | /historialEstadoActivo |
| Historial de orden | /historialEstadoOrden |

GET /orden/usuario devuelve las órdenes del usuario autenticado; no acepta un ID de usuario desde la URL. El rol Solicitante/Consulta solo puede consultar y actualizar sus propias solicitudes, y el usuario se toma del token al crear o editar. El acceso a listados y detalles de historiales también queda limitado a las órdenes propias. El listado de usuarios, el Dashboard y la exportación a Excel requieren el rol Administrador. Costos por orden también está disponible para Coordinador/Técnico.

## Respuestas

- 200/201: { "success": true, "statusCode": 200, "message": "…", "data": [...] }. En creaciones el código es 201.
- 400: ID inválido, datos de entrada inválidos o JSON malformado.
- 401: falta un token válido, expiró o las credenciales de acceso no son válidas.
- 403: el rol autenticado no tiene permiso para la operación.
- 404: registro o ruta inexistente.
- 409: código/placa duplicados o conflicto con el estado actual.
- 500: error interno sin datos de conexión.

Los errores incluyen success, statusCode, error, message, timestamp y path. Los errores del DTO agregan validationErrors con field y message.

Las categorías y especialidades requieren descripción; los proveedores requieren condiciones generales. Los intervalos y márgenes preventivos, la tarifa por hora, los precios de proveedores y sus plazos de entrega deben ser mayores que cero; los plazos son días enteros. El stock y el valor de referencia del activo sí admiten cero. Las fechas de adquisición y de certificación deben ser fechas válidas y no futuras. En las actualizaciones parciales se pueden omitir campos, pero los enviados deben respetar las mismas reglas.

Los IDs deben ser enteros positivos en el rango de Int de Prisma. GET /activo usa paginación: page=1, limit=10 por defecto, máximo 100 registros por página. Devuelve meta con total, page, limit, totalPages, hasNextPage y hasPrevPage. Los demás listados conservan sus consultas completas.
Se incluyen registros activos e inactivos cuando el modelo tiene ese indicador.
Los valores Decimal, como precios, tarifas y costos, se serializan como texto para conservar precisión. Las fechas se devuelven en formato ISO.

## Relaciones

- Modelo: su marca. Marca: sus modelos en el detalle.
- Vehículo: modelo/marca, combustible, categoría, criticidad, estado, órdenes e historial en el detalle.
- Tipo de mantenimiento: clase y especialidad.
- Técnico: especialidades y niveles de certificación; asignaciones de órdenes en el detalle.
- Repuesto: unidad de medida; ofertas de proveedores con precio y plazo de entrega en el detalle.
- Proveedor: repuestos ofrecidos en el detalle.
- Usuario: rol y datos públicos, excluyendo contrasenaHash.
- Orden: vehículo, tipo, clase, especialidad, prioridad, estado y solicitante. El detalle incluye técnicos, horas/tarifas, repuestos, cantidades/costos, proveedores e historiales.
- Historiales: estados anterior/nuevo, usuario y vehículo u orden correspondiente.

Las tablas intermedias TecnicoEspecialidad, RepuestoProveedor, OrdenTecnico y OrdenRepuesto se consultan mediante los detalles anteriores. No requieren endpoints separados con IDs artificiales.
Los hashes de contraseña se excluyen también de los usuarios relacionados en órdenes e historiales.

## Estructura

- src/config/prisma.ts: conexión a la base.
- src/services: consultas de Prisma y reglas de negocio.
- src/controllers: clases que conectan HTTP con los servicios y usan las respuestas uniformes.
- src/dtos: esquemas Zod para crear y actualizar vehículos y solicitudes.
- src/middlewares: validación del body, ruta inexistente y manejo único de errores.
- src/config/logger.ts: logs diarios con Winston, rotación de 14 días y archivos excluidos de Git.
- src/routes: rutas de cada recurso y routes.ts con AppRoutes.
- src/utils: auxiliares de errores, asyncHandler y selección de campos públicos de usuario.
- src/server.ts: configuración y arranque de Express.
- tests: pruebas automáticas HTTP con consultas simuladas.
- postman: colección para importar y probar con la base real.

## Compilación y pruebas

npm run build genera el cliente Prisma y compila a dist. npm start inicia la versión compilada.

npm test compila y ejecuta las pruebas. Estas no necesitan ni modifican la base de datos.

## Postman

1. Iniciá la API con `npm run dev` conectada a una base de demostración recién migrada y poblada con el seed.
2. En Postman importá `postman/Flota Mantenida Avance 3.postman_collection.json`.
3. Definí `baseUrl` con la URL de la API y `contrasenaDemo` con la contraseña del seed.
4. Ejecutá la colección completa en orden. Los inicios de sesión guardan los tokens de Administrador, Coordinador/Técnico y Solicitante/Consulta. Las solicitudes de creación guardan los IDs para las siguientes operaciones.

La colección del Avance 3 modifica usuarios, órdenes, existencias y lecturas. Para repetirla completa, recreá los datos de la base de demostración. `Flota Mantenida.postman_collection.json` conserva las solicitudes de las guías anteriores como referencia histórica.

## Datos iniciales

El seed ya existe en prisma/seed.ts. No se ejecuta al iniciar o compilar.

npx prisma db seed limpia los registros y carga datos de ejemplo. Usarlo solo cuando se desee reinicializar una base de desarrollo.
La implementación de consultas no modifica el esquema ni los datos existentes.

## Operaciones de la guía 4

| Método | Ruta | Acción |
| --- | --- | --- |
| POST | /activo | Crear vehículo, validando los catálogos relacionados. |
| PUT | /activo/:id | Actualizar los campos enviados; conserva los omitidos. |
| POST | /orden | Crear una solicitud en estado Solicitada (ID 1). |
| PUT | /orden/:id | Editar datos de una solicitud que todavía está en Solicitada. |

Los ejemplos de videojuegos de la profesora se adaptan al inventario de vehículos. La orden de compra se adapta a la solicitud de mantenimiento; no recibe videojuegos, ni aplica repuestos o técnicos a una orden. Esas acciones pertenecen al ciclo posterior de mantenimiento.

Los cuerpos de ejemplo están listos en la colección Postman. Los IDs numéricos no se envían como texto. Las fechas del body se envían como YYYY-MM-DD; los códigos usan CPE-0001 para vehículos y OM-2026-0001 para solicitudes (el prefijo vehicular puede tener de 2 a 5 letras mayúsculas). Se rechazan campos desconocidos y actualizaciones vacías. La identidad del solicitante en las órdenes se obtiene del JWT, no del body.

La imagen se registra o actualiza mediante imagenUrl; esta guía no agrega carga de archivos. No hay borrado físico: el ejemplo de la guía 4 implementa POST y PUT. El CRUD del resto de módulos del enunciado queda pendiente.

Un cambio de estado del vehículo se rechaza si tiene órdenes abiertas; Rechazada, Completada y Cancelada se consideran finales. Las solicitudes no permiten cambiar de estado, costo, diagnóstico, técnicos o repuestos mediante estos endpoints.

Los errores de Prisma P2002/P2025/P2003/P2014 se traducen a 409/404/400 según el método HTTP. El servidor responde un mensaje genérico ante errores inesperados. Los logs no guardan el body ni credenciales; se generan localmente en logs/.

## CRUD del Avance 1

Además de las consultas de catálogos, la API expone las operaciones del alcance del Avance 1:

| Módulo | Operaciones |
| --- | --- |
| Activos | Crear, consultar con filtros, actualizar, cambiar estado administrativo, baja lógica y administrar imagen |
| Categorías | Crear, consultar, actualizar y eliminar definitivamente solo si no tienen activos asociados |
| Técnicos | Crear, consultar con filtros por especialidad/disponibilidad, actualizar y administrar especialidades |
| Especialidades | Crear, consultar y actualizar |
| Repuestos | Crear, consultar, actualizar, consultar stock bajo y administrar proveedores |
| Proveedores | Crear, consultar y actualizar |
| Órdenes | Crear, consultar y filtrar por activo; las operaciones adicionales existentes son extensiones |

Las rutas mantienen la convención existente (`/activo`, `/categoriaActivo`, `/tecnico`, `/especialidad`, `/repuesto`, `/proveedor` y `/orden`). Las respuestas de activos, categorías, técnicos, repuestos y órdenes incluyen campos derivados calculados en el servicio y no persistidos como columnas.

## Matriz de endpoints para las pantallas

La siguiente matriz identifica los endpoints que deben consumir las pantallas del Avance 2. Las respuestas se envuelven en el formato uniforme descrito arriba; los nombres de DTO corresponden a los esquemas de entrada y transformadores de salida de `src/dtos`.

| Ruta | Método | DTO de entrada / parámetros | DTO de salida | Filtros y campos calculados |
| --- | --- | --- | --- | --- |
| `/activo` | GET | Query opcional: `page`, `limit`, `categoriaId`, `estadoActivoId` | `ActivoResponseDto[]` + `meta` | Filtra por categoría/estado y pagina; incluye antigüedad y cantidad de órdenes. |
| `/activo/:id` | GET | `id` entero positivo | `ActivoResponseDto` | Incluye modelo, marca, categoría, estado, historial, órdenes y datos derivados. |
| `/activo` | POST | `CreateActivoDto` | `ActivoResponseDto` | Valida código, placa, fechas, kilometrajes y valor no negativo. |
| `/activo/:id` | PUT | `id` + `UpdateActivoDto` | `ActivoResponseDto` | Actualización parcial; devuelve los campos calculados. |
| `/activo/:id/estado` | PUT | `id` + `{ estadoActivoId }` | `ActivoResponseDto` | Cambio administrativo; rechaza conflictos con órdenes abiertas. |
| `/activo/:id/baja` | PUT | `id` | `ActivoResponseDto` | Baja lógica; rechaza cualquier orden asociada. |
| `/activo/:id/imagen` | PUT | `id` + `multipart/form-data` (`image`) | `ActivoResponseDto` | Reemplaza la imagen sin registrar nuevamente el activo. |
| `/categoriaActivo` | GET | Ninguno | `CategoriaActivoResponseDto[]` | Incluye cantidad de activos asociados. |
| `/categoriaActivo/:id` | GET | `id` entero positivo | `CategoriaActivoResponseDto` | Incluye los activos asociados para la pantalla de detalle. |
| `/categoriaActivo` | POST / PUT `/:id` | `CreateCategoriaActivoDto` / `UpdateCategoriaActivoDto` | `CategoriaActivoResponseDto` | Alta y edición parcial. |
| `/categoriaActivo/:id` | DELETE | `id` entero positivo | `CategoriaActivoResponseDto` | Eliminación física; responde 409 si tiene activos asociados y 404 si no existe. |
| `/tecnico` | GET | Query opcional: `especialidadId`, `disponible` | `TecnicoResponseDto[]` | Filtra por especialidad/disponibilidad; incluye tarifa y cantidad de especialidades. |
| `/tecnico/:id` | GET | `id` entero positivo | `TecnicoResponseDto` | Incluye especialidades con `antiguedadAnios` calculada. |
| `/tecnico` | POST / PUT `/:id` | `CreateTecnicoDto` / `UpdateTecnicoDto` | `TecnicoResponseDto` | Alta y edición parcial. |
| `/tecnico/:id/especialidades` | POST | `AssociateTecnicoEspecialidadDto` | `TecnicoEspecialidadResponseDto` | Asocia especialidad, nivel y fecha de certificación. |
| `/tecnico/:id/especialidades/:especialidadId` | DELETE | IDs de técnico y especialidad | Confirmación de operación | Desasocia la especialidad y actualiza el detalle. |
| `/especialidad` | GET | Ninguno | `EspecialidadResponseDto[]` | Incluye cantidad/lista de técnicos según el detalle. |
| `/especialidad/:id` | GET | `id` entero positivo | `EspecialidadResponseDto` | Incluye técnicos asociados en solo lectura. |
| `/especialidad` | POST / PUT `/:id` | `CreateEspecialidadDto` / `UpdateEspecialidadDto` | `EspecialidadResponseDto` | Alta y edición parcial. |
| `/repuesto` | GET | Query opcional: `stockBajo=true\|false` | `RepuestoResponseDto[]` | Puede filtrar stock bajo; incluye faltante y cantidad de proveedores. |
| `/repuesto/stock-bajo` | GET | Ninguno | `RepuestoResponseDto[]` | Devuelve únicamente repuestos bajo el mínimo. |
| `/repuesto/:id` | GET | `id` entero positivo | `RepuestoResponseDto` | Incluye unidad de medida y proveedores con condiciones. |
| `/repuesto` | POST / PUT `/:id` | `CreateRepuestoDto` / `UpdateRepuestoDto` | `RepuestoResponseDto` | Alta y edición parcial; permite advertir stock actual menor al mínimo. |
| `/repuesto/:id/proveedores` | POST | `AssociateRepuestoProveedorDto` | `RepuestoProveedorResponseDto` | Asocia proveedor, precio y plazo de entrega. |
| `/repuesto/:id/proveedores/:proveedorId` | PUT | `AssociateRepuestoProveedorDto` sin `proveedorId` | `RepuestoProveedorResponseDto` | Actualiza condiciones manteniendo visible el proveedor. |
| `/proveedor` | GET | Ninguno | `ProveedorResponseDto[]` | Listado para gestión y selección en asociaciones. |
| `/proveedor/:id` | GET | `id` entero positivo | `ProveedorResponseDto` | Incluye repuestos suministrados en solo lectura. |
| `/proveedor` | POST / PUT `/:id` | `CreateProveedorDto` / `UpdateProveedorDto` | `ProveedorResponseDto` | Alta y edición parcial. |
| `/orden` | GET | Query opcional: `activoId` | `OrdenMantenimientoResponseDto[]` | Filtra por activo; el detalle incluye relaciones y costos calculados. |
| `/orden/:id` | GET | `id` entero positivo | `OrdenMantenimientoResponseDto` | Incluye activo, tipo, prioridad, estado, técnicos, repuestos e historiales. |
| `/orden/usuario` | GET | Identidad del token | `OrdenMantenimientoResponseDto[]` | Consulta las órdenes del usuario autenticado. |
| `/orden` | POST / PUT `/:id` | `CreateOrdenDto` / `UpdateOrdenDto` | `OrdenMantenimientoResponseDto` | Crea/edita solicitudes; conserva estado y datos derivados según reglas del servicio. |
| Catálogos (`/modelo`, `/marca`, `/tipoCombustible`, `/nivelCriticidad`, `/estadoActivo`, `/unidadMedida`, `/nivelCertificacion`, `/prioridad`, `/tipoMantenimiento`, `/claseMantenimiento`, `/usuario`) | GET `/` y `/:id` | `id` solo en detalle | DTO de respuesta del recurso | Consultas auxiliares para combos, filtros y formularios; sin filtros adicionales. |

## Guía de imágenes

Los archivos se guardan en assets/uploads y se sirven desde /images/nombre.ext. Se aceptan JPG, PNG y WEBP, con un máximo de 2 MB y validación de extensión, tipo y firma. Los nombres nuevos son únicos. Las imágenes subidas no se versionan; las 12 ilustraciones del seed sí se incluyen.

| Método | Ruta | Uso |
| --- | --- | --- |
| POST | /images/upload | multipart/form-data, campo image; devuelve data.fileName y data.url. |
| GET | /images/files | Listar nombres y URLs de imágenes. |
| GET | /images/download/:name | Descargar un archivo. |
| GET | /images/:name | Acceder a una imagen pública. |
| PUT | /activo/:id/imagen | Subir y guardar la imagen del vehículo en una operación. |

La base guarda solo el nombre del archivo. El seed fue actualizado para usar los nombres locales; no es necesario ni recomendable volver a ejecutar el seed sobre los datos actuales. Angular reconoce también las rutas uploads/activos del seed anterior.

previousFileName es opcional al subir: elimina una imagen anterior solamente cuando ya no está asociada a vehículos. Para reemplazar imágenes de un vehículo, usar PUT /activo/:id/imagen; primero guarda el nombre nuevo y después limpia el anterior. Las imágenes compartidas y las ilustraciones del seed se conservan. Si falla la validación o la escritura en la base, se elimina la subida nueva. Las pruebas de imágenes usan una carpeta temporal, nunca los archivos del proyecto.

Las solicitudes de carga usan la variable imageFile. En Postman Desktop se puede seleccionar el archivo manualmente; con CLI se indica su ruta absoluta mediante --env-var. No establecer Content-Type: el cliente genera el boundary de multipart. La API mantiene el manejo global de errores de la guía 4; Multer responde 400 para exceso de tamaño o campo incorrecto.

### Ajustes de validación del Avance 1

DELETE elimina físicamente una categoría solo si no tiene activos asociados. La clave foránea con Restrict conserva la protección si aparece una asociación concurrente. El PUT heredado con activo=false mantiene la comprobación de activos y no reemplaza la eliminación. La baja del activo sigue siendo lógica.
PUT /activo/:id/baja rechaza cualquier orden asociada, incluso cerrada, conforme al contrato de baja lógica del avance. El cambio administrativo mediante /estado conserva su regla específica de bloquear órdenes abiertas.
Los técnicos incluyen antiguedadAnios en cada especialidad, calculada como años completos desde fechaCertificacion, además de cantidadEspecialidades.
Las tarifas y precios aceptan como máximo dos decimales y respetan los rangos Decimal(10,2) y Decimal(12,2) del modelo. Los DTO de técnicos y proveedores limitan el correo a 150 caracteres.
El ejemplo de orden de Postman usa OM-2026-9001: para repetir la creación se debe elegir otro código válido que no exista. Las pruebas automáticas de estas reglas utilizan Prisma simulado y no modifican la base real.

## Preparar una base nueva para el Avance 1

MariaDB de XAMPP es el motor aceptado para este proyecto; el conector de Prisma se configura como mysql. La base de trabajo existente se conserva. Para comprobar la reconstrucción, crear una base vacía independiente desde phpMyAdmin y configurar DATABASE_URL para esa base en una terminal o copia del proyecto de pruebas.

La secuencia, desde api y con DATABASE_URL apuntando a la base nueva, es:

```powershell
npm ci
npm run generate
npm run migrate:deploy
npm run seed
npx prisma migrate status
npm run dev
```

En Prisma 7 el seed se ejecuta explícitamente. No usar migrate reset ni ejecutar el seed sobre la base de trabajo: seed.ts elimina sus registros antes de cargar los ejemplos. La base existente sin _prisma_migrations requiere una estrategia de baseline antes de administrarla con Migrate; no se modifica automáticamente por este procedimiento.

El seed incluye 12 activos, 8 categorías, 10 técnicos, 9 especialidades, 12 repuestos, 9 proveedores y 12 órdenes, además de catálogos y relaciones N:N. Incluye stock bajo, técnicos con varias especialidades y vehículos en distintos estados.

## DTOs de respuesta

src/dtos/response.dto.ts define los contratos HTTP y sus funciones de conversión. Los controladores del Avance 1 convierten los resultados del servicio antes de responder. Se seleccionan explícitamente los campos públicos, incluidas las relaciones: un campo nuevo en Prisma no se publica automáticamente. Las fechas salen como texto ISO y los Decimal como texto decimal; nunca se exponen _count ni hashes de contraseña.

Los services conservan las reglas y los cálculos de negocio. El middleware validateRequest valida los DTOs de entrada Zod; ErrorMiddleware transforma los errores. Crear una orden con un vehículo inexistente devuelve 404; otras referencias inválidas mantienen el código definido para cada operación.

## Ejecutar Postman CLI localmente

Primero iniciá la API conectada a la base de demostración. Desde `api`, con Postman CLI instalado:

```powershell
postman collection run "postman/Flota Mantenida Avance 3.postman_collection.json" --env-var "baseUrl=http://localhost:3000" --env-var "contrasenaDemo=Flota2026*" --no-report-events
```

Si la API usa otro puerto o la base de demostración se pobló con `SEED_PASSWORD`, ajustá las variables del comando.

## Dependencias transitivas del reporte y Prisma

Se mantienen Prisma 7.10.1 y ExcelJS 4.4.0. `package.json` fija mediante `overrides` las versiones `effect@3.22.1` bajo `@prisma/config` y `uuid@11.1.1` bajo ExcelJS. Corrigen los avisos GHSA-7589-6fvf-x4pw y GHSA-w5hq-g745-h8pq sin bajar Prisma de versión ni reemplazar la librería asignada para la investigación.

ExcelJS utiliza `uuid.v4()` por CommonJS; la versión fijada conserva esa exportación. El generador de Prisma, la compilación y las pruebas deben ejecutarse después de actualizar estas dependencias. Usar `npm ci` para reproducir el lockfile. No aplicar `npm audit fix --force`: las alternativas automáticas pueden cambiar versiones principales incompatibles con el curso.

Referencias: <https://github.com/advisories/GHSA-7589-6fvf-x4pw> y <https://github.com/advisories/GHSA-w5hq-g745-h8pq>.
