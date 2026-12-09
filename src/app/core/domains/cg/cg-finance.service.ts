import { Injectable, signal } from '@angular/core';
import {
  CG_FINANCE_BOARD,
  CG_FINANCE_CYCLE,
  CgFinanceSymbol,
} from './cg-finance.catalog';
import { CG_FINANCE_CACHE_MS, CG_FINANCE_FX_CACHE_MS } from './cg.constants';

export interface CgFinanceQuote {
  price: number;
  /** Price minus previous close. */
  change: number;
  /** Change as a percent of the previous close. */
  changePct: number;
}

/** Tencent quote page. Sends `Access-Control-Allow-Origin: *`, so the overlay can read it. */
const QUOTE_URL = 'https://qt.gtimg.cn/q=';
const FX_URL = 'https://api.frankfurter.dev/v1/';
const FX_CODES = ['HKD', 'EUR', 'JPY', 'CNY', 'GBP'] as const;

/** Tencent symbol for indices whose feed name is not the quote code. */
const TENCENT_INDEX: Record<string, string> = {
  HSI: 'hkHSI',
  HSCEI: 'hkHSCEI',
  DJIA: 'usDJI',
  NDX: 'usIXIC',
  SPX: 'usINX',
};

interface FrankfurterRange {
  rates?: Record<string, Record<string, number>>;
}

@Injectable({ providedIn: 'root' })
export class CgFinanceService {
  /** Bumped when a fetch lands so every Stage redraws from the same cache. */
  readonly revision = signal(0);

  private readonly quotes = new Map<string, CgFinanceQuote>();
  private quotesAt = 0;
  private fxAt = 0;
  private inflight: Promise<void> | null = null;
  private timer = 0;

  quote(id: string): CgFinanceQuote | null {
    return this.quotes.get(id) ?? null;
  }

  /** One poll for every Finance layer on this page. A failed fetch keeps the last numbers. */
  start(): void {
    if (this.timer) return;
    void this.refresh();
    this.timer = window.setInterval(() => void this.refresh(), CG_FINANCE_CACHE_MS);
  }

  private refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    const now = Date.now();
    const wantQuotes = this.quotesAt === 0 || now - this.quotesAt >= CG_FINANCE_CACHE_MS;
    const wantFx = this.fxAt === 0 || now - this.fxAt >= CG_FINANCE_FX_CACHE_MS;
    if (!wantQuotes && !wantFx && this.quotesAt > 0) return Promise.resolve();
    const task = this.fetch(wantQuotes, wantFx).finally(() => {
      this.inflight = null;
    });
    this.inflight = task;
    return task;
  }

  private async fetch(wantQuotes: boolean, wantFx: boolean): Promise<void> {
    const quotes = wantQuotes ? await this.fetchQuotes() : null;
    const fx = wantFx ? await this.fetchFx() : null;
    let changed = false;
    if (quotes) {
      for (const [id, row] of quotes) this.quotes.set(id, row);
      this.quotesAt = Date.now();
      changed = true;
    }
    if (fx) {
      for (const [id, row] of fx) this.quotes.set(id, row);
      this.fxAt = Date.now();
      changed = true;
    }
    if (changed) this.revision.update((value) => value + 1);
  }

  private async fetchQuotes(): Promise<Map<string, CgFinanceQuote> | null> {
    const symbols = [...CG_FINANCE_BOARD, ...CG_FINANCE_CYCLE];
    const byCode = new Map<string, string>();
    for (const item of symbols) {
      const code = tencentSymbol(item);
      if (code) byCode.set(code.toLowerCase(), item.id);
    }
    if (byCode.size === 0) return null;
    const url = QUOTE_URL + [...byCode.keys()].join(',');
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      const text = decodeQuote(bytes);
      const out = new Map<string, CgFinanceQuote>();
      for (const line of text.split(';')) {
        const parsed = parseTencentLine(line);
        if (!parsed) continue;
        const id = byCode.get(parsed.code);
        if (id) out.set(id, parsed.quote);
      }
      return out.size > 0 ? out : null;
    } catch {
      return null;
    }
  }

  private async fetchFx(): Promise<Map<string, CgFinanceQuote> | null> {
    const end = new Date();
    const start = new Date(end.getTime() - 12 * 24 * 60 * 60 * 1000);
    const url =
      `${FX_URL}${isoDate(start)}..${isoDate(end)}?from=USD&to=` +
      FX_CODES.join(',');
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const body = (await response.json()) as FrankfurterRange;
      const dates = Object.keys(body.rates ?? {}).sort();
      const latest = dates.length ? body.rates?.[dates[dates.length - 1]] : undefined;
      const previous = dates.length > 1 ? body.rates?.[dates[dates.length - 2]] : undefined;
      if (!latest) return null;
      const out = new Map<string, CgFinanceQuote>();
      for (const item of CG_FINANCE_CYCLE) {
        if (item.kind !== 'fx') continue;
        const price = hkdPer(latest, item.feed);
        if (price == null) continue;
        const before = previous ? hkdPer(previous, item.feed) : null;
        const change = before == null ? 0 : price - before;
        out.set(item.id, {
          price,
          change,
          changePct: before != null && before !== 0 ? (change / before) * 100 : 0,
        });
      }
      return out.size > 0 ? out : null;
    } catch {
      return null;
    }
  }
}

function tencentSymbol(item: CgFinanceSymbol): string | null {
  if (item.kind === 'stock') return `hk${item.feed}`;
  if (item.kind === 'index') return TENCENT_INDEX[item.feed] ?? null;
  return null;
}

function decodeQuote(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('gbk').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/**
 * One Tencent row. Field 3 is the price, 4 is yesterday's close,
 * 31 is the change, 32 is the percent. Change is versus yesterday's close.
 */
function parseTencentLine(
  line: string,
): { code: string; quote: CgFinanceQuote } | null {
  const matched = line.match(/v_([A-Za-z0-9.]+)="([^"]*)"/);
  if (!matched) return null;
  const parts = matched[2].split('~');
  const price = Number(parts[3]);
  if (!Number.isFinite(price) || price <= 0) return null;
  const prev = Number(parts[4]);
  let change = Number(parts[31]);
  let changePct = Number(parts[32]);
  if (!Number.isFinite(change)) {
    change = Number.isFinite(prev) ? price - prev : 0;
  }
  if (!Number.isFinite(changePct)) {
    changePct = Number.isFinite(prev) && prev !== 0 ? (change / prev) * 100 : 0;
  }
  return {
    code: matched[1].toLowerCase(),
    quote: { price, change, changePct },
  };
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** HKD per 1 unit. Yen is per 100, which is how a news card shows it. */
function hkdPer(usdRates: Record<string, number>, code: string): number | null {
  const hkd = usdRates['HKD'];
  if (!(hkd > 0)) return null;
  if (code === 'USD') return hkd;
  const foreign = usdRates[code];
  if (!(foreign > 0)) return null;
  const per = hkd / foreign;
  return code === 'JPY' ? per * 100 : per;
}
