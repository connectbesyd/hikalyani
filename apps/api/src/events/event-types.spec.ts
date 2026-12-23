import { eventTitle, initialFunctions } from './event-types.js';
import { isGoogleMapsUrl } from './events.schemas.js';

describe('eventTitle', () => {
  it.each([
    ['wedding', 'Revanth', 'Athira', 'Revanth weds Athira'],
    ['wedding', 'Revanth', null, 'Revanth'],
    ['wedding', null, null, 'Wedding'],
    ['housewarming', 'Thomas family', null, 'Thomas family'],
    ['housewarming', '  ', null, 'Housewarming'],
    ['other', "Anu's 1st Birthday", null, "Anu's 1st Birthday"],
    ['other', null, null, 'Other'],
  ] as const)('%s %s/%s → %s', (type, a, b, expected) => {
    expect(eventTitle(type, a, b)).toBe(expected);
  });
});

describe('initialFunctions', () => {
  it('puts the chosen wedding functions in the order they happen', () => {
    expect(initialFunctions('wedding', ['reception', 'engagement', 'wedding'])).toEqual([
      'Engagement',
      'Wedding',
      'Reception',
    ]);
    expect(initialFunctions('wedding', ['haldi'])).toEqual(['Haldi']);
  });

  it('starts with one function otherwise', () => {
    expect(initialFunctions('wedding')).toEqual(['Wedding']);
    expect(initialFunctions('housewarming')).toEqual(['Housewarming']);
    expect(initialFunctions('other', ['haldi'])).toEqual(['Event']);
  });
});

describe('isGoogleMapsUrl', () => {
  it.each([
    ['https://maps.app.goo.gl/abc', true],
    ['https://www.google.com/maps/place/x', true],
    ['https://google.com/maps?q=x', true],
    ['https://maps.google.com/?q=x', true],
    ['https://goo.gl/maps/abc', true],
    ['https://goo.gl/abc', false],
    ['https://www.google.com/search?q=x', false],
    ['http://maps.app.goo.gl/abc', false],
    ['https://maps.app.goo.gl.evil.com/abc', false],
    ['javascript:alert(1)', false],
  ])('%s → %s', (url, ok) => {
    expect(isGoogleMapsUrl(url)).toBe(ok);
  });
});
