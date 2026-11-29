import { curatedProvider, hasCuratedSubstitute } from "@/lib/substitutions";

const ctx = { recipeName: "Pancakes", cuisine: "American" };

describe("substitutions", () => {
  it("finds exact matches", async () => {
    const s = await curatedProvider.suggest("buttermilk", ctx);
    expect(s[0]?.use).toMatch(/lemon juice or vinegar/);
  });

  it("matches plural and descriptive names", async () => {
    expect(await curatedProvider.suggest("large eggs", ctx)).not.toHaveLength(0);
    expect(await curatedProvider.suggest("unsalted butter", ctx)).not.toHaveLength(0);
    expect(await curatedProvider.suggest("canned tomatoes", ctx)).not.toHaveLength(0);
  });

  it("does not match a word inside another word", () => {
    expect(hasCuratedSubstitute("eggplant")).toBe(false);
  });

  it("prefers the most specific match", async () => {
    const s = await curatedProvider.suggest("buttermilk", ctx);
    expect(s.some((x) => x.use.includes("ghee"))).toBe(false);
  });

  it("returns nothing for unknown ingredients", async () => {
    expect(await curatedProvider.suggest("dragon fruit", ctx)).toEqual([]);
    expect(hasCuratedSubstitute("dragon fruit")).toBe(false);
  });
});

describe("the lookup patterns", () => {
  it("still prefers the longer key", async () => {
    const brown = await curatedProvider.suggest("brown sugar", { recipeName: "", cuisine: "" });
    expect(brown[0]?.use).toContain("molasses");
  });

  it("still matches descriptive and plural forms", async () => {
    for (const name of ["large eggs", "unsalted butter", "fresh basil leaves"]) {
      expect(await curatedProvider.suggest(name, { recipeName: "", cuisine: "" })).not.toHaveLength(0);
    }
  });

  it("still does not match a word that merely contains a key", async () => {
    expect(await curatedProvider.suggest("eggplant", { recipeName: "", cuisine: "" })).toHaveLength(0);
  });

  it("treats a name with regex characters as plain text", async () => {
    expect(await curatedProvider.suggest("e.g", { recipeName: "", cuisine: "" })).toHaveLength(0);
    expect(hasCuratedSubstitute("butter(")).toBe(true);
  });
})
