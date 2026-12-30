import { CommonModule, DatePipe } from '@angular/common';
import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import { PinDevice } from '../../../../core/domains/filelink/filelink-pin.model';
import { FilelinkPinService } from '../../../../core/domains/filelink/filelink-pin.service';
import { buildFilelinkDeviceUrl } from '../../../../core/domains/filelink/filelink-url.util';
import { RecordStatus } from '../../../../core/models/status.enum';
import { DisplayNamePipe } from '../../../../core/pipes/display-name.pipe';
import { AuthService } from '../../../../core/services/auth.service';
import { HeaderService } from '../../../../core/services/header.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { UserService } from '../user/user.service';

@Component({
  selector: 'app-filelink-devices',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  providers: [DatePipe, DisplayNamePipe],
  templateUrl: './filelink-devices.html',
  styleUrl: './filelink-devices.scss',
})
export class FilelinkDevices implements OnInit, OnDestroy {
  public pinService = inject(FilelinkPinService);
  public authService = inject(AuthService);
  private userService = inject(UserService);
  private headerService = inject(HeaderService);
  private notification = inject(NotificationService);
  private dialog = inject(MatDialog);
  private displayNamePipe = inject(DisplayNamePipe);

  readonly RecordStatus = RecordStatus;

  showCreateForm = signal(false);
  newLabel = signal('');
  newUserId = signal('');
  newPin = signal('');
  hideNewPin = signal(true);

  generatedLink = signal<{ label: string; url: string } | null>(null);

  resetTargetId = signal<string | null>(null);
  resetPinValue = signal('');
  hideResetPin = signal(true);

  selectableUsers = computed(() => {
    const me = this.authService.userProfile();
    if (!me) return [];
    if (!this.authService.isAdmin()) return [me];
    return this.userService
      .users()
      .filter(
        (u) =>
          !this.userService.isUnavailable(u) &&
          this.authService.canManageUserRole(u.role),
      );
  });

  isCreateValid = computed(() => {
    return (
      this.newLabel().trim().length > 0 &&
      /^\d{6}$/.test(this.newPin().trim()) &&
      this.newUserId().trim().length > 0
    );
  });

  isResetValid = computed(() => /^\d{6}$/.test(this.resetPinValue().trim()));

  ngOnInit(): void {
    const currentUserId = this.authService.userProfile()?.user_id ?? '';
    this.newUserId.set(currentUserId);

    const isLoading = computed(() => this.pinService.adminLoading());

    this.headerService.setConfig({
      title: 'Filelink Devices',
      backLink: '/filelink/list',
      actions: [
        {
          label: 'Refresh',
          icon: 'refresh',
          type: 'secondary',
          disabled: isLoading,
          onClick: () => void this.pinService.fetchDevices(),
        },
        {
          label: 'New Device',
          icon: 'add',
          type: 'primary',
          disabled: isLoading,
          onClick: () => this.openCreateForm(),
        },
      ],
    });

    void this.userService.fetchAllUsers();
    void this.pinService.fetchDevices();
  }

  ngOnDestroy(): void {
    this.headerService.clear();
  }

  openCreateForm(): void {
    const me = this.authService.userProfile()?.user_id ?? '';
    if (!this.newUserId()) {
      this.newUserId.set(me);
    }
    this.newLabel.set('');
    this.newPin.set('');
    this.hideNewPin.set(true);
    this.showCreateForm.set(true);
  }

  cancelCreate(): void {
    this.showCreateForm.set(false);
    this.newLabel.set('');
    this.newPin.set('');
  }

  onPinInput(value: string, target: 'new' | 'reset'): void {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 6);
    if (target === 'new') {
      this.newPin.set(digitsOnly);
    } else {
      this.resetPinValue.set(digitsOnly);
    }
  }

  async submitCreate(): Promise<void> {
    if (!this.isCreateValid()) return;
    const result = await this.pinService.createDevice({
      user_id: this.newUserId(),
      label: this.newLabel().trim(),
      pin: this.newPin().trim(),
    });
    if (!result) return;

    this.generatedLink.set({
      label: result.device.label,
      url: buildFilelinkDeviceUrl(result.device_key, window.location),
    });
    this.cancelCreate();
  }

  dismissGeneratedLink(): void {
    this.generatedLink.set(null);
  }

  async copyGeneratedLink(): Promise<void> {
    const info = this.generatedLink();
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.url);
      this.notification.showSuccess('Link copied to clipboard');
    } catch (error: unknown) {
      this.notification.handleError('Copy Failed', error);
    }
  }

  getUserDisplayName(userId: string): string {
    const user = this.userService.users().find((u) => u.user_id === userId);
    if (!user) return userId.slice(0, 8);
    return this.displayNamePipe.transform(user);
  }

  startResetPin(device: PinDevice): void {
    this.resetTargetId.set(device.tb_tyapp_pin_dev_id);
    this.resetPinValue.set('');
    this.hideResetPin.set(true);
  }

  cancelResetPin(): void {
    this.resetTargetId.set(null);
    this.resetPinValue.set('');
  }

  async submitResetPin(deviceId: string): Promise<void> {
    if (!this.isResetValid()) return;
    const ok = await this.pinService.resetPin(
      deviceId,
      this.resetPinValue().trim(),
    );
    if (ok) {
      this.cancelResetPin();
    }
  }

  async onUnlock(device: PinDevice): Promise<void> {
    await this.pinService.unlockDevice(device.tb_tyapp_pin_dev_id);
  }

  async onToggleStatus(device: PinDevice): Promise<void> {
    const nextStatus =
      device.status === RecordStatus.Active
        ? RecordStatus.Inactive
        : RecordStatus.Active;
    await this.pinService.setDeviceStatus(
      device.tb_tyapp_pin_dev_id,
      nextStatus,
    );
  }

  async onRotateKey(device: PinDevice): Promise<void> {
    const confirmed = await openConfirmDialog(this.dialog, {
      message: `Rotate link for "${device.label}"? The old bookmark link will stop working immediately.`,
      confirmLabel: 'Rotate Link',
    });
    if (!confirmed) return;

    const result = await this.pinService.rotateDeviceKey(
      device.tb_tyapp_pin_dev_id,
    );
    if (!result) return;

    this.generatedLink.set({
      label: result.device.label,
      url: buildFilelinkDeviceUrl(result.device_key, window.location),
    });
  }

  async onDelete(device: PinDevice): Promise<void> {
    const confirmed = await openConfirmDialog(this.dialog, {
      message: `Delete "${device.label}"? Its bookmark link will stop working immediately.`,
      tone: ConfirmDialogTone.Delete,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;

    await this.pinService.deleteDevice(device.tb_tyapp_pin_dev_id);
  }
}
