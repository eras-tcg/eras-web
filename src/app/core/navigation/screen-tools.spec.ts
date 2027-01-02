import { screenTools } from './screen-tools';

const tools = (url: string) => [...screenTools(url)];

describe('screenTools', () => {
  it('gives each screen only the buttons used there', () => {
    expect(tools('/home')).toEqual(['gems', 'missions', 'news', 'edit', 'admin']);
    for (const url of ['/play', '/simulator', '/simulator/abc', '/ranking']) expect(tools(url)).toEqual(['missions']);
    expect(tools('/missions')).toEqual(['gems']);
    for (const url of ['/editions', '/editions/E1']) expect(tools(url)).toEqual(['gems', 'edit']);
    expect(tools('/booster-result')).toEqual(['gems']);
    expect(tools('/profile')).toEqual(['sign-out']);
  });

  it('has edit mode where there is something to edit, whatever the query', () => {
    for (const url of ['/cards?edition=E1', '/cards/editions', '/cards/editions/E1', '/cards/collection/E1', '/deck/1', '/deck-builder?id=1', '/tierlist'])
      expect(tools(url)).toEqual(['edit']);
  });

  it('has none anywhere else', () => {
    for (const url of ['/library', '/social', '/my-decks', '/public-decks', '/profile/history', '/ruling', '/admin', '/nowhere']) expect(tools(url)).toEqual([]);
  });
});
