import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { ApiConfig } from '@core/http/api-config';
import { OnlineStatus } from '@core/server/online-status';
import { ServerAccess } from '@core/server/server-access';
import { PreferenceValue, applyPreference, onPreferenceChange, storedPreferences } from '@core/storage/preference-registry';
import { firstValueFrom } from 'rxjs';

const PATH = '/api/drive/preferences/me';
/** A change is sent this long after the last one (a slider dragged sends once). */
const SAVE_DELAY_MS = 800;
/** As many as the account keeps (DriveManager's PreferencesService). */
const MAX_KEYS = 64;
/** The preferences changed on this device that the account has not taken yet, and whose they are. */
const PENDING_KEY = 'eras-preferences-pending';

interface PreferencesResponse {
  prefs?: Record<string, PreferenceValue> | null;
}

/**
 * The player's preferences (the site's theme, the table's style, the hand's height…) kept with their account, so they
 * follow them to any device. Signed in, the account's are read and applied (the device keeps them too, for playing
 * offline); then each change is saved to the account a moment later. A device's own preferences the account does not
 * have yet (set before signing in, or before this) are sent to it. Without the server (offline, an older server) the
 * device's own still work, and what was changed meanwhile is remembered (PENDING_KEY): once the account is read again
 * those changes win over its values and are sent.
 */
@Injectable({ providedIn: 'root' })
export class PreferenceSync {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiConfig);
  private readonly auth = inject(AuthService);
  private readonly access = inject(ServerAccess);
  private readonly network = inject(OnlineStatus);

  /** What the account has (as last read or saved): kept whole, so preferences no page has asked for yet are not lost. */
  private remote: Record<string, PreferenceValue> = {};
  /** The account read, for whom (changes are saved only then). */
  private readFor: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const id = this.auth.user()?.id ?? null;
      const allowed = this.access.allowed() && this.network.online();
      untracked(() => {
        this.readFor = null;
        this.remote = {};
        if (id && allowed) void this.read(id);
      });
    });
    const stop = onPreferenceChange((key) => {
      const id = this.auth.user()?.id;
      if (id) writePending(id, { ...readPending(id), [key]: storedPreferences()[key] });
      this.schedule();
    });
    inject(DestroyRef).onDestroy(() => {
      stop();
      if (this.timer) clearTimeout(this.timer);
    });
  }

  private async read(id: string): Promise<void> {
    try {
      const me = await firstValueFrom(this.http.get<PreferencesResponse>(this.api.url(PATH)));
      if (this.auth.user()?.id !== id) return;
      this.remote = { ...(me.prefs ?? {}) };
      const pending = readPending(id);
      for (const [key, value] of Object.entries(this.remote)) if (!(key in pending)) applyPreference(key, value);
      this.readFor = id;
      // What this device has that the account does not yet: sent
      const local = storedPreferences();
      if (Object.keys(pending).length || Object.keys(local).some((k) => !(k in this.remote))) this.schedule();
    } catch {
      // Offline or an older server: the device's own preferences
    }
  }

  private schedule(): void {
    if (!this.readFor) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), SAVE_DELAY_MS);
  }

  private async save(): Promise<void> {
    this.timer = null;
    const id = this.readFor;
    if (!id) return;
    const sent = readPending(id);
    const prefs = { ...this.remote, ...storedPreferences(), ...sent };
    const keys = Object.keys(prefs).slice(0, MAX_KEYS);
    const body = Object.fromEntries(keys.map((k) => [k, prefs[k]]));
    try {
      const saved = await firstValueFrom(this.http.put<PreferencesResponse>(this.api.url(PATH), { prefs: body }));
      // Changed again while it was on its way: still to be sent
      writePending(id, Object.fromEntries(Object.entries(readPending(id)).filter(([k, v]) => !(k in sent) || sent[k] !== v)));
      if (this.auth.user()?.id === id) this.remote = { ...(saved.prefs ?? body) };
    } catch {
      // Not saved now: they stay pending, and go with the next change or the next time the account is read
    }
  }
}

function readPending(userId: string): Record<string, PreferenceValue> {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as { userId?: string; values?: Record<string, PreferenceValue> } | null;
    return raw?.userId === userId && raw.values ? raw.values : {};
  } catch {
    return {};
  }
}

function writePending(userId: string, values: Record<string, PreferenceValue>): void {
  try {
    if (Object.keys(values).length) localStorage.setItem(PENDING_KEY, JSON.stringify({ userId, values }));
    else if (Object.keys(readPending(userId)).length) localStorage.removeItem(PENDING_KEY);
  } catch {
    // Not remembered (private window, blocked storage)
  }
}
