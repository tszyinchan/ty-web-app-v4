import { CommonModule } from '@angular/common';
import {
  Component,
  DoCheck,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import { RecordStatus } from '../../../../core/models/status.enum';
import { AuthService } from '../../../../core/services/auth.service';
import {
  HeaderAction,
  HeaderService,
} from '../../../../core/services/header.service';
import {
  YYEMS_FILE_KIND,
  YYEMS_FILE_KINDS,
  YyemsBillSummary,
  YyemsFile,
  YyemsFileKind,
} from './yyems.model';
import { YyemsService } from './yyems.service';
import { billSummaryLabel } from './yyems.util';

interface FileForm {
  tb_tyapp_yhfl_id?: string;
  bill_id: string;
  kind: YyemsFileKind;
  drive_file_id: string;
  legacy_path: string;
  original_filename: string;
}

@Component({
  selector: 'app-yyems-file-edit',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './yyems-file-edit.html',
})
export class YyemsFileEdit implements OnInit, OnDestroy, DoCheck {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private header = inject(HeaderService);
  private auth = inject(AuthService);
  readonly yyems = inject(YyemsService);

  readonly kinds = YYEMS_FILE_KINDS;
  readonly billSummaryLabel = billSummaryLabel;

  currentId: string | null = null;
  item = signal<FileForm | null>(null);
  billOptions = signal<YyemsBillSummary[]>([]);
  originalDataStr = signal('');
  isDirty = signal(false);
  isSaveDisabled = signal(true);
  returnUrl = '/yyems/files/list';

  syncStatus = computed<'loading' | 'up-to-date' | 'unsaved' | 'none'>(() => {
    if (this.yyems.busy()) return 'loading';
    if (this.isDirty()) return 'unsaved';
    if (this.currentId) return 'up-to-date';
    return 'none';
  });

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent) {
    if (this.isDirty()) {
      event.preventDefault();
      return false;
    }
    return true;
  }

  ngDoCheck() {
    const current = this.item();
    const original = this.originalDataStr();
    if (!current || !original) return;
    const currentlyDirty = JSON.stringify(current) !== original;
    if (this.isDirty() !== currentlyDirty) this.isDirty.set(currentlyDirty);
    const hasPointer =
      !!current.drive_file_id.trim() || !!current.legacy_path.trim();
    const disabled =
      this.yyems.busy() ||
      (!!this.currentId && !currentlyDirty) ||
      !current.bill_id ||
      !current.kind ||
      !hasPointer;
    if (this.isSaveDisabled() !== disabled) this.isSaveDisabled.set(disabled);
  }

  async ngOnInit() {
    this.currentId = this.route.snapshot.paramMap.get('id');
    const qBillId = this.route.snapshot.queryParamMap.get('billId');
    const recentBills = await this.yyems.fetchRecentBills(200);
    let linkedBillId = qBillId || '';

    if (this.currentId) {
      const file = await this.yyems.fetchFileById(this.currentId);
      if (!file) {
        void this.router.navigateByUrl(this.returnUrl);
        return;
      }
      linkedBillId = file.bill_id;
      this.item.set({
        tb_tyapp_yhfl_id: file.tb_tyapp_yhfl_id,
        bill_id: file.bill_id,
        kind: file.kind,
        drive_file_id: file.drive_file_id || '',
        legacy_path: file.legacy_path || '',
        original_filename: file.original_filename || '',
      });
    } else {
      this.item.set({
        bill_id: linkedBillId,
        kind: YYEMS_FILE_KIND.Receipt,
        drive_file_id: '',
        legacy_path: '',
        original_filename: '',
      });
    }

    if (
      linkedBillId &&
      !recentBills.some((b) => b.tb_tyapp_yhbl_id === linkedBillId)
    ) {
      const linked = await this.yyems.fetchBillSummaryById(linkedBillId);
      if (linked) recentBills.unshift(linked);
    }
    this.billOptions.set(recentBills);
    this.originalDataStr.set(JSON.stringify(this.item()));

    const actions: HeaderAction[] = [];
    if (this.currentId) {
      actions.push({
        label: 'Delete',
        icon: 'delete_outline',
        type: 'secondary',
        onClick: () => void this.onDelete(),
      });
    }
    actions.push({
      label: this.currentId ? 'Save Changes' : 'Create File',
      icon: 'check',
      type: 'primary',
      disabled: this.isSaveDisabled,
      onClick: () => void this.onSave(),
    });
    this.header.setConfig({
      backLink: this.returnUrl,
      title: this.currentId ? 'Edit file' : 'New file',
      syncStatus: this.syncStatus,
      actions,
    });
  }

  async onSave() {
    const form = this.item();
    const userId = this.auth.userProfile()?.user_id;
    const driveFileId = form?.drive_file_id.trim() || null;
    const legacyPath = form?.legacy_path.trim() || null;
    if (!form || !form.bill_id || !form.kind || (!driveFileId && !legacyPath)) {
      return;
    }
    if (!this.currentId && !userId) return;

    const payload: Partial<YyemsFile> = {
      tb_tyapp_yhfl_id: form.tb_tyapp_yhfl_id,
      bill_id: form.bill_id,
      kind: form.kind,
      drive_file_id: driveFileId,
      legacy_path: legacyPath,
      original_filename: form.original_filename.trim() || null,
      status: RecordStatus.Active,
    };
    if (!this.currentId && userId) payload.created_by = userId;

    const saved = await this.yyems.saveFile(payload);
    if (!saved) return;
    this.originalDataStr.set(JSON.stringify(this.item()));
    this.isDirty.set(false);
    void this.router.navigateByUrl(this.returnUrl);
  }

  async onDelete() {
    if (!this.currentId) return;
    const confirmed = await openConfirmDialog(this.dialog, {
      message: 'Soft-delete this file record?',
      tone: ConfirmDialogTone.Delete,
    });
    if (!confirmed) return;
    const ok = await this.yyems.deleteFile(this.currentId);
    if (ok) void this.router.navigateByUrl(this.returnUrl);
  }

  ngOnDestroy() {
    this.header.clear();
  }
}
