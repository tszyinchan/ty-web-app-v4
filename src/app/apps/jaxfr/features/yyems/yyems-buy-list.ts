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
import { YyemsBuyEmbed } from './yyems.model';
import { YyemsService } from './yyems.service';
import { itemLabel } from './yyems.util';

@Component({
  selector: 'app-yyems-buy-list',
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
  templateUrl: './yyems-buy-list.html',
  styleUrl: './yyems-list-filters.scss',
})
export class YyemsBuyList implements OnInit, OnDestroy {
  readonly yyems = inject(YyemsService);
  private header = inject(HeaderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly itemLabel = itemLabel;

  rows = signal<YyemsBuyEmbed[]>([]);
  total = signal(0);
  searchQuery = signal('');
  itemIdFilter = signal('');
  billIdFilter = signal('');
  pageSize = signal(25);
  pageIndex = signal(0);

  private searchTimer: number | null = null;

  ngOnInit() {
    const qItemId = this.route.snapshot.queryParamMap.get('itemId');
    const qBillId = this.route.snapshot.queryParamMap.get('billId');
    if (qItemId) this.itemIdFilter.set(qItemId);
    if (qBillId) this.billIdFilter.set(qBillId);

    const isLoading = computed(
      () => this.yyems.buysLoading() || this.yyems.dictsLoading(),
    );
    this.header.setConfig({
      backLink: '/yyems',
      title: 'Buys',
      actions: [
        {
          label: 'Refresh',
          icon: 'refresh',
          type: 'secondary',
          disabled: isLoading,
          onClick: () => void this.reload(),
        },
        {
          label: 'New Buy',
          icon: 'add',
          type: 'primary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigate(['../new'], {
              relativeTo: this.route,
              queryParams: { from: 'list' },
            }),
        },
      ],
    });
    void this.yyems.fetchDicts();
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

  rowTitle(row: YyemsBuyEmbed): string {
    return itemLabel(row.price?.item);
  }

  rowSubtitle(row: YyemsBuyEmbed): string {
    const bits = [
      `${row.home_amount}${row.home_unit ? ' ' + row.home_unit : ''}`,
    ];
    if (row.paid !== null && row.paid !== undefined) {
      bits.push(`paid ${row.paid}`);
    }
    if (row.price?.vendor?.name) bits.push(row.price.vendor.name);
    if (row.expiry_date) bits.push(`exp ${row.expiry_date}`);
    if (row.bill_id) bits.push('linked bill');
    if (row.remarks?.trim()) bits.push(row.remarks.trim());
    return bits.join(' · ');
  }

  private async reload() {
    const result = await this.yyems.fetchBuysPage(
      this.pageIndex(),
      this.pageSize(),
      {
        search: this.searchQuery(),
        itemId: this.itemIdFilter(),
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
