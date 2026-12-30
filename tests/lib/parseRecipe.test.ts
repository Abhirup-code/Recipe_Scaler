import { recipes } from "@/data/recipes";
import { convert } from "@/lib/units";
import { amountText, parseIngredient, parseQuantity, parseRecipeText, recipeToText, stepMinutes, toRecipe } from "@/lib/parseRecipe";

describe("parseQuantity", () => {
  it.each([
    ["2 cups flour", 2],
    ["1 1/2 cups flour", 1.5],
    ["1½ cups flour", 1.5],
    ["1 ½ cups flour", 1.5],
    ["3/4 cup milk", 0.75],
    ["¾ cup milk", 0.75],
    ["2.5 kg potatoes", 2.5],
    ["2,5 kg potatoes", 2.5],
    ["2,25 kg potatoes", 2.25],
    ["0,125 l milk", 0.125],
    ["1,500 g flour", 1500],
    ["1,250,000 lentils", 1250000],
    ["2-3 cloves garlic", 2],
    ["1-1/2 cups flour", 1.5],
    ["2-3/4 cups flour", 2.75],
    ["1-1 1/2 cups flour", 1],
    ["2 to 3 cloves garlic", 2],
  ])("reads %j as %s", (text, qty) => {
    expect(parseQuantity(text)?.qty).toBeCloseTo(qty);
  });

  it("leaves the rest of the line", () => {
    expect(parseQuantity("2-3 cloves garlic")?.rest).toBe("cloves garlic");
  });

  it.each(["salt", "0 eggs", "a pinch of salt", ""])("finds no amount in %j", (text) => {
    expect(parseQuantity(text)).toBeNull();
  });
});

describe("parseIngredient", () => {
  it.each([
    ["2 cups all-purpose flour, sifted", { qty: 2, unit: "cup", name: "all-purpose flour", note: "sifted", gramsPerCup: 125 }],
    ["1 tbsp olive oil", { qty: 1, unit: "tbsp", name: "olive oil" }],
    ["1 T butter", { qty: 1, unit: "tbsp", name: "butter", gramsPerCup: 227 }],
    ["1 t salt", { qty: 1, unit: "tsp", name: "salt" }],
    ["2 Tablespoons sugar", { qty: 2, unit: "tbsp", name: "sugar", gramsPerCup: 200 }],
    ["500 g chicken thighs (boneless)", { qty: 500, unit: "g", name: "chicken thighs", note: "boneless" }],
    ["1 lb. ground beef", { qty: 1, unit: "lb", name: "ground beef" }],
    ["3 cloves of garlic, minced", { qty: 3, unit: "clove", name: "garlic", note: "minced" }],
    ["1 can (14 oz) tomatoes", { qty: 1, unit: "can", name: "tomatoes", note: "14 oz" }],
    ["1 (14 oz) can tomatoes", { qty: 1, unit: "can", name: "tomatoes", note: "14 oz" }],
    ["2 (400g) tins of chickpeas, drained", { qty: 2, unit: "can", name: "chickpeas", note: "drained, 400g" }],
    ["2 (large) eggs", { qty: 2, name: "eggs", note: "large" }],
    ["1-inch piece ginger, grated", { qty: 1, name: "piece ginger", note: "grated, 1-inch" }],
    ["2 cm knob of ginger", { qty: 1, name: "knob of ginger", note: "2 cm" }],
    ["1 (1-inch) piece ginger", { qty: 1, name: "piece ginger", note: "1-inch" }],
    ["2 large eggs", { qty: 2, name: "large eggs" }],
    ["1 cup brown sugar", { qty: 1, unit: "cup", name: "brown sugar", gramsPerCup: 220 }],
    ["Salt, to taste", { name: "Salt", note: "to taste" }],
    ["fresh basil", { name: "fresh basil" }],
  ])("reads %j", (line, expected) => {
    expect(parseIngredient(line)).toEqual(expected);
  });

  it("does not mistake a word starting with a unit letter for a unit", () => {
    expect(parseIngredient("2 garlic cloves")).toEqual({ qty: 2, name: "garlic cloves" });
    expect(parseIngredient("4 tomatoes")).toEqual({ qty: 4, name: "tomatoes" });
    expect(parseIngredient("1 cucumber")).toEqual({ qty: 1, name: "cucumber" });
  });
});

describe("stepMinutes", () => {
  it.each([
    ["Simmer for 10 minutes.", 10],
    ["Bake 25-30 minutes until golden.", 25],
    ["Cook 5 to 7 mins.", 5],
    ["Roast for 1 hour.", 60],
    ["Roast for 1 hour 15 minutes.", 75],
    ["Rest 1.5 hours.", 90],
    ["Stir well.", undefined],
    ["Leave for 30 hours.", undefined],
  ])("%j -> %s", (text, minutes) => {
    expect(stepMinutes(text)).toBe(minutes);
  });
});

const WITH_HEADINGS = `
Grandma's Banana Bread
Serves 8

Ingredients
- 3 ripe bananas, mashed
- 1/3 cup melted butter
- ¾ cup sugar
- 1 1/2 cups all-purpose flour
- 1 tsp baking soda
- Pinch of salt

Instructions
1. Heat the oven to 350°F.
2. Mix everything together.
3. Bake for 55-60 minutes.
`;

describe("parseRecipeText", () => {
  it("reads a recipe with headings", () => {
    const r = parseRecipeText(WITH_HEADINGS);
    expect(r.name).toBe("Grandma's Banana Bread");
    expect(r.servings).toBe(8);
    expect(r.ingredients).toHaveLength(6);
    expect(r.ingredients[0]).toEqual({ qty: 3, name: "ripe bananas", note: "mashed" });
    expect(r.ingredients[1]).toEqual({ qty: 0.333, unit: "cup", name: "melted butter", gramsPerCup: 227 });
    expect(r.ingredients[5]).toEqual({ name: "Pinch of salt" });
    expect(r.steps).toEqual([
      { text: "Heat the oven to 350°F." },
      { text: "Mix everything together." },
      { text: "Bake for 55-60 minutes.", minutes: 55 },
    ]);
    expect(r.warnings).toEqual(["1 ingredient has no amount, so it stays the same when you scale."]);
  });

  it("reads a recipe without headings", () => {
    const r = parseRecipeText("Quick Omelette\n2 eggs\n1 tbsp butter\nWhisk the eggs.\nCook for 2 minutes.");
    expect(r.name).toBe("Quick Omelette");
    expect(r.ingredients.map((i) => i.name)).toEqual(["eggs", "butter"]);
    expect(r.steps.map((s) => s.text)).toEqual(["Whisk the eggs.", "Cook for 2 minutes."]);
  });

  it("understands other heading and serving styles", () => {
    const r = parseRecipeText("## Ingredients:\n1 cup rice\n## Method\nStep 1: Rinse the rice.\nYield: 3 servings");
    expect(r.ingredients).toHaveLength(1);
    expect(r.steps).toEqual([{ text: "Rinse the rice." }]);
    expect(r.servings).toBe(3);
  });

  it("explains what it had to guess", () => {
    const r = parseRecipeText("Ingredients\nInstructions\n");
    expect(r.name).toBe("My recipe");
    expect(r.servings).toBe(4);
    expect(r.warnings).toEqual([
      "No title found, so it is called “My recipe”. You can rename it.",
      "No serving count found, so it is set to 4. Change it if needed.",
      "No ingredients found. Put them under an “Ingredients” heading.",
      "No steps found. Put them under an “Instructions” heading.",
    ]);
  });

  it("rejects a silly serving count", () => {
    const r = parseRecipeText("Soup\nServes 500\nIngredients\n1 cup water\nInstructions\nBoil.");
    expect(r.servings).toBe(4);
    expect(r.warnings).toContain("The serving count looked wrong, so it is set to 4.");
  });

  it("caps very long input", () => {
    const r = parseRecipeText("Big\nIngredients\n" + "1 cup water\n".repeat(5000) + "Instructions\nStir.");
    expect(r.ingredients.length).toBeLessThanOrEqual(100);
  });
});

describe("toRecipe", () => {
  it("makes a recipe that lives on this device", () => {
    const recipe = toRecipe(parseRecipeText(WITH_HEADINGS), "abc", "2026-10-27");
    expect(recipe).toMatchObject({
      slug: "my-abc",
      name: "Grandma's Banana Bread",
      servings: 8,
      cookMinutes: 55,
      image: "",
      datePublished: "2026-10-27",
    });
  });
});

describe("recipeToText", () => {
  it.each([
    [2, "2"],
    [1.5, "1 1/2"],
    [0.75, "3/4"],
    [0.333, "1/3"],
    [2.25, "2 1/4"],
    [1.1, "1.1"],
    [500, "500"],
  ])("writes %s as %j", (qty, text) => {
    expect(amountText(qty)).toBe(text);
  });

  it("writes a recipe the parser reads back the same way", () => {
    const original = parseRecipeText(WITH_HEADINGS);
    const again = parseRecipeText(recipeToText(original));
    expect(again.name).toBe(original.name);
    expect(again.servings).toBe(original.servings);
    expect(again.ingredients).toEqual(original.ingredients);
    expect(again.steps).toEqual(original.steps);
  });

  it.each(recipes.map((r) => [r.name, r] as const))("round-trips the built-in %s", (_, recipe) => {
    const again = parseRecipeText(recipeToText(recipe));
    expect(again.name).toBe(recipe.name);
    expect(again.servings).toBe(recipe.servings);
    expect(again.steps.map((s) => s.text)).toEqual(recipe.steps.map((s) => s.text));
    expect(again.ingredients).toHaveLength(recipe.ingredients.length);
    again.ingredients.forEach((ing, i) => {
      const want = recipe.ingredients[i]!;
      expect(ing.name).toBe(want.name);
      expect(ing.note).toBe(want.note);
      expect(ing.unit ?? "piece").toBe(want.unit ?? "piece");
      if (want.qty === undefined) expect(ing.qty).toBeUndefined();
      else expect(ing.qty).toBeCloseTo(want.qty, 2);
    });
  });
});

describe("step timers written the way recipes write them", () => {
  it("reads a mixed number", () => {
    // Used to match at the "2" and time the rise at two hours.
    expect(stepMinutes("Let the dough rise for 1 1/2 hours")).toBe(90);
  });

  it("reads a vulgar fraction", () => {
    // Used to match nothing, so the step got no timer at all.
    expect(stepMinutes("Let the dough rise for 1½ hours")).toBe(90);
    expect(stepMinutes("Chill for ¾ hour")).toBe(45);
  });

  it("reads a decimal", () => {
    expect(stepMinutes("Simmer 1.5 hours")).toBe(90);
  });

  it("still times the shorter end of a range", () => {
    expect(stepMinutes("Simmer for 10-12 minutes")).toBe(10);
    expect(stepMinutes("Chill 2 to 3 hours")).toBe(120);
  });

  it("still adds hours and minutes in one step", () => {
    expect(stepMinutes("Bake 1 hour 30 minutes")).toBe(90);
    expect(stepMinutes("Rest 10 minutes, then bake 1 hour")).toBe(70);
  });

  it("still ignores a step with no duration in it", () => {
    expect(stepMinutes("Preheat the oven to 425 degrees")).toBeUndefined();
    expect(stepMinutes("Marinate 2 days")).toBeUndefined();
  });
})

describe("single-letter units written in capitals", () => {
  it.each([
    ["1 C flour", "cup"],
    ["2 L water", "l"],
    ["500 G sugar", "g"],
    ["250 ML milk", "ml"],
  ])("reads %s", (line, unit) => {
    expect(parseIngredient(line).unit).toBe(unit);
  });

  it("does not leave the letter stuck to the name", () => {
    expect(parseIngredient("1 C flour").name).toBe("flour");
    expect(parseIngredient("500 G sugar").name).toBe("sugar");
  });

  it("still tells a tablespoon from a teaspoon by case", () => {
    // The one pair where case carries the meaning. Matching these loosely would triple an amount.
    expect(parseIngredient("1 T salt").unit).toBe("tbsp");
    expect(parseIngredient("1 t salt").unit).toBe("tsp");
  });

  it("still does not mistake a longer word for a single-letter unit", () => {
    expect(parseIngredient("2 lb beef").unit).toBe("lb");
    expect(parseIngredient("1 large onion").unit).toBeUndefined();
  });
})

describe("density applies to any volume, not only cups", () => {
  it.each([
    ["1 cup flour", 125],
    ["3 tbsp flour", 125],
    ["2 tsp cocoa", 85],
    ["100 ml sugar", 200],
  ])("knows the weight of %s", (line, gramsPerCup) => {
    expect(parseIngredient(line).gramsPerCup).toBe(gramsPerCup);
  });

  it("shows a spoonful of flour by weight in metric", () => {
    // Used to come out as "44 ml of flour", which is not an amount anyone can measure.
    const flour = parseIngredient("3 tbsp flour");
    const shown = convert({ qty: flour.qty!, unit: flour.unit! }, "metric", flour.gramsPerCup);
    expect(shown.unit).toBe("g");
  });

  it("leaves weights and counts alone", () => {
    expect(parseIngredient("200 g flour").gramsPerCup).toBeUndefined();
    expect(parseIngredient("2 cloves garlic").gramsPerCup).toBeUndefined();
  });

  it("still has no density for an ingredient that is not on the list", () => {
    expect(parseIngredient("1 cup chopped celery").gramsPerCup).toBeUndefined();
  });
})

describe("the end of a range is removed whatever fraction it uses", () => {
  it.each([
    ["1 to 1⅕ cups flour", "flour"],
    ["2-3 cloves garlic", "garlic"],
    ["1 to 1½ cups milk", "milk"],
    ["⅓ to ⅚ cup water", "water"],
  ])("reads %s", (line, name) => {
    expect(parseIngredient(line).name).toBe(name);
  });

  it("keeps the first number of the range", () => {
    expect(parseIngredient("2-3 cloves garlic").qty).toBe(2);
    expect(parseIngredient("1 to 1⅕ cups flour").unit).toBe("cup");
  });
})

describe("a very small amount survives being written out and read back", () => {
  it("never writes a positive amount as zero", () => {
    expect(amountText(0.001)).not.toBe("0");
    expect(amountText(0.0015)).not.toBe("0");
  });

  it("keeps the amount through a round trip", () => {
    // "0 g saffron" reads back with no amount at all, and the "0" becomes part of the name.
    const recipe = {
      name: "Tiny", servings: 4,
      ingredients: [{ qty: 0.001, unit: "g" as const, name: "saffron" }],
      steps: [{ text: "Stir" }],
    };
    const again = parseRecipeText(recipeToText(recipe));
    expect(again.ingredients[0]?.name).toBe("saffron");
    expect(again.ingredients[0]?.qty).toBeGreaterThan(0);
  });

  it("still writes whole numbers plainly", () => {
    expect(amountText(3)).toBe("3");
    expect(amountText(2.5)).toBe("2 1/2");
    expect(amountText(1.0001)).toBe("1");
  });
})

describe("a title that starts with a number", () => {
  const body = "Serves 4\n\n2 cups flour\n1 tsp salt\n\nMix everything.\nBake for 20 minutes.";

  it.each(["3-Ingredient Pancakes", "5-Minute Guacamole", "15-Minute Tomato Pasta", "20-Minute Dal"])(
    "%s stays the title",
    (title) => {
      const parsed = parseRecipeText(`${title}\n${body}`);
      expect(parsed.name).toBe(title);
      expect(parsed.ingredients.map((i) => i.name)).toEqual(["flour", "salt"]);
      expect(parsed.steps).toHaveLength(2);
    },
  );

  it("used to turn the title into an ingredient and the first step into the name", () => {
    // The whole recipe came out wrong and nothing warned about it: the title was read as 5 of
    // something called "-Minute Guacamole", the title slot stayed empty, and the first
    // instruction filled it.
    const parsed = parseRecipeText(`5-Minute Guacamole\n${body}`);
    expect(parsed.name).not.toBe("Mix everything.");
    expect(parsed.ingredients.map((i) => i.name)).not.toContain("-Minute Guacamole");
  });

  it("a hyphen before a digit is still a range, not a phrase", () => {
    const parsed = parseRecipeText("Pasta\n2-3 cups flour\nMix.\n");
    expect(parsed.ingredients).toEqual([{ qty: 2, name: "flour", unit: "cup", gramsPerCup: 125 }]);
  });

  it("an en dash reads the same way", () => {
    expect(parseRecipeText(`30–Minute Curry\n${body}`).name).toBe("30–Minute Curry");
  });

  it("a plain numbered amount on the first line is still an ingredient", () => {
    const parsed = parseRecipeText("2 cups flour\n1 tsp salt\n\nMix.\n");
    expect(parsed.ingredients.map((i) => i.name)).toEqual(["flour", "salt"]);
  });
});

describe("list numbers and decimals", () => {
  const first = (line: string) => parseRecipeText(`Bread\nIngredients\n${line}\nInstructions\nBake.`).ingredients[0];

  it("does not take the front off a decimal amount", () => {
    expect(first("1.5 cups flour")).toMatchObject({ qty: 1.5, unit: "cup", name: "flour" });
    expect(first("- 0.5 tsp salt")).toMatchObject({ qty: 0.5, unit: "tsp" });
  });

  it("still removes a list number", () => {
    expect(first("1. 2 cups flour")).toMatchObject({ qty: 2, unit: "cup" });
    expect(first("2) 1.5 cups flour")).toMatchObject({ qty: 1.5, unit: "cup" });
  });
});

describe("a mixed number written with a hyphen", () => {
  it("keeps the ingredient's name and unit", () => {
    expect(parseIngredient("1-1/2 cups sugar")).toEqual({ qty: 1.5, unit: "cup", name: "sugar", gramsPerCup: 200 });
  });

  it("times a step the same way", () => {
    expect(stepMinutes("Rise for 1-1/2 hours.")).toBe(90);
    expect(stepMinutes("Rest 5-10 minutes.")).toBe(5);
  });
});

describe("groups inside the ingredient list", () => {
  it("does not import the group's title as something to buy", () => {
    const { ingredients } = parseRecipeText(
      "Tacos\nIngredients\nFor the sauce:\n1 cup yogurt\nFilling:\n2 onions\nFor the topping\nSalt, to taste\nInstructions\nMix.",
    );
    expect(ingredients.map((i) => i.name)).toEqual(["yogurt", "onions", "Salt"]);
  });

  it("keeps an ingredient that has a colon in it", () => {
    const { ingredients } = parseRecipeText("Dip\nIngredients\nOptional: chives\n2 cups yogurt:\nInstructions\nMix.");
    expect(ingredients).toHaveLength(2);
  });
});

it("takes a length of ginger as an ingredient when there are no headings", () => {
  const r = parseRecipeText("Ginger tea\n1-inch piece ginger\n2 cups water\nSimmer for 10 minutes.");
  expect(r.name).toBe("Ginger tea");
  expect(r.ingredients).toHaveLength(2);
  expect(r.steps).toHaveLength(1);
});
