import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Substitutes } from "@/components/Substitutes";
import type { SubstitutionProvider } from "@/lib/substitutions";

const context = { recipeName: "Pancakes", cuisine: "American" };

const open = () => userEvent.click(screen.getByRole("button", { name: "Out of it?" }));

describe("the curated list", () => {
  it("shows substitutes for an ingredient it knows", async () => {
    render(<Substitutes ingredient="buttermilk" context={context} />);
    await open();
    expect(await screen.findByText(/lemon juice or vinegar/)).toBeInTheDocument();
  });

  it("says so for one it does not", async () => {
    render(<Substitutes ingredient="dragonfruit" context={context} />);
    await open();
    expect(await screen.findByText("No reliable substitute for this one.")).toBeInTheDocument();
  });
});

describe("a provider that fails", () => {
  // The curated provider cannot fail, but the interface is async precisely so an AI-backed
  // provider behind a server route can replace it, and a network call can. The rejection used
  // to go unhandled and the panel sat on "Finding substitutes…" with nothing to retry.
  const broken: SubstitutionProvider = {
    name: "broken",
    async suggest() {
      throw new Error("network down");
    },
  };

  it("says it could not load them instead of waiting forever", async () => {
    render(<Substitutes ingredient="butter" context={context} provider={broken} />);
    await open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load substitutes.");
    expect(screen.queryByText("Finding substitutes…")).not.toBeInTheDocument();
  });

  it("offers a retry that works once the provider recovers", async () => {
    let fail = true;
    const flaky: SubstitutionProvider = {
      name: "flaky",
      async suggest() {
        if (fail) throw new Error("network down");
        return [{ use: "Same amount of ghee" }];
      },
    };
    render(<Substitutes ingredient="butter" context={context} provider={flaky} />);
    await open();
    await screen.findByRole("alert");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Same amount of ghee")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not leave an unhandled rejection behind", async () => {
    const seen: unknown[] = [];
    const onRejection = (e: PromiseRejectionEvent) => seen.push(e.reason);
    window.addEventListener("unhandledrejection", onRejection);
    render(<Substitutes ingredient="butter" context={context} provider={broken} />);
    await open();
    await screen.findByRole("alert");
    await new Promise((r) => setTimeout(r, 20));
    window.removeEventListener("unhandledrejection", onRejection);
    expect(seen).toEqual([]);
  });
});
