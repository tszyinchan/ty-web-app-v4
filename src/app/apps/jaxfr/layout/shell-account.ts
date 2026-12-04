import { Component, computed, inject, input, output } from '@angular/core';
import { RouterModule } from '@angular/router';

import { DisplayNamePipe } from '../../../core/pipes/display-name.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { PresenceService } from '../../../core/services/presence.service';
import { ShellNavService } from './shell-nav.service';

@Component({
  selector: 'app-shell-account',
  standalone: true,
  imports: [RouterModule, DisplayNamePipe],
  templateUrl: './shell-account.html',
  styleUrl: './shell-account.scss',
  host: {
    '[class.compact]': 'compact()',
    '[class.dense]': 'dense()',
    '[class.rail]': 'rail()',
  },
})
export class ShellAccount {
  private readonly auth = inject(AuthService);
  private readonly presence = inject(PresenceService);
  readonly nav = inject(ShellNavService);

  compact = input(false);
  /** Phone welcome top bar: version + log on one line, user on the next, beside the logo. */
  dense = input(false);
  showSignOut = input(true);
  /** Collapsed desktop rail: box icon only. Version and user move to the top bar. */
  rail = input(false);
  hideLogo = input(false);

  navigated = output<void>();

  /** Version, log, user, and sign out stay on Welcome only. */
  readonly onWelcome = computed(() => {
    const path = this.nav.path();
    return path === '/' || path === '/welcome';
  });

  async onSignOut(): Promise<void> {
    await this.presence.flush();
    await this.auth.logout();
  }
}
