import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiConfig } from '../http/api-config';
import { AuthService } from './auth.service';

/** Something small only a signed-in player can read. */
const PATH = '/api/drive/preferences/me';
const WAIT_MS = 10_000;

/** Asks the server whether the session kept on the device is still good. */
@Injectable({ providedIn: 'root' })
export class SessionCheck {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiConfig);
  private readonly auth = inject(AuthService);

  /** False when the server refuses it (the session is then over: AuthService.expire). Without an answer it stays. */
  async check(): Promise<boolean> {
    try {
      await firstValueFrom(this.http.get(this.api.url(PATH)).pipe(timeout(WAIT_MS)));
    } catch (e) {
      // (The auth interceptor ends it on a 401)
      if (e instanceof HttpErrorResponse && e.status === 401) return false;
    }
    return this.auth.isAuthenticated();
  }
}
