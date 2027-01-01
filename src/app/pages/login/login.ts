import { Component, inject, signal, OnInit } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { DEFAULT_ROUTES, SUBDOMAINS } from '../../app.constants';
import { AccessService } from '../../core/services/access.service';
import { AppRegistryService } from '../../core/services/app-registry.service';
import { AuthService, AUTH_ACCOUNT_INACTIVE, AUTH_ACCOUNT_REJECTED } from '../../core/services/auth.service';
import { getCurrentSubdomain } from '../../core/utils/app-env.util';
import { getAuthEntryDirection } from '../auth-shell/auth-tab.util';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly access = inject(AccessService);
  private readonly appRegistry = inject(AppRegistryService);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  readonly emailLabel = signal('Email address');
  readonly emailReqErr = signal('Email is required');
  readonly emailInvErr = signal('Please enter a valid email');

  readonly pwdLabel = signal('Password');
  readonly pwdReqErr = signal('Password is required');
  readonly pwdMinErr = signal('At least 6 characters');
  readonly pwdBlankErr = signal('Password cannot be only spaces');

  readonly signInBtn = signal('Sign In');
  readonly signingInBtn = signal('Signing in...');
  readonly revealPwdBtn = signal('Show');
  readonly concealPwdBtn = signal('Hide');
  readonly defaultErrorMsg = signal(
    'Login failed. Please check your credentials.',
  );

  readonly hidePassword = signal(true);
  readonly isLoading = signal(false);
  readonly attempted = signal(false);
  readonly emailTouched = signal(false);
  readonly passwordTouched = signal(false);
  readonly focusedField = signal<'email' | 'password' | null>(null);
  readonly isFilelink = getCurrentSubdomain() === SUBDOMAINS.FILELINK;
  readonly entryDir = getAuthEntryDirection(this.router, '/login');

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, trimmedEmailValidator]],
    password: [
      '',
      [Validators.required, notBlankValidator, Validators.minLength(6)],
    ],
  });

  togglePasswordVisibility(event: MouseEvent) {
    event.preventDefault();
    this.hidePassword.update((v) => !v);
  }

  ngOnInit() {
    if (getCurrentSubdomain() === SUBDOMAINS.FILELINK) {
      this.emailLabel.set('電子郵件');
      this.emailReqErr.set('請輸入電子郵件');
      this.emailInvErr.set('請輸入有效的電子郵件格式');

      this.pwdLabel.set('密碼');
      this.pwdReqErr.set('請輸入密碼');
      this.pwdMinErr.set('密碼長度至少需 6 個字元');
      this.pwdBlankErr.set('密碼不能只包含空白');

      this.signInBtn.set('登入');
      this.signingInBtn.set('登入中...');
      this.revealPwdBtn.set('顯示');
      this.concealPwdBtn.set('隱藏');
      this.defaultErrorMsg.set('登入失敗，請檢查帳號密碼');
    }
  }

  onFieldFocus(field: 'email' | 'password') {
    this.focusedField.set(field);
  }

  onFieldBlur(field: 'email' | 'password') {
    if (this.focusedField() === field) {
      this.focusedField.set(null);
    }
    if (field === 'email') this.emailTouched.set(true);
    if (field === 'password') this.passwordTouched.set(true);
  }

  isRequiredFilled() {
    const { email, password } = this.loginForm.getRawValue();
    return !!email.trim() && !!password;
  }

  showEmailRequired() {
    if (this.focusedField() === 'email') return false;
    return this.attempted() && !this.loginForm.controls.email.value;
  }

  showEmailInvalid() {
    if (this.focusedField() === 'email') return false;
    const value = this.loginForm.controls.email.value;
    return (
      (this.attempted() || this.emailTouched()) &&
      !!value &&
      !!this.loginForm.controls.email.errors?.['email']
    );
  }

  showPasswordRequired() {
    if (this.focusedField() === 'password') return false;
    return this.attempted() && !this.loginForm.controls.password.value;
  }

  showPasswordBlank() {
    if (this.focusedField() === 'password') return false;
    const value = this.loginForm.controls.password.value;
    return (
      (this.attempted() || this.passwordTouched()) &&
      !!value &&
      !!this.loginForm.controls.password.errors?.['blank']
    );
  }

  showPasswordMin() {
    if (this.focusedField() === 'password') return false;
    const value = this.loginForm.controls.password.value;
    const errors = this.loginForm.controls.password.errors;
    return (
      (this.attempted() || this.passwordTouched()) &&
      !!value &&
      !errors?.['blank'] &&
      !!errors?.['minlength']
    );
  }

  async onSubmit() {
    this.attempted.set(true);
    this.focusedField.set(null);
    if (this.loginForm.invalid || this.isLoading()) return;
    this.isLoading.set(true);

    try {
      const { email, password } = this.loginForm.getRawValue();

      await this.authService.login(email.trim(), password);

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
      let message = errorMessage || this.defaultErrorMsg();

      if (errorMessage === AUTH_ACCOUNT_INACTIVE) {
        message = this.isFilelink
          ? '此帳號已停用。已通知管理員，請等候重新啟用。'
          : 'This account is inactive. An admin has been notified and can turn it back on.';
      } else if (errorMessage === AUTH_ACCOUNT_REJECTED) {
        message = this.defaultErrorMsg();
      } else if (errorMessage === 'APP_ACCESS_DENIED') {
        const currentApp = getCurrentSubdomain();
        message =
          currentApp === SUBDOMAINS.FILELINK
            ? '您沒有權限存取此模組，請聯絡管理員。'
            : 'You do not have permission to access this app.';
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

const trimmedEmailValidator: ValidatorFn = (control) => {
  const raw = typeof control.value === 'string' ? control.value : '';
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed && isValidEmail(trimmed) ? null : { email: true };
};

const notBlankValidator: ValidatorFn = (control) => {
  const raw = typeof control.value === 'string' ? control.value : '';
  if (!raw) return null;
  return raw.trim() ? null : { blank: true };
};
