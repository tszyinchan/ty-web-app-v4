import {
  LEDGER_CURRENCY_LABELS,
  LEDGER_CURRENCY_ORDER,
  LEDGER_ENTRY_TYPE_LABELS,
  LEDGER_HOLDERS,
  LedgerCurrency,
  LedgerEntry,
  LedgerEntryState,
  LedgerEntryType,
  LedgerEntryView,
  LedgerFamilyRow,
  LedgerFamilyTotal,
  LedgerIncome,
  LedgerMoneyOwner,
  LedgerSnapshotPayload,
  LedgerSource,
  LedgerSourceKind,
  LedgerTermPreset,
  LedgerTotal,
} from './ledger.model';

/** Amounts below this are treated as zero (rounding noise). */
export const LEDGER_EPSILON = 0.005;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function entryNo(entry: Pick<LedgerEntry, 'entry_major' | 'entry_minor'>): string {
  return entry.entry_minor ? `${entry.entry_major}.${entry.entry_minor}` : `${entry.entry_major}`;
}

export function compareEntries(a: LedgerEntry, b: LedgerEntry): number {
  return a.entry_major - b.entry_major || (a.entry_minor ?? 0) - (b.entry_minor ?? 0);
}

export function holderLabel(userId: string): string {
  return LEDGER_HOLDERS.find((h) => h.userId === userId)?.label ?? '未知';
}

export function payoutCurrency(entry: LedgerEntry): LedgerCurrency {
  return entry.entry_type === LedgerEntryType.FxConversion && entry.fx_to_currency
    ? entry.fx_to_currency
    : entry.currency;
}

export function payoutOf(entry: LedgerEntry, incomes: LedgerIncome[]): number {
  const amount = Number(entry.amount);
  switch (entry.entry_type) {
    case LedgerEntryType.FixedDeposit:
    case LedgerEntryType.Investment:
      return round2(amount + Number(entry.interest ?? 0));
    case LedgerEntryType.Savings:
      return round2(amount + incomes.reduce((sum, i) => sum + Number(i.amount), 0));
    case LedgerEntryType.FxConversion:
      return round2(Number(entry.fx_to_amount ?? 0));
    case LedgerEntryType.TransferOut:
      return 0;
  }
}

function stateOf(entry: LedgerEntry, remaining: number, today: string): LedgerEntryState {
  if (entry.entry_type === LedgerEntryType.TransferOut) return LedgerEntryState.Out;
  if (remaining <= LEDGER_EPSILON) return LedgerEntryState.Done;
  switch (entry.entry_type) {
    case LedgerEntryType.FixedDeposit:
      return entry.end_date && entry.end_date > today
        ? LedgerEntryState.Active
        : LedgerEntryState.Idle;
    case LedgerEntryType.Savings:
    case LedgerEntryType.Investment:
      return LedgerEntryState.Active;
    default:
      return LedgerEntryState.Idle;
  }
}

function joinNos(nos: string[]): string {
  return nos.map((n) => `#${n}`).join('、');
}

export function buildEntryViews(
  entries: LedgerEntry[],
  sources: LedgerSource[],
  incomes: LedgerIncome[],
  today: string,
): LedgerEntryView[] {
  const byId = new Map(entries.map((e) => [e.tb_tyapp_ldg_ent_id, e]));
  const consumedBy = new Map<string, number>();
  const usedBy = new Map<string, string[]>();
  for (const s of sources) {
    if (s.source_kind !== LedgerSourceKind.Entry || !s.source_entry_id) continue;
    const target = byId.get(s.entry_id);
    if (!target) continue;
    consumedBy.set(s.source_entry_id, (consumedBy.get(s.source_entry_id) ?? 0) + Number(s.amount));
    usedBy.set(s.source_entry_id, [...(usedBy.get(s.source_entry_id) ?? []), entryNo(target)]);
  }

  return [...entries].sort(compareEntries).map((entry) => {
    const id = entry.tb_tyapp_ldg_ent_id;
    const entrySources = sources.filter((s) => s.entry_id === id);
    const entryIncomes = incomes
      .filter((i) => i.entry_id === id)
      .sort((a, b) => a.income_date.localeCompare(b.income_date));
    const payout = payoutOf(entry, entryIncomes);
    const consumed = round2(consumedBy.get(id) ?? 0);
    const remaining = round2(payout - consumed);

    const fromEntries = entrySources
      .filter((s) => s.source_kind === LedgerSourceKind.Entry && s.source_entry_id)
      .map((s) => byId.get(s.source_entry_id as string))
      .filter((e): e is LedgerEntry => !!e);

    const parts: string[] = [];
    if (fromEntries.length) parts.push(`來自 ${joinNos(fromEntries.map(entryNo))}`);
    for (const s of entrySources) {
      if (s.source_kind === LedgerSourceKind.NewMoney) parts.push('新注資');
      if (s.source_kind === LedgerSourceKind.AccountBalance) {
        parts.push(`戶口零錢 ${formatMoney(Number(s.amount))}`);
      }
    }

    return {
      entry,
      no: entryNo(entry),
      typeLabel: LEDGER_ENTRY_TYPE_LABELS[entry.entry_type],
      holderLabel: holderLabel(entry.holder_user_id),
      payout,
      payoutCurrency: payoutCurrency(entry),
      consumed,
      remaining,
      state: stateOf(entry, remaining, today),
      crossHolder: fromEntries.some((e) => e.holder_user_id !== entry.holder_user_id),
      sources: entrySources,
      incomes: entryIncomes,
      sourceText: parts.join('＋'),
      usedByText: usedBy.has(id) ? `用於 ${joinNos(usedBy.get(id) ?? [])}` : '',
    };
  });
}

export function isHeld(view: LedgerEntryView): boolean {
  return view.state === LedgerEntryState.Active || view.state === LedgerEntryState.Idle;
}

export function computeTotals(views: LedgerEntryView[]): LedgerTotal[] {
  const totals = new Map<string, LedgerTotal>();
  for (const v of views) {
    if (!isHeld(v)) continue;
    const holder = LEDGER_HOLDERS.find((h) => h.userId === v.entry.holder_user_id);
    const key = `${v.entry.holder_user_id}|${v.entry.money_owner}|${v.payoutCurrency}`;
    const existing = totals.get(key);
    if (existing) {
      existing.amount = round2(existing.amount + v.remaining);
      continue;
    }
    totals.set(key, {
      holderUserId: v.entry.holder_user_id,
      holderLabel: holder?.label ?? '未知',
      totalLabel: holder?.totalLabel ?? '合計',
      moneyOwner: v.entry.money_owner,
      currency: v.payoutCurrency,
      amount: v.remaining,
    });
  }
  const holderRank = (id: string) => {
    const index = LEDGER_HOLDERS.findIndex((h) => h.userId === id);
    return index < 0 ? LEDGER_HOLDERS.length : index;
  };
  return [...totals.values()].sort(
    (a, b) =>
      a.moneyOwner - b.moneyOwner ||
      holderRank(a.holderUserId) - holderRank(b.holderUserId) ||
      LEDGER_CURRENCY_ORDER.indexOf(a.currency) - LEDGER_CURRENCY_ORDER.indexOf(b.currency),
  );
}

/** Fill selected sources in order until the target amount is covered. */
export function autoAllocate(
  candidates: { id: string; available: number }[],
  target: number,
): Map<string, number> {
  const result = new Map<string, number>();
  let left = round2(target);
  for (const c of candidates) {
    const take = round2(Math.max(0, Math.min(c.available, left)));
    result.set(c.id, take);
    left = round2(left - take);
  }
  return result;
}

export function daysBetween(start: Date, end: Date): number {
  const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((utc(end) - utc(start)) / 86_400_000);
}

/** Simple interest on actual days / 365, the way HK banks quote deposits. */
export function estimateInterest(
  amount: number,
  ratePercent: number,
  start: Date,
  end: Date,
): number {
  return round2((amount * ratePercent * daysBetween(start, end)) / 100 / 365);
}

export function addTerm(start: Date, preset: LedgerTermPreset): Date {
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  if (preset.days) end.setDate(end.getDate() + preset.days);
  if (preset.months) end.setMonth(end.getMonth() + preset.months);
  return end;
}

const MONEY_FORMAT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(value: number): string {
  return MONEY_FORMAT.format(value);
}

export function formatRatePercent(rate: number | null): string {
  if (rate === null || rate === undefined) return '';
  return `${round2(Number(rate) * 100)}%`;
}

/** e.g. `2026年11月23日 11:50` in Hong Kong time. */
export function formatHkTimestamp(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}年${get('month')}月${get('day')}日 ${get('hour')}:${get('minute')}`;
}

export function toFamilyRow(view: LedgerEntryView): LedgerFamilyRow {
  const e = view.entry;
  let endDate = e.end_date ?? '';
  let term = e.term_label ?? '';
  let interest: number | null = e.interest === null ? null : Number(e.interest);

  switch (e.entry_type) {
    case LedgerEntryType.FxConversion:
      term = `兌換成${LEDGER_CURRENCY_LABELS[view.payoutCurrency]}${formatMoney(view.payout)}`;
      interest = null;
      break;
    case LedgerEntryType.TransferOut:
      term = '已轉出';
      interest = null;
      break;
    case LedgerEntryType.Savings: {
      interest = round2(view.incomes.reduce((sum, i) => sum + Number(i.amount), 0));
      const last = view.incomes.at(-1);
      endDate = last ? `截至 ${last.income_date}` : '';
      break;
    }
    case LedgerEntryType.Investment:
      endDate = e.value_as_of ? `截至 ${e.value_as_of}` : '';
      break;
  }

  const remarks = [view.sourceText, e.remarks ?? ''].filter((t) => t).join('\n');

  return {
    no: view.no,
    typeLabel: view.typeLabel,
    institution: e.institution,
    holderLabel: view.holderLabel,
    startDate: e.start_date,
    currencyLabel: LEDGER_CURRENCY_LABELS[e.currency],
    amount: Number(e.amount),
    term,
    rate: e.rate_note || formatRatePercent(e.annual_rate),
    endDate,
    interest,
    payoutCurrencyLabel: LEDGER_CURRENCY_LABELS[view.payoutCurrency],
    payout: view.payout,
    remaining: view.remaining,
    state: view.state,
    crossHolder: view.crossHolder,
    remarks,
  };
}

export function toFamilyTotals(totals: LedgerTotal[]): LedgerFamilyTotal[] {
  return totals
    .filter((t) => t.moneyOwner === LedgerMoneyOwner.Parents && Math.abs(t.amount) > LEDGER_EPSILON)
    .map((t) => ({
      label: t.totalLabel,
      currencyLabel: LEDGER_CURRENCY_LABELS[t.currency],
      amount: t.amount,
    }));
}

export function buildFamilyPayload(
  views: LedgerEntryView[],
  publishedAt: string,
): LedgerSnapshotPayload {
  return {
    publishedAt,
    totals: toFamilyTotals(computeTotals(views)),
    activeRows: views.filter(isHeld).map(toFamilyRow),
    completedRows: views.filter((v) => !isHeld(v)).map(toFamilyRow),
  };
}
