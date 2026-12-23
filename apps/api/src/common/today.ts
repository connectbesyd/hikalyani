/** Today's date in India, as YYYY-MM-DD. */
export const todayInIndia = (now = new Date()) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
