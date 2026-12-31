import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { AndroidApp } from '@core/pwa/android-app';
import { APP_MODE } from '@core/server/server-access';
import { DesktopApp } from '@core/pwa/desktop-app';
import { DownloadOption, deviceOption, downloadOptions } from '@core/pwa/download-options';
import { InstallPrompt } from '@core/pwa/install-prompt';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { IconComponent, IconName } from '@ui/primitives/icon/icon.component';
import { AndroidGuideComponent } from './android-guide.component';
import { InstallGuideComponent } from './install-guide.component';
import { WindowsGuideComponent } from './windows-guide.component';

const TITLES: Record<DownloadOption, { title: string; icon: IconName }> = {
  android: { title: 'Android', icon: 'smartphone' },
  windows: { title: 'Windows', icon: 'download' },
  ios: { title: 'iPhone y iPad', icon: 'share' },
  browser: { title: 'Mac, Linux y otros', icon: 'globe' },
};

/**
 * /descargar: ERAS as an app on every device, this one's first. Public and without the server (only the files the site
 * publishes under /app), so its link can be shared. The same guides as the "Descargar ERAS" dialogs of "Jugar". Inside
 * the installed app there is nothing to download: it says so.
 */
@Component({
  selector: 'eras-download-page',
  imports: [RouterLink, ButtonComponent, IconComponent, AndroidGuideComponent, WindowsGuideComponent, InstallGuideComponent],
  templateUrl: './download.page.html',
  styleUrl: './download.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DownloadPage {
  private readonly androidApp = inject(AndroidApp);
  private readonly desktopApp = inject(DesktopApp);
  private readonly installer = inject(InstallPrompt);
  protected readonly signedIn = inject(AuthService).isAuthenticated;

  protected readonly inApp = inject(APP_MODE) === 'app';
  protected readonly device = deviceOption(navigator);
  protected readonly options = downloadOptions(this.device);
  protected readonly titles = TITLES;

  /** The files the site publishes: their address (null: none), and whether that is known yet. */
  protected readonly files = computed(() => ({
    android: { href: this.androidApp.apk(), name: 'ERAS.apk', checked: this.androidApp.checked() },
    windows: { href: this.desktopApp.exe(), name: 'ERAS-Setup.exe', checked: this.desktopApp.checked() },
  }));
  /** This browser can install the page now (its own prompt). */
  protected readonly canInstall = computed(() => this.installer.offer() === 'prompt');
  protected readonly installing = signal(false);

  constructor() {
    if (this.inApp) return;
    this.androidApp.lookUp(true);
    this.desktopApp.lookUp(true);
  }

  protected async install(): Promise<void> {
    this.installing.set(true);
    try {
      await this.installer.install();
    } finally {
      this.installing.set(false);
    }
  }
}
