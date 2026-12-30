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
import { YyemsPriceEmbed } from './yyems.model';
import { YyemsService } from './yyems.service';
import { itemLabel, priceSummaryLabel } from './yyems.util';

@Component({
  selector: 'app-yyems-price-list',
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
  templateUrl: './yyems-price-list.html',
  styleUrl: './yyems-list-filters.scss',
})
export class YyemsPriceList implements OnInit, OnDestroy {
  readonly yyems = inject(YyemsService);
  private header = inject(HeaderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly itemLabel = itemLabel;
  readonly priceSummaryLabel = priceSummaryLabel;

  rows = signal<YyemsPriceEmbed[]>([]);
  total = signal(0);
  searchQuery = signal('');
  itemIdFilter = signal('');
  vendorIdFilter = signal('');
  pageSize = signal(25);
  pageIndex = signal(0);

  private searchTimer: number | null = null;

  ngOnInit() {
    const qItemId = this.route.snapshot.queryParamMap.get('itemId');
    if (qItemId) this.itemIdFilter.set(qItemId);

    const isLoading = computed(
      () => this.yyems.pricesLoading() || this.yyems.dictsLoading(),
    );
    this.header.setConfig({
      backLink: '/yyems',
      title: 'Prices',
      actions: [
        {
          label: 'Refresh',
          icon: 'refresh',
          type: 'secondary',
          disabled: isLoading,
          onClick: () => void this.reload(),
        },
        {
          label: 'New Price',
          icon: 'add',
          type: 'primary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigate(['../new'], { relativeTo: this.route }),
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

  rowTitle(row: YyemsPriceEmbed): string {
    const product = row.product_name_zh?.trim() || row.product_name?.trim();
    const base = itemLabel(row.item);
    return product ? `${base} (${product})` : base;
  }

  rowSubtitle(row: YyemsPriceEmbed): string {
    const bits = [priceSummaryLabel(row, row.vendor)];
    if (row.brand?.trim()) bits.push(row.brand.trim());
    if (row.barcode?.trim()) bits.push(`#${row.barcode.trim()}`);
    if (row.tag?.trim()) bits.push(row.tag.trim());
    return bits.filter(Boolean).join(' · ');
  }

  private async reload() {
    const result = await this.yyems.fetchPricesPage(
      this.pageIndex(),
      this.pageSize(),
      {
        search: this.searchQuery(),
        itemId: this.itemIdFilter(),
        vendorId: this.vendorIdFilter(),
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
