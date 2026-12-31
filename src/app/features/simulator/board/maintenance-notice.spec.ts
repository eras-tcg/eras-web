import { describe, expect, it } from 'vitest';
import { maintenanceNotice } from './maintenance-notice';

describe('the notice of rooms closed for maintenance', () => {
  it('tells the player what happened to their game', () => {
    expect(maintenanceNotice({ playing: true, ranked: true }).message).toContain('no suma victoria ni derrota y tu rango no cambia');
    expect(maintenanceNotice({ playing: true, ranked: false }).message).not.toContain('rango');
    expect(maintenanceNotice({ playing: false, ranked: false }).message).not.toContain('partida');
  });
});
