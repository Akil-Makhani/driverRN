import { useLanguageStore, type Language } from '@/core/i18n/language';

/** Day names in each app language, 0 = Sunday ... 6 = Saturday (JS getDay order). */
export const WEEKDAYS: Record<Language, string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
  gu: ['રવિવાર', 'સોમવાર', 'મંગળવાર', 'બુધવાર', 'ગુરુવાર', 'શુક્રવાર', 'શનિવાર'],
};

/** "Tuesday" in the app language for weekday 2. */
export function weekdayName(day: number): string {
  const language = useLanguageStore.getState().language;
  return WEEKDAYS[language][((day % 7) + 7) % 7];
}

/**
 * "Paid every Tuesday…" style text for the payout day from App Setting:
 * fills {day} with the payout day and {prevDay} with the day before it
 * (the last day to ask for that week's payout).
 */
export function payoutDayText(template: string, payoutWeekday: number): string {
  return template.replace(/\{day\}/g, weekdayName(payoutWeekday)).replace(/\{prevDay\}/g, weekdayName(payoutWeekday - 1));
}
