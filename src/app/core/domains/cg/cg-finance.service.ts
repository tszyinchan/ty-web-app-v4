import { Injectable, signal } from '@angular/core';
import {
  CG_FINANCE_BOARD,
  CG_FINANCE_CYCLE,
  CgFinanceSymbol,
  financeFeedKey,
} from './cg-finance.catalog';
import { CG_FINANCE_CACHE_MS, CG_FINANCE_FX_CACHE_MS } from './cg.constants';

export interface CgFinanceQuote {
  price: number;
  change: number;
}

const QUOTE_URL = 'https://push2delay.eastmoney.com/api/qt/ulist.np/get';
const FX_URL = 'https://api.frankfurter.dev/v1/';
const FX_CODES = ['HKD', 'EUR', 'JPY', 'CNY', 'GBP'] as const;

interface EastRow {
  f2?: unknown;
  f4?: unknown;
  f12?: unknown;
}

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
    const symbols = [...CG_FINANCE_BOARD, ...CG_FINANCE_CYCLE].filter(
      (item): item is CgFinanceSymbol & { secid: string } => !!item.secid,
    );
    const url =
      `${QUOTE_URL}?fltt=2&fields=f2,f4,f12&secids=` +
      symbols.map((item) => item.secid).join(',');
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const body = (await response.json()) as { data?: { diff?: EastRow[] } };
      const byFeed = new Map<string, CgFinanceQuote>();
      for (const row of body.data?.diff ?? []) {
        const feed = typeof row.f12 === 'string' ? financeFeedKey(row.f12) : '';
        const price = asNumber(row.f2);
        const change = asNumber(row.f4);
        if (!feed || price == null || change == null) continue;
        byFeed.set(feed, { price, change });
      }
      if (byFeed.size === 0) return null;
      const out = new Map<string, CgFinanceQuote>();
      for (const item of symbols) {
        const hit = byFeed.get(financeFeedKey(item.feed));
        if (hit) out.set(item.id, hit);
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
        out.set(item.id, {
          price,
          change: before == null ? 0 : price - before,
        });
      }
      return out.size > 0 ? out : null;
    } catch {
      return null;
    }
  }
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && value !== '-') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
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
