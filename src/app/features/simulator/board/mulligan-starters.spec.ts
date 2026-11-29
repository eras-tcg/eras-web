import { CardSlot, PlayerState } from '@data/simulator/simulator.model';
import { mulliganStarters } from './mulligan-starters';

const card = (instanceId: string) => ({ instanceId, cardId: instanceId, faceDown: false }) as CardSlot;
const player = (userId: string, starterAside?: CardSlot | null) => ({ userId, starterAside }) as PlayerState;

describe('mulliganStarters', () => {
  it('keeps your starter apart from the rival one', () => {
    const shown = mulliganStarters(player('me', card('a')), player('rival', card('b')));
    expect(shown.mine?.instanceId).toBe('a');
    expect(shown.rival?.instanceId).toBe('b');
  });

  it('shows nothing once the starters joined the hands', () => {
    expect(mulliganStarters(player('me', null), player('rival'))).toEqual({ mine: null, rival: null });
    expect(mulliganStarters(null, null)).toEqual({ mine: null, rival: null });
  });
});
