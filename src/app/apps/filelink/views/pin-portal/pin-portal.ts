import { CommonModule } from '@angular/common';
import {
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { AppToolbar } from '../../../../core/components/app-toolbar/app-toolbar';
import { PinPortalDeviceState } from '../../../../core/domains/filelink/filelink-pin.model';
import { FilelinkPinService } from '../../../../core/domains/filelink/filelink-pin.service';
import { FilelinkService } from '../../../../core/domains/filelink/filelink.service';
import { HeaderService } from '../../../../core/services/header.service';

@Component({
  selector: 'app-pin-portal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterOutlet,
    AppToolbar,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './pin-portal.html',
  styleUrl: './pin-portal.scss',
})
export class PinPortal implements OnDestroy {
  private route = inject(ActivatedRoute);
  public pinService = inject(FilelinkPinService);
  private filelinkService = inject(FilelinkService);
  private headerService = inject(HeaderService);

  deviceKey = signal('');
  checking = signal(true);
  submitting = signal(false);
  deviceState = signal<PinPortalDeviceState>('ready');
  pinInput = signal('');
  hidePin = signal(true);
  errorMessage = signal<string | null>(null);

  isUnlocked = computed(() => Boolean(this.pinService.portalSession()));
  homeLink = computed(() => `/d/${this.deviceKey()}`);
  isPinReady = computed(() => /^\d{6}$/.test(this.pinInput()));

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const key = params.get('deviceKey') ?? '';
      void this.initForDevice(key);
    });

    effect(() => {
      const unlocked = this.isUnlocked();
      const reason = this.pinService.portalExpiredReason();
      const session = this.pinService.portalSession();

      untracked(() => {
        if (unlocked) {
          this.headerService.setConfig({
            title: session?.deviceLabel || undefined,
            actions: [
              {
                label: '鎖定',
                icon: 'lock',
                type: 'icon',
                onClick: () => this.onLock(),
              },
            ],
          });
        } else {
          this.headerService.clear();
          if (reason === 'session_expired') {
            this.errorMessage.set('解鎖已逾時（3 小時），請重新輸入 6 位數 PIN。');
            this.deviceState.set('ready');
          } else if (reason === 'device_locked') {
            this.deviceState.set('locked');
            this.errorMessage.set(null);
          } else if (reason === 'device_unavailable') {
            this.deviceState.set('unavailable');
            this.errorMessage.set(null);
          }
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.headerService.clear();
  }

  private async initForDevice(key: string): Promise<void> {
    this.deviceKey.set(key);
    this.errorMessage.set(null);
    this.pinInput.set('');
    this.checking.set(true);

    if (!key) {
      this.deviceState.set('unavailable');
      this.checking.set(false);
      return;
    }

    const restored = this.pinService.restoreSession(key);
    if (restored) {
      this.deviceState.set('ready');
      this.checking.set(false);
      return;
    }

    const state = await this.pinService.checkDeviceState(key);
    this.deviceState.set(state);
    this.checking.set(false);
  }

  onPinInput(value: string): void {
    this.pinInput.set(value.replace(/\D/g, '').slice(0, 6));
    if (this.errorMessage()) {
      this.errorMessage.set(null);
    }
  }

  async submitPin(): Promise<void> {
    if (!this.isPinReady() || this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set(null);

    const result = await this.pinService.unlockWithPin(
      this.deviceKey(),
      this.pinInput(),
    );
    this.submitting.set(false);

    if (result.ok) {
      this.pinInput.set('');
      this.filelinkService.portalExplorerPath.set([]);
      return;
    }

    this.pinInput.set('');
    if (result.errorCode === 'device_locked') {
      this.deviceState.set('locked');
      return;
    }
    if (result.errorCode === 'device_unavailable') {
      this.deviceState.set('unavailable');
      return;
    }
    if (result.errorCode === 'network_error') {
      this.errorMessage.set('連線失敗，請稍後再試。');
      return;
    }
    if (typeof result.remainingAttempts === 'number') {
      this.errorMessage.set(
        `PIN 不正確，還剩 ${result.remainingAttempts} 次機會。`,
      );
      return;
    }
    this.errorMessage.set('PIN 不正確，請再試一次。');
  }

  onLock(): void {
    this.filelinkService.portalExplorerPath.set([]);
    this.pinService.clearSession(null);
    this.deviceState.set('ready');
    this.errorMessage.set(null);
    this.pinInput.set('');
  }
}
