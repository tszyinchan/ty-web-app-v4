/** Built-in finance names. The operator picks a board or a checkbox, never a symbol. */

export type CgFinanceKind = 'stock' | 'index' | 'fx';

export interface CgFinanceSymbol {
  id: string;
  /** On-air name. */
  label: string;
  /** On-air code. Indices and rates leave this blank. */
  code: string;
  kind: CgFinanceKind;
  /** East Money `secids` value. Rates have none. */
  secid?: string;
  /** East Money `f12`, used to match a row. Digits are compared as numbers. */
  feed: string;
}

/** Hong Kong blue chips for the crawl. One shared list, traditional labels. */
export const CG_FINANCE_BOARD: readonly CgFinanceSymbol[] = [
  { id: 'hk-0005', label: '匯豐控股', code: '0005', kind: 'stock', secid: '116.00005', feed: '00005' },
  { id: 'hk-0700', label: '騰訊控股', code: '0700', kind: 'stock', secid: '116.00700', feed: '00700' },
  { id: 'hk-9988', label: '阿里巴巴', code: '9988', kind: 'stock', secid: '116.09988', feed: '09988' },
  { id: 'hk-3690', label: '美團', code: '3690', kind: 'stock', secid: '116.03690', feed: '03690' },
  { id: 'hk-1299', label: '友邦保險', code: '1299', kind: 'stock', secid: '116.01299', feed: '01299' },
  { id: 'hk-0941', label: '中國移動', code: '0941', kind: 'stock', secid: '116.00941', feed: '00941' },
  { id: 'hk-0883', label: '中海油', code: '0883', kind: 'stock', secid: '116.00883', feed: '00883' },
  { id: 'hk-0939', label: '建設銀行', code: '0939', kind: 'stock', secid: '116.00939', feed: '00939' },
  { id: 'hk-1398', label: '工商銀行', code: '1398', kind: 'stock', secid: '116.01398', feed: '01398' },
  { id: 'hk-3988', label: '中國銀行', code: '3988', kind: 'stock', secid: '116.03988', feed: '03988' },
  { id: 'hk-2318', label: '中國平安', code: '2318', kind: 'stock', secid: '116.02318', feed: '02318' },
  { id: 'hk-0388', label: '香港交易所', code: '0388', kind: 'stock', secid: '116.00388', feed: '00388' },
  { id: 'hk-1211', label: '比亞迪', code: '1211', kind: 'stock', secid: '116.01211', feed: '01211' },
  { id: 'hk-1810', label: '小米集團', code: '1810', kind: 'stock', secid: '116.01810', feed: '01810' },
  { id: 'hk-9618', label: '京東集團', code: '9618', kind: 'stock', secid: '116.09618', feed: '09618' },
  { id: 'hk-9999', label: '網易', code: '9999', kind: 'stock', secid: '116.09999', feed: '09999' },
  { id: 'hk-1024', label: '快手', code: '1024', kind: 'stock', secid: '116.01024', feed: '01024' },
  { id: 'hk-0981', label: '中芯國際', code: '0981', kind: 'stock', secid: '116.00981', feed: '00981' },
  { id: 'hk-2015', label: '理想汽車', code: '2015', kind: 'stock', secid: '116.02015', feed: '02015' },
  { id: 'hk-2388', label: '中銀香港', code: '2388', kind: 'stock', secid: '116.02388', feed: '02388' },
  { id: 'hk-0857', label: '中國石油', code: '0857', kind: 'stock', secid: '116.00857', feed: '00857' },
  { id: 'hk-2899', label: '紫金礦業', code: '2899', kind: 'stock', secid: '116.02899', feed: '02899' },
  { id: 'hk-0001', label: '長和', code: '0001', kind: 'stock', secid: '116.00001', feed: '00001' },
  { id: 'hk-0002', label: '中電控股', code: '0002', kind: 'stock', secid: '116.00002', feed: '00002' },
  { id: 'hk-0016', label: '新鴻基地產', code: '0016', kind: 'stock', secid: '116.00016', feed: '00016' },
  { id: 'hk-0066', label: '港鐵公司', code: '0066', kind: 'stock', secid: '116.00066', feed: '00066' },
  { id: 'hk-0823', label: '領展房產', code: '0823', kind: 'stock', secid: '116.00823', feed: '00823' },
  { id: 'hk-1928', label: '金沙中國', code: '1928', kind: 'stock', secid: '116.01928', feed: '01928' },
  { id: 'hk-0027', label: '銀河娛樂', code: '0027', kind: 'stock', secid: '116.00027', feed: '00027' },
  { id: 'hk-1177', label: '中國生物製藥', code: '1177', kind: 'stock', secid: '116.01177', feed: '01177' },
];

/** Indices and rates for the one-by-one card. Order is the on-air order. */
export const CG_FINANCE_CYCLE: readonly CgFinanceSymbol[] = [
  { id: 'hsi', label: '恒指', code: '', kind: 'index', secid: '100.HSI', feed: 'HSI' },
  { id: 'hscei', label: '國企', code: '', kind: 'index', secid: '100.HSCEI', feed: 'HSCEI' },
  { id: 'dji', label: '道指', code: '', kind: 'index', secid: '100.DJIA', feed: 'DJIA' },
  { id: 'ndx', label: '納指', code: '', kind: 'index', secid: '100.NDX', feed: 'NDX' },
  { id: 'spx', label: '標普', code: '', kind: 'index', secid: '100.SPX', feed: 'SPX' },
  { id: 'n225', label: '日經', code: '', kind: 'index', secid: '100.N225', feed: 'N225' },
  { id: 'ftse', label: '富時', code: '', kind: 'index', secid: '100.FTSE', feed: 'FTSE' },
  { id: 'usd', label: '美元', code: '', kind: 'fx', feed: 'USD' },
  { id: 'eur', label: '歐元', code: '', kind: 'fx', feed: 'EUR' },
  { id: 'cny', label: '人民幣', code: '', kind: 'fx', feed: 'CNY' },
  { id: 'jpy', label: '百日圓', code: '', kind: 'fx', feed: 'JPY' },
  { id: 'gbp', label: '英鎊', code: '', kind: 'fx', feed: 'GBP' },
];

export const CG_FINANCE_CYCLE_DEFAULT_IDS: readonly string[] = [
  'hsi',
  'hscei',
  'dji',
  'ndx',
  'usd',
  'cny',
];

const BY_ID = new Map<string, CgFinanceSymbol>(
  [...CG_FINANCE_BOARD, ...CG_FINANCE_CYCLE].map((item) => [item.id, item]),
);

export function financeSymbol(id: string): CgFinanceSymbol | undefined {
  return BY_ID.get(id);
}

export function financeFeedKey(code: string): string {
  const trimmed = code.trim();
  if (/^\d+$/.test(trimmed)) return String(Number(trimmed));
  return trimmed.toUpperCase();
}
