# Café Imperio architecture

## Scope

The modular application is an extraction of v0.8.4, not a balance or content redesign. The original monolith remains available at `cafe_imperio_barista_balance_v082.html` and is copied byte-for-byte to `legacy/cafe_imperio_barista_balance_v082.html`.

The application has no backend, account system, external runtime assets, or UI framework. Pixel art is still rendered with Canvas 2D and the existing CSS visual language is preserved.

## Runtime flow

```text
entry.ts
  ├─ /lab/barista + DEV → lab/main.ts
  └─ production/other routes → main.ts
main.ts
  ├─ Game + typed GameState
  ├─ SaveManager + localStorage adapter
  ├─ UIManager + WorkshopUI + InputManager
  ├─ CafeRenderer + BrewRenderer
  └─ GameLoop
       ├─ game.update(deltaTime)
       ├─ renderer.update/render()
       ├─ workshop.updateFrame(now)
       └─ periodic UI refresh and automatic save
```

`Game` owns a runtime-only `FinancialReportingSystem`. The game loop advances simulation and reporting together only while the active game is visible; the system publishes the last fully completed 30-second period and is reset when a slot is loaded or a new game starts. Its transaction journal is not part of `GameState` or any save envelope.

`GameState` contains durable gameplay state. Temporary workshop state is owned by `BaristaMinigame`; focus mode, slot dialogs, toast messages, and Canvas visitor positions remain UI/runtime state and are never serialized.

Build metadata is injected from the canonical `package.json` version and the `VITE_COMMIT_SHA` environment value. Production builds disable source maps and are validated to contain only compiled application artifacts; the development-only Lab branch is removed by the Vite production build.

The simulation does not import DOM or Canvas modules. Systems modify the typed state and publish small events such as toasts, sound cues, session completion, and visitor effects. Rendering and UI subscribe to those events.

## Barista Lab isolation

`src/lab/` is a development-only testing environment. `src/entry.ts` checks both the pathname and `import.meta.env.DEV` before importing `lab/main.ts`; production builds tree-shake the lab branch and emit only the normal application bundle.

Barista Lab creates a `BaristaLabEngine`, which owns an in-memory `BaristaMinigame` session and never constructs `Game`, `SaveManager`, or the production `GameState`. Simulated payout calls the existing `deliver` formula against a temporary fresh state, so production money, reputation, finance entries, mastery, slots, and localStorage remain untouched.

The lab records a complete timeline per attempt: seed, initial drink/customization/tuning, monotonic start/end timestamps, frame timestamps, and ordered input actions. Replay creates a fresh seeded engine and applies the same timeline. Manual history is capped at ten attempts per recipe; the latest automated batch is stored separately and labeled as agent data rather than human performance.

Tuning is injected into `BaristaMinigame` with identity defaults. Band width, drift, penalty, time limit, and optional layer count affect only lab sessions when overridden. The default path uses the original balance and preparation formulas.

## Module responsibilities

### Core and data

- `src/core/types.ts` defines branches, drinks, staff, orders, jobs, finance, saved envelopes, and dependency interfaces.
- `src/core/GameState.ts` creates fresh state and provides shared numeric helpers.
- `src/core/Game.ts` coordinates systems and exposes gameplay actions such as hiring, serving, branch selection, and manual preparation.
- `src/core/GameLoop.ts` separates elapsed-time updates from rendering.
- `src/core/EventBus.ts` provides typed UI/runtime notifications.
- `src/data/branches.ts`, `recipes.ts`, and `balance.ts` contain extracted v0.8.2 constants. Balance changes should be made there only after a dedicated balance review.

### Simulation systems

- `EconomySystem.ts`: demand, prices, ingredient cost, wages, rent, preparation time, capacity, financial windows, and offline-net estimates.
- `FinancialReportingSystem.ts`: runtime-only 30-second operating reports and one-time transaction classification; it is never serialized into `GameState`.
- `CustomerSystem.ts`: weighted drink choice, queueing, customization requests, delivery, abandonment, and customer cost.
- `StaffSystem.ts`: hiring, training, dismissal, severance, and staff eligibility checks.
- `ReputationSystem.ts`: rating changes and capped word-of-mouth growth.
- `ProgressionSystem.ts`: upgrades, recipes, branches, and missions.
- `EventSystem.ts`: timed market and rain events.

These modules are state-oriented and deterministic when supplied with a deterministic `RandomSource` and `TimeSource`.

### Barista engine

`src/barista/BaristaMinigame.ts` owns the temporary manual session. It delegates to:

- `RecipeSystem.ts` for layers and customizations.
- `PourEngine.ts` for bottle selection, flow, stability, and pause behavior.
- `NeedleEngine.ts` for the moving finishing gauge.
- `GradingSystem.ts` for the original quality thresholds.
- `MasterySystem.ts` for history and display labels.

The six existing tiers remain unchanged: Espresso uses one extraction needle phase; Latte uses extraction followed by milk texturing; Cappuccino, Mocha, Cold Brew, and Matcha Latte use their original layer plans followed by two recipe-specific needle phases. Needle targets are initialized independently from the injected random source and clock. For multi-phase drinks, needle quality contributions are averaged rather than summed, preserving the original per-finish balance while recording each phase for Lab analysis.

### Rendering and UI

- `CafeRenderer.ts` draws the café, queue, staff, weather, machines, and visitor effects.
- `CharacterRenderer.ts` contains the procedural pixel characters and plants.
- `BrewRenderer.ts` draws the pixel cup and active layer target.
- `AnimationSystem.ts` owns render time.
- `UIManager.ts` renders the existing DOM panels and labels.
- `WorkshopUI.ts` renders the barista session and desktop focus mode.
- `InputManager.ts` is the single keyboard, pointer, touch, blur, and focus-loss boundary.
- `SlotSelectionUI.ts` owns the three-slot dialog, confirmation dialog, import, and export actions.
- `src/lab/LabEngine.ts` owns isolated manual attempts, action timelines, deterministic replay, automated simulation, and separated result history.
- `src/lab/LabUI.ts`, `template.ts`, and `styles.css` render the `/lab/barista` development workstation and bind the same keyboard, pointer, touch, and focus-loss interactions used by the production workshop.
- `src/lab/Statistics.ts`, `Export.ts`, and `Economy.ts` summarize attempts, serialize JSON/CSV, and calculate payout through production formulas on temporary state.

The Space key path calls `preventDefault()` for the initial keydown, repeated keydowns, and matching keyup while a manual session is active. A blur event terminates a pour so a held key cannot remain stuck after switching applications.

## Save architecture

`SaveManager` writes one envelope per slot using the existing keys:

```text
cafe_imperio_slot_v082_1
cafe_imperio_slot_v082_2
cafe_imperio_slot_v082_3
```

The envelope remains:

```json
{
  "format": "cafe-imperio-save",
  "schemaVersion": 1,
  "gameVersion": "0.8.3",
  "exportedAt": "...",
  "slot": { "number": 1, "name": "Slot 1" },
  "state": {}
}
```

`SaveValidator` rejects malformed JSON, unsupported schema versions, invalid branch counts, and invalid numeric structures before state replacement. `normalizeState` preserves compatible employees, orders, branches, recipes, mastery, and progression while resetting the same transient finance/event/cooldown fields as the prototype.

`SaveMigration` copies v0.8, v0.7, v0.6, and v0.5-compatible keys into the v0.8.2 namespace without deleting or mutating the originals. Import replacement is confirmed before writing. Active manual orders are reinserted into the queue in the saved clone so automatic saves do not lose them.

`localStorage` is scoped to the browser origin. A different domain, port, or `file:` origin cannot directly read the old storage; JSON export/import is the portable migration path.

## Adding a recipe

1. Add the drink definition to `src/data/recipes.ts` in the same order as the legacy drink index.
2. Add its layer plan to `pourRecipes` and its difficulty entry to `brewConfig` if it uses layers.
3. Add the corresponding icon/color entry to `brewIngredients` when needed.
4. Add its unlock value and any required UI copy without changing existing indices.
5. Add unit coverage for its plan, grading tier, customization behavior, and save normalization.

Existing save arrays are index-based, so reordering drinks is a compatibility-breaking change and requires an explicit migration.

## Adding a system

Keep durable values in `GameState`, put formulas or transitions in a focused `src/systems` module, and call the system from `Game.update`. The system must not query DOM elements or Canvas. Use `GameEvents` for UI feedback and inject randomness/time where deterministic tests need it.

## Adjusting balance safely

Balance values are centralized in `src/data/branches.ts`, `recipes.ts`, and `balance.ts`. Change one group at a time, add or update deterministic tests, run `npm run typecheck`, `npm test`, and `npm run build`, then compare against the legacy HTML. Do not change save schema or array indices as part of a balance adjustment.

## Verification

The repository provides:

```bash
npm run typecheck
npm run build
npm test
npm run test:e2e
```

Playwright requires its browser artifact to be installed in a fresh environment with `npx playwright install chromium`.
