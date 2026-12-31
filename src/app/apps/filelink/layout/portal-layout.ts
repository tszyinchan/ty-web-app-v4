import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AppToolbar } from '../../../core/components/app-toolbar/app-toolbar';
import { JaxfrCredit } from './jaxfr-credit';

@Component({
  selector: 'app-portal-layout',
  standalone: true,
  imports: [RouterOutlet, AppToolbar, JaxfrCredit],
  templateUrl: './portal-layout.html',
  styleUrl: './portal-layout.scss',
})
export class PortalLayout {
  private auth = inject(AuthService);

  async onSignOut() {
    await this.auth.logout();
  }
}
