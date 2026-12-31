import { deviceOption, downloadOptions } from './download-options';

const nav = (userAgent: string, platform = '', maxTouchPoints = 0) => ({ userAgent, platform, maxTouchPoints });

describe('the download page', () => {
  it('knows which app is for this device', () => {
    expect(deviceOption(nav('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140.0 Mobile', 'Linux armv8l', 5))).toBe('android');
    expect(deviceOption(nav('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0', 'Win32', 10))).toBe('windows');
    expect(deviceOption(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone', 5))).toBe('ios');
    // An iPad says it is a Mac
    expect(deviceOption(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5))).toBe('ios');
    expect(deviceOption(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0))).toBe('browser');
    expect(deviceOption(nav('Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0', 'Linux x86_64'))).toBe('browser');
  });

  it('shows every option once, this device first', () => {
    expect(downloadOptions('ios')).toEqual(['ios', 'android', 'windows', 'browser']);
    expect(downloadOptions('android')).toEqual(['android', 'windows', 'ios', 'browser']);
  });
});
