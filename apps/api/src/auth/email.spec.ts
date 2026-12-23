import { maskEmail, normalizeEmail } from './email.js';

describe('normalizeEmail', () => {
  it.each([
    ['anu@gmail.com', 'anu@gmail.com'],
    ['  Anu.Thomas@Gmail.COM ', 'anu.thomas@gmail.com'],
    ['revanth+wedding@yahoo.co.in', 'revanth+wedding@yahoo.co.in'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeEmail(input)).toBe(expected);
  });

  it.each([['anu'], ['anu@'], ['@gmail.com'], ['anu @gmail.com'], [''], [`${'a'.repeat(250)}@x.com`]])(
    'rejects %s',
    (input) => {
      expect(normalizeEmail(input)).toBeNull();
    },
  );
});

describe('maskEmail', () => {
  it('keeps the first two letters and the domain', () => {
    expect(maskEmail('anu.thomas@gmail.com')).toBe('an…@gmail.com');
  });
});
