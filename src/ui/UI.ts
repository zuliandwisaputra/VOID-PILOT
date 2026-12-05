import type { Settings } from '../core/Settings';
import { BenchIntroScreen, BenchResultsScreen, BenchRunOverlay, CalibrationScreen } from './BenchScreens';
import { BriefingScreen } from './BriefingScreen';
import { CreditsScreen } from './CreditsScreen';
import { FailedScreen } from './FailedScreen';
import { FpsBadge } from './FpsBadge';
import { HudScreen } from './HudScreen';
import { getLanguage, onLanguageChange, setLanguage, translateTree } from './i18n';
import { LoadingScreen } from './LoadingScreen';
import { MenuScreen, type MenuActions } from './MenuScreen';
import { NoticeScreen } from './NoticeScreen';
import { PauseScreen } from './PauseScreen';
import { PhotoScreen } from './PhotoScreen';
import { ResultsScreen } from './ResultsScreen';
import { SettingsScreen, type SettingsHost } from './SettingsScreen';
import type { Screen } from './dom';

/** Akar UI: memegang semua layar HTML/CSS di atas canvas. */
export class UI {
  readonly root: HTMLElement;
  readonly loading: LoadingScreen;
  readonly menu: MenuScreen;
  readonly settingsScreen: SettingsScreen;
  readonly credits: CreditsScreen;
  readonly notice: NoticeScreen;
  readonly hud: HudScreen;
  readonly pause: PauseScreen;
  readonly photo: PhotoScreen;
  readonly briefing: BriefingScreen;
  readonly failed: FailedScreen;
  readonly results: ResultsScreen;
  readonly benchIntro: BenchIntroScreen;
  readonly benchRun: BenchRunOverlay;
  readonly benchResults: BenchResultsScreen;
  readonly calibration: CalibrationScreen;
  readonly fps: FpsBadge;
  private readonly screens: Screen[] = [];

  constructor(root: HTMLElement, settings: Settings, menuActions: MenuActions, settingsHost: SettingsHost, onCreditsBack: () => void) {
    this.root = root;
    setLanguage(settings.get('language'));
    document.documentElement.lang = getLanguage();
    this.loading = this.add(new LoadingScreen());
    this.hud = this.add(new HudScreen());
    this.briefing = this.add(new BriefingScreen());
    this.failed = this.add(new FailedScreen());
    this.results = this.add(new ResultsScreen());
    this.benchRun = this.add(new BenchRunOverlay());
    this.benchIntro = this.add(new BenchIntroScreen());
    this.benchResults = this.add(new BenchResultsScreen());
    this.calibration = this.add(new CalibrationScreen());
    this.pause = this.add(new PauseScreen());
    this.photo = this.add(new PhotoScreen());
    this.menu = this.add(new MenuScreen(menuActions));
    this.settingsScreen = this.add(new SettingsScreen(settingsHost));
    this.credits = this.add(new CreditsScreen(onCreditsBack));
    this.notice = this.add(new NoticeScreen());
    this.fps = new FpsBadge();
    root.append(this.fps.el);
    this.fps.setEnabled(settings.get('showFps'));

    settings.on('change', ({ key, settings: s }) => {
      if (key === 'language') setLanguage(s.language);
      if (key === 'showFps') this.fps.setEnabled(s.showFps);
    });
    onLanguageChange(() => translateTree(this.root));
  }

  add<T extends Screen>(screen: T): T {
    this.screens.push(screen);
    this.root.append(screen.el);
    return screen;
  }

  /** Sembunyikan semua layar kecuali yang disebut. */
  only(...visible: Screen[]): void {
    for (const s of this.screens) {
      if (visible.includes(s)) s.show();
      else s.hide();
    }
  }
}
