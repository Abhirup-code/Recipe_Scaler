import type { Ingredient, Recipe, Step, Unit } from "./types";
import { kindOf } from "./units";

export const MAX_RECIPE_TEXT = 20_000;
/** What one imported recipe may hold. The stored-recipe validator holds saved data to the same shape. */
export const MAX_INGREDIENTS = 100;
export const MAX_STEPS = 60;

const VULGAR: Record<string, number> = {
  "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4, "⅕": 1 / 5,
  "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5, "⅙": 1 / 6, "⅚": 5 / 6, "⅛": 1 / 8,
  "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8,
};
const VULGAR_CHARS = Object.keys(VULGAR).join("");

const UNIT_WORDS: ReadonlyArray<readonly [Unit, readonly string[]]> = [
  ["tbsp", ["tablespoons", "tablespoon", "tbsps", "tbsp", "tbs", "tbl", "T"]],
  ["tsp", ["teaspoons", "teaspoon", "tsps", "tsp", "t"]],
  ["cup", ["cups", "cup", "c"]],
  ["ml", ["millilitres", "milliliters", "millilitre", "milliliter", "ml"]],
  ["l", ["litres", "liters", "litre", "liter", "l"]],
  ["kg", ["kilograms", "kilogram", "kilos", "kilo", "kgs", "kg"]],
  ["g", ["grams", "gram", "gr", "g"]],
  ["oz", ["ounces", "ounce", "oz"]],
  ["lb", ["pounds", "pound", "lbs", "lb"]],
  ["clove", ["cloves", "clove"]],
  ["can", ["cans", "can", "tins", "tin"]],
  ["pinch", ["pinches", "pinch"]],
  ["bunch", ["bunches", "bunch"]],
  ["stalk", ["stalks", "stalk", "sticks", "stick"]],
];

/** Grams per US cup for common dry or solid ingredients, so cups can show as grams in metric. */
const DENSITY: ReadonlyArray<readonly [RegExp, number]> = [
  [/\bbrown sugar\b/, 220],
  [/\b(powdered|icing|confectioners'?) sugar\b/, 120],
  [/\bsugar\b/, 200],
  [/\bflour\b/, 125],
  [/\bbutter\b/, 227],
  [/\boats\b/, 90],
  [/\brice\b/, 185],
  [/\blentils\b/, 190],
  [/\bcocoa\b/, 85],
  [/\b(cheese|parmesan)\b/, 100],
];

const QTY_RE = new RegExp(
  `^(?:(\\d+)(?:\\s+|-(?=\\d+\\s*/))(\\d+)\\s*/\\s*(\\d+)|(\\d+)\\s*([${VULGAR_CHARS}])|(\\d+)\\s*/\\s*(\\d+)|([${VULGAR_CHARS}])|([1-9]\\d{0,2}(?:,\\d{3})+(?!\\d)|\\d+(?:[.,]\\d+)?))`,
);

// The tail of a range, built from the same fraction set the amounts are read with. Writing the
// characters out by hand left six of the fifteen out (⅕⅖⅗⅘⅙⅚), so "1 to 1⅕ cups flour" had the
// range only half removed and the leftover fraction became part of the ingredient's name.
const RANGE_TAIL = new RegExp(`^\\s*(?:-|–|to)\\s*[\\d.,/${VULGAR_CHARS} ]+`);

/** Read a leading amount: "1 1/2", "1½", "3/4", "¾", "2.5", "2,5". Ranges ("2-3") use the first number. */
export function parseQuantity(text: string): { qty: number; rest: string } | null {
  const m = QTY_RE.exec(text);
  if (!m) return null;
  let qty: number;
  // "1-1/2 cups" is one and a half, the way many US recipes print it, and was read as "from 1 to
  // 1/2". A range cannot run backwards, so a fraction below one after a hyphen belongs to the
  // number in front. "1-3/2" is left to mean what it says.
  if (m[1] && /^\d+-/.test(m[0]) && Number(m[2]) >= Number(m[3])) qty = Number(m[1]);
  else if (m[1]) qty = Number(m[1]) + Number(m[2]) / Number(m[3]);
  else if (m[4]) qty = Number(m[4]) + VULGAR[m[5]!]!;
  else if (m[6]) qty = Number(m[6]) / Number(m[7]);
  else if (m[8]) qty = VULGAR[m[8]]!;
  // Three digits after a comma are thousands, "1,500 g". One or two are a decimal, "2,5 kg".
  else if (/^[1-9]\d{0,2}(?:,\d{3})+$/.test(m[9]!)) qty = Number(m[9]!.replaceAll(",", ""));
  else qty = Number(m[9]!.replace(",", "."));
  if (!Number.isFinite(qty) || qty <= 0) return null;
  let rest = text.slice(m[0].length);
  rest = rest.replace(RANGE_TAIL, ""); // drop the end of a range
  return { qty, rest: rest.trim() };
}

// Case matters for exactly one pair of abbreviations: in recipe shorthand T is a tablespoon and
// t is a teaspoon, so matching those loosely would silently triple an amount. C, L and G have no
// such partner, and treating them as case-sensitive meant "1 C flour", "2 L water" and
// "500 G sugar" were read as unitless amounts with the letter left stuck to the ingredient name.
const CASE_SENSITIVE: ReadonlySet<string> = new Set(["t", "T"]);

function parseUnit(text: string): { unit: Unit; rest: string } | null {
  for (const [unit, words] of UNIT_WORDS) {
    for (const word of words) {
      // A single letter only counts as a unit when followed by a space or a dot.
      const flags = CASE_SENSITIVE.has(word) ? "" : "i";
      const re = new RegExp(`^${word}\\.?(?=\\s|$)`, flags);
      const m = re.exec(text);
      if (m) return { unit, rest: text.slice(m[0].length).trim().replace(/^of\s+/i, "") };
    }
  }
  return null;
}

function splitNote(text: string): { name: string; note?: string } {
  let name = text.trim();
  let note: string | undefined;
  const paren = /\s*\(([^)]*)\)\s*/.exec(name);
  if (paren) {
    note = paren[1]!.trim() || undefined;
    name = (name.slice(0, paren.index) + " " + name.slice(paren.index + paren[0].length)).trim();
  }
  const comma = name.indexOf(",");
  if (comma > 0) {
    const after = name.slice(comma + 1).trim();
    note = [after, note].filter(Boolean).join(", ") || undefined;
    name = name.slice(0, comma).trim();
  }
  return { name: name.replace(/\s+/g, " "), note };
}

const LENGTH = /^(\d+(?:[ -]\d+\/\d+|\/\d+|\.\d+)?[- ]?(?:inch(?:es)?|in\.|cm|"))\s+((?:piece|knob|length|stick)s?\s.*)$/i;

/** One ingredient line: "1 1/2 cups all-purpose flour, sifted" or "Salt, to taste". */
export function parseIngredient(line: string): Ingredient {
  // "1-inch piece ginger" is one piece, an inch long. Reading the amount first gave a quantity of 1
  // and an ingredient called "-inch piece ginger".
  const length = LENGTH.exec(line.trim());
  const text = length ? `1 ${length[2]} (${length[1]})` : line.trim();
  const amount = parseQuantity(text);
  if (!amount) {
    const { name, note } = splitNote(text);
    return note ? { name, note } : { name };
  }
  // "1 (14 oz) can tomatoes" puts the size between the amount and the unit. Move it behind the unit,
  // where the same line written "1 can (14 oz) tomatoes" already has it.
  const size = /^(\([^)]*\))\s*(.+)$/.exec(amount.rest);
  const sized = size && parseUnit(size[2]!);
  const unit = sized ? { unit: sized.unit, rest: `${size[1]} ${sized.rest}` } : parseUnit(amount.rest);
  const { name, note } = splitNote(unit ? unit.rest : amount.rest);
  const ingredient: Ingredient = { qty: Math.round(amount.qty * 1000) / 1000, name: name || "ingredient" };
  if (unit) ingredient.unit = unit.unit;
  if (note) ingredient.note = note;
  // The figure is grams per cup, but it describes the ingredient, not the word the recipe used:
  // 3 tbsp of flour weighs what 3 tbsp of flour weighs. Looking only for "cup" meant a recipe
  // written in spoons showed "44 ml of flour" in metric, which is not an amount anyone can weigh.
  if (unit && kindOf(unit.unit) === "volume") {
    const density = DENSITY.find(([re]) => re.test(name.toLowerCase()));
    if (density) ingredient.gramsPerCup = density[1];
  }
  return ingredient;
}

// The same shapes of number the ingredient parser already reads. The old duration patterns
// understood only plain digits, so "1 1/2 hours" matched at the "2" and timed 2 hours, and
// "1½ hours" matched nothing at all. Both are ordinary ways to write a rising time.
const AMOUNT = `(?:\\d+(?:\\s+|-)\\d+\\s*/\\s*\\d+|\\d+\\s*[${VULGAR_CHARS}]|\\d+\\s*/\\s*\\d+|[${VULGAR_CHARS}]|\\d+(?:[.,]\\d+)?)`;
const RANGE = `(?:\\s*(?:-|–|to)\\s*${AMOUNT})?`; // "10-12 minutes" times the shorter one
const HOURS = new RegExp(`(${AMOUNT})${RANGE}\\s*(?:hours?|hrs?)\\b`, "i");
const MINUTES = new RegExp(`(${AMOUNT})${RANGE}\\s*(?:minutes?|mins?)\\b`, "i");

/** A timer for a step that says how long: "simmer for 10-12 minutes", "rise for 1½ hours". */
export function stepMinutes(text: string): number | undefined {
  const hours = HOURS.exec(text);
  const minutes = MINUTES.exec(text);
  const inHours = hours ? (parseQuantity(hours[1]!)?.qty ?? 0) : 0;
  const inMinutes = minutes ? (parseQuantity(minutes[1]!)?.qty ?? 0) : 0;
  const total = Math.round(inHours * 60 + inMinutes);
  return total > 0 && total <= 24 * 60 ? total : undefined;
}

// "1." is a list number, but not when a digit follows it: "1.5 cups flour" lost its "1." and was
// imported as 5 cups.
const BULLET = /^\s*(?:[-*•·▪◦]|\d+[.)](?!\d)|step\s*\d+\s*[:.)-]?)\s*/i;
const ING_HEADING = /^\s*#*\s*ingredients?\s*:?\s*$/i;
const STEP_HEADING = /^\s*#*\s*(instructions?|directions?|method|steps?|preparation)\s*:?\s*$/i;
const SERVES = /^\s*(?:serves|servings?|yield|makes)\s*:?\s*(\d+)/i;

// "For the sauce:" or "Filling:" inside the ingredient list. It names a group and is not something
// to buy, but it was imported as an ingredient, so it was on the shopping list as well.
const GROUP_HEADING = /^(?:[^,()\d]{1,60}:|for the [^,()\d]{1,50})$/i;

export interface ParsedRecipe {
  name: string;
  servings: number;
  ingredients: Ingredient[];
  steps: Step[];
  /** Plain-language notes about guesses the parser made. */
  warnings: string[];
}

// A number joined to a word by a hyphen is part of a phrase, not an amount: "5-Minute
// Guacamole", "3-Ingredient Pancakes". Without this, such a title was read as 5 of something
// called "-Minute Guacamole", and because the title slot was then still empty the first
// instruction became the recipe's name. The import finished with no warning at all.
//
// A hyphen before a digit is left alone, because "2-3 cups" is a range and already handled.
const PHRASE_NUMBER = /^\s*\d+(?:[.,]\d+)?\s*[-–]\s*\p{L}/u;

function looksMeasured(text: string): boolean {
  return LENGTH.test(text) || (!PHRASE_NUMBER.test(text) && parseQuantity(text) !== null);
}

/**
 * Turn pasted recipe text into ingredients and steps. Works best with "Ingredients" and
 * "Instructions" headings; without them, lines that start with an amount are ingredients
 * and the rest are steps.
 */
export function parseRecipeText(input: string): ParsedRecipe {
  const lines = input
    .slice(0, MAX_RECIPE_TEXT)
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim());
  const warnings: string[] = [];
  let name = "";
  let servings: number | undefined;
  let section: "intro" | "ingredients" | "steps" = "intro";
  const hasHeadings = lines.some((l) => ING_HEADING.test(l)) && lines.some((l) => STEP_HEADING.test(l));
  const ingredients: Ingredient[] = [];
  const steps: Step[] = [];

  for (const line of lines) {
    if (!line) continue;
    const serves = SERVES.exec(line);
    if (serves && servings === undefined) {
      servings = Number(serves[1]);
      continue;
    }
    if (ING_HEADING.test(line)) {
      section = "ingredients";
      continue;
    }
    if (STEP_HEADING.test(line)) {
      section = "steps";
      continue;
    }
    const text = line.replace(BULLET, "").trim();
    if (!text) continue;

    if (hasHeadings) {
      if (section === "intro") {
        if (!name) name = text;
      } else if (section === "ingredients") {
        if (!GROUP_HEADING.test(text)) ingredients.push(parseIngredient(text));
      }
      else steps.push({ text, minutes: stepMinutes(text) });
      continue;
    }
    // No headings: the first line is the title, amounts are ingredients, everything else is a step.
    if (!name && !looksMeasured(text)) {
      name = text;
    } else if (looksMeasured(text) && steps.length === 0) {
      ingredients.push(parseIngredient(text));
    } else {
      steps.push({ text, minutes: stepMinutes(text) });
    }
  }

  for (const step of steps) if (step.minutes === undefined) delete step.minutes;
  if (!name) {
    name = "My recipe";
    warnings.push("No title found, so it is called “My recipe”. You can rename it.");
  }
  if (servings === undefined || servings < 1 || servings > 48) {
    if (servings !== undefined) warnings.push("The serving count looked wrong, so it is set to 4.");
    else warnings.push("No serving count found, so it is set to 4. Change it if needed.");
    servings = 4;
  }
  if (ingredients.length === 0) warnings.push("No ingredients found. Put them under an “Ingredients” heading.");
  if (steps.length === 0) warnings.push("No steps found. Put them under an “Instructions” heading.");
  const unmeasured = ingredients.filter((i) => i.qty === undefined).length;
  if (unmeasured > 0) {
    warnings.push(
      `${unmeasured} ${unmeasured === 1 ? "ingredient has" : "ingredients have"} no amount, so ${
        unmeasured === 1 ? "it stays" : "they stay"
      } the same when you scale.`,
    );
  }
  return { name: name.slice(0, 120), servings, ingredients: ingredients.slice(0, MAX_INGREDIENTS), steps: steps.slice(0, MAX_STEPS), warnings };
}

/** Make a stored recipe from a parse. Imported recipes have no photo and live only on this device. */
export function toRecipe(parsed: ParsedRecipe, id: string, today: string): Recipe {
  const total = parsed.steps.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
  return {
    slug: `my-${id}`,
    name: parsed.name,
    description: "Imported by you.",
    cuisine: "Your recipe",
    category: "Imported",
    servings: parsed.servings,
    prepMinutes: 0,
    cookMinutes: total,
    image: "",
    imageAlt: "",
    tags: ["mine"],
    datePublished: today,
    ingredients: parsed.ingredients,
    steps: parsed.steps,
  };
}

const TEXT_FRACTIONS: ReadonlyArray<readonly [number, string]> = [
  [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"],
  [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"],
];

/** An amount as a person would type it: 2, 1 1/2, 3/4, or a decimal when no kitchen fraction fits. */
export function amountText(qty: number): string {
  const whole = Math.floor(qty + 1e-9);
  const rest = qty - whole;
  // An amount under 0.002 with no whole part used to come out as "0". Written back into the
  // text form and read again, parseQuantity rejects a zero, so the whole line lost its amount
  // and the "0" became the first word of the ingredient's name.
  if (rest < 0.002 && whole > 0) return String(whole);
  const match = TEXT_FRACTIONS.find(([v]) => Math.abs(rest - v) < 0.002);
  if (match) return whole ? `${whole} ${match[1]}` : match[1];
  return String(Math.round(qty * 1000) / 1000);
}

/**
 * Write a recipe back out as text the parser reads the same way, so a saved recipe can be
 * reopened in the import screen and corrected (issue #7).
 */
export function recipeToText(recipe: Pick<Recipe, "name" | "servings" | "ingredients" | "steps">): string {
  const ingredient = (i: Ingredient) => {
    const amount = i.qty === undefined ? "" : `${amountText(i.qty)} ${i.unit && i.unit !== "piece" ? `${i.unit} ` : ""}`;
    return `- ${amount}${i.name}${i.note ? `, ${i.note}` : ""}`;
  };
  return [
    recipe.name,
    `Serves ${recipe.servings}`,
    "",
    "Ingredients",
    ...recipe.ingredients.map(ingredient),
    "",
    "Instructions",
    ...recipe.steps.map((s, n) => `${n + 1}. ${s.text}`),
  ].join("\n");
}
