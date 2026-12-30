import { CommonModule } from '@angular/common';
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
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { HeaderService } from '../../../../core/services/header.service';
import { YYEMS_FILE_KINDS, YyemsFileEmbed } from './yyems.model';
import { YyemsService } from './yyems.service';
import { billSummaryLabel, fileSummaryLabel } from './yyems.util';

@Component({
  selector: 'app-yyems-file-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './yyems-file-list.html',
  styleUrl: './yyems-list-filters.scss',
})
export class YyemsFileList implements OnInit, OnDestroy {
  readonly yyems = inject(YyemsService);
  private header = inject(HeaderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly kinds = YYEMS_FILE_KINDS;
  readonly fileSummaryLabel = fileSummaryLabel;

  rows = signal<YyemsFileEmbed[]>([]);
  total = signal(0);
  searchQuery = signal('');
  kindFilter = signal('');
  billIdFilter = signal('');
  pageSize = signal(25);
  pageIndex = signal(0);

  private searchTimer: number | null = null;

  ngOnInit() {
    const qBillId = this.route.snapshot.queryParamMap.get('billId');
    if (qBillId) this.billIdFilter.set(qBillId);

    const isLoading = computed(() => this.yyems.filesLoading());
    this.header.setConfig({
      backLink: '/yyems',
      title: 'Files',
      actions: [
        {
          label: 'Refresh',
          icon: 'refresh',
          type: 'secondary',
          disabled: isLoading,
          onClick: () => void this.reload(),
        },
        {
          label: 'New File',
          icon: 'add',
          type: 'primary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigate(['../new'], { relativeTo: this.route }),
        },
      ],
    });
    void this.reload();
  }

  onSearchChange(value: string) {
    this.searchQuery.set(value);
    this.pageIndex.set(0);
    if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
    this.searchTimer = window.setTimeout(() => {
      this.searchTimer = null;
      void this.reload();
    }, 250);
  }

  onFilterChange() {
    this.pageIndex.set(0);
    void this.reload();
  }

  clearSearch() {
    this.searchQuery.set('');
    this.pageIndex.set(0);
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    void this.reload();
  }

  onPageChange(event: PageEvent) {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    void this.reload();
  }

  rowSubtitle(row: YyemsFileEmbed): string {
    const bits = [row.kind, billSummaryLabel(row.bill)];
    if (row.drive_file_id?.trim()) bits.push(`drive:${row.drive_file_id.trim()}`);
    if (row.legacy_path?.trim()) bits.push(row.legacy_path.trim());
    return bits.join(' · ');
  }

  private async reload() {
    const result = await this.yyems.fetchFilesPage(
      this.pageIndex(),
      this.pageSize(),
      {
        search: this.searchQuery(),
        kind: this.kindFilter(),
        billId: this.billIdFilter(),
      },
    );
    this.rows.set(result.rows);
    this.total.set(result.total);
  }

  ngOnDestroy() {
    if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
    this.header.clear();
  }
}
