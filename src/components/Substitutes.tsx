"use client";

import { useId, useState } from "react";
import { track } from "@/lib/analytics";
import { curatedProvider, type Substitution, type SubstitutionContext, type SubstitutionProvider } from "@/lib/substitutions";

/** "Out of it?" button that shows substitutes for one ingredient. */
export function Substitutes({
  ingredient,
  context,
  provider = curatedProvider,
}: {
  ingredient: string;
  context: SubstitutionContext;
  provider?: SubstitutionProvider;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Substitution[] | null>(null);
  const [failed, setFailed] = useState(false);
  const panelId = useId();

  /**
   * The curated provider cannot fail, but the interface is async so that an AI-backed one
   * behind a server route can replace it, and that one can. Without a catch the rejection went
   * unhandled, items stayed null, and the panel sat on "Finding substitutes…" for as long as it
   * was open, with nothing to retry and nothing to read.
   */
  async function load() {
    setFailed(false);
    try {
      setItems(await provider.suggest(ingredient, context));
    } catch {
      setFailed(true);
    }
  }

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) track("view_substitutes", { ingredient });
    if (next && items === null) await load();
  }

  return (
    <>
      <button type="button" className="link-button" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        Out of it?
      </button>
      {open && (
        <div id={panelId} className="subs" role="region" aria-label={`Substitutes for ${ingredient}`}>
          {failed ? (
            <p role="alert">
              Could not load substitutes.{" "}
              <button type="button" className="link-button" onClick={load}>
                Try again
              </button>
            </p>
          ) : items === null ? (
            <p>Finding substitutes…</p>
          ) : items.length === 0 ? (
            <p>No reliable substitute for this one.</p>
          ) : (
            <ul>
              {items.map((s) => (
                <li key={s.use}>
                  {s.use}
                  {s.note && <span className="muted"> {s.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
