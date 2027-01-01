import { DOCUMENT } from '@angular/common';
import {
  Component,
  HostListener,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { MatIconModule } from '@angular/material/icon';
import {
  ANALOG_HOUR_NUMBERS,
  ANALOG_MINUTE_MARKS,
  ClockFace,
  ClockPalette,
  ColorMode,
  FlipDigitState,
  PINNED_TIME_ZONES,
  advanceFlipState,
  formatClock,
  formatWorldClocks,
  listTimeZones,
  persistClockFace,
  persistColorMode,
  persistPalette,
  persistShowSeconds,
  persistSweep,
  persistTimeZone,
  persistUse24Hour,
  resolveInitialClockFace,
  resolveInitialPalette,
  resolveInitialTimeZone,
  resolveShowSeconds,
  resolveStoredColorMode,
  resolveSweep,
  resolveUse24Hour,
} from './time.util';

@Component({
  selector: 'app-time-clock',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './time-clock.html',
  styleUrl: './time-clock.scss',
})
export class TimeClock implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);

  readonly pinnedZones = PINNED_TIME_ZONES;
  readonly allZones = listTimeZones();
  readonly minuteMarks = ANALOG_MINUTE_MARKS;
  readonly hourNumbers = ANALOG_HOUR_NUMBERS;
  readonly faces: { id: ClockFace; label: string }[] = [
    { id: 'digital', label: 'Digital' },
    { id: 'analog', label: 'Analog' },
    { id: 'flip', label: 'Flip' },
  ];
  readonly palettes: { id: ClockPalette; label: string }[] = [
    { id: 'teal', label: 'Teal' },
    { id: 'solar', label: 'Solar' },
    { id: 'mono', label: 'Mono' },
  ];

  readonly selectedZone = signal(
    resolveInitialTimeZone(this.allZones.map((zone) => zone.id)),
  );
  readonly face = signal<ClockFace>(resolveInitialClockFace());
  readonly palette = signal<ClockPalette>(resolveInitialPalette());
  readonly colorMode = signal<ColorMode>(this.readInitialColorMode());
  readonly use24Hour = signal(resolveUse24Hour());
  readonly showSeconds = signal(resolveShowSeconds());
  readonly sweep = signal(resolveSweep());
  readonly chromeHidden = signal(false);
  readonly isFullscreen = signal(false);
  readonly now = signal(new Date());

  readonly clock = computed(() =>
    formatClock(
      this.now(),
      this.selectedZone(),
      this.use24Hour(),
      this.sweep() && this.face() !== 'flip',
      this.showSeconds(),
    ),
  );

  readonly isDarkStage = computed(() => {
    if (this.palette() === 'solar') {
      const phase = this.clock().solarPhase;
      return phase === 'dusk' || phase === 'night';
    }
    return this.colorMode() === 'dark';
  });

  readonly worldClocks = computed(() =>
    formatWorldClocks(this.now(), this.selectedZone(), this.use24Hour()),
  );

  readonly ringOffset = computed(() => {
    const parts = this.clock();
    const progress = this.showSeconds()
      ? parts.secondProgress
      : parts.minuteProgress;
    return 60 - Math.max(0.15, progress);
  });

  readonly flipHour = signal<FlipDigitState>({
    current: '00',
    previous: '00',
    seq: 0,
  });
  readonly flipMinute = signal<FlipDigitState>({
    current: '00',
    previous: '00',
    seq: 0,
  });
  readonly flipSecond = signal<FlipDigitState>({
    current: '00',
    previous: '00',
    seq: 0,
  });

  private timerId = 0;
  private rafId = 0;
  private disposed = false;

  private readonly onFullscreenChange = (): void => {
    this.isFullscreen.set(Boolean(this.document.fullscreenElement));
  };

  constructor() {
    this.document.addEventListener(
      'fullscreenchange',
      this.onFullscreenChange,
    );
    this.syncFlipUnits(true);
    this.syncTitle();
    this.restartLoop();
  }

  ngOnDestroy(): void {
    this.disposed = true;
    this.stopLoop();
    this.document.removeEventListener(
      'fullscreenchange',
      this.onFullscreenChange,
    );
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.chromeHidden()) {
      this.chromeHidden.set(false);
    }
  }

  setFace(face: ClockFace): void {
    this.face.set(face);
    persistClockFace(face);
    if (face === 'flip') {
      this.syncFlipUnits(true);
    }
    this.restartLoop();
  }

  setPalette(palette: ClockPalette): void {
    this.palette.set(palette);
    persistPalette(palette);
  }

  toggleColorMode(): void {
    if (this.palette() === 'solar') {
      const next: ColorMode = this.isDarkStage() ? 'light' : 'dark';
      this.colorMode.set(next);
      persistColorMode(next);
      this.palette.set('teal');
      persistPalette('teal');
      return;
    }
    const next: ColorMode = this.colorMode() === 'dark' ? 'light' : 'dark';
    this.colorMode.set(next);
    persistColorMode(next);
  }

  toggle24Hour(): void {
    const next = !this.use24Hour();
    this.use24Hour.set(next);
    persistUse24Hour(next);
    this.syncFlipUnits(true);
    this.syncTitle();
  }

  toggleSeconds(): void {
    const next = !this.showSeconds();
    this.showSeconds.set(next);
    persistShowSeconds(next);
    this.syncTitle();
  }

  toggleSweep(): void {
    const next = !this.sweep();
    this.sweep.set(next);
    persistSweep(next);
    this.restartLoop();
  }

  toggleChromeHidden(): void {
    this.chromeHidden.update((value) => !value);
  }

  onZoneChange(event: Event): void {
    const zone = (event.target as HTMLSelectElement).value;
    this.selectZone(zone);
  }

  selectZone(zone: string): void {
    this.selectedZone.set(zone);
    persistTimeZone(zone);
    this.syncFlipUnits(true);
    this.syncTitle();
  }

  toggleFullscreen(): void {
    if (this.document.fullscreenElement) {
      void this.document.exitFullscreen();
    } else {
      void this.document.documentElement.requestFullscreen?.();
    }
  }

  private readInitialColorMode(): ColorMode {
    const stored = resolveStoredColorMode();
    if (stored) return stored;
    if (this.document.documentElement.classList.contains('mode-dark')) {
      return 'dark';
    }
    return this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)')
      .matches
      ? 'dark'
      : 'light';
  }

  private restartLoop(): void {
    this.stopLoop();
    const needsRaf = this.sweep() && this.face() !== 'flip';
    if (needsRaf) {
      this.runRaf();
    } else {
      this.scheduleNextSecond();
    }
  }

  private stopLoop(): void {
    window.clearTimeout(this.timerId);
    window.cancelAnimationFrame(this.rafId);
    this.timerId = 0;
    this.rafId = 0;
  }

  private runRaf(): void {
    if (this.disposed) return;
    const prevSec = this.now().getSeconds();
    const next = new Date();
    this.now.set(next);
    if (next.getSeconds() !== prevSec) {
      this.syncTitle();
    }
    this.rafId = window.requestAnimationFrame(() => this.runRaf());
  }

  private scheduleNextSecond(): void {
    if (this.disposed) return;
    const delay = 1000 - (Date.now() % 1000);
    this.timerId = window.setTimeout(() => {
      if (this.disposed) return;
      this.now.set(new Date());
      this.syncFlipUnits(false);
      this.syncTitle();
      this.scheduleNextSecond();
    }, delay);
  }

  private syncFlipUnits(reset: boolean): void {
    const parts = this.clock();
    if (reset) {
      this.flipHour.set({
        current: parts.hourPair,
        previous: parts.hourPair,
        seq: 0,
      });
      this.flipMinute.set({
        current: parts.minutePair,
        previous: parts.minutePair,
        seq: 0,
      });
      this.flipSecond.set({
        current: parts.secondPair,
        previous: parts.secondPair,
        seq: 0,
      });
      return;
    }
    this.flipHour.update((prev) => advanceFlipState(prev, parts.hourPair));
    this.flipMinute.update((prev) => advanceFlipState(prev, parts.minutePair));
    this.flipSecond.update((prev) => advanceFlipState(prev, parts.secondPair));
  }

  private syncTitle(): void {
    const parts = this.clock();
    const label = this.showSeconds()
      ? `${parts.hourPair}:${parts.minutePair}:${parts.secondPair}`
      : `${parts.hourPair}:${parts.minutePair}`;
    this.title.setTitle(parts.period ? `${label} ${parts.period}` : label);
  }
}
