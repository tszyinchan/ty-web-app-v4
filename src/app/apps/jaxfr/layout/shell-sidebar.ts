import { Component, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';

import { ShellAccount } from './shell-account';
import { ShellNavItem, ShellNavService } from './shell-nav.service';

@Component({
  selector: 'app-shell-sidebar',
  standalone: true,
  imports: [RouterModule, ShellAccount, MatIconModule],
  templateUrl: './shell-sidebar.html',
  styleUrl: './shell-sidebar.scss',
  host: {
    '[class.drawer]': 'drawer()',
    '[class.closed]': 'closed()',
    '[class.rail]': 'rail()',
    '[attr.inert]': 'closed() ? "" : null',
    role: 'navigation',
    'aria-label': 'Features',
  },
})
export class ShellSidebar {
  readonly nav = inject(ShellNavService);

  drawer = input(false);
  closed = input(false);
  rail = input(false);
  navigated = output<void>();

  isCurrent(item: ShellNavItem): boolean {
    return this.nav.isNameActive(item) || this.nav.activeLink(item) !== null;
  }

  onToggle(item: ShellNavItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.nav.toggleExpanded(item);
  }
}
