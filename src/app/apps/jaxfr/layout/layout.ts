import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { filter, map, startWith } from 'rxjs/operators';

import { AppSettingsService } from '../../../core/services/app-settings.service';
import { AuthService } from '../../../core/services/auth.service';
import { PresenceService } from '../../../core/services/presence.service';
import { PushService } from '../../../core/services/push.service';
import { ThemeService } from '../../../core/services/theme.service';
import { AppToolbar } from '../../../core/components/app-toolbar/app-toolbar';
import { isCgPanelPath } from '../../../core/domains/cg/cg.util';
import { ShellAccount } from './shell-account';
import { ShellNavService } from './shell-nav.service';
import { ShellSidebar } from './shell-sidebar';

const SHELL_DRAWER_MQ = '(max-width: 800px)';
const SIDEBAR_OPEN_KEY = 'jaxfr.shell.sidebar-open';

function readDesktopSidebarOpen(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeDesktopSidebarOpen(open: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_OPEN_KEY, open ? '1' : '0');
  } catch {
    // Private mode can reject storage; the in-memory flag still applies.
  }
}

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [AppToolbar, RouterOutlet, ShellSidebar, ShellAccount, MatButtonModule, MatIconModule],
  templateUrl: './layout.html',
  styleUrl: './layout.scss',
  host: {
    '[class.print-route]': 'isPrintRoute()',
    '[class.dl-route]': 'isDailyLogRoute()',
  },
})
export class Layout {
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);
  private readonly breakpoint = inject(BreakpointObserver);
  private readonly auth = inject(AuthService);
  private readonly presence = inject(PresenceService);

  readonly isDrawer = signal(this.breakpoint.isMatched(SHELL_DRAWER_MQ));
  readonly desktopOpen = signal(readDesktopSidebarOpen());
  readonly drawerOpen = signal(false);

  readonly sidebarVisible = computed(() =>
    this.isDrawer() ? this.drawerOpen() : this.desktopOpen(),
  );

  readonly toolbarAppearance = computed(() =>
    this.theme.visualTheme() === 'aero' ? 'aero' : 'default',
  );

  readonly isPrintRoute = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.isDocsignPrint(event.urlAfterRedirects)),
      startWith(this.isDocsignPrint(this.router.url)),
    ),
    { initialValue: this.isDocsignPrint(this.router.url) },
  );

  readonly isWelcomeRoute = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.isWelcome(event.urlAfterRedirects)),
      startWith(this.isWelcome(this.router.url)),
    ),
    { initialValue: this.isWelcome(this.router.url) },
  );

  readonly isCgPanelRoute = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => isCgPanelPath(event.urlAfterRedirects.split(/[?#]/)[0] || '/')),
      startWith(isCgPanelPath(this.router.url.split(/[?#]/)[0] || '/')),
    ),
    { initialValue: isCgPanelPath(this.router.url.split(/[?#]/)[0] || '/') },
  );

  readonly isDailyLogRoute = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.isDailyLog(event.urlAfterRedirects)),
      startWith(this.isDailyLog(this.router.url)),
    ),
    { initialValue: this.isDailyLog(this.router.url) },
  );

  /** CG Panel and Daily Log keep their own full-screen surface. */
  readonly showShellTop = computed(
    () => !this.isDailyLogRoute() && !this.isCgPanelRoute(),
  );

  /** Toolbar home → Welcome on every feature route (restored after sidebar shell). */
  readonly showHomeButton = computed(() => !this.isWelcomeRoute());

  constructor() {
    inject(PushService);
    inject(AppSettingsService);
    inject(ShellNavService);

    this.breakpoint
      .observe(SHELL_DRAWER_MQ)
      .pipe(takeUntilDestroyed())
      .subscribe((result) => {
        this.isDrawer.set(result.matches);
        if (result.matches) this.drawerOpen.set(false);
      });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.closeDrawer());
  }

  toggleSidebar(): void {
    if (this.isDrawer()) {
      this.drawerOpen.update((open) => !open);
      return;
    }
    this.desktopOpen.update((open) => {
      const next = !open;
      writeDesktopSidebarOpen(next);
      return next;
    });
  }

  closeDrawer(): void {
    if (this.isDrawer()) this.drawerOpen.set(false);
  }

  async onSignOut(): Promise<void> {
    await this.presence.flush();
    await this.auth.logout();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeDrawer();
  }

  private isWelcome(url: string): boolean {
    const path = url.split(/[?#]/)[0] || '/';
    return path === '/' || path === '/welcome';
  }

  private isDocsignPrint(url: string): boolean {
    return url.split('?')[0].includes('/docsign/print/');
  }

  private isDailyLog(url: string): boolean {
    return url.split('?')[0].startsWith('/daily-log');
  }
}
