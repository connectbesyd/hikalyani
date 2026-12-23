import { describe, expect, it } from 'vitest';
import { addDays, lifecycleOf } from './lifecycle.js';

const at = (iso: string) => new Date(`${iso}T12:00:00+05:30`); // noon in India

describe('lifecycleOf', () => {
  const fns = [{ date: '2027-01-22' }, { date: '2027-01-24' }, { date: null }];

  it('counts from the last function: open 30 days, photos kept 30 more', () => {
    expect(lifecycleOf(fns, at('2027-01-25'))).toEqual({
      lastDate: '2027-01-24',
      closesOn: '2027-02-23',
      photosDeleteOn: '2027-03-25',
      closed: false,
      photosDue: false,
    });
  });

  it('closes the day after closesOn, and the photos go on photosDeleteOn', () => {
    expect(lifecycleOf(fns, at('2027-02-23')).closed).toBe(false);
    expect(lifecycleOf(fns, at('2027-02-24')).closed).toBe(true);
    expect(lifecycleOf(fns, at('2027-03-24')).photosDue).toBe(false);
    expect(lifecycleOf(fns, at('2027-03-25')).photosDue).toBe(true);
  });

  it('never closes an event without a date', () => {
    expect(lifecycleOf([{ date: null }], at('2030-01-01'))).toMatchObject({ closed: false, photosDue: false, closesOn: null });
  });

  it('uses India time: just after midnight there is already the next day', () => {
    expect(lifecycleOf(fns, new Date('2027-02-23T18:31:00Z')).closed).toBe(true); // 00:01 on 24 Feb in India
  });

  it('adds days across months and years', () => {
    expect(addDays('2026-12-20', 30)).toBe('2027-01-19');
    expect(addDays('2028-02-15', 30)).toBe('2028-03-16'); // leap year
  });
});
