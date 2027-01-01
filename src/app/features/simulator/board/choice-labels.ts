import { EffectPrompt } from '@data/simulator/simulator.model';

/** The button that answers a choice with nothing. */
export function declineLabel(prompt: EffectPrompt): string {
  switch (prompt.purpose) {
    case 'SPECIAL':
    case 'RITUAL':
      return 'No invocar';
    case 'REPLACE':
      return 'No evitarlo';
    case 'OPTIONAL':
      return 'No encadenar más';
    case 'END_PHASE_CHOICE':
    case 'PRIORITY':
      return 'Pasar';
    case 'FORMATION_ENTRY':
      return 'Dejarla donde está';
    case 'BLOCK':
      return 'No bloquear';
    case 'PROVOKE':
      return 'No provocar';
    case 'ADVANCE':
      return 'No subir ninguna';
    default:
      return prompt.chosenLabel === 'Atacar' ? 'Atacar al rival' : 'Continuar sin elegir';
  }
}

/** The button that answers a choice with what is chosen (waiting, disabled, while nothing is). */
export function confirmLabel(prompt: EffectPrompt, chosen: ReadonlySet<string>): string {
  switch (prompt.purpose) {
    case 'RITUAL':
      return prompt.summonerId ? 'Invocar' : 'Continuar';
    case 'SPECIAL':
      return prompt.chosenLabel === 'Material' ? 'Invocar' : 'Continuar';
    case 'PRIORITY':
      return 'Activar';
    case 'ORDER':
    case 'OPTIONAL':
      return 'Encadenar';
    case 'REPLACE':
      return 'Usar en su lugar';
    case 'END_PHASE_CHOICE':
      return chosen.has('regular') ? 'Encadenar los efectos de fin de turno' : 'Aplicar el diferido';
    case 'FORMATION_ENTRY':
      return prompt.chosenLabel ?? 'Confirmar';
    default:
      return 'Confirmar';
  }
}

/** The two answers of a yes / no. A revealed life that can be played goes to the hand when it is not. */
export function answerLabels(prompt: EffectPrompt): { yes: string; no: string } {
  return prompt.purpose === 'LIFE_PLAY' ? { yes: 'Jugar', no: 'A la mano' } : { yes: 'Sí', no: 'No' };
}
