import { NgStyle, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { CgLogo } from './cg-logo';
import {
  CG_FINANCE_BOARD,
  CG_FINANCE_CYCLE,
  CgFinanceKind,
  financeSymbol,
} from './cg-finance.catalog';
import { CgFinanceQuote, CgFinanceService } from './cg-finance.service';
import {
  CG_CUT_DURATION_MS,
  CG_DEFAULT_DURATION_MS,
  CG_STAGE_REFERENCE_WIDTH_PX,
  CG_SUBTITLE_FONT_LOAD_MS,
  DEFAULT_FINANCE_BACKGROUND_LAYOUT,
  DEFAULT_FINANCE_CRAWL_LAYOUT,
} from './cg.constants';
import { CgFinanceRise, CgLayerPayload, CgLayout, CgTickerSettings } from './cg.model';
import {
  breakingSlot,
  defaultFinanceStyle,
  emptyFinanceSettings,
  innerDurationMs,
  msToNextBreakingSlot,
  primaryFontFamily,
  textBoxLayoutToCss,
  tickerBeltPosition,
  tickerBeltSlot,
  tickerWindowCss,
} from './cg.util';

const FLUSH_PX = 1;
const MAX_SPAWN_PER_FRAME = 64;

interface BeltEntry {
  key: number;
  id: string;
  anchor: number;
  width: number;
  x: number;
}

interface CycleHold {
  id: string;
}

export interface CgFinanceChip {
  id: string;
  code: string;
  label: string;
  price: string;
  move: string;
  dir: 'up' | 'down' | 'flat';
}

@Component({
  selector: 'app-cg-finance',
  standalone: true,
  imports: [NgStyle, NgTemplateOutlet, CgLogo],
  templateUrl: './cg-finance.html',
  styleUrl: './cg-finance.scss',
  host: {
    '[class.outline]': 'outline()',
    '[class.has-bg]': 'hasBackground()',
  },
})
export class CgFinance {
  readonly layout = input<CgLayout>({ ...DEFAULT_FINANCE_CRAWL_LAYOUT });
  readonly payload = input.required<CgLayerPayload>();
  readonly outline = input(false);
  readonly visible = input(true);
  /** Package Appear. The crawl keeps moving until this fade ends. */
  readonly durationMs = input(CG_DEFAULT_DURATION_MS);

  readonly entries = signal<BeltEntry[]>([]);
  readonly shown = signal<CycleHold | null>(null);
  readonly outgoing = signal<CycleHold | null>(null);
  readonly fading = signal(false);

  private readonly quotes = inject(CgFinanceService);
  private readonly windowRef = viewChild<ElementRef<HTMLElement>>('window');
  private readonly itemEls = viewChildren<ElementRef<HTMLElement>>('item');
  private readonly measureEls = viewChildren<ElementRef<HTMLElement>>('measure');

  private paused = false;
  private running = false;
  private raf = 0;
  private hideTimer = 0;
  private spawnKey = 0;
  private spawnHold = 0;
  private fontsLoaded = false;
  private lastSpeed = 0;
  private lastWindowSpan = 0;
  private cycleGen = 0;
  private cycleTimer = 0;
  private fadeTimer = 0;
  private armedSeconds = 0;
  private cyclePending = false;

  readonly crawl = computed(
    () => (this.payload().finance?.mode ?? 'crawl') === 'crawl',
  );
  crawlBoard(): readonly (typeof CG_FINANCE_BOARD)[number][] {
    const ids = this.payload().finance?.boardIds;
    if (!ids) return CG_FINANCE_BOARD;
    const picked = new Set(ids);
    return CG_FINANCE_BOARD.filter((item) => picked.has(item.id));
  }

  readonly cycleIds = computed(() => {
    const ids = this.payload().finance?.cycleIds ?? emptyFinanceSettings().cycleIds;
    const known = new Set(CG_FINANCE_CYCLE.map((item) => item.id));
    return ids.filter((id) => known.has(id));
  });

  constructor() {
    this.quotes.start();
    effect(() => {
      const crawl = this.crawl();
      const visible = this.visible();
      const ms = this.durationMs();
      untracked(() => {
        if (crawl) {
          this.haltCycle();
          this.setCrawlVisible(visible, ms);
        } else {
          this.pauseCrawl();
          this.setCycleVisible(visible);
        }
      });
    });
    effect(() => {
      const crawl = this.crawl();
      const seconds = this.payload().finance?.secondsPerItem ?? emptyFinanceSettings().secondsPerItem;
      const key = this.cycleIds().join('\n');
      void key;
      untracked(() => {
        if (!crawl) this.onCycleContent(seconds);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      window.clearTimeout(this.hideTimer);
      this.pauseCrawl();
      this.haltCycle();
    });
  }

  chip(id: string): CgFinanceChip {
    this.quotes.revision();
    const symbol = financeSymbol(id);
    const quote = this.quotes.quote(id);
    const kind = symbol?.kind ?? 'stock';
    const move = formatMove(quote, kind);
    return {
      id,
      code: symbol?.code ?? '',
      label: symbol?.label ?? id,
      price: quote ? formatNumber(quote.price, kind) : '—',
      move: quote ? move.text : '—',
      dir: quote ? move.dir : 'flat',
    };
  }

  riseColor(dir: 'up' | 'down' | 'flat'): string {
    if (dir === 'flat') return '#d0d0d0';
    const rise: CgFinanceRise = this.payload().finance?.rise === 'green' ? 'green' : 'red';
    const up = rise === 'red' ? '#ff3b30' : '#1fd15a';
    const down = rise === 'red' ? '#1fd15a' : '#ff3b30';
    return dir === 'up' ? up : down;
  }

  hasBackground(): boolean {
    return !!this.payload().background?.imageUrl;
  }

  backgroundUrl(): string {
    return this.payload().background?.imageUrl ?? '';
  }

  backgroundLayout(): CgLayout {
    return this.payload().background?.layout ?? { ...DEFAULT_FINANCE_BACKGROUND_LAYOUT };
  }

  gradientOn(): boolean {
    return (this.payload().style ?? defaultFinanceStyle()).gradientTo !== undefined;
  }

  windowCss(): Record<string, string> {
    return tickerWindowCss(this.layout(), this.payload().style ?? defaultFinanceStyle(), this.crawlTicker());
  }

  cycleCss(): Record<string, string> {
    const css = textBoxLayoutToCss(
      this.layout(),
      this.payload().style ?? defaultFinanceStyle(),
      { clamp: false },
    );
    css['--cg-cue-ms'] = `${innerDurationMs(this.payload())}ms`;
    return css;
  }

  itemTransform(entry: BeltEntry): string {
    return `translate3d(${entry.x}px, 0, 0)`;
  }

  private crawlTicker(): CgTickerSettings {
    const finance = this.payload().finance ?? emptyFinanceSettings();
    return {
      direction: 'horizontal',
      speed: finance.speed,
      gap: finance.gap,
      fadeLeft: finance.fadeLeft,
      fadeRight: finance.fadeRight,
      fadeWidth: finance.fadeWidth,
    };
  }

  private setCrawlVisible(visible: boolean, durationMs: number): void {
    window.clearTimeout(this.hideTimer);
    if (visible) {
      this.paused = false;
      void this.prepareFont();
      this.ensureLoop();
      return;
    }
    if (!(durationMs > 0)) {
      this.pauseCrawl();
      return;
    }
    this.hideTimer = window.setTimeout(() => {
      if (!this.visible() || !this.crawl()) this.pauseCrawl();
    }, durationMs);
  }

  private pauseCrawl(): void {
    this.paused = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private ensureLoop(): void {
    if (this.running || this.paused || !this.crawl()) return;
    this.running = true;
    this.raf = requestAnimationFrame(this.frame);
  }

  private async prepareFont(): Promise<void> {
    const name = primaryFontFamily(this.payload().style?.fontFamily);
    if (name && document.fonts?.load) {
      try {
        await Promise.race([
          document.fonts.load(`24px "${name}"`, '騰訊'),
          new Promise<void>((resolve) => window.setTimeout(resolve, CG_SUBTITLE_FONT_LOAD_MS)),
        ]);
      } catch {
        /* show with the fallback face */
      }
    }
    this.fontsLoaded = true;
  }

  private readonly frame = (): void => {
    if (!this.running || this.paused || !this.crawl()) {
      this.running = false;
      return;
    }
    const windowEl = this.windowRef()?.nativeElement;
    const windowSpan = windowEl ? windowEl.clientWidth : 0;
    if (!windowEl || windowSpan <= 0) {
      this.raf = requestAnimationFrame(this.frame);
      return;
    }
    const speed = this.crawlTicker().speed;
    const belt = tickerBeltPosition(Date.now(), speed, CG_STAGE_REFERENCE_WIDTH_PX);
    const rebase = speed !== this.lastSpeed || windowSpan !== this.lastWindowSpan;
    this.lastSpeed = speed;
    this.lastWindowSpan = windowSpan;
    const measured = spansBy(this.measureEls(), 'id');
    const rendered = spansBy(this.itemEls(), 'key');
    const playable = this.crawlBoard();
    const live = new Set(playable.map((item) => item.id));
    const entries = this.entries()
      .map((entry) => {
        const width = measured.get(entry.id) || rendered.get(String(entry.key)) || entry.width;
        const anchor = rebase ? entry.x - windowSpan + belt : entry.anchor;
        return { ...entry, width, anchor, x: windowSpan + anchor - belt };
      })
      .filter((entry) => live.has(entry.id) && entry.x + entry.width > 0);

    if (this.spawnHold > 0) {
      this.spawnHold -= 1;
    } else if (this.fontsLoaded && playable.length > 0) {
      const widths = playable.map((item) => measured.get(item.id) ?? 0);
      let tail = entries.length
        ? Math.max(...entries.map((entry) => entry.x + entry.width))
        : Number.NEGATIVE_INFINITY;
      for (
        let spawned = 0;
        spawned < MAX_SPAWN_PER_FRAME && tail < windowSpan;
        spawned += 1
      ) {
        const slot = Number.isFinite(tail)
          ? tickerBeltSlot(widths, belt, windowSpan, tail - FLUSH_PX, 'left-from')
          : tickerBeltSlot(widths, belt, windowSpan, 0, 'right-past');
        if (!slot) break;
        const line = playable[slot.index];
        const width = widths[slot.index];
        if (!line || !(width > 0)) break;
        entries.push({
          key: (this.spawnKey += 1),
          id: line.id,
          anchor: slot.x - windowSpan + belt,
          width,
          x: slot.x,
        });
        tail = slot.x + width;
      }
    }
    this.entries.set(entries);
    this.raf = requestAnimationFrame(this.frame);
  };

  private setCycleVisible(visible: boolean): void {
    if (!visible) {
      this.haltCycle();
      this.paused = true;
      return;
    }
    if (this.paused) {
      this.paused = false;
      this.cycleGen += 1;
      this.haltCycle();
      this.shown.set(null);
      this.outgoing.set(null);
      this.fading.set(false);
      this.armedSeconds = 0;
    }
    this.onCycleContent(this.payload().finance?.secondsPerItem ?? emptyFinanceSettings().secondsPerItem);
  }

  private onCycleContent(seconds: number): void {
    if (this.crawl() || !this.visible() || this.paused) return;
    if (!this.shown()) {
      this.armCycle(seconds, true);
      return;
    }
    if (this.armedSeconds !== seconds) this.armCycle(seconds, false);
  }

  private armCycle(seconds: number, immediate: boolean): void {
    window.clearTimeout(this.cycleTimer);
    this.armedSeconds = seconds;
    const gen = this.cycleGen;
    const delay = immediate ? 0 : msToNextBreakingSlot(Date.now(), seconds);
    this.cycleTimer = window.setTimeout(() => {
      if (this.cyclePending || gen !== this.cycleGen) return;
      void this.advanceCycle(gen);
    }, delay);
  }

  private async advanceCycle(gen: number): Promise<void> {
    if (gen !== this.cycleGen || this.crawl() || !this.visible() || this.paused || this.cyclePending) {
      return;
    }
    this.cyclePending = true;
    try {
      const seconds = this.payload().finance?.secondsPerItem ?? emptyFinanceSettings().secondsPerItem;
      const ids = this.cycleIds();
      const nextId = ids.length ? ids[mod(breakingSlot(Date.now(), seconds), ids.length)] : null;
      if (!nextId) {
        if (this.shown()) await this.swapCycle(gen, null);
        return;
      }
      if (this.shown()?.id === nextId) {
        if (gen !== this.cycleGen) return;
        this.armCycle(seconds, false);
        return;
      }
      await this.swapCycle(gen, { id: nextId });
      if (gen !== this.cycleGen || this.crawl() || !this.visible() || this.paused) return;
      this.armCycle(seconds, false);
    } finally {
      this.cyclePending = false;
    }
  }

  private async swapCycle(gen: number, next: CycleHold | null): Promise<void> {
    await this.prepareFont();
    if (gen !== this.cycleGen) return;
    const prev = this.shown();
    if (!prev || innerDurationMs(this.payload()) <= CG_CUT_DURATION_MS) {
      this.outgoing.set(null);
      this.fading.set(false);
      this.shown.set(next);
      return;
    }
    this.outgoing.set(prev);
    this.shown.set(next);
    this.fading.set(true);
    await new Promise<void>((resolve) => {
      this.fadeTimer = window.setTimeout(resolve, innerDurationMs(this.payload()));
    });
    if (gen !== this.cycleGen) return;
    this.outgoing.set(null);
    this.fading.set(false);
  }

  private haltCycle(): void {
    this.cycleGen += 1;
    window.clearTimeout(this.cycleTimer);
    window.clearTimeout(this.fadeTimer);
    this.cyclePending = false;
  }
}

function spansBy(
  els: readonly ElementRef<HTMLElement>[],
  attr: 'id' | 'key',
): Map<string, number> {
  const spans = new Map<string, number>();
  for (const el of els) {
    const key = el.nativeElement.dataset[attr];
    if (!key) continue;
    spans.set(key, el.nativeElement.offsetWidth);
  }
  return spans;
}

function mod(value: number, length: number): number {
  return ((value % length) + length) % length;
}

function formatNumber(value: number, kind: CgFinanceKind): string {
  const digits = kind === 'fx' ? 4 : 2;
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatMove(
  quote: CgFinanceQuote | null,
  kind: CgFinanceKind,
): { text: string; dir: 'up' | 'down' | 'flat' } {
  if (!quote) return { text: '—', dir: 'flat' };
  const digits = kind === 'fx' ? 4 : 2;
  const epsilon = digits === 4 ? 0.00005 : 0.005;
  const pct = `(${formatPct(quote.changePct)}%)`;
  if (Math.abs(quote.change) < epsilon) {
    return { text: '-', dir: 'flat' };
  }
  const dir = quote.change > 0 ? 'up' : 'down';
  const arrow = dir === 'up' ? '▲' : '▼';
  return {
    text: `${arrow} ${formatNumber(Math.abs(quote.change), kind)}  ${pct}`,
    dir,
  };
}

function formatPct(value: number): string {
  const abs = Math.abs(value);
  return abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
