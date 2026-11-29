import { InjectionToken } from '@angular/core';

/**
 * Where a card shines, from an image address of before: the cards' API render (`/api/cards/<id>/render?v=<key>`, still
 * kept by old decks or rooms) has its shine next to it (`/api/cards/<id>/shine`, which now redirects to R2). Null for
 * any other image: the catalog knows the shine of each public render (CARD_SHINE in app.config, Card.shineUrl).
 */
export function shineUrlOf(imageUrl: string | null | undefined): string | null {
  const m = /^(.*\/api\/cards\/[^/?#]+)\/render(\?.*)?$/.exec(imageUrl ?? '');
  return m ? `${m[1]}/shine${m[2] ?? ''}` : null;
}

/** An image's address without its version (`?v=…`): the same picture under any version. */
export function imageKey(imageUrl: string | null | undefined): string {
  return (imageUrl ?? '').split(/[?#]/)[0];
}

/**
 * How the card pictures find their shine from their image's address (card-image, game-card): the app provides one that
 * knows the catalog (an image from R2 is the card's too); alone, only the editor's render address.
 */
export const CARD_SHINE = new InjectionToken<(imageUrl: string | null | undefined) => string | null>('card shine', {
  providedIn: 'root',
  factory: () => shineUrlOf,
});
