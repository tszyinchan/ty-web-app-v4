import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import html2canvas from 'html2canvas';

import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import { AuthService } from '../../../../core/services/auth.service';
import { HeaderService } from '../../../../core/services/header.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { downloadBlob, exportTimestampPrefix } from '../../../../core/utils/csv-export.util';
import { formatDate } from '../../../../core/utils/date-time.util';
import { LedgerService } from './ledger.service';
import { LEDGER_STATE_LABELS, LedgerEntryState, LedgerSnapshotPayload } from './ledger.model';
import { buildEntryViews, buildFamilyPayload, formatHkTimestamp, formatMoney } from './ledger.util';

const LIVE = '';

@Component({
  selector: 'app-ledger-family',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatSlideToggleModule,
  ],
  templateUrl: './ledger-family.html',
  styleUrl: './ledger-family.scss',
})
export class LedgerFamily implements OnInit, OnDestroy {
  public ledgerService = inject(LedgerService);
  private authService = inject(AuthService);
  private headerService = inject(HeaderService);
  private notification = inject(NotificationService);
  private dialog = inject(MatDialog);

  readonly LIVE = LIVE;
  readonly LedgerEntryState = LedgerEntryState;
  readonly stateLabels = LEDGER_STATE_LABELS;
  readonly money = formatMoney;
  readonly hkTime = formatHkTimestamp;

  private capture = viewChild<ElementRef<HTMLElement>>('capture');

  nowIso = signal(new Date().toISOString());
  selectedSnapshotId = signal<string>(LIVE);
  showCompleted = signal(false);
  capturing = signal(false);

  livePayload = computed<LedgerSnapshotPayload>(() =>
    buildFamilyPayload(
      buildEntryViews(
        this.ledgerService.entries(),
        this.ledgerService.sources(),
        this.ledgerService.incomes(),
        formatDate(new Date(this.nowIso())),
      ),
      this.nowIso(),
    ),
  );

  payload = computed<LedgerSnapshotPayload>(() => {
    const id = this.selectedSnapshotId();
    const snap = id ? this.ledgerService.snapshots().find((s) => s.tb_tyapp_ldg_snp_id === id) : null;
    return snap?.payload ?? this.livePayload();
  });

  isLive = computed(() => this.selectedSnapshotId() === LIVE);

  displayRows = computed(() => {
    const p = this.payload();
    return this.showCompleted() ? [...p.activeRows, ...p.completedRows] : p.activeRows;
  });

  firstCompleted = computed(() =>
    this.showCompleted() ? (this.payload().completedRows[0] ?? null) : null,
  );

  ngOnInit() {
    this.headerService.setConfig({
      backLink: '/ledger/list',
      actions: [
        {
          label: '下載 PNG',
          icon: 'image',
          type: 'secondary',
          disabled: () => this.capturing() || this.ledgerService.loading(),
          onClick: () => this.onDownload(),
        },
        {
          label: '發佈快照',
          icon: 'publish',
          type: 'primary',
          disabled: () => !this.isLive() || this.ledgerService.loading(),
          onClick: () => this.onPublish(),
        },
      ],
    });
    this.ledgerService.fetchAll();
  }

  onSelectSnapshot(id: string) {
    this.selectedSnapshotId.set(id);
    if (id === LIVE) this.nowIso.set(new Date().toISOString());
  }

  async onDownload() {
    const el = this.capture()?.nativeElement;
    if (!el) return;
    this.capturing.set(true);
    try {
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Could not create the image');
      downloadBlob(`${exportTimestampPrefix()}_理財簿.png`, blob);
    } catch (error: unknown) {
      this.notification.handleError('Download Image Failed', error);
    } finally {
      this.capturing.set(false);
    }
  }

  async onPublish() {
    const userId = this.authService.userProfile()?.user_id;
    if (!userId) return;
    const ok = await openConfirmDialog(this.dialog, {
      message: '把目前狀態發佈為快照？之後可以在「版本」回看這次發給家人的內容。',
      tone: ConfirmDialogTone.Confirm,
    });
    if (!ok) return;
    this.nowIso.set(new Date().toISOString());
    const saved = await this.ledgerService.publishSnapshot(this.livePayload(), userId);
    if (saved) this.selectedSnapshotId.set(saved.tb_tyapp_ldg_snp_id);
  }

  async onDeleteSnapshot() {
    const id = this.selectedSnapshotId();
    if (!id) return;
    const ok = await openConfirmDialog(this.dialog, {
      message: '確定刪除這個快照嗎？',
      tone: ConfirmDialogTone.Delete,
    });
    if (ok && (await this.ledgerService.deleteSnapshot(id))) {
      this.onSelectSnapshot(LIVE);
    }
  }

  ngOnDestroy() {
    this.headerService.clear();
  }
}
