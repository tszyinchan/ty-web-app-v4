import { DOCUMENT } from '@angular/common';
import {
  Injectable,
  NgZone,
  RendererFactory2,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { resolveColorMode } from '../models/user-preference.model';
import { UserPreferenceService } from '../../apps/jaxfr/features/settings/user-preference.service';
import { DevHudService } from './dev-hud.service';

const MODE_CLASSES = ['mode-light', 'mode-dark'] as const;

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private document = inject(DOCUMENT);
  private zone = inject(NgZone);
  private prefs = inject(UserPreferenceService);
  private devHud = inject(DevHudService);
  private renderer = inject(RendererFactory2).createRenderer(null, null);

  private osPrefersDark = signal(this.readOsPrefersDark());

  readonly resolvedColorMode = computed(() =>
    resolveColorMode(
      this.devHud.appearanceOverride()?.color_mode ?? this.prefs.colorMode(),
      this.osPrefersDark(),
    ),
  );

  constructor() {
    this.listenToOsColorScheme();

    effect(() => {
      const mode = this.resolvedColorMode();
      untracked(() => this.apply(mode));
    });
  }

  private apply(mode: 'light' | 'dark'): void {
    const root = this.document.documentElement;
    for (const className of MODE_CLASSES) {
      this.renderer.removeClass(root, className);
    }
    this.renderer.addClass(root, mode === 'dark' ? 'mode-dark' : 'mode-light');
  }

  private readOsPrefersDark(): boolean {
    const view = this.document.defaultView;
    if (!view) return false;
    return view.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  private listenToOsColorScheme(): void {
    const view = this.document.defaultView;
    if (!view) return;
    const media = view.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      this.zone.run(() => this.osPrefersDark.set(event.matches));
    };
    media.addEventListener('change', onChange);
  }
}
