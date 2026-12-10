# Contributing to FreePoE

Thank you for helping build a free, open-source Path of Exile 2 data platform and wiki!

## Golden Rules

1. **Never hand-edit `data/generated/`**
   Files under `data/generated/<patch>/` are produced deterministically by `@freepoe/importers` from the pinned upstream snapshot in `sources.lock.json`. CI runs `pnpm data:import:check` and will reject any PR that hand-edits generated files.
2. **Never copy text from other wikis**
   Do **not** copy or paste descriptions, mechanics explanations, or trivia from `poe2wiki.net`, `poewiki.net`, `poe2db.tw`, or any CC-BY-SA / proprietary site. All community prose in `content/` must be original work so it can be dedicated under CC0 1.0 (see [DATA_LICENSE](DATA_LICENSE)).
3. **Never bundle copyrighted art or fonts**
   Do not commit GGG item frame images, skill icons, or proprietary fonts to this repository.

## Where to Make Changes

| What you want to do | Where to edit |
| :--- | :--- |
| Write a mechanics article or guide | `content/articles/<slug>.md` |
| Add community notes / interactions to a game entity | `content/notes/<type>/<safe-id>.md` |
| Correct a bug or edge case in imported game data | `overrides/<type>/<safe-id>.yaml` (must include `expected` upstream value) |
| Update to a new PoE 2 game patch | Update `sources.lock.json` and run `pnpm import` |
| Improve schemas, importer, or compiler | `packages/schema`, `packages/importers`, `packages/compiler` |

## Writing an Override

Every override patch must declare:
- `targetId`: the entity's canonical PoE 2 internal ID (never a display name or slug)
- `reason`: why the override exists
- `patches`: explicit operations (`set`, `array.replace`, `array.append`, `array.patchByKey`, `array.removeByKey`)
- `expected`: the exact upstream value being replaced. If a future PoE 2 patch changes that upstream value, CI will flag the override as **stale** so it can be reviewed or removed instead of silently applying outdated data.

## Local Verification

Before opening a PR, run:

```bash
pnpm typecheck
pnpm test
pnpm validate
pnpm build:data
```
