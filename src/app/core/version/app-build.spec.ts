import { APP_BUILD, parseAppBuild } from './app-build';

describe('APP_BUILD', () => {
  it('only the CI sets it: anywhere else there is none', () => {
    expect(APP_BUILD).toBeUndefined();
  });

  it('takes a whole number above 0, nothing else', () => {
    expect(parseAppBuild('1797277117')).toBe(1797277117);
    for (const raw of [undefined, '', '0', '-1', '1.5', 'abc', '99999999999999999999']) expect(parseAppBuild(raw)).toBeUndefined();
  });
});
