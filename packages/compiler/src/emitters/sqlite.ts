import fs from "node:fs";
import path from "node:path";
import type {
  Ascendancy,
  Augment,
  BaseItem,
  Buff,
  CharacterClass,
  CostType,
  FlavourText,
  GrantedEffect,
  ItemClass,
  Keyword,
  Modifier,
  MonsterLevelStat,
  PassiveTree,
  ReleaseFileEntry,
  SkillGem,
  SourcesLock,
  Stat,
  StatDescription,
  Tag,
  UniqueItem,
  WikiArticle,
  WorldArea,
} from "@freepoe/schema";
import Database from "better-sqlite3";
import { canonicalJson, sha256Buffer, type CompiledEntityRow, type EntityLink } from "./json.js";

export interface SqliteEmitInput {
  outPath: string;
  lock: SourcesLock;
  releaseVersion: string;
  sourceDateEpoch: number;
  entities: CompiledEntityRow[];
  links: EntityLink[];
  itemClasses: ItemClass[];
  tags: Tag[];
  stats: Stat[];
  statDescriptions: StatDescription[];
  baseItems: BaseItem[];
  augments: Augment[];
  modifiers: Modifier[];
  skillGems: SkillGem[];
  grantedEffects: GrantedEffect[];
  uniqueItems: UniqueItem[];
  characterClasses: CharacterClass[];
  ascendancies: Ascendancy[];
  passiveTree: PassiveTree;
  additionalTrees: PassiveTree[];
  worldAreas: WorldArea[];
  buffs: Buff[];
  keywords: Keyword[];
  flavourTexts: FlavourText[];
  costTypes: CostType[];
  monsterLevelStats: MonsterLevelStat[];
  wikiArticles: WikiArticle[];
}

export function emitSqliteDatabase(input: SqliteEmitInput): ReleaseFileEntry {
  fs.mkdirSync(path.dirname(input.outPath), { recursive: true });
  if (fs.existsSync(input.outPath)) {
    fs.unlinkSync(input.outPath);
  }

  const db = new Database(input.outPath);
  try {
    db.pragma("page_size = 4096");
    db.pragma("journal_mode = DELETE");
    db.pragma("synchronous = OFF");
    db.pragma("foreign_keys = OFF");

    db.exec(`
      CREATE TABLE metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE entities (
        type TEXT NOT NULL,
        id TEXT NOT NULL,
        slug TEXT NOT NULL,
        name TEXT NOT NULL,
        summary TEXT NOT NULL,
        derived_text TEXT NOT NULL,
        note_md TEXT NOT NULL,
        data_json TEXT NOT NULL,
        PRIMARY KEY (type, id)
      );

      CREATE TABLE entity_tags (
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        tag TEXT NOT NULL,
        PRIMARY KEY (entity_type, entity_id, tag)
      );

      CREATE TABLE entity_links (
        source_type TEXT NOT NULL,
        source_id TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        relation TEXT NOT NULL,
        PRIMARY KEY (source_type, source_id, target_type, target_id, relation)
      );

      CREATE TABLE item_classes (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category_id TEXT
      );

      CREATE TABLE tags (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        used_in_crafting INTEGER NOT NULL
      );

      CREATE TABLE stats (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        files_json TEXT NOT NULL
      );

      CREATE TABLE stat_descriptions (
        id TEXT PRIMARY KEY,
        source_file TEXT NOT NULL,
        hidden INTEGER NOT NULL,
        stat_ids_json TEXT NOT NULL,
        english_json TEXT NOT NULL
      );

      CREATE TABLE base_items (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        item_class TEXT NOT NULL,
        domain TEXT NOT NULL,
        drop_level INTEGER NOT NULL,
        inventory_width INTEGER NOT NULL,
        inventory_height INTEGER NOT NULL,
        release_state TEXT,
        implicits_json TEXT NOT NULL,
        requirements_json TEXT,
        properties_json TEXT NOT NULL
      );

      CREATE TABLE augments (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        base_item_id TEXT NOT NULL,
        effects_json TEXT NOT NULL
      );

      CREATE TABLE modifiers (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        domain TEXT NOT NULL,
        generation_type TEXT NOT NULL,
        mod_type TEXT NOT NULL,
        required_level INTEGER NOT NULL,
        is_essence_only INTEGER NOT NULL,
        stats_json TEXT NOT NULL,
        derived_text_json TEXT NOT NULL
      );

      CREATE TABLE skill_gems (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        base_item_id TEXT NOT NULL,
        color TEXT NOT NULL,
        gem_type TEXT NOT NULL,
        crafting_level INTEGER NOT NULL,
        grants_skills_json TEXT NOT NULL,
        recommended_supports_json TEXT NOT NULL
      );

      CREATE TABLE granted_effects (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        is_support INTEGER NOT NULL,
        cast_time INTEGER,
        static_stats_json TEXT NOT NULL,
        per_level_json TEXT NOT NULL
      );

      CREATE TABLE unique_items (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        item_class TEXT NOT NULL,
        inventory_width INTEGER NOT NULL,
        inventory_height INTEGER NOT NULL,
        is_alternate_art INTEGER NOT NULL,
        base_version TEXT,
        renamed_version TEXT,
        base_item_name TEXT,
        base_item_id TEXT,
        league TEXT,
        source TEXT,
        variants_json TEXT NOT NULL,
        implicits_json TEXT NOT NULL,
        explicits_json TEXT NOT NULL
      );

      CREATE TABLE character_classes (
        id TEXT PRIMARY KEY,
        integer_id INTEGER NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        base_stats_json TEXT NOT NULL
      );

      CREATE TABLE ascendancies (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        class_number INTEGER NOT NULL,
        character_id TEXT,
        disabled INTEGER NOT NULL,
        flavour_text TEXT NOT NULL
      );

      CREATE TABLE passive_groups (
        id INTEGER PRIMARY KEY,
        x REAL NOT NULL,
        y REAL NOT NULL,
        flag INTEGER NOT NULL,
        node_hashes_json TEXT NOT NULL
      );

      CREATE TABLE passive_nodes (
        id TEXT PRIMARY KEY,
        hash INTEGER NOT NULL UNIQUE,
        game_id TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        node_type TEXT NOT NULL,
        group_id INTEGER,
        orbit INTEGER,
        orbit_index INTEGER,
        ascendancy_id TEXT,
        stats_json TEXT NOT NULL,
        derived_text_json TEXT NOT NULL
      );

      CREATE TABLE passive_edges (
        from_hash INTEGER NOT NULL,
        to_hash INTEGER NOT NULL,
        spline INTEGER,
        PRIMARY KEY (from_hash, to_hash)
      );

      CREATE TABLE additional_tree_nodes (
        id TEXT PRIMARY KEY,
        tree_id TEXT NOT NULL,
        hash INTEGER NOT NULL,
        game_id TEXT NOT NULL,
        slug TEXT NOT NULL,
        name TEXT NOT NULL,
        node_type TEXT NOT NULL,
        stats_json TEXT NOT NULL,
        derived_text_json TEXT NOT NULL
      );

      CREATE TABLE world_areas (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        act INTEGER NOT NULL,
        area_level INTEGER NOT NULL,
        is_town INTEGER NOT NULL,
        has_waypoint INTEGER NOT NULL,
        parent_town TEXT,
        connections_json TEXT NOT NULL,
        bosses_json TEXT NOT NULL,
        tags_json TEXT NOT NULL
      );

      CREATE TABLE buffs (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT,
        description TEXT NOT NULL,
        invisible INTEGER NOT NULL,
        removable INTEGER NOT NULL,
        stack_limit INTEGER,
        stats_json TEXT NOT NULL
      );

      CREATE TABLE keywords (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        term TEXT NOT NULL,
        definition TEXT NOT NULL
      );

      CREATE TABLE flavour_texts (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        text TEXT NOT NULL
      );

      CREATE TABLE cost_types (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        format_text TEXT NOT NULL,
        stat_id TEXT
      );

      CREATE TABLE monster_level_stats (
        level INTEGER PRIMARY KEY,
        life REAL NOT NULL,
        ally_life REAL NOT NULL,
        armour REAL NOT NULL,
        evasion REAL NOT NULL,
        accuracy REAL NOT NULL,
        experience REAL NOT NULL,
        physical_damage REAL NOT NULL
      );

      CREATE TABLE wiki_articles (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        summary TEXT NOT NULL,
        body_md TEXT NOT NULL,
        source_path TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE entities_fts USING fts5(
        type,
        id,
        slug,
        name,
        summary,
        derived_text,
        note_md,
        tags,
        tokenize='porter unicode61'
      );
    `);

    const insertAll = db.transaction(() => {
      // Metadata (sorted keys, SOURCE_DATE_EPOCH timestamp)
      const metaEntries: Array<[string, string]> = [
        ["built_at", new Date(input.sourceDateEpoch * 1000).toISOString()],
        ["game_patch", input.lock.upstream.patch],
        ["passive_tree_orbit_radii", JSON.stringify(input.passiveTree.orbitRadii)],
        ["passive_tree_roots", JSON.stringify(input.passiveTree.roots)],
        ["passive_tree_skills_per_orbit", JSON.stringify(input.passiveTree.skillsPerOrbit)],
        ["release_version", input.releaseVersion],
        ["schema_version", input.lock.schemaVersion],
        ["source_date_epoch", String(input.sourceDateEpoch)],
        ["upstream_commit", input.lock.upstream.commit],
        ["upstream_provider", input.lock.upstream.provider],
      ];
      const insMeta = db.prepare("INSERT INTO metadata (key, value) VALUES (?, ?)");
      for (const [k, v] of metaEntries) insMeta.run(k, v);

      // Master entities + tags + FTS5 (strictly sorted by type, id)
      const sortedEntities = [...input.entities].sort((a, b) =>
        a.type !== b.type ? (a.type < b.type ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
      );
      const insEntity = db.prepare(
        "INSERT INTO entities (type, id, slug, name, summary, derived_text, note_md, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      );
      const insTag = db.prepare(
        "INSERT OR IGNORE INTO entity_tags (entity_type, entity_id, tag) VALUES (?, ?, ?)"
      );
      const insFts = db.prepare(
        "INSERT INTO entities_fts (type, id, slug, name, summary, derived_text, note_md, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const e of sortedEntities) {
        insEntity.run(
          e.type,
          e.id,
          e.slug,
          e.name,
          e.summary,
          e.derivedText,
          e.noteMd,
          canonicalJson(e.data, false).trimEnd()
        );
        for (const t of [...e.tags].sort()) {
          insTag.run(e.type, e.id, t);
        }
        insFts.run(e.type, e.id, e.slug, e.name, e.summary, e.derivedText, e.noteMd, [...e.tags].sort().join(" "));
      }

      // Links
      const sortedLinks = [...input.links].sort(
        (a, b) =>
          (a.sourceType < b.sourceType ? -1 : a.sourceType > b.sourceType ? 1 : 0) ||
          (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0) ||
          (a.targetType < b.targetType ? -1 : a.targetType > b.targetType ? 1 : 0) ||
          (a.targetId < b.targetId ? -1 : a.targetId > b.targetId ? 1 : 0) ||
          (a.relation < b.relation ? -1 : a.relation > b.relation ? 1 : 0)
      );
      const insLink = db.prepare(
        "INSERT OR IGNORE INTO entity_links (source_type, source_id, target_type, target_id, relation) VALUES (?, ?, ?, ?, ?)"
      );
      for (const l of sortedLinks) {
        insLink.run(l.sourceType, l.sourceId, l.targetType, l.targetId, l.relation);
      }

      // Normalized tables (all sorted by primary key)
      const insIC = db.prepare("INSERT INTO item_classes (id, slug, name, category_id) VALUES (?, ?, ?, ?)");
      for (const x of [...input.itemClasses].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insIC.run(x.id, x.slug, x.name, x.categoryId ?? null);
      }

      const insT = db.prepare("INSERT INTO tags (id, slug, name, used_in_crafting) VALUES (?, ?, ?, ?)");
      for (const x of [...input.tags].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insT.run(x.id, x.slug, x.name, x.usedInCrafting ? 1 : 0);
      }

      const insS = db.prepare("INSERT INTO stats (id, slug, files_json) VALUES (?, ?, ?)");
      for (const x of [...input.stats].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insS.run(x.id, x.slug, JSON.stringify(x.files));
      }

      const insSD = db.prepare(
        "INSERT INTO stat_descriptions (id, source_file, hidden, stat_ids_json, english_json) VALUES (?, ?, ?, ?, ?)"
      );
      for (const x of [...input.statDescriptions].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insSD.run(
          x.id,
          x.sourceFile,
          x.hidden ? 1 : 0,
          JSON.stringify(x.statIds),
          canonicalJson(x.english, false).trimEnd()
        );
      }

      const insBI = db.prepare(
        "INSERT INTO base_items (id, slug, name, item_class, domain, drop_level, inventory_width, inventory_height, release_state, implicits_json, requirements_json, properties_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const x of [...input.baseItems].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insBI.run(
          x.id,
          x.slug,
          x.name,
          x.itemClass,
          x.domain,
          x.dropLevel,
          x.inventoryWidth,
          x.inventoryHeight,
          x.releaseState ?? null,
          JSON.stringify(x.implicits),
          x.requirements ? canonicalJson(x.requirements, false).trimEnd() : null,
          canonicalJson(x.properties, false).trimEnd()
        );
      }

      const insAug = db.prepare(
        "INSERT INTO augments (id, slug, name, base_item_id, effects_json) VALUES (?, ?, ?, ?, ?)"
      );
      for (const x of [...input.augments].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insAug.run(x.id, x.slug, x.name, x.baseItemId, canonicalJson(x.effects, false).trimEnd());
      }

      const insMod = db.prepare(
        "INSERT INTO modifiers (id, slug, name, domain, generation_type, mod_type, required_level, is_essence_only, stats_json, derived_text_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const x of [...input.modifiers].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insMod.run(
          x.id,
          x.slug,
          x.name,
          x.domain,
          x.generationType,
          x.type,
          x.requiredLevel,
          x.isEssenceOnly ? 1 : 0,
          canonicalJson(x.stats, false).trimEnd(),
          JSON.stringify(x.derivedText ?? [])
        );
      }

      const insGem = db.prepare(
        "INSERT INTO skill_gems (id, slug, name, base_item_id, color, gem_type, crafting_level, grants_skills_json, recommended_supports_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const x of [...input.skillGems].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insGem.run(
          x.id,
          x.slug,
          x.name,
          x.baseItemId,
          x.color,
          x.gemType,
          x.craftingLevel,
          JSON.stringify(x.grantsSkills),
          JSON.stringify(x.recommendedSupports)
        );
      }

      const insGE = db.prepare(
        "INSERT INTO granted_effects (id, slug, name, is_support, cast_time, static_stats_json, per_level_json) VALUES (?, ?, ?, ?, ?, ?, ?)"
      );
      for (const x of [...input.grantedEffects].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insGE.run(
          x.id,
          x.slug,
          x.name,
          x.isSupport ? 1 : 0,
          x.castTime ?? null,
          canonicalJson(x.staticStats, false).trimEnd(),
          canonicalJson(x.perLevel, false).trimEnd()
        );
      }

      const insU = db.prepare(
        "INSERT INTO unique_items (id, slug, name, item_class, inventory_width, inventory_height, is_alternate_art, base_version, renamed_version, base_item_name, base_item_id, league, source, variants_json, implicits_json, explicits_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const x of [...input.uniqueItems].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insU.run(
          x.id,
          x.slug,
          x.name,
          x.itemClass,
          x.inventoryWidth,
          x.inventoryHeight,
          x.isAlternateArt ? 1 : 0,
          x.baseVersion ?? null,
          x.renamedVersion ?? null,
          x.baseItemName ?? null,
          x.baseItemId ?? null,
          x.league ?? null,
          x.source ?? null,
          JSON.stringify(x.variants ?? []),
          JSON.stringify(x.implicits ?? []),
          JSON.stringify(x.explicits ?? [])
        );
      }

      const insChar = db.prepare(
        "INSERT INTO character_classes (id, integer_id, slug, name, description, base_stats_json) VALUES (?, ?, ?, ?, ?, ?)"
      );
      for (const x of [...input.characterClasses].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insChar.run(x.id, x.integerId, x.slug, x.name, x.description, canonicalJson(x.baseStats, false).trimEnd());
      }

      const insAsc = db.prepare(
        "INSERT INTO ascendancies (id, slug, name, class_number, character_id, disabled, flavour_text) VALUES (?, ?, ?, ?, ?, ?, ?)"
      );
      for (const x of [...input.ascendancies].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        insAsc.run(x.id, x.slug, x.name, x.classNumber, x.characterId ?? null, x.disabled ? 1 : 0, x.flavourText);
      }

      const insPG = db.prepare(
        "INSERT INTO passive_groups (id, x, y, flag, node_hashes_json) VALUES (?, ?, ?, ?, ?)"
      );
      for (const g of [...input.passiveTree.groups].sort((a, b) => a.id - b.id)) {
        insPG.run(g.id, g.x, g.y, g.flag, JSON.stringify(g.nodeHashes));
      }

      const insPN = db.prepare(
        "INSERT INTO passive_nodes (id, hash, game_id, slug, name, node_type, group_id, orbit, orbit_index, ascendancy_id, stats_json, derived_text_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const n of [...input.passiveTree.nodes].sort((a, b) => a.hash - b.hash)) {
        insPN.run(
          n.id,
          n.hash,
          n.gameId,
          n.slug,
          n.name,
          n.nodeType,
          n.groupId,
          n.orbit,
          n.orbitIndex,
          n.ascendancyId ?? null,
          canonicalJson(n.stats, false).trimEnd(),
          JSON.stringify(n.derivedText ?? [])
        );
      }

      const insPE = db.prepare("INSERT OR IGNORE INTO passive_edges (from_hash, to_hash, spline) VALUES (?, ?, ?)");
      for (const e of [...input.passiveTree.edges].sort((a, b) => a.fromHash - b.fromHash || a.toHash - b.toHash)) {
        insPE.run(e.fromHash, e.toHash, e.spline ?? null);
      }

      const insATN = db.prepare(
        "INSERT INTO additional_tree_nodes (id, tree_id, hash, game_id, slug, name, node_type, stats_json, derived_text_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const tree of [...input.additionalTrees].sort((a, b) => (a.treeId < b.treeId ? -1 : 1))) {
        for (const n of [...tree.nodes].sort((a, b) => (a.id < b.id ? -1 : 1))) {
          insATN.run(
            n.id,
            tree.treeId,
            n.hash,
            n.gameId,
            n.slug,
            n.name,
            n.nodeType,
            canonicalJson(n.stats, false).trimEnd(),
            JSON.stringify(n.derivedText ?? [])
          );
        }
      }

      const insArea = db.prepare(
        "INSERT INTO world_areas (id, slug, name, act, area_level, is_town, has_waypoint, parent_town, connections_json, bosses_json, tags_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const a of [...input.worldAreas].sort((x, y) => (x.id < y.id ? -1 : 1))) {
        insArea.run(
          a.id,
          a.slug,
          a.name,
          a.act,
          a.areaLevel,
          a.isTown ? 1 : 0,
          a.hasWaypoint ? 1 : 0,
          a.parentTown ?? null,
          JSON.stringify(a.connections),
          JSON.stringify(a.bosses),
          JSON.stringify(a.tags)
        );
      }

      const insBuff = db.prepare(
        "INSERT INTO buffs (id, slug, name, category, description, invisible, removable, stack_limit, stats_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const b of [...input.buffs].sort((x, y) => (x.id < y.id ? -1 : 1))) {
        insBuff.run(
          b.id,
          b.slug,
          b.name,
          b.category ?? null,
          b.description,
          b.invisible ? 1 : 0,
          b.removable ? 1 : 0,
          b.stackLimit ?? null,
          JSON.stringify(b.stats)
        );
      }

      const insKw = db.prepare("INSERT INTO keywords (id, slug, term, definition) VALUES (?, ?, ?, ?)");
      for (const k of [...input.keywords].sort((x, y) => (x.id < y.id ? -1 : 1))) {
        insKw.run(k.id, k.slug, k.term, k.definition);
      }

      const insFlav = db.prepare("INSERT INTO flavour_texts (id, slug, text) VALUES (?, ?, ?)");
      for (const f of [...input.flavourTexts].sort((x, y) => (x.id < y.id ? -1 : 1))) {
        insFlav.run(f.id, f.slug, f.text);
      }

      const insCost = db.prepare("INSERT INTO cost_types (id, slug, format_text, stat_id) VALUES (?, ?, ?, ?)");
      for (const c of [...input.costTypes].sort((x, y) => (x.id < y.id ? -1 : 1))) {
        insCost.run(c.id, c.slug, c.formatText, c.statId ?? null);
      }

      const insMLS = db.prepare(
        "INSERT INTO monster_level_stats (level, life, ally_life, armour, evasion, accuracy, experience, physical_damage) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const m of [...input.monsterLevelStats].sort((x, y) => x.level - y.level)) {
        insMLS.run(m.level, m.life, m.allyLife, m.armour, m.evasion, m.accuracy, m.experience, m.physicalDamage);
      }

      const insWA = db.prepare(
        "INSERT INTO wiki_articles (id, slug, title, category, summary, body_md, source_path) VALUES (?, ?, ?, ?, ?, ?, ?)"
      );
      for (const a of [...input.wikiArticles].sort((x, y) => (x.id < y.id ? -1 : 1))) {
        insWA.run(a.id, a.slug, a.title, a.category, a.summary, a.bodyMarkdown, a.sourcePath);
      }
    });

    insertAll();

    db.exec(`
      CREATE INDEX idx_entities_slug ON entities(type, slug);
      CREATE INDEX idx_entities_name ON entities(name);
      CREATE INDEX idx_entity_tags_tag ON entity_tags(tag);
      CREATE INDEX idx_entity_links_target ON entity_links(target_type, target_id);
      CREATE INDEX idx_base_items_class ON base_items(item_class);
      CREATE INDEX idx_modifiers_domain_gen ON modifiers(domain, generation_type);
      CREATE INDEX idx_unique_items_base ON unique_items(base_item_id);
      CREATE INDEX idx_passive_nodes_type ON passive_nodes(node_type);
      CREATE INDEX idx_passive_nodes_asc ON passive_nodes(ascendancy_id);
      CREATE INDEX idx_passive_edges_to ON passive_edges(to_hash);
      CREATE INDEX idx_additional_tree_nodes_tree ON additional_tree_nodes(tree_id);
      CREATE INDEX idx_world_areas_act ON world_areas(act, area_level);
      CREATE INDEX idx_buffs_category ON buffs(category);
      ANALYZE;
      VACUUM;
    `);
  } finally {
    db.close();
  }

  const buf = fs.readFileSync(input.outPath);
  return {
    path: path.basename(input.outPath),
    format: "sqlite",
    bytes: buf.length,
    sha256: sha256Buffer(buf),
  };
}
