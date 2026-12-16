import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecipePanel } from "@/components/RecipePanel";
import { ScaleByIngredient } from "@/components/ScaleByIngredient";
import { getRecipe } from "@/data/recipes";
import { readSharedView } from "@/lib/share";
import { shoppingListStore, unitSystemStore } from "@/lib/stores";
import type { Recipe } from "@/lib/types";

const dal = getRecipe("kolkata-masoor-dal")!;
const pancakes = getRecipe("buttermilk-pancakes")!;
const line = (text: string) => screen.getAllByRole("listitem").find((li) => li.textContent?.includes(text))!;

async function scaleTo(ingredient: string, amount: string, unit?: string) {
  const user = userEvent.setup();
  await user.click(screen.getByText("Scale to what you have"));
  await user.selectOptions(screen.getByLabelText("Ingredient"), ingredient);
  await user.clear(screen.getByLabelText("You have"));
  await user.type(screen.getByLabelText("You have"), amount);
  if (unit) await user.selectOptions(screen.getByLabelText("Unit"), unit);
  await user.click(screen.getByRole("button", { name: "Scale recipe" }));
  return user;
}

beforeEach(() => {
  unitSystemStore.set("us");
  shoppingListStore.set([]);
});

describe("Scale to what you have", () => {
  it("rescales the whole recipe around the amount you have", async () => {
    render(<RecipePanel recipe={dal} />);
    await scaleTo("red lentils", "2", "cup");
    expect(screen.getByText("8 servings")).toBeInTheDocument();
    expect(line("red lentils")).toHaveTextContent("2 cups red lentils");
    expect(screen.getByText(/Scaled to your 2 cup red lentils/)).toBeInTheDocument();
  });

  it("accepts a weight for an ingredient the recipe measures in cups", async () => {
    render(<RecipePanel recipe={dal} />);
    await scaleTo("red lentils", "285", "g");
    expect(screen.getByText("6 servings")).toBeInTheDocument();
    expect(line("red lentils")).toHaveTextContent("1½ cups red lentils");
  });

  it("shows an approximate serving count when the amount does not divide evenly", async () => {
    render(<RecipePanel recipe={dal} />);
    await scaleTo("red lentils", "300", "g");
    expect(screen.getByText("about 6¼ servings")).toBeInTheDocument();
  });

  it("works with counted ingredients like eggs", async () => {
    render(<RecipePanel recipe={pancakes} />);
    await scaleTo("large eggs", "3");
    expect(screen.getByText("6 servings")).toBeInTheDocument();
    expect(line("all-purpose flour")).toHaveTextContent("3 cups all-purpose flour");
    expect(screen.getByLabelText("Unit")).toBeDisabled();
  });

  it("suggests grams when the site is in metric", async () => {
    unitSystemStore.set("metric");
    render(<RecipePanel recipe={dal} />);
    await userEvent.setup().click(screen.getByText("Scale to what you have"));
    expect(screen.getByLabelText("Unit")).toHaveValue("g");
  });

  it("explains amounts it cannot use", async () => {
    render(<RecipePanel recipe={dal} />);
    await scaleTo("red lentils", "lots");
    expect(screen.getByRole("alert")).toHaveTextContent("number above zero");
    expect(screen.getByLabelText("You have")).toHaveAttribute("aria-invalid", "true");
  });

  it("refuses to scale beyond the servings limit or below one serving", async () => {
    render(<RecipePanel recipe={dal} />);
    const user = await scaleTo("red lentils", "20", "cup");
    expect(screen.getByRole("alert")).toHaveTextContent("about 80 servings");
    await user.clear(screen.getByLabelText("You have"));
    await user.type(screen.getByLabelText("You have"), "1");
    await user.selectOptions(screen.getByLabelText("Unit"), "tsp");
    await user.click(screen.getByRole("button", { name: "Scale recipe" }));
    expect(screen.getByRole("alert")).toHaveTextContent("less than the 1-serving minimum");
    expect(screen.getByText("4 servings")).toBeInTheDocument();
  });

  it("goes back to the original servings, and the stepper steps to whole numbers", async () => {
    render(<RecipePanel recipe={dal} />);
    const user = await scaleTo("red lentils", "300", "g");
    await user.click(screen.getByRole("button", { name: "More servings" }));
    expect(screen.getByText("7 servings")).toBeInTheDocument();
    expect(screen.queryByText(/Scaled to your/)).not.toBeInTheDocument();
    await scaleTo("red lentils", "300", "g");
    await user.click(screen.getByRole("button", { name: "Fewer servings" }));
    expect(screen.getByText("6 servings")).toBeInTheDocument();
    await scaleTo("red lentils", "300", "g");
    await user.click(screen.getByRole("button", { name: "Back to 4 servings" }));
    expect(screen.getByText("4 servings")).toBeInTheDocument();
  });

  it("adds the scaled amount to the shopping list", async () => {
    render(<RecipePanel recipe={dal} />);
    const user = await scaleTo("red lentils", "2", "cup");
    await user.click(screen.getByRole("button", { name: "Add to shopping list" }));
    expect(shoppingListStore.getSnapshot()).toEqual([{ slug: "kolkata-masoor-dal", servings: 8 }]);
  });
});

describe("the servings floor is the one the rest of the app uses", () => {
  // This component kept its own MIN_SERVINGS of 0.5 while limits.ts says 1. share.ts carries a
  // comment about the same hard-coded 0.5, fixed there: a link could open a recipe at half a
  // serving and the controls offered no way back. Here it came in by the other door. The
  // servings went into state, into the shopping list, and into the share link, where
  // readSharedView then rejected them as out of range, so the link quietly lost the scaling.
  const plain: Recipe = {
    slug: "dal", name: "Dal", description: "", cuisine: "Indian", category: "Main",
    servings: 4, prepMinutes: 0, cookMinutes: 10, image: "", imageAlt: "",
    tags: [], datePublished: "2026-01-01",
    ingredients: [{ qty: 200, unit: "g", name: "red lentils" }],
    steps: [{ text: "Cook." }],
  };

  const scaleTo = async (grams: string) => {
    const seen: number[] = [];
    render(<ScaleByIngredient recipe={plain} system="metric" onScale={(s) => seen.push(s)} />);
    await userEvent.click(screen.getByText("Scale to what you have"));
    await userEvent.type(screen.getByLabelText("You have"), grams);
    await userEvent.click(screen.getByRole("button", { name: "Scale recipe" }));
    return seen;
  };

  it("refuses an amount that works out below one serving", async () => {
    // 40 g against 200 g is a fifth of the recipe: 0.8 servings.
    expect(await scaleTo("40")).toEqual([]);
    expect(screen.getByRole("alert").textContent).toContain("less than the 1-serving minimum");
  });

  it("accepts an amount that works out to exactly one serving", async () => {
    expect(await scaleTo("50")).toEqual([1]);
  });

  it("accepts an ordinary amount", async () => {
    expect(await scaleTo("300")).toEqual([6]);
  });

  it("never offers servings a shared link would throw away", async () => {
    const seen = await scaleTo("55");
    for (const servings of seen) {
      expect(readSharedView(`?servings=${servings}`).servings).toBe(servings);
    }
  });
});
