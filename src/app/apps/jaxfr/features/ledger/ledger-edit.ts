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
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import { HeaderAction, HeaderService } from '../../../../core/services/header.service';
import { formatDate, parseLocalDate } from '../../../../core/utils/date-time.util';
import { LedgerService } from './ledger.service';
import {
  LEDGER_CURRENCY_LABELS,
  LEDGER_ENTRY_TYPE_LABELS,
  LEDGER_HOLDERS,
  LEDGER_INSTITUTION_SUGGESTIONS,
  LEDGER_MONEY_OWNER_LABELS,
  LEDGER_STATE_LABELS,
  LEDGER_TERM_PRESETS,
  LedgerCurrency,
  LedgerEntryState,
  LedgerEntryType,
  LedgerEntryView,
  LedgerIncomeSavePayload,
  LedgerMoneyOwner,
  LedgerSourceKind,
  LedgerSourceSavePayload,
  LedgerTermPreset,
} from './ledger.model';
import {
  LEDGER_EPSILON,
  addTerm,
  autoAllocate,
  buildEntryViews,
  estimateInterest,
  formatMoney,
  round2,
} from './ledger.util';

interface SourcePick {
  entryId: string;
  amount: number | null;
}

interface IncomeDraft {
  incomeDate: Date | null;
  amount: number | null;
  remarks: string;
}

interface LedgerEditVm {
  entryMajor: number | null;
  entryMinor: number | null;
  entryType: LedgerEntryType;
  holderUserId: string;
  moneyOwner: LedgerMoneyOwner;
  institution: string;
  currency: LedgerCurrency;
  amount: number | null;
  startDate: Date | null;
  endDate: Date | null;
  termLabel: string;
  ratePercent: number | null;
  rateNote: string;
  interest: number | null;
  valueAsOf: Date | null;
  fxToCurrency: LedgerCurrency | null;
  fxToAmount: number | null;
  needsReview: boolean;
  remarks: string;
  picks: SourcePick[];
  newMoney: number | null;
  accountBalance: number | null;
  incomes: IncomeDraft[];
}

interface SourceCandidate {
  view: LedgerEntryView;
  available: number;
  crossHolder: boolean;
}

function positive(value: number | null | undefined): number {
  return value && value > 0 ? Number(value) : 0;
}

@Component({
  selector: 'app-ledger-edit',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  providers: [provideNativeDateAdapter()],
  templateUrl: './ledger-edit.html',
  styleUrl: './ledger-edit.scss',
})
export class LedgerEdit implements OnInit, OnDestroy, DoCheck {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private headerService = inject(HeaderService);
  public ledgerService = inject(LedgerService);

  readonly LedgerEntryType = LedgerEntryType;
  readonly LedgerEntryState = LedgerEntryState;
  readonly holders = LEDGER_HOLDERS;
  readonly termPresets = LEDGER_TERM_PRESETS;
  readonly currencyLabels = LEDGER_CURRENCY_LABELS;
  readonly stateLabels = LEDGER_STATE_LABELS;
  readonly currencies = Object.values(LedgerCurrency);
  readonly entryTypes = Object.values(LedgerEntryType).filter(
    (v): v is LedgerEntryType => typeof v === 'number',
  );
  readonly typeLabels = LEDGER_ENTRY_TYPE_LABELS;
  readonly moneyOwners = [LedgerMoneyOwner.Parents, LedgerMoneyOwner.Self];
  readonly ownerLabels = LEDGER_MONEY_OWNER_LABELS;
  readonly money = formatMoney;

  readonly returnUrl = '/ledger/list';
  readonly today = formatDate(new Date());

  currentId: string | null = null;
  vm = signal<LedgerEditVm | null>(null);
  originalStr = signal('');
  isDirty = signal(false);
  isSaveDisabled = signal(true);
  issues = signal<string[]>([]);
  candidates = signal<SourceCandidate[]>([]);
  sourceTotal = signal(0);
  previewPayout = signal(0);

  views = computed(() =>
    buildEntryViews(
      this.ledgerService.entries(),
      this.ledgerService.sources(),
      this.ledgerService.incomes(),
      this.today,
    ),
  );

  currentView = computed(() =>
    this.views().find((v) => v.entry.tb_tyapp_ldg_ent_id === this.currentId) ?? null,
  );

  institutionOptions = computed(() => {
    const used = this.ledgerService.entries().map((e) => e.institution);
    return [...new Set([...LEDGER_INSTITUTION_SUGGESTIONS, ...used])];
  });

  syncStatus = computed<'loading' | 'up-to-date' | 'unsaved' | 'none'>(() => {
    if (this.ledgerService.loading()) return 'loading';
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

  async ngOnInit() {
    this.currentId = this.route.snapshot.paramMap.get('id');
    const fromId = this.route.snapshot.queryParamMap.get('from');

    await this.ledgerService.fetchAll();

    const actions: HeaderAction[] = [];
    if (this.currentId) {
      actions.push({
        label: '滾存 / 處理',
        icon: 'redo',
        type: 'secondary',
        disabled: () => (this.currentView()?.remaining ?? 0) <= LEDGER_EPSILON,
        onClick: () =>
          this.router.navigate(['/ledger/new'], { queryParams: { from: this.currentId } }),
      });
      actions.push({
        label: 'Delete',
        icon: 'delete_outline',
        type: 'secondary',
        onClick: () => this.onDelete(),
      });
    }
    actions.push({
      label: this.currentId ? '儲存' : '建立',
      icon: 'check',
      type: 'primary',
      disabled: this.isSaveDisabled,
      onClick: () => this.onSave(),
    });
    this.headerService.setConfig({
      backLink: this.returnUrl,
      syncStatus: this.syncStatus,
      actions,
    });

    const initial = this.currentId ? this.vmFromEntry(this.currentId) : this.newVm(fromId);
    if (!initial) {
      this.router.navigateByUrl(this.returnUrl);
      return;
    }
    this.vm.set(initial);
    this.originalStr.set(JSON.stringify(initial));
  }

  ngDoCheck() {
    const vm = this.vm();
    if (!vm) return;

    const dirty = JSON.stringify(vm) !== this.originalStr();
    if (this.isDirty() !== dirty) this.isDirty.set(dirty);

    const candidates = this.computeCandidates(vm);
    if (
      candidates.length !== this.candidates().length ||
      candidates.some((c, i) => {
        const prev = this.candidates()[i];
        return prev.view !== c.view || prev.available !== c.available || prev.crossHolder !== c.crossHolder;
      })
    ) {
      this.candidates.set(candidates);
    }

    const total = round2(
      vm.picks.reduce((sum, p) => sum + positive(p.amount), 0) +
        positive(vm.newMoney) +
        positive(vm.accountBalance),
    );
    if (this.sourceTotal() !== total) this.sourceTotal.set(total);

    const payout = this.computePayout(vm);
    if (this.previewPayout() !== payout) this.previewPayout.set(payout);

    const issues = this.validate(vm, candidates, total);
    if (JSON.stringify(issues) !== JSON.stringify(this.issues())) this.issues.set(issues);

    const disabled =
      this.ledgerService.loading() || (!!this.currentId && !dirty) || issues.length > 0;
    if (this.isSaveDisabled() !== disabled) this.isSaveDisabled.set(disabled);
  }

  private nextMajor(): number {
    return Math.max(0, ...this.ledgerService.entries().map((e) => e.entry_major)) + 1;
  }

  private newVm(fromId: string | null): LedgerEditVm {
    const base: LedgerEditVm = {
      entryMajor: this.nextMajor(),
      entryMinor: null,
      entryType: LedgerEntryType.FixedDeposit,
      holderUserId: LEDGER_HOLDERS[0].userId,
      moneyOwner: LedgerMoneyOwner.Parents,
      institution: '',
      currency: LedgerCurrency.USD,
      amount: null,
      startDate: new Date(),
      endDate: null,
      termLabel: '',
      ratePercent: null,
      rateNote: '',
      interest: null,
      valueAsOf: null,
      fxToCurrency: null,
      fxToAmount: null,
      needsReview: false,
      remarks: '',
      picks: [],
      newMoney: null,
      accountBalance: null,
      incomes: [],
    };

    const from = fromId ? this.views().find((v) => v.entry.tb_tyapp_ldg_ent_id === fromId) : null;
    if (!from || from.remaining <= LEDGER_EPSILON) return base;

    const matured =
      from.entry.entry_type === LedgerEntryType.FixedDeposit &&
      !!from.entry.end_date &&
      from.entry.end_date <= this.today;
    return {
      ...base,
      holderUserId: from.entry.holder_user_id,
      moneyOwner: from.entry.money_owner,
      institution: from.entry.institution,
      currency: from.payoutCurrency,
      amount: from.remaining,
      startDate: matured ? parseLocalDate(from.entry.end_date) : new Date(),
      picks: [{ entryId: from.entry.tb_tyapp_ldg_ent_id, amount: from.remaining }],
    };
  }

  private vmFromEntry(id: string): LedgerEditVm | null {
    const view = this.views().find((v) => v.entry.tb_tyapp_ldg_ent_id === id);
    if (!view) return null;
    const e = view.entry;
    const sumOf = (kind: LedgerSourceKind) =>
      round2(
        view.sources
          .filter((s) => s.source_kind === kind)
          .reduce((sum, s) => sum + Number(s.amount), 0),
      );
    return {
      entryMajor: e.entry_major,
      entryMinor: e.entry_minor,
      entryType: e.entry_type,
      holderUserId: e.holder_user_id,
      moneyOwner: e.money_owner,
      institution: e.institution,
      currency: e.currency,
      amount: Number(e.amount),
      startDate: parseLocalDate(e.start_date),
      endDate: e.end_date ? parseLocalDate(e.end_date) : null,
      termLabel: e.term_label ?? '',
      ratePercent: e.annual_rate === null ? null : round2(Number(e.annual_rate) * 10000) / 100,
      rateNote: e.rate_note ?? '',
      interest: e.interest === null ? null : Number(e.interest),
      valueAsOf: e.value_as_of ? parseLocalDate(e.value_as_of) : null,
      fxToCurrency: e.fx_to_currency,
      fxToAmount: e.fx_to_amount === null ? null : Number(e.fx_to_amount),
      needsReview: e.needs_review,
      remarks: e.remarks ?? '',
      picks: view.sources
        .filter((s) => s.source_kind === LedgerSourceKind.Entry && s.source_entry_id)
        .map((s) => ({ entryId: s.source_entry_id as string, amount: Number(s.amount) })),
      newMoney: sumOf(LedgerSourceKind.NewMoney) || null,
      accountBalance: sumOf(LedgerSourceKind.AccountBalance) || null,
      incomes: view.incomes.map((i) => ({
        incomeDate: parseLocalDate(i.income_date),
        amount: Number(i.amount),
        remarks: i.remarks ?? '',
      })),
    };
  }

  private computeCandidates(vm: LedgerEditVm): SourceCandidate[] {
    const ownUse = new Map<string, number>();
    for (const s of this.currentView()?.sources ?? []) {
      if (s.source_kind === LedgerSourceKind.Entry && s.source_entry_id) {
        ownUse.set(s.source_entry_id, (ownUse.get(s.source_entry_id) ?? 0) + Number(s.amount));
      }
    }
    const picked = new Set(vm.picks.map((p) => p.entryId));
    const stateRank = (v: LedgerEntryView) => (v.state === LedgerEntryState.Idle ? 0 : 1);

    return this.views()
      .filter((v) => {
        const id = v.entry.tb_tyapp_ldg_ent_id;
        if (id === this.currentId) return false;
        if (v.entry.entry_type === LedgerEntryType.TransferOut) return false;
        if (this.currentId && v.sources.some((s) => s.source_entry_id === this.currentId)) return false;
        return v.payoutCurrency === vm.currency || picked.has(id);
      })
      .map((v) => ({
        view: v,
        available: round2(v.remaining + (ownUse.get(v.entry.tb_tyapp_ldg_ent_id) ?? 0)),
        crossHolder: v.entry.holder_user_id !== vm.holderUserId,
      }))
      .filter((c) => c.available > LEDGER_EPSILON || picked.has(c.view.entry.tb_tyapp_ldg_ent_id))
      .sort(
        (a, b) =>
          stateRank(a.view) - stateRank(b.view) ||
          b.view.entry.entry_major - a.view.entry.entry_major ||
          (b.view.entry.entry_minor ?? 0) - (a.view.entry.entry_minor ?? 0),
      );
  }

  private computePayout(vm: LedgerEditVm): number {
    switch (vm.entryType) {
      case LedgerEntryType.FixedDeposit:
      case LedgerEntryType.Investment:
        return round2(positive(vm.amount) + Number(vm.interest ?? 0));
      case LedgerEntryType.Savings:
        return round2(positive(vm.amount) + vm.incomes.reduce((s, i) => s + positive(i.amount), 0));
      case LedgerEntryType.FxConversion:
        return round2(positive(vm.fxToAmount));
      case LedgerEntryType.TransferOut:
        return 0;
    }
  }

  private validate(vm: LedgerEditVm, candidates: SourceCandidate[], total: number): string[] {
    const issues: string[] = [];
    if (!vm.entryMajor || vm.entryMajor < 1) issues.push('請填寫編號');
    const duplicate = this.ledgerService
      .entries()
      .some(
        (e) =>
          e.tb_tyapp_ldg_ent_id !== this.currentId &&
          e.entry_major === vm.entryMajor &&
          (e.entry_minor ?? 0) === (vm.entryMinor || 0),
      );
    if (duplicate) issues.push('這個編號已被使用');
    if (!vm.institution.trim()) issues.push('請填寫銀行/機構');
    if (!(positive(vm.amount) > 0)) issues.push('請填寫金額');
    if (!vm.startDate) issues.push('請填寫開始日');
    if (vm.entryType === LedgerEntryType.FixedDeposit && !vm.endDate) issues.push('請填寫結束日');
    if (vm.startDate && vm.endDate && vm.endDate < vm.startDate) issues.push('結束日早於開始日');
    if (vm.entryType === LedgerEntryType.FxConversion) {
      if (!vm.fxToCurrency || vm.fxToCurrency === vm.currency) issues.push('請選擇兌換後的貨幣');
      if (!(positive(vm.fxToAmount) > 0)) issues.push('請填寫兌換後金額');
    }
    const availableById = new Map(candidates.map((c) => [c.view.entry.tb_tyapp_ldg_ent_id, c]));
    for (const p of vm.picks) {
      const c = availableById.get(p.entryId);
      if (!c) {
        issues.push('有已選來源的貨幣跟這筆不同');
        continue;
      }
      if (!(positive(p.amount) > 0)) issues.push(`#${c.view.no} 的金額要大於 0`);
      else if (positive(p.amount) > c.available + LEDGER_EPSILON) {
        issues.push(`#${c.view.no} 最多只可用 ${this.money(c.available)}`);
      }
    }
    if (positive(vm.amount) > 0 && Math.abs(total - positive(vm.amount)) > LEDGER_EPSILON) {
      issues.push(`來源合計 ${this.money(total)} 跟金額 ${this.money(positive(vm.amount))} 不一致`);
    }
    if (vm.incomes.some((i) => !i.incomeDate || !(positive(i.amount) > 0))) {
      issues.push('每筆派息都要有日期和金額');
    }
    const consumed = this.currentView()?.consumed ?? 0;
    if (consumed > this.computePayout(vm) + LEDGER_EPSILON) {
      issues.push(`之後的編號已用了 ${this.money(consumed)}，取回金額不能少於這個數`);
    }
    return issues;
  }

  isPicked(entryId: string): boolean {
    return !!this.vm()?.picks.some((p) => p.entryId === entryId);
  }

  pickFor(entryId: string): SourcePick | undefined {
    return this.vm()?.picks.find((p) => p.entryId === entryId);
  }

  togglePick(c: SourceCandidate) {
    const vm = this.vm();
    if (!vm) return;
    const id = c.view.entry.tb_tyapp_ldg_ent_id;
    if (this.isPicked(id)) {
      vm.picks = vm.picks.filter((p) => p.entryId !== id);
      return;
    }
    const target = positive(vm.amount);
    const left = round2(target - this.sourceTotal());
    const amount = target > 0 && left > 0 ? Math.min(left, c.available) : c.available;
    vm.picks = [...vm.picks, { entryId: id, amount: round2(amount) }];
    if (!target) vm.amount = round2(amount);
  }

  onAutoAllocate() {
    const vm = this.vm();
    if (!vm) return;
    const target = round2(positive(vm.amount) - positive(vm.newMoney) - positive(vm.accountBalance));
    const ordered = this.candidates()
      .filter((c) => this.isPicked(c.view.entry.tb_tyapp_ldg_ent_id))
      .map((c) => ({ id: c.view.entry.tb_tyapp_ldg_ent_id, available: c.available }));
    const allocation = autoAllocate(ordered, target);
    vm.picks = vm.picks.map((p) => ({ ...p, amount: allocation.get(p.entryId) ?? p.amount }));
  }

  onAmountFromSources() {
    const vm = this.vm();
    if (vm) vm.amount = this.sourceTotal();
  }

  applyTerm(preset: LedgerTermPreset) {
    const vm = this.vm();
    if (!vm) return;
    vm.termLabel = preset.label;
    vm.endDate = addTerm(vm.startDate ?? new Date(), preset);
  }

  onEstimateInterest() {
    const vm = this.vm();
    if (!vm || !vm.amount || vm.ratePercent === null || !vm.startDate || !vm.endDate) return;
    vm.interest = estimateInterest(vm.amount, vm.ratePercent, vm.startDate, vm.endDate);
  }

  canEstimate(): boolean {
    const vm = this.vm();
    return !!vm && !!vm.amount && vm.ratePercent !== null && !!vm.startDate && !!vm.endDate;
  }

  impliedFxRate(): string {
    const vm = this.vm();
    if (!vm || !positive(vm.amount) || !positive(vm.fxToAmount)) return '';
    return (positive(vm.fxToAmount) / positive(vm.amount)).toFixed(4);
  }

  addIncome() {
    const vm = this.vm();
    if (vm) vm.incomes = [...vm.incomes, { incomeDate: new Date(), amount: null, remarks: '' }];
  }

  removeIncome(index: number) {
    const vm = this.vm();
    if (vm) vm.incomes = vm.incomes.filter((_, i) => i !== index);
  }

  holderLabelOf(userId: string): string {
    return LEDGER_HOLDERS.find((h) => h.userId === userId)?.label ?? '未知';
  }

  async onSave() {
    const vm = this.vm();
    if (!vm || this.isSaveDisabled() || !vm.startDate || !vm.entryMajor) return;

    const isType = (...types: LedgerEntryType[]) => types.includes(vm.entryType);
    const sources: LedgerSourceSavePayload[] = [
      ...vm.picks
        .filter((p) => positive(p.amount) > 0)
        .map((p) => ({
          source_kind: LedgerSourceKind.Entry,
          source_entry_id: p.entryId,
          amount: round2(positive(p.amount)),
        })),
    ];
    if (positive(vm.newMoney) > 0) {
      sources.push({ source_kind: LedgerSourceKind.NewMoney, source_entry_id: null, amount: round2(positive(vm.newMoney)) });
    }
    if (positive(vm.accountBalance) > 0) {
      sources.push({
        source_kind: LedgerSourceKind.AccountBalance,
        source_entry_id: null,
        amount: round2(positive(vm.accountBalance)),
      });
    }
    const incomes: LedgerIncomeSavePayload[] = isType(LedgerEntryType.Savings)
      ? vm.incomes
          .filter((i): i is IncomeDraft & { incomeDate: Date } => !!i.incomeDate)
          .map((i) => ({
            income_date: formatDate(i.incomeDate),
            amount: round2(positive(i.amount)),
            remarks: i.remarks.trim() || null,
          }))
      : [];

    const id = await this.ledgerService.saveEntry(
      {
        tb_tyapp_ldg_ent_id: this.currentId,
        entry_major: vm.entryMajor,
        entry_minor: vm.entryMinor || null,
        entry_type: vm.entryType,
        holder_user_id: vm.holderUserId,
        money_owner: vm.moneyOwner,
        institution: vm.institution.trim(),
        currency: vm.currency,
        amount: round2(positive(vm.amount)),
        start_date: formatDate(vm.startDate),
        end_date:
          vm.endDate && isType(LedgerEntryType.FixedDeposit, LedgerEntryType.Savings, LedgerEntryType.Investment)
            ? formatDate(vm.endDate)
            : null,
        term_label:
          isType(LedgerEntryType.FixedDeposit, LedgerEntryType.Savings, LedgerEntryType.Investment) &&
          vm.termLabel.trim()
            ? vm.termLabel.trim()
            : null,
        annual_rate:
          vm.ratePercent !== null && isType(LedgerEntryType.FixedDeposit, LedgerEntryType.Savings)
            ? Math.round(vm.ratePercent * 1000) / 100000
            : null,
        rate_note: vm.rateNote.trim() && isType(LedgerEntryType.Investment) ? vm.rateNote.trim() : null,
        interest:
          vm.interest !== null && isType(LedgerEntryType.FixedDeposit, LedgerEntryType.Investment)
            ? round2(Number(vm.interest))
            : null,
        value_as_of: vm.valueAsOf && isType(LedgerEntryType.Investment) ? formatDate(vm.valueAsOf) : null,
        fx_to_currency: isType(LedgerEntryType.FxConversion) ? vm.fxToCurrency : null,
        fx_to_amount: isType(LedgerEntryType.FxConversion) ? round2(positive(vm.fxToAmount)) : null,
        needs_review: vm.needsReview,
        remarks: vm.remarks.trim() || null,
      },
      sources,
      incomes,
    );

    if (id) {
      this.originalStr.set(JSON.stringify(vm));
      this.isDirty.set(false);
      this.router.navigateByUrl(this.returnUrl);
    }
  }

  async onDelete() {
    if (!this.currentId) return;
    const usedBy = this.currentView()?.usedByText;
    if (
      await openConfirmDialog(this.dialog, {
        message: usedBy
          ? `這筆錢已${usedBy}，要先刪除或修改那些編號才可刪除。仍要嘗試刪除嗎？`
          : '確定刪除這筆紀錄嗎？',
        tone: ConfirmDialogTone.Delete,
      })
    ) {
      const ok = await this.ledgerService.deleteEntry(this.currentId);
      if (ok) {
        this.isDirty.set(false);
        this.router.navigateByUrl(this.returnUrl);
      }
    }
  }

  ngOnDestroy() {
    this.headerService.clear();
  }
}
