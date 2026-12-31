import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { APP_CONFIG } from '../../../../app.constants';
import { formatVersion } from '../../../jaxfr/features/development/app-log/app-log.util';
import { AppToolbar } from '../../../../core/components/app-toolbar/app-toolbar';
import { JaxfrCredit } from '../../layout/jaxfr-credit';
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
    JaxfrCredit,
    MatButtonModule,
    MatIconModule,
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
  private pinBoxes = viewChildren<ElementRef<HTMLInputElement>>('pinBox');

  readonly pinBoxIndices = [0, 1, 2, 3, 4, 5];
  readonly appVersion = formatVersion(APP_CONFIG.version);
  readonly versionDate = APP_CONFIG.versionDate;

  deviceKey = signal('');
  checking = signal(true);
  submitting = signal(false);
  deviceState = signal<PinPortalDeviceState>('ready');
  pinDigits = signal<string[]>(['', '', '', '', '', '']);
  hidePin = signal(true);
  errorMessage = signal<string | null>(null);

  pinInput = computed(() => this.pinDigits().join(''));

  isUnlocked = computed(() => Boolean(this.pinService.portalSession()));
  homeLink = computed(() => `/d/${this.deviceKey()}`);
  isPinReady = computed(() => this.pinDigits().every((d) => /^\d$/.test(d)));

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
            this.errorMessage.set('解鎖已逾時，請重新輸入。');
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

  private resetPin(): void {
    this.pinDigits.set(['', '', '', '', '', '']);
  }

  private async initForDevice(key: string): Promise<void> {
    this.deviceKey.set(key);
    this.errorMessage.set(null);
    this.resetPin();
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

  onPinBoxInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '');
    if (this.errorMessage()) {
      this.errorMessage.set(null);
    }

    if (digits.length > 1) {
      const next = digits.slice(0, 6);
      this.pinDigits.set(this.pinBoxIndices.map((idx) => next[idx] ?? ''));
      input.value = next[index] ?? '';
      this.focusPinBox(Math.min(next.length, 5));
      return;
    }

    const nextDigit = digits.slice(-1);
    const chars = this.pinDigits().slice();
    chars[index] = nextDigit;
    this.pinDigits.set(chars);
    input.value = nextDigit;

    if (nextDigit && index < 5) {
      this.focusPinBox(index + 1);
    }
  }

  onPinBoxKeydown(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace' && !this.pinDigits()[index] && index > 0) {
      event.preventDefault();
      const chars = this.pinDigits().slice();
      chars[index - 1] = '';
      this.pinDigits.set(chars);
      this.focusPinBox(index - 1);
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      this.focusPinBox(index - 1);
      return;
    }
    if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      this.focusPinBox(index + 1);
    }
  }

  onPinBoxPaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text') ?? '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    event.preventDefault();
    if (this.errorMessage()) {
      this.errorMessage.set(null);
    }
    this.pinDigits.set(this.pinBoxIndices.map((idx) => digits[idx] ?? ''));
    this.focusPinBox(Math.min(digits.length, 5));
  }

  private focusPinBox(index: number): void {
    this.pinBoxes()[index]?.nativeElement.focus();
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
      this.resetPin();
      this.filelinkService.portalExplorerPath.set([]);
      return;
    }

    this.resetPin();
    this.focusPinBox(0);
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
    this.resetPin();
  }
}
