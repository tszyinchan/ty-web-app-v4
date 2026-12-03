import { Component, inject, input, output } from '@angular/core';
import { RouterModule } from '@angular/router';

import { ShellAccount } from './shell-account';
import { ShellNavItem, ShellNavService } from './shell-nav.service';

@Component({
  selector: 'app-shell-sidebar',
  standalone: true,
  imports: [RouterModule, ShellAccount],
  templateUrl: './shell-sidebar.html',
  styleUrl: './shell-sidebar.scss',
  host: {
    '[class.drawer]': 'drawer()',
    '[class.closed]': 'closed()',
    '[attr.inert]': 'closed() ? "" : null',
    role: 'navigation',
    'aria-label': 'Features',
  },
})
export class ShellSidebar {
  readonly nav = inject(ShellNavService);

  drawer = input(false);
  closed = input(false);
  navigated = output<void>();

  onToggle(item: ShellNavItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.nav.toggleExpanded(item);
  }
}
