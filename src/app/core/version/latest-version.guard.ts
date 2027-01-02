import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { ServerAccess } from '../server/server-access';
import { VersionService } from './version.service';

/** Going online does not wait longer than this for the answer about a new version. */
const WAIT_MS = 4000;

/**
 * Before the online rooms, in the installed app: both players must run the latest version, so a newer one is taken now
 * (the page reloads on the same screen). Without an answer in time it opens as it is.
 */
export const latestVersionGuard: CanActivateFn = async (_route, state) => {
  const access = inject(ServerAccess);
  const version = inject(VersionService);
  const location = inject(Location);
  if (access.mode !== 'app' || !access.allowed()) return true;
  // The reload opens the address shown: the screen they were going to
  return !(await version.updateNow(WAIT_MS, () => location.replaceState(state.url)));
};
