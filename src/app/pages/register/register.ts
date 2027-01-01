import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { DEFAULT_ROUTES } from '../../app.constants';
import { AccessService } from '../../core/services/access.service';
import { AppRegistryService } from '../../core/services/app-registry.service';
import { AuthService } from '../../core/services/auth.service';
import { getCurrentSubdomain } from '../../core/utils/app-env.util';
import { getAuthEntryDirection } from '../auth-shell/auth-tab.util';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
  ],
  templateUrl: './register.html',
  styleUrl: './register.scss',
})
export class Register implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly access = inject(AccessService);
  private readonly appRegistry = inject(AppRegistryService);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  readonly hidePassword = signal(true);
  readonly isLoading = signal(false);
  readonly entryDir = getAuthEntryDirection(this.router, '/register');
  readonly attempted = signal(false);
  readonly codeTouched = signal(false);
  readonly emailTouched = signal(false);
  readonly passwordTouched = signal(false);
  readonly nameTouched = signal(false);
  readonly focusedField = signal<'code' | 'email' | 'password' | 'name' | null>(
    null,
  );

  model = {
    code: '',
    email: '',
    password: '',
    display_name: '',
    legal_first_name: '',
    legal_last_name: '',
  };

  ngOnInit() {
    if (this.authService.userProfile()) {
      void this.router.navigate(['/welcome'], { replaceUrl: true });
    }
  }

  togglePasswordVisibility(event: MouseEvent) {
    event.preventDefault();
    this.hidePassword.update((v) => !v);
  }

  onFieldFocus(field: 'code' | 'email' | 'password' | 'name') {
    this.focusedField.set(field);
  }

  onFieldBlur(field: 'code' | 'email' | 'password' | 'name') {
    if (this.focusedField() === field) {
      this.focusedField.set(null);
    }
    if (field === 'code') this.codeTouched.set(true);
    if (field === 'email') this.emailTouched.set(true);
    if (field === 'password') this.passwordTouched.set(true);
    if (field === 'name') this.nameTouched.set(true);
  }

  showCodeRequired() {
    if (this.focusedField() === 'code') return false;
    return (
      (this.attempted() && !this.model.code.trim()) ||
      (this.codeTouched() && !!this.model.code && !this.model.code.trim())
    );
  }

  showEmailRequired() {
    if (this.focusedField() === 'email') return false;
    return this.attempted() && !this.model.email;
  }

  showEmailInvalid() {
    if (this.focusedField() === 'email') return false;
    return (
      (this.attempted() || this.emailTouched()) &&
      !!this.model.email &&
      !isValidEmail(this.model.email)
    );
  }

  showPasswordRequired() {
    if (this.focusedField() === 'password') return false;
    return this.attempted() && !this.model.password;
  }

  showPasswordBlank() {
    if (this.focusedField() === 'password') return false;
    return (
      (this.attempted() || this.passwordTouched()) &&
      !!this.model.password &&
      !this.model.password.trim()
    );
  }

  showPasswordMin() {
    if (this.focusedField() === 'password') return false;
    return (
      (this.attempted() || this.passwordTouched()) &&
      !!this.model.password.trim() &&
      this.model.password.length < 6
    );
  }

  showNameRequired() {
    if (this.focusedField() === 'name') return false;
    return (
      (this.attempted() && !this.model.display_name.trim()) ||
      (this.nameTouched() &&
        !!this.model.display_name &&
        !this.model.display_name.trim())
    );
  }

  isRequiredFilled() {
    return (
      !!this.model.code.trim() &&
      !!this.model.email.trim() &&
      !!this.model.password &&
      !!this.model.display_name.trim()
    );
  }

  isFormInvalid() {
    return (
      !this.model.code.trim() ||
      !this.model.email.trim() ||
      !isValidEmail(this.model.email) ||
      !this.model.password.trim() ||
      this.model.password.length < 6 ||
      !this.model.display_name.trim()
    );
  }

  async onSubmit() {
    this.attempted.set(true);
    this.focusedField.set(null);
    if (this.isFormInvalid() || this.isLoading()) return;
    this.isLoading.set(true);

    try {
      await this.authService.register({
        code: this.model.code.trim(),
        email: this.model.email.trim(),
        password: this.model.password,
        display_name: this.model.display_name.trim(),
        legal_first_name: this.model.legal_first_name.trim() || null,
        legal_last_name: this.model.legal_last_name.trim() || null,
      });

      const currentApp = getCurrentSubdomain();
      await Promise.all([
        this.appRegistry.fetchAllApps(),
        this.access.fetchMyAccess(true),
      ]);

      if (!this.access.hasAppBySubdomain(currentApp)) {
        await this.authService.logout();
        throw new Error('APP_ACCESS_DENIED');
      }

      const targetRoute =
        DEFAULT_ROUTES[currentApp as keyof typeof DEFAULT_ROUTES];
      await this.router.navigate([targetRoute]);
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : undefined;
      let message =
        errorMessage ||
        'Registration failed. Check your invitation code and try again.';

      if (errorMessage === 'APP_ACCESS_DENIED') {
        message =
          'Account created, but this invitation does not include access to this app. Ask an admin to update your access.';
      }

      this.snack.open(message, 'OK', {
        duration: 5000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
      });
    } finally {
      this.isLoading.set(false);
    }
  }
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
