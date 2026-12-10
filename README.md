# FreePoE

A free, open-source **Path of Exile 2 (PoE 2)** structured game-data platform and community wiki built for **tool developers** (build planners, overlays, trade tools, loot filter generators, bots) and **players**.

## Why FreePoE Exists

FreePoE **builds on top of** existing community game-file extractors—specifically [`repoe-fork/poe2`](https://github.com/repoe-fork/poe2) (which itself builds on [`poe-tool-dev/dat-schema`](https://github.com/poe-tool-dev/dat-schema) and `pathofexile-dat`)—rather than duplicating GGPK/dat extraction.

What FreePoE adds on top for PoE 2 tool authors:

1. **Single-file SQLite database (`freepoe.sqlite`) with FTS5 full-text search** and normalized relational tables — query items, mods, stats, gems, augments, ascendancies, and the full passive skill tree graph immediately from Python, Rust, C#, Go, Lua, or Node without parsing hundreds of megabytes of raw JSON into memory.
2. **Bit-for-bit reproducible, SHA-256-checksummed releases** (`SOURCE_DATE_EPOCH`, `gzip -n`, sorted SQLite inserts + `VACUUM`) with permanent patch release history so tools can pin exact game versions.
3. **Strict Zod 4 + JSON Schema (Draft 2020-12) contracts** keyed by **PoE 2's real internal game IDs** (`Metadata/Items/...`, mod IDs, stat IDs, passive hashes) so datasets join cleanly with Path of Building 2 and other tools.
4. **First-class `stats` & `stat_descriptions`** (human-readable text is derived output) and a **complete passive tree graph** (`passive_groups`, `passive_nodes`, `passive_edges`, orbit constants, class roots).
5. **Automated patch-to-patch changelogs** ("What changed between `0.5.5.9` and `0.5.5.10`?"), **stale-checked overrides**, and **separated community wiki prose** (`content/`) that never conflicts with game-patch imports.

## Quickstart for PoE 2 Tool Developers

Download `freepoe.sqlite` (or `freepoe-all.json.gz` + `manifest.json`) from GitHub Releases and query directly:

### SQLite CLI
```bash
# Count entities by type
sqlite3 freepoe.sqlite "SELECT type, count(*) FROM entities GROUP BY type;"

# Instant offline FTS5 full-text search (BM25 ranked)
sqlite3 freepoe.sqlite "
  SELECT type, id, name, summary
  FROM entities_fts
  WHERE entities_fts MATCH 'lightning'
  ORDER BY bm25(entities_fts)
  LIMIT 10;
"

# Inspect passive tree neighbors for a node
sqlite3 freepoe.sqlite "
  SELECT n2.hash, n2.name, n2.node_type
  FROM passive_edges e
  JOIN passive_nodes n2 ON n2.hash = e.to_hash
  WHERE e.from_hash = 50459;
"
```

### Python (Zero External Dependencies)
```python
import sqlite3, json

con = sqlite3.connect("freepoe.sqlite")
rows = con.execute(
    "SELECT id, name, stats_json, derived_text_json FROM modifiers WHERE domain = 'item' LIMIT 5"
).fetchall()
for mod_id, name, stats_json, text_json in rows:
    print(mod_id, name, json.loads(text_json))
```

## Architecture & Repository Layout

```
FreePoE/
├── sources.lock.json          # Pinned upstream repoe-fork/poe2 commit & PoE 2 patch
├── data/generated/<patch>/    # CI-verified generated data (NEVER hand-edit)
├── overrides/                 # Human-maintained patches with stale-override checks
├── content/                   # Original community wiki articles & entity notes (CC0)
├── changelogs/                # Auto-generated patch-to-patch changelogs
├── packages/
│   ├── schema/                # @freepoe/schema — Zod 4 schemas + Draft 2020-12 JSON Schema
│   ├── importers/             # @freepoe/importers — RePoE2Importer + patch differ
│   └── compiler/              # @freepoe/compiler — overrides, stat renderer, SQLite + JSON emitters
└── tests/                     # Unit, determinism, and real two-patch regression tests
```

## Development Commands

```bash
pnpm install
pnpm build:packages
pnpm typecheck
pnpm test
pnpm data:import --source /path/to/repoe2/data
pnpm data:import:check --source /path/to/repoe2/data
pnpm validate
SOURCE_DATE_EPOCH=$(git log -1 --format=%ct) pnpm build:data
```

## Licensing & Disclaimer

- **Source code**: [MIT License](LICENSE)
- **Original FreePoE contributions** (schemas, compiled structure, original prose in `content/`): [CC0 1.0 Universal](DATA_LICENSE)
- **Grinding Gear Games IP**: CC0 does **not** apply to Path of Exile 2 game data, internal identifiers, strings, or trademarks, which belong to Grinding Gear Games Limited. FreePoE is an unofficial, fan-made open-source project and is not affiliated with or endorsed by Grinding Gear Games.
