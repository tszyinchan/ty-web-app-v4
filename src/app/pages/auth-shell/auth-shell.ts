import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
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
import { stripAuthUrl } from './auth-tab.util';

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
    const path = stripAuthUrl(this.url());
    return path === '/login' || path === '/register';
  });

  constructor() {
    if (!this.isFilelink) {
      void import('../login/login').catch(() => undefined);
      void import('../register/register').catch(() => undefined);
    }
  }
}
