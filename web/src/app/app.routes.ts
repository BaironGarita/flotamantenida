import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
    title: 'Iniciar sesión | Flota Mantenida',
  },
  {
    path: 'acceso-denegado',
    loadComponent: () => import('./pages/unauthorized/unauthorized').then((m) => m.Unauthorized),
    title: 'Acceso no autorizado | Flota Mantenida',
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    loadComponent: () => import('./layout/main-layout/main-layout').then((m) => m.MainLayout),
    children: [
      {
        path: '',
        loadComponent: () => import('./pages/home/home').then((m) => m.Home),
        title: 'Inicio | Flota Mantenida',
      },
      {
        path: 'vehiculos',
        children: [
          {
            path: '',
            loadComponent: () => import('./features/activos/asset-list').then((m) => m.AssetList),
            title: 'Vehículos | Flota Mantenida',
          },
          {
            path: 'nuevo',
            canActivate: [roleGuard],
            data: { roles: ['Administrador'] },
            loadComponent: () => import('./features/activos/asset-form').then((m) => m.AssetForm),
            title: 'Nuevo activo | Flota Mantenida',
          },
          {
            path: ':id/editar',
            canActivate: [roleGuard],
            data: { roles: ['Administrador'] },
            loadComponent: () => import('./features/activos/asset-form').then((m) => m.AssetForm),
            title: 'Editar activo | Flota Mantenida',
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./features/activos/asset-detail').then((m) => m.AssetDetailPage),
            title: 'Detalle de activo | Flota Mantenida',
          },
        ],
      },
      {
        path: 'ordenes',
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./pages/ordenes/ordenes-list/ordenes-list').then((m) => m.OrdenesList),
            title: 'Órdenes | Flota Mantenida',
          },
          {
            path: 'nueva',
            canActivate: [roleGuard],
            data: { roles: ['Administrador', 'Solicitante/Consulta'] },
            loadComponent: () => import('./pages/ordenes/orden-form').then(m => m.OrdenForm),
            title: 'Nueva solicitud | Flota Mantenida',
          },
          {
            path: ':id/costos',
            canActivate: [roleGuard],
            data: { roles: ['Administrador', 'Coordinador/Técnico'] },
            loadComponent: () =>
              import('./features/reportes/order-cost-report').then((m) => m.OrderCostReport),
            title: 'Costos de orden | Flota Mantenida',
          },
          {
            path: ':id',
            loadComponent: () => import('./pages/ordenes/orden-detail').then(m => m.OrdenDetail),
            title: 'Detalle de orden | Flota Mantenida',
          },
        ],
      },
      {
        path: 'dashboard',
        canActivate: [roleGuard],
        data: { roles: ['Administrador'] },
        loadComponent: () =>
          import('./features/reportes/operations-dashboard').then((m) => m.OperationsDashboard),
        title: 'Dashboard | Flota Mantenida',
      },
      {
        path: 'preventivo',
        canActivate: [roleGuard],
        data: { roles: ['Administrador', 'Coordinador/Técnico'] },
        loadComponent: () =>
          import('./features/preventivo/preventive-dashboard').then((m) => m.PreventiveDashboard),
        title: 'Mantenimiento preventivo | Flota Mantenida',
      },
      {
        path: 'reportes/costos-categoria',
        canActivate: [roleGuard],
        data: { roles: ['Administrador'] },
        loadComponent: () =>
          import('./features/reportes/category-cost-report').then((m) => m.CategoryCostReport),
        title: 'Costos por categoría | Flota Mantenida',
      },
      {
        path: 'usuarios',
        canActivate: [roleGuard],
        data: { roles: ['Administrador'] },
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./pages/usuarios/usuarios-list/usuarios-list').then((m) => m.UsuariosList),
            title: 'Usuarios | Flota Mantenida',
          },
          {
            path: 'nuevo',
            loadComponent: () =>
              import('./pages/usuarios/usuario-form/usuario-form').then((m) => m.UsuarioForm),
            title: 'Registrar usuario | Flota Mantenida',
          },
          {
            path: ':id/editar',
            loadComponent: () =>
              import('./pages/usuarios/usuario-form/usuario-form').then((m) => m.UsuarioForm),
            title: 'Editar usuario | Flota Mantenida',
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./pages/usuarios/usuario-detail/usuario-detail').then((m) => m.UsuarioDetail),
            title: 'Detalle del usuario | Flota Mantenida',
          },
        ],
      },
      ...[
        {
          path: 'categorias',
          canActivate: [roleGuard],
          data: { roles: ['Administrador', 'Coordinador/Técnico'] },
          children: [
            {
              path: '',
              loadComponent: () =>
                import('./features/categorias/category-list').then((m) => m.CategoryList),
              title: 'Categorías | Flota Mantenida',
            },
            {
              path: 'nueva',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/categorias/category-form').then((m) => m.CategoryForm),
              title: 'Nueva categoría | Flota Mantenida',
            },
            {
              path: ':id/editar',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/categorias/category-form').then((m) => m.CategoryForm),
              title: 'Editar categoría | Flota Mantenida',
            },
            {
              path: ':id',
              loadComponent: () =>
                import('./features/categorias/category-detail').then((m) => m.CategoryDetail),
              title: 'Detalle de categoría | Flota Mantenida',
            },
          ],
        },
        {
          path: 'tecnicos',
          canActivate: [roleGuard],
          data: { roles: ['Administrador', 'Coordinador/Técnico'] },
          children: [
            {
              path: '',
              loadComponent: () =>
                import('./features/tecnicos/technician-list').then((m) => m.TechnicianList),
              title: 'Técnicos | Flota Mantenida',
            },
            {
              path: 'nuevo',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/tecnicos/technician-form').then((m) => m.TechnicianForm),
              title: 'Nuevo técnico | Flota Mantenida',
            },
            {
              path: ':id/editar',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/tecnicos/technician-form').then((m) => m.TechnicianForm),
              title: 'Editar técnico | Flota Mantenida',
            },
            {
              path: ':id',
              loadComponent: () =>
                import('./features/tecnicos/technician-detail').then((m) => m.TechnicianDetail),
              title: 'Detalle de técnico | Flota Mantenida',
            },
          ],
        },
        {
          path: 'especialidades',
          canActivate: [roleGuard],
          data: { roles: ['Administrador', 'Coordinador/Técnico'] },
          children: [
            {
              path: '',
              loadComponent: () =>
                import('./features/especialidades/specialty-list').then((m) => m.SpecialtyList),
              title: 'Especialidades | Flota Mantenida',
            },
            {
              path: 'nueva',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/especialidades/specialty-form').then((m) => m.SpecialtyForm),
              title: 'Nueva especialidad | Flota Mantenida',
            },
            {
              path: ':id/editar',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/especialidades/specialty-form').then((m) => m.SpecialtyForm),
              title: 'Editar especialidad | Flota Mantenida',
            },
            {
              path: ':id',
              loadComponent: () =>
                import('./features/especialidades/specialty-detail').then((m) => m.SpecialtyDetail),
              title: 'Detalle de especialidad | Flota Mantenida',
            },
          ],
        },
        {
          path: 'repuestos',
          canActivate: [roleGuard],
          data: { roles: ['Administrador', 'Coordinador/Técnico'] },
          children: [
            {
              path: '',
              loadComponent: () => import('./features/repuestos/part-list').then((m) => m.PartList),
              title: 'Repuestos | Flota Mantenida',
            },
            {
              path: 'nuevo',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () => import('./features/repuestos/part-form').then((m) => m.PartForm),
              title: 'Nuevo repuesto | Flota Mantenida',
            },
            {
              path: ':id/editar',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () => import('./features/repuestos/part-form').then((m) => m.PartForm),
              title: 'Editar repuesto | Flota Mantenida',
            },
            {
              path: ':id',
              loadComponent: () =>
                import('./features/repuestos/part-detail').then((m) => m.PartDetail),
              title: 'Detalle de repuesto | Flota Mantenida',
            },
          ],
        },
        {
          path: 'proveedores',
          canActivate: [roleGuard],
          data: { roles: ['Administrador', 'Coordinador/Técnico'] },
          children: [
            {
              path: '',
              loadComponent: () =>
                import('./features/proveedores/supplier-list').then((m) => m.SupplierList),
              title: 'Proveedores | Flota Mantenida',
            },
            {
              path: 'nuevo',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/proveedores/supplier-form').then((m) => m.SupplierForm),
              title: 'Nuevo proveedor | Flota Mantenida',
            },
            {
              path: ':id/editar',
              canActivate: [roleGuard],
              data: { roles: ['Administrador'] },
              loadComponent: () =>
                import('./features/proveedores/supplier-form').then((m) => m.SupplierForm),
              title: 'Editar proveedor | Flota Mantenida',
            },
            {
              path: ':id',
              loadComponent: () =>
                import('./features/proveedores/supplier-detail').then((m) => m.SupplierDetail),
              title: 'Detalle de proveedor | Flota Mantenida',
            },
          ],
        },
      ],
    ],
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
    title: 'Página no encontrada | Flota Mantenida',
  },
];
