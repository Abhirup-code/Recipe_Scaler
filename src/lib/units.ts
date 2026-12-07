import type { CountUnit, Unit, UnitSystem, VolumeUnit, WeightUnit } from "./types";

export const ML_PER: Record<VolumeUnit, number> = { tsp: 4.92892, tbsp: 14.7868, cup: 236.588, ml: 1, l: 1000 };
export const G_PER: Record<WeightUnit, number> = { oz: 28.3495, lb: 453.592, g: 1, kg: 1000 };
const COUNT_UNITS: readonly CountUnit[] = ["piece", "clove", "can", "pinch", "bunch", "stalk"];

export type UnitKind = "volume" | "weight" | "count";

export function kindOf(unit: Unit): UnitKind {
  if (unit in ML_PER) return "volume";
  if (unit in G_PER) return "weight";
  return "count";
}

export function isCountUnit(unit: Unit): unit is CountUnit {
  return (COUNT_UNITS as readonly string[]).includes(unit);
}

/** Convert to the base unit of its kind: millilitres, grams, or the count itself. */
export function toBase(qty: number, unit: Unit): number {
  if (unit in ML_PER) return qty * ML_PER[unit as VolumeUnit];
  if (unit in G_PER) return qty * G_PER[unit as WeightUnit];
  return qty;
}

/** Pick the unit a cook would use for this amount in the chosen system. */
/**
 * formatDecimal rounds metric amounts above 100 to the nearest 5, so anything from 997.5 up is
 * written "1000". Picking the unit from the unrounded number therefore put "1000 g" and
 * "1000 ml" on the page, which is the one reading the kilogram and litre scales exist to avoid.
 * A test in the format suite holds this number to what formatDecimal actually does.
 */
export const ROUNDS_UP_TO_NEXT_SCALE = 997.5;

/**
 * The US scales had the same problem and only a float-error margin of 0.01 to stand against it.
 *
 * formatFraction keeps a ⅞ until the fraction passes 0.9375, which is the midpoint between ⅞
 * and a whole number, and then writes the whole number. So an amount just under a pound was
 * converted to ounces, rounded up, and printed as "16 oz"; just under a tablespoon came out as
 * "3 tsp" and just under a quarter cup as "4 tbsp". Each of those is the next unit up, spelled
 * out the long way, which is what these functions exist to prevent.
 *
 * Switching one unit early by that much closes it: 452 g is "1 lb", not "16 oz".
 */
const ROUNDS_UP_FROM = 0.0625; // 1 - 0.9375

export function bestVolumeUnit(ml: number, system: UnitSystem): VolumeUnit {
  if (system === "metric") return ml >= ROUNDS_UP_TO_NEXT_SCALE ? "l" : "ml";
  if (ml < ML_PER.tbsp - ROUNDS_UP_FROM * ML_PER.tsp) return "tsp";
  if (ml < ML_PER.cup / 4 - ROUNDS_UP_FROM * ML_PER.tbsp) return "tbsp";
  return "cup";
}

export function bestWeightUnit(g: number, system: UnitSystem): WeightUnit {
  if (system === "metric") return g >= ROUNDS_UP_TO_NEXT_SCALE ? "kg" : "g";
  return g >= G_PER.lb - ROUNDS_UP_FROM * G_PER.oz ? "lb" : "oz";
}

export interface Amount {
  qty: number;
  unit: Unit;
}

/**
 * Express an amount in the chosen unit system, using the most natural unit.
 * In metric, volumes of dry or solid ingredients with a known density are shown as weight.
 */
export function convert(amount: Amount, system: UnitSystem, gramsPerCup?: number): Amount {
  const { qty, unit } = amount;
  const kind = kindOf(unit);
  if (kind === "count") return amount;
  if (kind === "volume") {
    const ml = toBase(qty, unit);
    if (system === "metric" && gramsPerCup) {
      const g = (ml / ML_PER.cup) * gramsPerCup;
      const target = bestWeightUnit(g, system);
      return { qty: g / G_PER[target], unit: target };
    }
    const target = bestVolumeUnit(ml, system);
    return { qty: ml / ML_PER[target], unit: target };
  }
  const g = toBase(qty, unit);
  const target = bestWeightUnit(g, system);
  return { qty: g / G_PER[target], unit: target };
}
