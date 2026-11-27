export enum LedgerEntryType {
  FixedDeposit = 1,
  Savings = 2,
  Investment = 3,
  FxConversion = 4,
  TransferOut = 5,
}

export enum LedgerSourceKind {
  Entry = 1,
  NewMoney = 2,
  AccountBalance = 3,
}

export enum LedgerMoneyOwner {
  Parents = 1,
  Self = 2,
}

export enum LedgerCurrency {
  USD = 'USD',
  HKD = 'HKD',
  CAD = 'CAD',
}

export enum LedgerEntryState {
  Active = 'active',
  Idle = 'idle',
  Done = 'done',
  Out = 'out',
}

export const LEDGER_ENTRY_TYPE_LABELS: Record<LedgerEntryType, string> = {
  [LedgerEntryType.FixedDeposit]: '定期存款',
  [LedgerEntryType.Savings]: '活期存款',
  [LedgerEntryType.Investment]: '組合投資',
  [LedgerEntryType.FxConversion]: '貨幣兌換',
  [LedgerEntryType.TransferOut]: '轉出',
};

export const LEDGER_CURRENCY_LABELS: Record<LedgerCurrency, string> = {
  [LedgerCurrency.USD]: '美元',
  [LedgerCurrency.HKD]: '港元',
  [LedgerCurrency.CAD]: '加元',
};

export const LEDGER_CURRENCY_ORDER: LedgerCurrency[] = [
  LedgerCurrency.USD,
  LedgerCurrency.CAD,
  LedgerCurrency.HKD,
];

export const LEDGER_STATE_LABELS: Record<LedgerEntryState, string> = {
  [LedgerEntryState.Active]: '進行中',
  [LedgerEntryState.Idle]: '未分配',
  [LedgerEntryState.Done]: '已完結',
  [LedgerEntryState.Out]: '已轉出',
};

export const LEDGER_MONEY_OWNER_LABELS: Record<LedgerMoneyOwner, string> = {
  [LedgerMoneyOwner.Parents]: '父母的錢',
  [LedgerMoneyOwner.Self]: '細B自己的錢',
};

export const LEDGER_SOURCE_KIND_LABELS: Record<LedgerSourceKind, string> = {
  [LedgerSourceKind.Entry]: '其他編號',
  [LedgerSourceKind.NewMoney]: '新注資',
  [LedgerSourceKind.AccountBalance]: '戶口零錢',
};

export interface LedgerHolder {
  userId: string;
  label: string;
  /** Family-view total caption, worded as in the original Excel. */
  totalLabel: string;
}

export const LEDGER_HOLDERS: LedgerHolder[] = [
  {
    userId: '6747f28b-22a4-4ef8-9cab-16fc412d20ba',
    label: '細B',
    totalLabel: '合計目前細B持有父母的',
  },
  {
    userId: '50b8c272-bea5-4008-8df9-4a6afb017cde',
    label: '媽媽',
    totalLabel: '合計目前媽媽持有的',
  },
];

export const LEDGER_INSTITUTION_SUGGESTIONS = [
  '恆生銀行',
  '匯豐銀行',
  '滿地可銀行',
  'WealthSimple',
];

export interface LedgerTermPreset {
  label: string;
  days?: number;
  months?: number;
}

export const LEDGER_TERM_PRESETS: LedgerTermPreset[] = [
  { label: '一星期', days: 7 },
  { label: '一個月', months: 1 },
  { label: '兩個月', months: 2 },
  { label: '三個月', months: 3 },
  { label: '六個月', months: 6 },
  { label: '一年', months: 12 },
];

export interface LedgerEntry {
  tb_tyapp_ldg_ent_id: string;
  tb_tyapp_ldg_ent_seq_no: number;
  user_id: string;
  entry_major: number;
  entry_minor: number | null;
  entry_type: LedgerEntryType;
  holder_user_id: string;
  money_owner: LedgerMoneyOwner;
  institution: string;
  currency: LedgerCurrency;
  amount: number;
  start_date: string;
  end_date: string | null;
  term_label: string | null;
  annual_rate: number | null;
  rate_note: string | null;
  interest: number | null;
  value_as_of: string | null;
  fx_to_currency: LedgerCurrency | null;
  fx_to_amount: number | null;
  needs_review: boolean;
  remarks: string | null;
  status: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface LedgerSource {
  tb_tyapp_ldg_src_id: string;
  entry_id: string;
  source_kind: LedgerSourceKind;
  source_entry_id: string | null;
  amount: number;
}

export interface LedgerIncome {
  tb_tyapp_ldg_inc_id: string;
  entry_id: string;
  income_date: string;
  amount: number;
  remarks: string | null;
}

/** Entry columns sent to `tyapp_ledger_entry_save`. */
export type LedgerEntrySavePayload = Omit<
  LedgerEntry,
  | 'tb_tyapp_ldg_ent_id'
  | 'tb_tyapp_ldg_ent_seq_no'
  | 'user_id'
  | 'status'
  | 'created_at'
  | 'updated_at'
  | 'deleted_at'
> & { tb_tyapp_ldg_ent_id: string | null };

export interface LedgerSourceSavePayload {
  source_kind: LedgerSourceKind;
  source_entry_id: string | null;
  amount: number;
}

export interface LedgerIncomeSavePayload {
  income_date: string;
  amount: number;
  remarks: string | null;
}

/** Entry plus everything derived from sources, incomes, and today's date. */
export interface LedgerEntryView {
  entry: LedgerEntry;
  no: string;
  typeLabel: string;
  holderLabel: string;
  payout: number;
  payoutCurrency: LedgerCurrency;
  consumed: number;
  remaining: number;
  state: LedgerEntryState;
  crossHolder: boolean;
  sources: LedgerSource[];
  incomes: LedgerIncome[];
  sourceText: string;
  usedByText: string;
}

export interface LedgerTotal {
  holderUserId: string;
  holderLabel: string;
  totalLabel: string;
  moneyOwner: LedgerMoneyOwner;
  currency: LedgerCurrency;
  amount: number;
}

/** Display-ready row, frozen into snapshots so history never changes. */
export interface LedgerFamilyRow {
  no: string;
  typeLabel: string;
  institution: string;
  holderLabel: string;
  startDate: string;
  currencyLabel: string;
  amount: number;
  term: string;
  rate: string;
  endDate: string;
  interest: number | null;
  payoutCurrencyLabel: string;
  payout: number;
  remaining: number;
  state: LedgerEntryState;
  crossHolder: boolean;
  remarks: string;
}

export interface LedgerFamilyTotal {
  label: string;
  currencyLabel: string;
  amount: number;
}

export interface LedgerSnapshotPayload {
  publishedAt: string;
  totals: LedgerFamilyTotal[];
  activeRows: LedgerFamilyRow[];
  completedRows: LedgerFamilyRow[];
}

export interface LedgerSnapshot {
  tb_tyapp_ldg_snp_id: string;
  published_at: string;
  payload: LedgerSnapshotPayload;
  remarks: string | null;
}
