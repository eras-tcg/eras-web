import { isWindows } from './desktop-app';
import { isAndroid, isIos } from './install-prompt';

/** The ways to have ERAS as an app: the APK, the Windows installer, iPhone and iPad's home screen, or the browser's. */
export type DownloadOption = 'android' | 'windows' | 'ios' | 'browser';

const OPTIONS: readonly DownloadOption[] = ['android', 'windows', 'ios', 'browser'];

/** The one for this device ('browser': a Mac, Linux, a Chromebook…). */
export function deviceOption(nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>): DownloadOption {
  if (isAndroid(nav.userAgent)) return 'android';
  if (isWindows(nav.userAgent)) return 'windows';
  return isIos(nav.userAgent, nav.platform, nav.maxTouchPoints ?? 0) ? 'ios' : 'browser';
}

/** Every option, this device's first. */
export function downloadOptions(device: DownloadOption): DownloadOption[] {
  return [device, ...OPTIONS.filter((option) => option !== device)];
}
