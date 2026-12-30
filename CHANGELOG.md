# Changelog

All notable changes to Recipe Scaler are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed
- "1-inch piece ginger" is one piece of ginger, with the length kept as a note. It imported as "-inch piece ginger".
- "For the sauce:" in an ingredient list is a heading. It was imported as an ingredient with no amount, which put it
  on the shopping list.
- "1 (14 oz) can tomatoes" is a can of tomatoes. With the size in front of the unit, the unit became part of the name,
  so it never matched "tomatoes" in the pantry or on the shopping list.
- "1-1/2 cups" is one and a half cups, as many US recipes print it. It was read as a range and imported as 1. Step
  times written that way are right too.
- "1,500 g flour" is fifteen hundred grams. The comma was read as a decimal point, so it imported as 1.5 g.
  "2,5 kg" is still two and a half.
- "1.5 cups flour" imports as 1.5 cups. The "1." was taken for a list number and removed, which left 5 cups.
- Step timers read amounts the way the ingredient lines always have. "Rise for 1 1/2 hours"
  matched at the 2 and timed two hours, and "1½ hours" matched nothing and got no timer at all.
- A unit written as a capital letter is read as a unit. "1 C flour", "2 L water" and
  "500 G sugar" were amounts with no unit, and the letter stayed glued to the ingredient name.
  T and t still mean tablespoon and teaspoon by case, the one pair where case carries meaning.
- Metric amounts no longer round past their own scale. 998 g chose grams and then printed
  "1000 g"; it now reads "1 kg".
- Flour, sugar and butter are weighed whatever the recipe measured them in. Density only
  attached to amounts written in cups, so a recipe written in spoons showed "44 ml of flour".
- The shopping list gives the same answer whichever recipe was added first. A merged ingredient
  took its density from the first recipe only, so the same two recipes produced grams or
  millilitres depending on the order.
- Durations are rounded before being split into hours, so 59.6 minutes is "1 hr" and not
  "60 min". Nothing feeds them a fraction today; the fault was latent.
- The pattern that strips the second half of a range is built from the fractions the parser
  knows. Six of the fifteen were missing, so "1 to 1⅕ cups flour" kept "⅕" in the name.
- The pantry only offers items that matching actually asks for. It listed ingredients with no
  amount, which matching never counts as missing, so ticking them changed nothing.
- "Chopped tomatoes" and "tomatoes" are one pantry item. Pantries already saved are read back
  through the current naming rules, so nothing ticked is stranded by the change.
- "Repeat the last step" repeats the step. Both rules matched and "back" was tried first, so
  the commonest way of asking for a line again moved the recipe backwards.
- A positive amount is never written as zero. Under 0.002 it came out as "0", and reading that
  back dropped the amount and left the "0" in the ingredient's name, so editing a saved recipe
  could corrupt it.
- A restore that the browser refuses to save says so. writeJson swallowed the failure, so a
  restore reported success for recipes that were gone on the next reload.
- A backup cannot restore more recipes than the device will hold. The 2 MB cap bounded the file,
  not the count: four thousand small recipes fit in 400 KB and were all accepted.
- A shared link honours the minimum servings the controls enforce, instead of opening a recipe
  at half a serving the stepper cannot get back from.
- A stored recipe is held to the shape the importer produces, so a backup or a hand-edited
  storage entry cannot carry a recipe with fifty thousand steps.

### Changed
- The substitute patterns are compiled once instead of on every lookup, and the keys are escaped
  into them.

### Security
- next raised from 16.4.3 to 16.4.6, ahead of the usual dependency cooldown, for seven advisories
  against 16.0.0 to 16.4.4: cache disclosure and poisoning across root params and `use cache`
  (GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8, GHSA-rhh4-g77r-r9qj, GHSA-vvgp-ww4w-46vf), an SVG
  rejection bypass in image optimization (GHSA-7qx7-33qx-rqx2), HttpOnly cookie exposure on Edge
  runtime routes (GHSA-f3mh-rxg3-f5g2), and cross-client response injection when self-hosted
  (GHSA-pc58-hwjq-p385). eslint-config-next moves with it.

## [1.2.0] - 2026-10-27

### Added
- Scale to what you have: pick an ingredient, enter how much you have (in any matching unit, or by weight for ingredients measured in cups), and the whole recipe rescales around it, showing about how many servings it makes.
- What can I cook? A new Pantry page where you tick what is in your kitchen. Recipes you can make right now come first, then the closest ones, each showing exactly what is missing with a one-tap add to the shopping list.
- The shopping list moves things already in your pantry into an "Already in your kitchen" section, left out when you copy the list.
- Pantry link in the header and on the home page; the pantry page is in the sitemap and works offline.

### Changed
- The servings stepper shows fractional servings (about 6¼) after scaling to an ingredient, and steps to whole numbers.

### Fixed
- Form fields on the scaling form have clean labels for screen readers, and every button's spoken name includes its visible text.

### Quality
- 166 unit and component tests and 22 end-to-end tests, with accessibility scans of the scaling form and a filled pantry in light and dark themes.

## [1.1.0] - 2026-10-27

### Added
- Hands-free voice control in cook mode: say "next", "back", "repeat", "start timer", "pause timer", or "exit". Uses the browser's built-in Web Speech API, so there is no API key or cost, and the site never stores what you say.
- Steps are read aloud when you move between them or say "repeat".
- Live "Heard" feedback while you speak, and clear messages when the microphone is blocked, missing, silent, or offline.

### Fixed
- Voice commands no longer get ignored in Chrome, which can leave its "still speaking" flag stuck on.
- The service worker test now passes when the site is built under a base path, as on GitHub Pages.
- A timing race in the voice end-to-end tests on slower CI machines.

### Quality
- 135 unit and component tests and 17 end-to-end tests, including spoken commands through a simulated microphone and an accessibility scan of voice mode in light and dark themes.

## [1.0.0] - 2026-10-26

### Added
- Recipe pages with serving-size scaling that keeps amounts readable (1.5 cups shows as 1½ cups).
- US and metric units, with flour, sugar, and butter shown by weight in metric.
- Step-by-step cook mode with timers that keeps the screen awake.
- "Out of it?" ingredient substitutions for common ingredients.
- Shopping list that combines ingredients across recipes, with check-off and copy.
- Saved recipes page and a print-friendly recipe view.
- Offline support: installable on a phone, and opened recipes work without internet.
- Optional Google Analytics 4 events and an A/B test of the cook-mode button, respecting Do Not Track and Global Privacy Control.
- Search by name, cuisine, tag, or ingredient.
- SEO: pre-rendered pages, recipe structured data, canonical URLs, sitemap, and robots.txt.

### Quality
- 92 unit and component tests (Vitest, React Testing Library) and 15 end-to-end tests (Playwright).
- axe-core accessibility checks on every page; Lighthouse CI budgets on every pull request.
- Automatic deploys to GitHub Pages from `main`.

[1.2.0]: https://github.com/Abhirup-code/Recipe_Scaler/releases/tag/v1.2.0
[1.1.0]: https://github.com/Abhirup-code/Recipe_Scaler/releases/tag/v1.1.0
[1.0.0]: https://github.com/Abhirup-code/Recipe_Scaler/releases/tag/v1.0.0
