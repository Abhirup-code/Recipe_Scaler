import type { Unit, UnitSystem } from "./types";
import { isCountUnit } from "./units";

const FRACTIONS: ReadonlyArray<readonly [number, string]> = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
];

/** US-style amounts: whole numbers and kitchen fractions, e.g. 1.5 -> "1½", 0.333 -> "⅓". */
export function formatFraction(value: number): string {
  if (value <= 0) return "0";
  let whole = Math.floor(value);
  const rest = value - whole;
  let best = { diff: rest, glyph: "" };
  for (const [frac, glyph] of FRACTIONS) {
    const diff = Math.abs(rest - frac);
    if (diff < best.diff) best = { diff, glyph };
  }
  if (Math.abs(rest - 1) < best.diff) {
    whole += 1;
    best = { diff: 0, glyph: "" };
  }
  if (whole === 0 && best.glyph === "") return value < 0.0625 ? "a little" : "⅛";
  return `${whole > 0 ? whole : ""}${best.glyph}`;
}

/** Metric amounts: decimals for small numbers, whole numbers above 10, nearest 5 above 100. */
export function formatDecimal(value: number): string {
  if (value >= 100) return String(Math.round(value / 5) * 5);
  if (value >= 10) return String(Math.round(value));
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? "a little" : String(rounded);
}

const LABELS: Record<Unit, [string, string]> = {
  tsp: ["tsp", "tsp"],
  tbsp: ["tbsp", "tbsp"],
  cup: ["cup", "cups"],
  ml: ["ml", "ml"],
  l: ["l", "l"],
  g: ["g", "g"],
  kg: ["kg", "kg"],
  oz: ["oz", "oz"],
  lb: ["lb", "lb"],
  piece: ["", ""],
  clove: ["clove", "cloves"],
  can: ["can", "cans"],
  pinch: ["pinch", "pinches"],
  bunch: ["bunch", "bunches"],
  stalk: ["stalk", "stalks"],
};

/**
 * Whole things (eggs, onions, cloves, cans) are counted, not measured: nobody uses ⅝ of an onion.
 * Under 2, round to the nearest half (1½ onions); from 2 up, to whole numbers (3 chilies, not 3⅛).
 * Never rounds a real amount down to nothing.
 */
export function roundCount(value: number): number {
  if (value <= 0) return 0;
  if (value >= 2) return Math.round(value);
  return Math.max(0.5, Math.round(value * 2) / 2);
}

/**
 * The label goes with the number the reader can see, not the one behind it.
 *
 * Count units already rounded before deciding, measured ones did not. formatFraction shows
 * 1.04 cups as "1", because no kitchen fraction is nearer, while this read the raw 1.04 and
 * chose the plural: "1 cups". Anything from just over 1 up to 1.0625 came out that way, and
 * scale-by-ingredient hands over factors like that all the time, since it divides what you
 * have by what the recipe asks for.
 */
export function unitLabel(unit: Unit, qty: number, system: UnitSystem = "us"): string {
  const [one, many] = LABELS[unit];
  const shown = displayedValue(qty, unit, system);
  return shown > 1.0001 ? many : one;
}

/** The number formatAmount will print, as a number, so the label can agree with it. */
function displayedValue(qty: number, unit: Unit, system: UnitSystem): number {
  if (isCountUnit(unit)) return roundCount(qty);
  const metricUnit = unit === "ml" || unit === "l" || unit === "g" || unit === "kg";
  if (system === "metric" && metricUnit) {
    if (qty >= 100) return Math.round(qty / 5) * 5;
    if (qty >= 10) return Math.round(qty);
    return Math.round(qty * 10) / 10;
  }
  return nearestFraction(qty);
}

/** What formatFraction resolves to, as a number. */
function nearestFraction(value: number): number {
  if (value <= 0) return 0;
  const whole = Math.floor(value);
  const rest = value - whole;
  let best = { diff: rest, value: 0 };
  for (const [frac] of FRACTIONS) {
    const diff = Math.abs(rest - frac);
    if (diff < best.diff) best = { diff, value: frac };
  }
  if (Math.abs(rest - 1) < best.diff) return whole + 1;
  if (whole === 0 && best.value === 0) return value < 0.0625 ? 0 : 1 / 8;
  return whole + best.value;
}

/** Fractions read naturally for US cups and spoons and for counted items; decimals for metric. */
export function formatAmount(qty: number, unit: Unit, system: UnitSystem): string {
  if (isCountUnit(unit)) return formatFraction(roundCount(qty));
  const metricUnit = unit === "ml" || unit === "l" || unit === "g" || unit === "kg";
  return system === "metric" && metricUnit ? formatDecimal(qty) : formatFraction(qty);
}
