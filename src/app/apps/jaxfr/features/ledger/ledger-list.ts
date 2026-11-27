import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { HeaderService } from '../../../../core/services/header.service';
import { formatDate } from '../../../../core/utils/date-time.util';
import { LedgerService } from './ledger.service';
import {
  LEDGER_CURRENCY_LABELS,
  LEDGER_STATE_LABELS,
  LedgerEntryState,
  LedgerEntryType,
  LedgerEntryView,
  LedgerMoneyOwner,
} from './ledger.model';
import { buildEntryViews, computeTotals, formatMoney, formatRatePercent, isHeld } from './ledger.util';

const MATURING_SOON_DAYS = 30;

@Component({
  selector: 'app-ledger-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  templateUrl: './ledger-list.html',
  styleUrl: './ledger-list.scss',
})
export class LedgerList implements OnInit, OnDestroy {
  public ledgerService = inject(LedgerService);
  private headerService = inject(HeaderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly LedgerEntryState = LedgerEntryState;
  readonly LedgerEntryType = LedgerEntryType;
  readonly currencyLabels = LEDGER_CURRENCY_LABELS;
  readonly stateLabels = LEDGER_STATE_LABELS;
  readonly money = formatMoney;
  readonly ratePercent = formatRatePercent;

  readonly today = formatDate(new Date());
  showAll = signal(false);
  searchQuery = signal('');

  views = computed(() =>
    buildEntryViews(
      this.ledgerService.entries(),
      this.ledgerService.sources(),
      this.ledgerService.incomes(),
      this.today,
    ),
  );

  totals = computed(() => computeTotals(this.views()));
  parentTotals = computed(() =>
    this.totals().filter((t) => t.moneyOwner === LedgerMoneyOwner.Parents),
  );
  selfTotals = computed(() =>
    this.totals().filter((t) => t.moneyOwner === LedgerMoneyOwner.Self),
  );

  idleViews = computed(() => this.views().filter((v) => v.state === LedgerEntryState.Idle));

  maturingSoon = computed(() => {
    const limit = new Date();
    limit.setDate(limit.getDate() + MATURING_SOON_DAYS);
    const limitStr = formatDate(limit);
    return this.views()
      .filter(
        (v) =>
          v.state === LedgerEntryState.Active &&
          v.entry.entry_type === LedgerEntryType.FixedDeposit &&
          !!v.entry.end_date &&
          v.entry.end_date <= limitStr,
      )
      .sort((a, b) => (a.entry.end_date ?? '').localeCompare(b.entry.end_date ?? ''));
  });

  reviewCount = computed(() => this.views().filter((v) => v.entry.needs_review).length);

  visibleViews = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const list = this.showAll() ? this.views() : this.views().filter(isHeld);
    const filtered = q
      ? list.filter((v) =>
          [v.no, v.typeLabel, v.holderLabel, v.entry.institution, v.entry.remarks ?? '', v.sourceText]
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : list;
    return [...filtered].reverse();
  });

  ngOnInit() {
    this.headerService.setConfig({
      actions: [
        {
          label: '家人版',
          icon: 'family_restroom',
          type: 'secondary',
          onClick: () => this.router.navigate(['../family'], { relativeTo: this.route }),
        },
        {
          label: 'Refresh',
          icon: 'refresh',
          type: 'secondary',
          disabled: this.ledgerService.loading,
          onClick: () => this.ledgerService.fetchAll(true),
        },
        {
          label: '新增',
          icon: 'add',
          type: 'primary',
          disabled: this.ledgerService.loading,
          onClick: () => this.router.navigate(['../new'], { relativeTo: this.route }),
        },
      ],
    });

    this.ledgerService.fetchAll();
  }

  amountLine(v: LedgerEntryView): string {
    const e = v.entry;
    const base = `${this.currencyLabels[e.currency]} ${this.money(Number(e.amount))}`;
    switch (e.entry_type) {
      case LedgerEntryType.FxConversion:
        return `${base} → ${this.currencyLabels[v.payoutCurrency]} ${this.money(v.payout)}`;
      case LedgerEntryType.FixedDeposit:
        return [base, `${e.start_date} → ${e.end_date ?? '?'}`, this.ratePercent(e.annual_rate)]
          .filter((t) => t)
          .join(' · ');
      default:
        return `${base} · ${e.start_date}`;
    }
  }

  ngOnDestroy() {
    this.headerService.clear();
  }
}
