import { recipes as builtIn } from "@/data/recipes";
import { MAX_SERVINGS } from "./limits";
import { MAX_INGREDIENTS, MAX_STEPS } from "./parseRecipe";
import { removeEntry } from "./shoppingList";
import { createStore } from "./store";
import { shoppingListStore } from "./stores";
import type { Ingredient, Recipe, Step, Unit } from "./types";

const UNITS: ReadonlySet<string> = new Set<Unit>([
  "tsp", "tbsp", "cup", "ml", "l", "oz", "lb", "g", "kg", "piece", "clove", "can", "pinch", "bunch", "stalk",
]);

/** Recipes you imported. Stored on this device only. */
export const myRecipesStore = createStore<unknown>("recipe-scaler:my-recipes", []);

const isText = (v: unknown, max = 2000): v is string => typeof v === "string" && v.length <= max;
const isAmount = (v: unknown) => v === undefined || (typeof v === "number" && Number.isFinite(v) && v > 0);

function isIngredient(v: unknown): v is Ingredient {
  const i = v as Ingredient;
  return (
    typeof i === "object" &&
    i !== null &&
    isText(i.name, 200) &&
    isAmount(i.qty) &&
    (i.unit === undefined || UNITS.has(i.unit)) &&
    (i.note === undefined || isText(i.note, 300)) &&
    isAmount(i.gramsPerCup)
  );
}

function isStep(v: unknown): v is Step {
  const s = v as Step;
  return typeof s === "object" && s !== null && isText(s.text) && isAmount(s.minutes);
}

/** Storage can be edited by hand or by other code, so only well-formed recipes are used. */
export function isMyRecipe(v: unknown): v is Recipe {
  const r = v as Recipe;
  return (
    typeof r === "object" &&
    r !== null &&
    isText(r.slug, 40) &&
    /^my-[a-z0-9]+$/.test(r.slug) &&
    isText(r.name, 120) &&
    typeof r.servings === "number" &&
    r.servings >= 1 &&
    r.servings <= MAX_SERVINGS &&
    Array.isArray(r.ingredients) &&
    // The importer caps what one recipe may hold, but nothing held stored data to the same
    // shape. A backup file or a hand-edited storage entry could carry a recipe with fifty
    // thousand steps, and every page that renders it would try to.
    r.ingredients.length <= MAX_INGREDIENTS &&
    r.ingredients.every(isIngredient) &&
    Array.isArray(r.steps) &&
    r.steps.length <= MAX_STEPS &&
    r.steps.every(isStep)
  );
}

const isMinutes = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100_000;

/**
 * A stored recipe with its display-only fields filled in, or null if the recipe itself is unsound.
 *
 * isMyRecipe checks five fields. Components read fourteen. A backup holding
 * {slug, name, servings, ingredients, steps} and nothing else passed validation, went into the
 * list, and took out the home page search on the next keystroke: "recipe.tags is not iterable",
 * because RecipeSearch spreads it. schema.ts joins it, four places read description, five read
 * image and cuisine.
 *
 * Filled rather than rejected. The parts that make a recipe a recipe are its name, servings,
 * ingredients and steps, and those are still checked strictly. Throwing somebody's recipe away
 * because a hand-edited file lost its tags would be the worse outcome of the two.
 */
export function asMyRecipe(v: unknown): Recipe | null {
  if (!isMyRecipe(v)) return null;
  const r = v as Partial<Recipe> & Recipe;
  const tags = Array.isArray(r.tags) && r.tags.every((tag) => isText(tag, 40)) ? r.tags.slice(0, 20) : ["mine"];
  return {
    ...r,
    description: isText(r.description, 500) ? r.description : "Imported by you.",
    cuisine: isText(r.cuisine, 80) ? r.cuisine : "Your recipe",
    category: isText(r.category, 80) ? r.category : "Imported",
    image: isText(r.image, 300) ? r.image : "",
    imageAlt: isText(r.imageAlt, 300) ? r.imageAlt : "",
    tags,
    datePublished: isText(r.datePublished, 40) ? r.datePublished : "",
    prepMinutes: isMinutes(r.prepMinutes) ? r.prepMinutes : 0,
    cookMinutes: isMinutes(r.cookMinutes) ? r.cookMinutes : 0,
  };
}

export function validMyRecipes(stored: unknown): Recipe[] {
  if (!Array.isArray(stored)) return [];
  return stored.map(asMyRecipe).filter((r): r is Recipe => r !== null);
}

export function newRecipeId(): string {
  try {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  } catch {
    return Date.now().toString(36);
  }
}

/**
 * How many imported recipes this device will hold.
 *
 * The byte cap bounds the file, not the number of recipes in it: four thousand small ones fit
 * in 400 KB and were all accepted. That is past what the browser will store and far past what
 * any of these pages can render pleasantly, and the failure arrived later and somewhere else.
 */
export const MAX_RECIPES = 500;

/**
 * Save a newly imported recipe. Returns false, and saves nothing, once the device is full.
 *
 * MAX_RECIPES was enforced on restore and nowhere else, so importing one at a time walked
 * straight past it. The comment on that constant explains why it is there: past it, the browser
 * refuses to store any more and the pages that render the list stop being pleasant to use.
 * Neither failure says what went wrong, and both arrive somewhere other than the import screen.
 */
export function addMyRecipe(recipe: Recipe): boolean {
  const existing = validMyRecipes(myRecipesStore.getSnapshot());
  if (existing.length >= MAX_RECIPES) return false;
  myRecipesStore.set([recipe, ...existing]);
  return true;
}

/** Save changes to a recipe you imported, keeping its place in the list (issue #7). */
export function updateMyRecipe(recipe: Recipe): void {
  myRecipesStore.set(validMyRecipes(myRecipesStore.getSnapshot()).map((r) => (r.slug === recipe.slug ? recipe : r)));
}

export function removeMyRecipe(slug: string): void {
  myRecipesStore.set(validMyRecipes(myRecipesStore.getSnapshot()).filter((r) => r.slug !== slug));
  shoppingListStore.set(removeEntry(shoppingListStore.getSnapshot(), slug));
}

export const isMine = (recipe: Pick<Recipe, "slug">) => recipe.slug.startsWith("my-");

/** Where a recipe lives: built-in recipes have their own page; yours open on the My recipes page. */
export function recipeHref(recipe: Pick<Recipe, "slug">): string {
  return isMine(recipe) ? `/my-recipes/?id=${recipe.slug.slice(3)}` : `/recipes/${recipe.slug}/`;
}

export function withMyRecipes(stored: unknown): Recipe[] {
  return [...builtIn, ...validMyRecipes(stored)];
}

// ---- Backup and restore (issue #6) ----

export const BACKUP_APP = "recipe-scaler";
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 2_000_000;


export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  recipes: Recipe[];
}

/** Everything you imported, as a JSON file you can keep or move to another device. */
export function backupJson(recipes: Recipe[], now: Date): string {
  const backup: Backup = { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), recipes };
  return JSON.stringify(backup, null, 2);
}

export type RestoreResult =
  | { ok: true; recipes: Recipe[]; added: number; alreadyHere: number; invalid: number }
  | { ok: false; error: string };

/**
 * Merge a backup into the recipes you already have. Recipes already on this device are kept
 * as they are; anything malformed is skipped. Never trusts the file: every recipe is validated.
 */
export function restoreBackup(text: string, existing: Recipe[]): RestoreResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: "That file is too large to be a Recipe Scaler backup." };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not a Recipe Scaler backup (it is not valid JSON)." };
  }
  const backup = data as Partial<Backup>;
  if (typeof backup !== "object" || backup === null || backup.app !== BACKUP_APP || !Array.isArray(backup.recipes)) {
    return { ok: false, error: "That file is not a Recipe Scaler backup." };
  }
  if (typeof backup.version !== "number" || backup.version > BACKUP_VERSION) {
    return { ok: false, error: "That backup was made by a newer version of Recipe Scaler. Refresh the page and try again." };
  }
  const have = new Set(existing.map((r) => r.slug));
  const added: Recipe[] = [];
  let alreadyHere = 0;
  let invalid = 0;
  for (const item of backup.recipes) {
    const recipe = asMyRecipe(item);
    if (!recipe) invalid += 1;
    else if (have.has(recipe.slug)) alreadyHere += 1;
    else {
      have.add(recipe.slug);
      added.push(recipe);
    }
  }
  if (existing.length + added.length > MAX_RECIPES) {
    return {
      ok: false,
      error: `That backup would leave you with more than ${MAX_RECIPES} recipes, which is more than this device will hold. Nothing was changed.`,
    };
  }
  return { ok: true, recipes: [...existing, ...added], added: added.length, alreadyHere, invalid };
}
