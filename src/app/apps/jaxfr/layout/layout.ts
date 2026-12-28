import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { filter, map, startWith } from 'rxjs/operators';

import { AccessService } from '../../../core/services/access.service';
import { AppSettingsService } from '../../../core/services/app-settings.service';
import { AuthService } from '../../../core/services/auth.service';
import { PresenceService } from '../../../core/services/presence.service';
import { PushService } from '../../../core/services/push.service';
import { ThemeService } from '../../../core/services/theme.service';
import { AppToolbar } from '../../../core/components/app-toolbar/app-toolbar';
import { isCgPanelPath } from '../../../core/domains/cg/cg.util';
import { AiChat } from '../features/ai/ai-chat';
import { AiService } from '../features/ai/ai.service';
import { AppFeatureService } from '../features/development/app-feature/app-feature.service';
import { ShellAccount } from './shell-account';
import { ShellSidebar } from './shell-sidebar';

const SHELL_DRAWER_MQ = '(max-width: 800px)';
const SIDEBAR_OPEN_KEY = 'jaxfr.shell.sidebar-open';
const TOGGLE_TOP_KEY = 'jaxfr.shell.toggle-top';
const TOGGLE_HEIGHT_PX = 44;

/** Center percent that keeps the 44px tab fully on screen, including the edges. */
function clampToggleTop(top: number): number {
  const half = (TOGGLE_HEIGHT_PX / 2 / Math.max(window.innerHeight, 1)) * 100;
  return Math.min(100 - half, Math.max(half, top));
}

function readToggleTop(): number {
  try {
    const raw = Number(localStorage.getItem(TOGGLE_TOP_KEY));
    if (!Number.isFinite(raw)) return 50;
    return clampToggleTop(raw);
  } catch {
    return 50;
  }
}

function writeToggleTop(top: number): void {
  try {
    localStorage.setItem(TOGGLE_TOP_KEY, String(Math.round(top * 10) / 10));
  } catch {
    // Private mode can reject storage; the in-memory position still applies.
  }
}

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
  imports: [
    AppToolbar,
    RouterOutlet,
    RouterLink,
    ShellSidebar,
    ShellAccount,
    AiChat,
    MatButtonModule,
    MatIconModule,
  ],
  templateUrl: './layout.html',
  styleUrl: './layout.scss',
  host: {
    '[class.print-route]': 'isPrintRoute()',
    '[class.dl-route]': 'isDailyLogRoute()',
    '[class.welcome-route]': 'isWelcomeRoute()',
  },
})
export class Layout {
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);
  private readonly breakpoint = inject(BreakpointObserver);
  private readonly auth = inject(AuthService);
  private readonly access = inject(AccessService);
  private readonly appFeatures = inject(AppFeatureService);
  private readonly presence = inject(PresenceService);
  readonly aiService = inject(AiService);

  readonly isDrawer = signal(this.breakpoint.isMatched(SHELL_DRAWER_MQ));
  readonly desktopOpen = signal(readDesktopSidebarOpen());
  readonly drawerOpen = signal(false);

  readonly sidebarVisible = computed(() =>
    this.isDrawer() ? this.drawerOpen() : this.desktopOpen(),
  );

  /** Desktop collapse keeps an icon rail. Phones use the overlay drawer. */
  readonly rail = computed(() => !this.isDrawer() && !this.desktopOpen());
  /** Vertical center of the sidebar toggle, as a percentage of the viewport. */
  readonly toggleTop = signal(readToggleTop());
  readonly toggleDragging = signal(false);
  private dragOriginY = 0;
  private dragOriginTop = 50;
  private dragMoved = false;
  private pointerHandled = false;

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

  readonly isAiRoute = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.isAi(event.urlAfterRedirects)),
      startWith(this.isAi(this.router.url)),
    ),
    { initialValue: this.isAi(this.router.url) },
  );

  readonly canUseAi = computed(() => {
    if (this.auth.isSuperAdmin()) return true;
    const feature = this.appFeatures.features().find((f) => f.name === 'AI');
    if (!feature) return false;
    return (
      this.access.hasFeature(feature.tb_tyapp_ap_ftr_id) &&
      this.access.isAppActive(feature.app_id)
    );
  });

  readonly showAiDrawer = computed(
    () => this.aiService.drawerOpen() && !this.isAiRoute() && this.canUseAi(),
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
      .subscribe((event) => {
        this.closeDrawer();
        if (this.isAi(event.urlAfterRedirects)) {
          this.aiService.closeDrawer();
        }
      });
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

  onTogglePointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const handle = event.currentTarget;
    if (!(handle instanceof HTMLElement)) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    this.dragOriginY = event.clientY;
    this.dragOriginTop = this.toggleTop();
    this.dragMoved = false;
    this.pointerHandled = true;
    this.toggleDragging.set(true);
  }

  onTogglePointerMove(event: PointerEvent): void {
    if (!this.toggleDragging()) return;
    const dy = event.clientY - this.dragOriginY;
    if (Math.abs(dy) > 4) this.dragMoved = true;
    const next = this.dragOriginTop + (dy / window.innerHeight) * 100;
    this.toggleTop.set(clampToggleTop(next));
  }

  onTogglePointerUp(): void {
    if (!this.toggleDragging()) return;
    this.toggleDragging.set(false);
    if (this.dragMoved) {
      writeToggleTop(this.toggleTop());
      this.dragMoved = false;
      return;
    }
    this.toggleSidebar();
  }

  onToggleClick(): void {
    if (this.pointerHandled) {
      this.pointerHandled = false;
      return;
    }
    this.toggleSidebar();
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
    if (this.aiService.drawerOpen()) {
      this.aiService.closeDrawer();
      return;
    }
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

  private isAi(url: string): boolean {
    return url.split(/[?#]/)[0].startsWith('/ai');
  }
}
