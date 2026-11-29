import type { Recipe } from "./types";

// Sizes and freshness do not matter when asking "do I have it?": a small onion is an onion.
// Nor does what you will do to it once it is on the board. "Chopped tomatoes" and "tomatoes"
// were two separate things to tick, so a pantry full of tomatoes still reported tomatoes
// missing, and the list carried both. Words that change what you buy stay: dried basil is not
// fresh basil and ground ginger is not fresh ginger, so those are left alone.
const IGNORED_WORDS = new Set([
  "small", "medium", "large", "fresh", "hot", "unsalted",
  "chopped", "minced", "diced", "sliced", "grated", "shredded", "peeled",
  "finely", "roughly", "thinly",
]);

/** Things almost every kitchen has. Never counted as missing and not listed to tick. */
export const BASICS: ReadonlySet<string> = new Set(["salt", "pepper", "salt and pepper", "water"]);

/** The name a pantry item goes by: "Large Eggs" and "eggs" are the same thing. */
export function pantryKey(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w && !IGNORED_WORDS.has(w))
    .join(" ");
}

/**
 * The pantry keys one recipe is matched on. Ingredients with no amount are "to taste"
 * garnishes and never count as missing, so they are not part of the question.
 */
function countedKeys(recipe: Recipe): string[] {
  const keys = recipe.ingredients.filter((i) => i.qty !== undefined).map((i) => pantryKey(i.name));
  return [...new Set(keys)].filter((k) => !BASICS.has(k));
}

/**
 * Everything you could tick, across all recipes, alphabetically.
 *
 * This is the same set the matching uses. It used to be built from every ingredient, amount or
 * not, so the list offered items that matching ignores: you could tick "garnish parsley" and
 * watch nothing change, with no way to tell that from the tick not having worked.
 */
export function pantryItems(recipes: Recipe[]): string[] {
  const keys = recipes.flatMap(countedKeys);
  return [...new Set(keys)].sort((a, b) => a.localeCompare(b));
}

/**
 * What is saved on the device, read back through today's naming rules.
 *
 * A pantry entry is stored as a key, so any change to pantryKey strands everything ticked under
 * the old spelling: the entry stays in storage, matches nothing, and the tick silently stops
 * counting. Normalising on the way in migrates an existing pantry instead of quietly emptying it.
 */
export function storedPantry(stored: readonly string[]): Set<string> {
  return new Set(stored.map(pantryKey).filter((key) => key && !BASICS.has(key)));
}

export interface PantryMatch {
  recipe: Recipe;
  have: string[];
  missing: string[];
}

export function matchRecipe(recipe: Recipe, pantry: ReadonlySet<string>): PantryMatch {
  const needs = countedKeys(recipe);
  return {
    recipe,
    have: needs.filter((k) => pantry.has(k)),
    missing: needs.filter((k) => !pantry.has(k)),
  };
}

/** Recipes you can make now come first, then the ones you are closest to. */
export function rankRecipes(recipes: Recipe[], pantry: ReadonlySet<string>): PantryMatch[] {
  return recipes
    .map((r) => matchRecipe(r, pantry))
    .sort(
      (a, b) =>
        a.missing.length - b.missing.length ||
        b.have.length - a.have.length ||
        a.recipe.name.localeCompare(b.recipe.name),
    );
}
