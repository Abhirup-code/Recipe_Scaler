"use client";

import { formatFraction } from "@/lib/format";

import { MAX_SERVINGS, MIN_SERVINGS } from "@/lib/limits";

export { MAX_SERVINGS, MIN_SERVINGS };

export function ServingsStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const set = (n: number) => onChange(Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, n)));
  // After scaling to an ingredient, servings can be fractional (3½); the buttons step to whole numbers.
  const whole = Number.isInteger(value);
  // The word has to agree with the number on screen, not the one behind it. Fractional servings
  // are shown to the nearest quarter, so 1.05 reads "about 1" while the raw value is not 1, and
  // the plural was chosen from the raw value: "about 1 servings". Scale-to-what-you-have produces
  // amounts like that routinely, since it divides what you have by what the recipe asks for.
  const shown = whole ? value : Math.round(value * 4) / 4 || 0.25;
  const label = whole ? String(value) : formatFraction(shown);
  return (
    <div className="stepper" role="group" aria-label="Servings">
      <button type="button" onClick={() => set(whole ? value - 1 : Math.floor(value))} disabled={value <= MIN_SERVINGS} aria-label="Fewer servings">
        −
      </button>
      <output aria-live="polite">
        {whole ? label : `about ${label}`} {shown === 1 ? "serving" : "servings"}
      </output>
      <button type="button" onClick={() => set(whole ? value + 1 : Math.ceil(value))} disabled={value >= MAX_SERVINGS} aria-label="More servings">
        +
      </button>
    </div>
  );
}
