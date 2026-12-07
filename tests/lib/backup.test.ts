import { MAX_INGREDIENTS, MAX_STEPS } from "@/lib/parseRecipe";
import {
  MAX_RECIPES,
  addMyRecipe,
  asMyRecipe,
  backupJson,
  isMyRecipe,
  myRecipesStore,
  removeMyRecipe,
  restoreBackup,
  validMyRecipes,
} from "@/lib/myRecipes";
import { matches } from "@/components/RecipeSearch";
import type { Recipe } from "@/lib/types";

const recipe = (id: string, name = id): Recipe => ({
  slug: `my-${id}`,
  name,
  description: "Imported by you.",
  cuisine: "Your recipe",
  category: "Imported",
  servings: 2,
  prepMinutes: 0,
  cookMinutes: 0,
  image: "",
  imageAlt: "",
  tags: ["mine"],
  datePublished: "2026-10-27",
  ingredients: [{ qty: 1, unit: "cup", name: "rice" }],
  steps: [{ text: "Cook." }],
});

const NOW = new Date("2026-10-27T12:00:00Z");

describe("backup and restore", () => {
  it("round-trips recipes through a backup file", () => {
    const file = backupJson([recipe("a"), recipe("b")], NOW);
    expect(JSON.parse(file)).toMatchObject({ app: "recipe-scaler", version: 1, exportedAt: "2026-10-27T12:00:00.000Z" });
    const result = restoreBackup(file, []);
    expect(result).toMatchObject({ ok: true, added: 2, alreadyHere: 0, invalid: 0 });
    if (result.ok) expect(result.recipes.map((r) => r.slug)).toEqual(["my-a", "my-b"]);
  });

  it("keeps what you already have and adds only new recipes", () => {
    const mine = [recipe("a", "My edited version")];
    const result = restoreBackup(backupJson([recipe("a", "Old"), recipe("c")], NOW), mine);
    expect(result).toMatchObject({ ok: true, added: 1, alreadyHere: 1 });
    if (result.ok) expect(result.recipes.map((r) => r.name)).toEqual(["My edited version", "c"]);
  });

  it("skips damaged or tampered entries but restores the rest", () => {
    const file = JSON.stringify({
      app: "recipe-scaler",
      version: 1,
      recipes: [recipe("ok"), { ...recipe("bad"), servings: 999 }, { ...recipe("x"), slug: "buttermilk-pancakes" }, "nope"],
    });
    expect(restoreBackup(file, [])).toMatchObject({ ok: true, added: 1, invalid: 3 });
  });

  it("does not add the same recipe twice from one file", () => {
    const file = JSON.stringify({ app: "recipe-scaler", version: 1, recipes: [recipe("a"), recipe("a")] });
    expect(restoreBackup(file, [])).toMatchObject({ ok: true, added: 1, alreadyHere: 1 });
  });

  it.each([
    ["not JSON", "hello", "not valid JSON"],
    ["another app's file", JSON.stringify({ app: "other", version: 1, recipes: [] }), "not a Recipe Scaler backup"],
    ["no recipe list", JSON.stringify({ app: "recipe-scaler", version: 1 }), "not a Recipe Scaler backup"],
    ["a newer format", JSON.stringify({ app: "recipe-scaler", version: 2, recipes: [] }), "newer version"],
    ["a huge file", "x".repeat(2_000_001), "too large"],
  ])("rejects %s with a clear message", (_, text, message) => {
    const result = restoreBackup(text, []);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(message);
  });
});

describe("a backup larger than this device will hold", () => {
  const recipe = (n: number) => ({
    slug: `my-${n.toString(36)}`, name: "R", servings: 4,
    ingredients: [{ name: "a", qty: 1 }], steps: [{ text: "s" }],
  });
  const backupOf = (count: number) =>
    JSON.stringify({ app: "recipe-scaler", version: 1, exportedAt: "2026-01-01", recipes: Array.from({ length: count }, (_, i) => recipe(i)) });

  it("is refused rather than accepted and lost later", () => {
    // Four thousand small recipes fit well inside the byte cap and were all accepted.
    const result = restoreBackup(backupOf(MAX_RECIPES + 1), []);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("more than this device will hold");
  });

  it("counts what is already here", () => {
    const existing = Array.from({ length: MAX_RECIPES - 1 }, (_, i) => recipe(i + 10_000)) as never[];
    expect(restoreBackup(backupOf(2), existing).ok).toBe(false);
  });

  it("still accepts a backup that fits", () => {
    const result = restoreBackup(backupOf(10), []);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.added).toBe(10);
  });
})

describe("a stored recipe is held to the shape the importer produces", () => {
  const oversized = (ingredients: number, steps: number) => ({
    slug: "my-big", name: "Big", servings: 4,
    ingredients: Array.from({ length: ingredients }, () => ({ name: "a", qty: 1 })),
    steps: Array.from({ length: steps }, () => ({ text: "s" })),
  });

  it("rejects more ingredients than the importer would ever make", () => {
    expect(isMyRecipe(oversized(MAX_INGREDIENTS + 1, 1))).toBe(false);
  });

  it("rejects more steps than the importer would ever make", () => {
    expect(isMyRecipe(oversized(1, MAX_STEPS + 1))).toBe(false);
  });

  it("accepts one right at the limit", () => {
    expect(isMyRecipe(oversized(MAX_INGREDIENTS, MAX_STEPS))).toBe(true);
  });
})

describe("a stored recipe missing its display-only fields", () => {
  // isMyRecipe checked five fields; components read fourteen. A recipe holding only the five
  // passed validation and then took out the home page search: RecipeSearch spreads recipe.tags.
  const bare = { slug: "my-abc", name: "Bare", servings: 4, ingredients: [], steps: [] };

  it("is filled in rather than thrown away", () => {
    const recipe = asMyRecipe(bare);
    expect(recipe).not.toBeNull();
    expect(recipe!.name).toBe("Bare");
    expect(recipe!.servings).toBe(4);
  });

  it("comes back with every field a component reads", () => {
    const recipe = asMyRecipe(bare)!;
    expect(recipe.tags).toEqual(["mine"]);
    expect(recipe.image).toBe("");
    expect(recipe.imageAlt).toBe("");
    expect(recipe.cuisine).toBe("Your recipe");
    expect(recipe.category).toBe("Imported");
    expect(recipe.description).toBe("Imported by you.");
    expect(recipe.datePublished).toBe("");
    expect(recipe.prepMinutes).toBe(0);
    expect(recipe.cookMinutes).toBe(0);
  });

  it("no longer crashes the search", () => {
    expect(() => matches(asMyRecipe(bare)!, "bare")).not.toThrow();
    expect(matches(asMyRecipe(bare)!, "bare")).toBe(true);
  });

  it("survives a restore and is usable afterwards", () => {
    const file = JSON.stringify({ app: "recipe-scaler", version: 1, exportedAt: "2026-01-01", recipes: [bare] });
    const result = restoreBackup(file, []);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.added).toBe(1);
    expect(() => matches(result.recipes[0]!, "bare")).not.toThrow();
  });

  it("keeps real values instead of overwriting them", () => {
    const full = { ...bare, tags: ["quick", "vegan"], cuisine: "Thai", cookMinutes: 25 };
    const recipe = asMyRecipe(full)!;
    expect(recipe.tags).toEqual(["quick", "vegan"]);
    expect(recipe.cuisine).toBe("Thai");
    expect(recipe.cookMinutes).toBe(25);
  });

  it("still refuses a recipe whose own content is wrong", () => {
    expect(asMyRecipe({ ...bare, servings: 0 })).toBeNull();
    expect(asMyRecipe({ ...bare, slug: "not-mine" })).toBeNull();
    expect(asMyRecipe({ ...bare, name: 123 })).toBeNull();
  });

  it("refuses tags that are not strings rather than passing them on", () => {
    expect(asMyRecipe({ ...bare, tags: [1, 2, 3] })!.tags).toEqual(["mine"]);
    expect(asMyRecipe({ ...bare, tags: "quick" })!.tags).toEqual(["mine"]);
  });
});

describe("the recipe cap on import", () => {
  // MAX_RECIPES was checked on restore and nowhere else, so importing one at a time walked past
  // it. The comment on the constant says why it is there: past it the browser stops storing and
  // the list stops rendering pleasantly, and neither failure mentions the import screen.
  beforeEach(() => {
    myRecipesStore.set([]);
  });

  it("accepts recipes up to the cap", () => {
    for (let i = 0; i < MAX_RECIPES; i++) expect(addMyRecipe(recipe(`a${i}`))).toBe(true);
    expect(validMyRecipes(myRecipesStore.getSnapshot())).toHaveLength(MAX_RECIPES);
  });

  it("refuses the one past it, and stores nothing", () => {
    for (let i = 0; i < MAX_RECIPES; i++) addMyRecipe(recipe(`a${i}`));
    expect(addMyRecipe(recipe("overflow"))).toBe(false);
    const stored = validMyRecipes(myRecipesStore.getSnapshot());
    expect(stored).toHaveLength(MAX_RECIPES);
    expect(stored.some((r) => r.slug === "my-overflow")).toBe(false);
  });

  it("accepts again once one is deleted", () => {
    for (let i = 0; i < MAX_RECIPES; i++) addMyRecipe(recipe(`a${i}`));
    removeMyRecipe("my-a0");
    expect(addMyRecipe(recipe("room"))).toBe(true);
  });
});
