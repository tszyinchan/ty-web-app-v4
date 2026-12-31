import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  ResolveEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map, startWith } from 'rxjs/operators';
import { APP_CONFIG, SUBDOMAINS } from '../../app.constants';
import { formatVersion } from '../../apps/jaxfr/features/development/app-log/app-log.util';
import { JaxfrCredit } from '../../apps/filelink/layout/jaxfr-credit';
import { getCurrentSubdomain } from '../../core/utils/app-env.util';

const TAB_ORDER: Record<string, number> = {
  '/login': 0,
  '/register': 1,
};

function stripUrl(url: string): string {
  return url.split(/[?#]/)[0] || '/';
}

@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, JaxfrCredit],
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.scss',
})
export class AuthShell {
  private readonly router = inject(Router);

  readonly isFilelink = getCurrentSubdomain() === SUBDOMAINS.FILELINK;
  readonly appVersion = formatVersion(APP_CONFIG.version);
  readonly versionDate = APP_CONFIG.versionDate;
  readonly slideDir = signal<'left' | 'right' | 'none'>('none');

  private lastPath = stripUrl(this.router.url);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly showAuthTabs = computed(() => {
    if (this.isFilelink) return false;
    const path = stripUrl(this.url());
    return path === '/login' || path === '/register';
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is ResolveEnd => event instanceof ResolveEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const nextPath = stripUrl(event.urlAfterRedirects);
        const prevIdx = TAB_ORDER[this.lastPath];
        const nextIdx = TAB_ORDER[nextPath];
        if (prevIdx !== undefined && nextIdx !== undefined && prevIdx !== nextIdx) {
          this.slideDir.set(nextIdx > prevIdx ? 'right' : 'left');
        } else {
          this.slideDir.set('none');
        }
        this.lastPath = nextPath;
      });
  }
}
