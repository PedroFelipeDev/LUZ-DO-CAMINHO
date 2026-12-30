/** Calendar date on the reader's device, as YYYY-MM-DD. */
export const localDate = (date = new Date()): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

const previousDay = (day: string): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

/** Consecutive days read, ending today or yesterday (today may not be read yet). */
export const computeStreak = (readDates: string[], today = localDate()): number => {
  const days = new Set(readDates);
  let day = days.has(today) ? today : previousDay(today);
  let streak = 0;
  while (days.has(day)) {
    streak++;
    day = previousDay(day);
  }
  return streak;
};
