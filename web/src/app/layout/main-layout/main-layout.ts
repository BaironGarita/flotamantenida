import { Component, computed, inject } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatIconModule } from '@angular/material/icon';
import { Header } from '../header/header';
import { Footer } from '../footer/footer';
import { MenuItem } from '../../core/models/navigation';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatIconModule,
    Header,
    Footer,
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
})
export class MainLayout {
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly auth = inject(AuthService);
  readonly compact = toSignal(
    this.breakpoints.observe('(max-width: 1100px)').pipe(map((result) => result.matches)),
    { initialValue: this.breakpoints.isMatched('(max-width: 1100px)') },
  );
  private readonly allPublicMenu: MenuItem[] = [
    { label: 'Inicio', path: '/', icon: 'home' },
    { label: 'Vehículos', path: '/vehiculos', icon: 'local_shipping' },
  ];
  private readonly allMaintenanceMenu: MenuItem[] = [
    { label: 'Mantenimiento preventivo', path: '/preventivo', icon: 'event_repeat' },
    { label: 'Categorías', path: '/categorias', icon: 'category' },
    { label: 'Técnicos', path: '/tecnicos', icon: 'engineering' },
    { label: 'Especialidades', path: '/especialidades', icon: 'build' },
    { label: 'Repuestos', path: '/repuestos', icon: 'inventory_2' },
    { label: 'Proveedores', path: '/proveedores', icon: 'store' },
  ];
  private readonly allManagementMenu: MenuItem[] = [
    { label: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
    { label: 'Órdenes', path: '/ordenes', icon: 'assignment' },
    { label: 'Costos por categoría', path: '/reportes/costos-categoria', icon: 'download' },
    { label: 'Usuarios', path: '/usuarios', icon: 'group' },
  ];
  readonly publicMenu = computed(() => this.allPublicMenu);
  readonly maintenanceMenu = computed(() => {
    const role = this.auth.usuario()?.rol.nombre;
    return role === 'Administrador' || role === 'Coordinador/Técnico'
      ? this.allMaintenanceMenu
      : [];
  });
  readonly managementMenu = computed(() => {
    const role = this.auth.usuario()?.rol.nombre;
    if (role === 'Administrador') return this.allManagementMenu;
    return this.allManagementMenu.filter((item) => item.path === '/ordenes');
  });
}
