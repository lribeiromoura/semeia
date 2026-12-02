import { TZDate } from "@date-fns/tz";
import { differenceInCalendarDays, format, parseISO, subDays } from "date-fns";

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

/**
 * Converts a server instant into the YYYY-MM-DD civil date in the given IANA timezone.
 */
export function getCivilDateInTimezone(
  now: Date = new Date(),
  timezone: string = DEFAULT_TIMEZONE
): string {
  const zoned = new TZDate(now.getTime(), timezone);
  return format(zoned, "yyyy-MM-dd");
}

/**
 * Checks whether a civil date (YYYY-MM-DD) is strictly within [startDate, endDate].
 */
export function isDateWithinRange(
  dateStr: string,
  startDate: string,
  endDate: string
): boolean {
  return dateStr >= startDate && dateStr <= endDate;
}

/**
 * Returns challenge lifecycle status relative to today in the challenge timezone.
 */
export function getChallengeStatus(
  startDate: string,
  endDate: string,
  todayInTz: string
): "upcoming" | "active" | "ended" {
  if (todayInTz < startDate) return "upcoming";
  if (todayInTz > endDate) return "ended";
  return "active";
}

/**
 * Returns the YYYY-MM-DD date immediately preceding dateStr.
 */
export function getPreviousCivilDate(dateStr: string): string {
  const parsed = parseISO(dateStr);
  return format(subDays(parsed, 1), "yyyy-MM-dd");
}

/**
 * Computes signed calendar day difference (laterDate - earlierDate).
 */
export function calendarDaysBetween(
  earlierDate: string,
  laterDate: string
): number {
  return differenceInCalendarDays(parseISO(laterDate), parseISO(earlierDate));
}

/**
 * Validates whether a timezone string is a supported IANA timezone.
 */
export function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
