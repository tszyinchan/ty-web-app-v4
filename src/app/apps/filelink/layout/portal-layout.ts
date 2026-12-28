import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AppToolbar } from '../../../core/components/app-toolbar/app-toolbar';

@Component({
  selector: 'app-portal-layout',
  standalone: true,
  imports: [RouterOutlet, AppToolbar],
  templateUrl: './portal-layout.html',
  styleUrl: './portal-layout.scss',
})
export class PortalLayout {
  private auth = inject(AuthService);

  async onSignOut() {
    await this.auth.logout();
  }
}
