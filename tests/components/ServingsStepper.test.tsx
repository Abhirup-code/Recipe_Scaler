import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ServingsStepper } from "@/components/ServingsStepper";

const shown = (value: number) => {
  const { container } = render(<ServingsStepper value={value} onChange={() => {}} />);
  return container.querySelector("output")?.textContent?.trim() ?? "";
};

describe("the word agrees with the number on screen", () => {
  it("says one serving for a whole 1", () => {
    expect(shown(1)).toBe("1 serving");
  });

  it("says servings for a whole 2", () => {
    expect(shown(2)).toBe("2 servings");
  });

  // Scale-to-what-you-have divides what you have by what the recipe asks for, so values a
  // hair above a whole number arrive here all the time. The number is shown to the nearest
  // quarter, so this reads "about 1", and the plural used to be picked from the raw 1.05.
  it("says one serving when 1.05 is shown as 1", () => {
    expect(shown(1.05)).toBe("about 1 serving");
  });

  it("says servings when 2.1 is shown as 2", () => {
    expect(shown(2.1)).toBe("about 2 servings");
  });

  it("says servings for a real fraction", () => {
    expect(shown(1.5)).toBe("about 1½ servings");
  });
});

describe("stepping", () => {
  it("steps a whole number by one", async () => {
    const seen: number[] = [];
    const { getByLabelText } = render(<ServingsStepper value={4} onChange={(n) => seen.push(n)} />);
    await userEvent.click(getByLabelText("More servings"));
    await userEvent.click(getByLabelText("Fewer servings"));
    expect(seen).toEqual([5, 3]);
  });

  it("steps a fractional value to the whole number either side", async () => {
    const seen: number[] = [];
    const { getByLabelText } = render(<ServingsStepper value={3.4} onChange={(n) => seen.push(n)} />);
    await userEvent.click(getByLabelText("More servings"));
    await userEvent.click(getByLabelText("Fewer servings"));
    expect(seen).toEqual([4, 3]);
  });
});
