/**
 * Minutes split into whole hours and minutes, rounded once, up front.
 *
 * Rounding after the split let the minutes reach 60 while the hours stayed at 0, so 59.6
 * came out as "PT60M" and "60 min" rather than one hour. Nothing feeds these a fraction
 * today, but both are exported and both describe a recipe's time to a search engine.
 */
function split(minutes: number): { hours: number; rest: number } {
  const total = Math.round(minutes);
  return { hours: Math.floor(total / 60), rest: total % 60 };
}

/** ISO 8601 duration for schema.org, e.g. 75 -> "PT1H15M". */
export function isoDuration(minutes: number): string {
  const { hours, rest } = split(minutes);
  return `PT${hours ? `${hours}H` : ""}${rest || !hours ? `${rest}M` : ""}`;
}

/** Human-friendly duration, e.g. 75 -> "1 hr 15 min". */
export function humanDuration(minutes: number): string {
  const { hours, rest } = split(minutes);
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}
