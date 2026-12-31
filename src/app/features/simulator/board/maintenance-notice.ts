import type { ConfirmDialogData } from '@ui/surfaces/confirm-dialog/confirm-dialog.component';

/** What a player reads when the server closed their room for maintenance (GameStore.maintenance). */
export function maintenanceNotice(cut: { playing: boolean; ranked: boolean }): ConfirmDialogData {
  const again = 'Podrás volver a jugar en cerca de un minuto.';
  const game = `Tu partida se cortó y no cuenta: no suma victoria ni derrota${cut.ranked ? ' y tu rango no cambia' : ''}. `;
  return {
    title: 'Salas cerradas por mantenimiento',
    message: (cut.playing ? game : '') + again,
    confirmLabel: 'Entendido',
    notice: true,
  };
}
