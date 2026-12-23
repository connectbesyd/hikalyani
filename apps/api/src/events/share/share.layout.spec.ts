import { cardLines, fitSize } from './share.layout.js';

describe('the names card layout', () => {
  it('keeps a short title on one line', () => {
    expect(cardLines('Anu & Joe')).toEqual(['Anu & Joe']);
    expect(cardLines('  Housewarming  ')).toEqual(['Housewarming']);
  });

  it('puts "A weds B" on three lines when it is long', () => {
    expect(cardLines('Revanth weds Athira')).toEqual(['Revanth weds Athira']);
    expect(cardLines('Revanth Krishnan weds Athira Menon')).toEqual(['Revanth Krishnan', 'weds', 'Athira Menon']);
  });

  it('splits another long title in two near the middle', () => {
    expect(cardLines('Thomas Family Housewarming')).toEqual(['Thomas Family', 'Housewarming']);
    expect(cardLines('Silver Jubilee Celebration of Mathew and Mary Joseph')).toEqual(['Silver Jubilee Celebration', 'of Mathew and Mary Joseph']);
  });

  it('does not split a title that has no spaces', () => {
    expect(cardLines('Supercalifragilisticexpialidocious')).toEqual(['Supercalifragilisticexpialidocious']);
  });

  it('shrinks a long line to fit, never below a readable size and never above the base', () => {
    expect(fitSize('Anu')).toBe(104);
    expect(fitSize('Revanth weds Athira')).toBeLessThan(104);
    expect(fitSize('Thomas Family')).toBeLessThanOrEqual(104);
    expect(fitSize('Housewarming') * 'Housewarming'.length * 0.56).toBeLessThanOrEqual(1020);
    expect(fitSize('x'.repeat(200))).toBe(44);
    expect(fitSize('')).toBe(104);
  });
});
