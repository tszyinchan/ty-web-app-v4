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
import { UserService } from '../user/user.service';
import { YYEMS_MEALS, YyemsEatEmbed } from './yyems.model';
import { YyemsService } from './yyems.service';
import { eatenByLabel, itemLabel } from './yyems.util';

@Component({
  selector: 'app-yyems-eat-list',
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
  templateUrl: './yyems-eat-list.html',
  styleUrl: './yyems-list-filters.scss',
})
export class YyemsEatList implements OnInit, OnDestroy {
  readonly yyems = inject(YyemsService);
  private header = inject(HeaderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private users = inject(UserService);

  readonly meals = YYEMS_MEALS;
  readonly itemLabel = itemLabel;

  rows = signal<YyemsEatEmbed[]>([]);
  total = signal(0);
  searchQuery = signal('');
  dateFilter = signal('');
  mealFilter = signal('');
  pageSize = signal(25);
  pageIndex = signal(0);

  private searchTimer: number | null = null;

  ngOnInit() {
    const qDate = this.route.snapshot.queryParamMap.get('date');
    if (qDate) this.dateFilter.set(qDate);

    const isLoading = computed(
      () => this.yyems.eatsLoading() || this.users.loading(),
    );
    this.header.setConfig({
      backLink: '/yyems',
      title: 'Eats',
      actions: [
        {
          label: 'Refresh',
          icon: 'refresh',
          type: 'secondary',
          disabled: isLoading,
          onClick: () => void this.reload(),
        },
        {
          label: 'New Eat',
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
    void this.users.fetchAllUsers();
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

  rowTitle(row: YyemsEatEmbed): string {
    return itemLabel(row.buy?.price?.item);
  }

  rowSubtitle(row: YyemsEatEmbed): string {
    const unit = row.buy?.home_unit ? ` ${row.buy.home_unit}` : '';
    const bits = [
      row.eat_date,
      row.meal,
      `${row.home_amount}${unit}`,
      eatenByLabel(row, this.users.users()),
    ];
    if (row.description?.trim()) bits.push(row.description.trim());
    return bits.join(' · ');
  }

  private async reload() {
    const result = await this.yyems.fetchEatsPage(
      this.pageIndex(),
      this.pageSize(),
      {
        search: this.searchQuery(),
        eatDate: this.dateFilter(),
        meal: this.mealFilter(),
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
