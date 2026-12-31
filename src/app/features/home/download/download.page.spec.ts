import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import type { AppMode } from '@core/pwa/app-mode';
import { APP_MODE } from '@core/server/server-access';
import { DownloadPage } from './download.page';

const APK = { apk: 'https://www.erastcg.com/app/ERAS.apk' };
const EXE = { exe: 'https://www.erastcg.com/app/ERAS-Setup.exe' };

async function show(mode: AppMode, published: { apk?: object; exe?: object } = { apk: APK, exe: EXE }) {
  const asked: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: URL) => {
      asked.push(url.pathname);
      const manifest = url.pathname.endsWith('desktop.json') ? published.exe : published.apk;
      return Promise.resolve(manifest ? Response.json(manifest) : new Response('', { status: 404 }));
    }),
  );
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: APP_MODE, useValue: mode }],
  });
  const fixture = TestBed.createComponent(DownloadPage);
  fixture.detectChanges();
  await new Promise((resolve) => setTimeout(resolve, 10));
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  const downloads = [...page.querySelectorAll<HTMLAnchorElement>('a[download]')].map((a) => a.getAttribute('href'));
  return { page, asked, downloads };
}

describe('/descargar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gives the Android and Windows apps on any device, and the steps for iPhone and iPad', async () => {
    const { page, downloads, asked } = await show('browser');
    expect(downloads.sort()).toEqual(['/app/ERAS-Setup.exe', '/app/ERAS.apk']);
    expect(page.textContent).toContain('iPhone y iPad');
    expect(page.textContent).toContain('Agregar a inicio');
    // Only the files published with the site: nothing asks the server
    expect(asked.every((path) => path.includes('/app/'))).toBe(true);
    expect(page.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('says so when a file is not published', async () => {
    const { page, downloads } = await show('browser', { apk: APK });
    expect(downloads).toEqual(['/app/ERAS.apk']);
    expect(page.querySelectorAll('.missing')).toHaveLength(1);
  });

  it('inside the installed app offers nothing to download and looks nothing up', async () => {
    const { page, downloads, asked } = await show('app');
    expect(downloads).toEqual([]);
    expect(asked).toEqual([]);
    expect(page.querySelector('.option')).toBeNull();
    expect(page.textContent).toContain('Ya estás usando la app');
  });
});
