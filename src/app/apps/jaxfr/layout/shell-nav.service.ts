import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs/operators';

import { APP_CONFIG } from '../../../app.constants';
import { TyappApp } from '../../../core/models/app.model';
import { RecordStatus } from '../../../core/models/status.enum';
import { formatCountBadge } from '../../../core/utils/badge.util';
import { AccessService } from '../../../core/services/access.service';
import { AppRegistryService } from '../../../core/services/app-registry.service';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { AppFeature } from '../features/development/app-feature/app-feature.model';
import { AppFeatureService } from '../features/development/app-feature/app-feature.service';
import { AppLogService } from '../features/development/app-log/app-log.service';
import {
  formatVersion,
  isDeployLag,
  resolveLatestLogVersion,
} from '../features/development/app-log/app-log.util';
import { ChatService } from '../features/chat/chat.service';
import { formatUnreadBadge, totalUnreadCount } from '../features/chat/chat.util';
import { DOCSIGN_PENDING_BADGE_MAX } from '../features/docsign/docsign.constants';
import { DocsignService } from '../features/docsign/docsign.service';
import { pendingSignatureCount } from '../features/docsign/docsign.util';
import { FeatureHubLink, FEATURE_HUBS } from '../pages/feature-hub/feature-hub.config';
import {
  ARCHIVE_IMAGES,
  HUB_ROUTES,
  isLauncherShipped,
  launcherGroup,
  launcherImage,
  launcherLabel,
} from '../pages/welcome/launcher.registry';

const CHAT_LAUNCHER_NAME = 'Chat';
const DOCSIGN_LAUNCHER_NAME = 'DocSign';
const LAST_ORDER = Number.MAX_SAFE_INTEGER;

const hubLinks = (hub: string): FeatureHubLink[] => FEATURE_HUBS[hub]?.links ?? [];

const CATEGORY_LINKS: Record<string, FeatureHubLink[]> = {
  Work: hubLinks('work'),
  Development: hubLinks('development'),
  Users: hubLinks('user'),
  Article: [
    { title: 'Feed', icon: 'dynamic_feed', route: '/article/feed' },
    { title: 'Articles', icon: 'list', route: '/article/list' },
  ],
  Workout: [
    { title: 'Sessions', icon: 'fitness_center', route: '/fit/list' },
    { title: 'Feed', icon: 'forum', route: '/fit/thread' },
    { title: 'Routines', icon: 'view_list', route: '/fit/patterns' },
  ],
  DocSign: [
    { title: 'Documents', icon: 'list', route: '/docsign/list' },
    { title: 'Prints', icon: 'print', route: '/docsign/prints' },
    { title: 'Signature', icon: 'draw', route: '/docsign/signature' },
  ],
};

export interface ShellNavLink {
  title: string;
  route: string;
}

export interface ShellNavItem {
  key: string;
  label: string;
  route: string;
  image: string | null;
  icon: string;
  links: ShellNavLink[];
  badge: string | null;
  badgeAria: string | null;
}

interface NavCategory {
  name: string;
  icon: string;
  image: string | null;
  route: string;
  appOrder: number;
  order: number;
  links: ShellNavLink[];
  shipped: boolean;
  group: 'features' | 'settings';
}

function routeMatches(path: string, route: string): boolean {
  if (!route.startsWith('/')) return false;
  if (path === route) return true;
  const prefix = route.endsWith('/') ? route : `${route}/`;
  return path.startsWith(prefix);
}

@Injectable({ providedIn: 'root' })
export class ShellNavService {
  private readonly auth = inject(AuthService);
  private readonly access = inject(AccessService);
  private readonly features = inject(AppFeatureService);
  private readonly apps = inject(AppRegistryService);
  private readonly theme = inject(ThemeService);
  private readonly chat = inject(ChatService);
  private readonly docsign = inject(DocsignService);
  private readonly appLogs = inject(AppLogService);
  private readonly router = inject(Router);

  /** undefined follows the current page; null forces every group closed. */
  private readonly expandedOverride = signal<string | null | undefined>(undefined);

  readonly versionDate = APP_CONFIG.versionDate;
  readonly userProfile = this.auth.userProfile;
  readonly logoSrc = computed(() =>
    this.theme.resolvedColorMode() === 'dark' ? 'logo-dark.svg' : 'logo.svg',
  );
  /** Box mark only, for the collapsed desktop rail. */
  readonly iconSrc = computed(() =>
    this.theme.resolvedColorMode() === 'dark' ? 'icon-dark.svg' : 'icon.svg',
  );
  readonly appVersion = computed(() => formatVersion(APP_CONFIG.version));
  readonly latestLogVersion = computed(() => {
    const latest = resolveLatestLogVersion(this.appLogs.logs());
    return latest ? formatVersion(latest) : null;
  });
  readonly deployLag = computed(() =>
    isDeployLag(this.appLogs.logs(), APP_CONFIG.version),
  );

  readonly loading = computed(
    () => this.features.loading() || this.apps.loading(),
  );

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly path = computed(() => this.url().split(/[?#]/)[0] || '/');

  readonly items = computed(() => this.buildItems());

  readonly expandedKey = computed(() => {
    const override = this.expandedOverride();
    if (override !== undefined) return override;
    return this.featureKeyForPath(this.path());
  });

  constructor() {
    void this.features.fetchAllFeatures();
    void this.apps.fetchAllApps();
    void this.access.fetchMyAccess();
    void this.docsign.fetchAllDocuments();
    void this.appLogs.fetchAllLogs();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.expandedOverride.set(undefined));
  }

  toggleExpanded(item: ShellNavItem): void {
    if (!item.links.length) return;
    const open = this.expandedKey() === item.key;
    this.expandedOverride.set(open ? null : item.key);
  }

  isExpanded(item: ShellNavItem): boolean {
    return !!item.links.length && this.expandedKey() === item.key;
  }

  isNameActive(item: ShellNavItem): boolean {
    if (this.activeLink(item)) return false;
    return routeMatches(this.path(), item.route);
  }

  activeLink(item: ShellNavItem): string | null {
    let best: string | null = null;
    for (const link of item.links) {
      if (!routeMatches(this.path(), link.route)) continue;
      if (!best || link.route.length > best.length) best = link.route;
    }
    return best;
  }

  private featureKeyForPath(path: string): string | null {
    let best: { key: string; length: number } | null = null;
    for (const item of this.items()) {
      const routes = [item.route, ...item.links.map((link) => link.route)];
      for (const route of routes) {
        if (!routeMatches(path, route)) continue;
        if (!best || route.length > best.length) {
          best = { key: item.key, length: route.length };
        }
      }
    }
    return best?.key ?? null;
  }

  private buildItems(): ShellNavItem[] {
    this.access.myFeatureIds();
    const catalog = this.features.features();
    const apps = this.apps.apps();
    const categories = catalog
      .filter((feature) => this.isVisibleFeature(feature))
      .map((feature) => this.toCategory(feature, apps))
      .filter((category) => category.shipped)
      .sort((a, b) => {
        const appDiff = a.appOrder - b.appOrder;
        if (appDiff !== 0) return appDiff;
        return a.order - b.order;
      });

    const features = categories.filter((category) => category.group === 'features');
    const settings = categories.filter((category) => category.group === 'settings');
    const rows = [...features, ...settings].map((category) =>
      this.toItem(category),
    );

    if (!this.auth.isSuperAdmin()) return rows;

    for (const link of hubLinks('archive')) {
      rows.push({
        key: `archive:${link.route}`,
        label: link.title,
        route: link.route,
        image: ARCHIVE_IMAGES[link.icon] ?? null,
        icon: link.icon,
        links: [],
        badge: null,
        badgeAria: null,
      });
    }
    return rows;
  }

  private isVisibleFeature(feature: AppFeature): boolean {
    if (feature.name === 'Archive') return false;
    if (!feature.show_in_launcher) return false;
    if (feature.status !== RecordStatus.Active) return false;
    if (!feature.route || !feature.icon) return false;
    if (!this.access.isAppActive(feature.app_id)) return false;
    if (feature.name === 'Users' && this.auth.isAdmin()) return true;
    return this.access.hasFeature(feature.tb_tyapp_ap_ftr_id);
  }

  private toCategory(feature: AppFeature, apps: TyappApp[]): NavCategory {
    const name = feature.name;
    const links = this.linksFor(name).map((link) => ({
      title: link.title,
      route: link.route,
    }));
    const app = apps.find((row) => row.tb_tyapp_app_id === feature.app_id);
    return {
      name,
      icon: feature.icon as string,
      image: launcherImage(name),
      route: this.featureHubRoute(name, feature.route as string),
      appOrder: app?.customized_order ?? LAST_ORDER,
      order: feature.customized_order ?? LAST_ORDER,
      links: isLauncherShipped(name) && links.length > 1 ? links : [],
      shipped: isLauncherShipped(name),
      group: launcherGroup(name),
    };
  }

  private toItem(category: NavCategory): ShellNavItem {
    const badge = this.badgeFor(category.name);
    return {
      key: category.name,
      label: launcherLabel(category.name),
      route: category.route,
      image: category.image,
      icon: category.icon,
      links: category.links,
      badge: badge?.label ?? null,
      badgeAria: badge
        ? `${launcherLabel(category.name)}, ${badge.label} ${badge.ariaSuffix}`
        : null,
    };
  }

  private badgeFor(
    name: string,
  ): { label: string; ariaSuffix: string } | null {
    if (name === CHAT_LAUNCHER_NAME) {
      const label = formatUnreadBadge(totalUnreadCount(this.chat.unreadByRoomId()));
      return label ? { label, ariaSuffix: 'unread' } : null;
    }
    if (name === DOCSIGN_LAUNCHER_NAME) {
      const label = formatCountBadge(
        pendingSignatureCount(
          this.docsign.documents(),
          this.auth.userProfile()?.user_id,
        ),
        DOCSIGN_PENDING_BADGE_MAX,
      );
      return label ? { label, ariaSuffix: 'pending your signature' } : null;
    }
    return null;
  }

  private featureHubRoute(featureName: string, fallbackRoute: string): string {
    if (featureName === 'Users' && !this.auth.isAdmin()) {
      const myId = this.auth.userProfile()?.user_id;
      if (myId) return `/users/edit/${myId}`;
    }
    if (HUB_ROUTES[featureName]) return HUB_ROUTES[featureName];
    return fallbackRoute;
  }

  private linksFor(name: string): FeatureHubLink[] {
    if (name === 'Users' && !this.auth.isAdmin()) return [];
    return CATEGORY_LINKS[name] ?? [];
  }
}
