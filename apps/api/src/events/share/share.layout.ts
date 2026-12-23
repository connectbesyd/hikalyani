/** The names card's text: which lines, and how big each can be so it stays inside the border. */

/** Width the text may use, inside the card's border. */
const MAX_TEXT_WIDTH = 1020;
/** A serif's average letter is about this wide, as a share of its size. */
const LETTER_WIDTH = 0.56;
const BASE_SIZE = 104;
const MIN_SIZE = 44;

/** "A weds B" becomes three lines; any other long title is split in two near the middle. */
export function cardLines(title: string): string[] {
  const text = title.trim().replace(/\s+/g, ' ');
  if (text.length > 22 && text.includes(' weds ')) {
    const [first, ...rest] = text.split(' weds ');
    return [first, 'weds', rest.join(' weds ')];
  }
  if (text.length <= 22 || !text.includes(' ')) return [text];
  const middle = text.length / 2;
  let best = -1;
  for (let i = text.indexOf(' '); i !== -1; i = text.indexOf(' ', i + 1)) {
    if (best === -1 || Math.abs(i - middle) < Math.abs(best - middle)) best = i;
  }
  return [text.slice(0, best), text.slice(best + 1)];
}

/** The biggest size, up to the base size, at which the line fits across the card. */
export function fitSize(line: string, base = BASE_SIZE): number {
  return Math.max(MIN_SIZE, Math.min(base, Math.floor(MAX_TEXT_WIDTH / (Math.max(line.length, 1) * LETTER_WIDTH))));
}
