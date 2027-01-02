import { pathOf } from './screens';

/** The quick buttons at the top right that depend on the screen (see <eras-app-tools>). */
export type ScreenTool = 'gems' | 'missions' | 'news' | 'edit' | 'admin' | 'sign-out';

/**
 * Which quick buttons each screen has: only where they are used. First match wins; a screen that is not here has none.
 * `edit` and `admin` still need the permission. Full screen (browser), "Conectar" (installed app) and the theme
 * (signed out) do not depend on the screen, so they are not here.
 */
const SCREEN_TOOLS: [RegExp, ScreenTool[]][] = [
  [/^\/home$/, ['gems', 'missions', 'news', 'edit', 'admin']],
  // Jugar, Online (its rooms too) and Clasificación
  [/^\/(?:play|simulator(?:\/[^/]+)?|ranking)$/, ['missions']],
  [/^\/missions$/, ['gems']],
  // Tienda: the boosters, an edition's shop and the opening
  [/^\/editions(?:\/[^/]+)?$/, ['gems', 'edit']],
  [/^\/booster-result$/, ['gems']],
  // The catalog, Ediciones and Colección, a deck, the deck builder and the tier list: something to edit
  [/^\/cards(?:\/(?:editions|collection)(?:\/[^/]+)?)?$/, ['edit']],
  [/^\/(?:deck\/[^/]+|deck-builder|tierlist)$/, ['edit']],
  [/^\/profile$/, ['sign-out']],
];

/** The quick buttons of the screen at `url`. */
export function screenTools(url: string): ReadonlySet<ScreenTool> {
  const path = pathOf(url);
  return new Set(SCREEN_TOOLS.find(([pattern]) => pattern.test(path))?.[1]);
}
