import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KeyScheme } from '@libs/controls-settings';
import { LANGUAGE_METADATA, Language } from '@libs/entity';
import { ThemePreference } from '@libs/theme';
import {
  ButtonComponent,
  PageHeaderComponent,
  SegmentedControlComponent,
  SegmentedControlOption,
  SwitchComponent,
} from '@libs/ui';
import { ArenaView } from '@libs/view-settings';
import { TranslatePipe } from '@ngx-translate/core';
import { SettingsStore } from '../../+state/settings.store';
import { SettingRowComponent } from '../../molecules/setting-row/setting-row';

/** Rendered as a segmented control; order is the order shown. */
const THEME_OPTIONS: readonly SegmentedControlOption<ThemePreference>[] = [
  { value: 'light', labelKey: 'SETTINGS.THEME_LIGHT' },
  { value: 'dark', labelKey: 'SETTINGS.THEME_DARK' },
  { value: 'system', labelKey: 'SETTINGS.THEME_SYSTEM' },
];

/** The two hands on a keyboard; player 1 drives with the chosen one. */
const KEY_SCHEME_OPTIONS: readonly SegmentedControlOption<KeyScheme>[] = [
  { value: 'wasd', labelKey: 'SETTINGS.KEYS_WASD' },
  { value: 'arrows', labelKey: 'SETTINGS.KEYS_ARROWS' },
];

/** How a versus round is drawn. */
const VIEW_OPTIONS: readonly SegmentedControlOption<ArenaView>[] = [
  { value: '3d', labelKey: 'SETTINGS.VIEW_3D' },
  { value: '2d', labelKey: 'SETTINGS.VIEW_2D' },
];

/**
 * Derived from the enum + LANGUAGE_METADATA, so a new language shows up here
 * with no edit. Labels are endonyms on purpose — see `LanguageMetadata.label` —
 * hence `label` + `lang` rather than a translation key.
 */
const LANGUAGE_OPTIONS: readonly SegmentedControlOption<Language>[] = (
  Object.values(Language) as Language[]
).map((value) => ({
  value,
  label: LANGUAGE_METADATA[value].label,
  lang: value,
}));

@Component({
  selector: 'lib-settings',
  imports: [
    ButtonComponent,
    RouterLink,
    PageHeaderComponent,
    SegmentedControlComponent,
    SettingRowComponent,
    SwitchComponent,
    TranslatePipe,
  ],
  templateUrl: './settings.html',
  styleUrls: ['./settings.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings {
  private readonly store = inject(SettingsStore);

  readonly themeOptions = THEME_OPTIONS;
  readonly languageOptions = LANGUAGE_OPTIONS;
  readonly keySchemeOptions = KEY_SCHEME_OPTIONS;
  readonly viewOptions = VIEW_OPTIONS;

  // Read straight off the store — already signals, so no selector layer and
  // nothing to unsubscribe from.
  readonly themePreference = this.store.themePreference;
  readonly currentLanguage = this.store.currentLanguage;
  readonly reduceMotion = this.store.reduceMotion;
  readonly music = this.store.music;
  readonly sfx = this.store.sfx;
  readonly keyScheme = this.store.keyScheme;
  readonly arenaView = this.store.arenaView;

  setTheme(preference: ThemePreference): void {
    this.store.setThemePreference(preference);
  }

  setLanguage(language: Language): void {
    this.store.setLanguage(language);
  }

  setReduceMotion(enabled: boolean): void {
    this.store.setReduceMotion(enabled);
  }

  setMusic(on: boolean): void {
    this.store.setMusic(on);
  }

  setSfx(on: boolean): void {
    this.store.setSfx(on);
  }

  setKeyScheme(scheme: KeyScheme): void {
    this.store.setKeyScheme(scheme);
  }

  setArenaView(view: ArenaView): void {
    this.store.setArenaView(view);
  }

  /** What each hand does, under the choice. */
  keysKey(scheme: KeyScheme): string {
    return scheme === 'wasd'
      ? 'SETTINGS.KEYS_WASD_HINT'
      : 'SETTINGS.KEYS_ARROWS_HINT';
  }
}
