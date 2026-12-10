import fs from "node:fs";
import path from "node:path";
import {
  AscendancySchema,
  AugmentSchema,
  BaseItemSchema,
  BuffSchema,
  CharacterClassSchema,
  CostTypeSchema,
  FlavourTextSchema,
  GrantedEffectSchema,
  ItemClassSchema,
  KeywordSchema,
  ModifierSchema,
  MonsterLevelStatSchema,
  PassiveTreeSchema,
  SkillGemSchema,
  SourcesLockSchema,
  StatDescriptionSchema,
  StatSchema,
  TagSchema,
  UniqueItemSchema,
  WorldAreaSchema,
  type ReleaseFileEntry,
  type ReleaseManifest,
  type SourcesLock,
} from "@freepoe/schema";
import { extractWikiLinks, loadContentDir } from "./content-loader.js";
import { emitJsonArtifacts, type CompiledEntityRow, type EntityLink } from "./emitters/json.js";
import { emitSqliteDatabase } from "./emitters/sqlite.js";
import { applyOverrideFile, loadOverridesDir } from "./overrides.js";
import { StatTextRenderer } from "./stat-renderer.js";

export interface CompileOptions {
  generatedDir: string;
  overridesDir: string;
  contentDir: string;
  lock: SourcesLock;
  releaseVersion: string;
  sourceDateEpoch: number;
  outDir?: string;
  validateOnly?: boolean;
}

export interface CompileResult {
  entityCount: number;
  linkCount: number;
  overrideCount: number;
  manifest?: ReleaseManifest;
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

function readJsonIfExists<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  return readJson<T>(filePath);
}

export function compileDataset(options: CompileOptions): CompileResult {
  const { generatedDir, overridesDir, contentDir, lock, releaseVersion, sourceDateEpoch, outDir, validateOnly } =
    options;

  // 1. Load generated data
  const itemClasses = ItemClassSchema.array().parse(readJson(path.join(generatedDir, "item_classes.json")));
  const tags = TagSchema.array().parse(readJson(path.join(generatedDir, "tags.json")));
  const stats = StatSchema.array().parse(readJson(path.join(generatedDir, "stats.json")));
  const statDescriptions = StatDescriptionSchema.array().parse(
    readJson(path.join(generatedDir, "stat_descriptions.json"))
  );
  const baseItems = BaseItemSchema.array().parse(readJson(path.join(generatedDir, "base_items.json")));
  const augments = AugmentSchema.array().parse(readJson(path.join(generatedDir, "augments.json")));
  const modifiers = ModifierSchema.array().parse(readJson(path.join(generatedDir, "modifiers.json")));
  const skillGems = SkillGemSchema.array().parse(readJson(path.join(generatedDir, "skill_gems.json")));
  const grantedEffects = GrantedEffectSchema.array().parse(readJson(path.join(generatedDir, "granted_effects.json")));
  const uniqueItems = UniqueItemSchema.array().parse(readJson(path.join(generatedDir, "unique_items.json")));
  const characterClasses = CharacterClassSchema.array().parse(
    readJson(path.join(generatedDir, "character_classes.json"))
  );
  const ascendancies = AscendancySchema.array().parse(readJson(path.join(generatedDir, "ascendancies.json")));
  const passiveTree = PassiveTreeSchema.parse(readJson(path.join(generatedDir, "passive_tree.json")));
  const additionalTrees = PassiveTreeSchema.array().parse(
    readJsonIfExists(path.join(generatedDir, "additional_trees.json"), [])
  );
  const worldAreas = WorldAreaSchema.array().parse(readJsonIfExists(path.join(generatedDir, "world_areas.json"), []));
  const buffs = BuffSchema.array().parse(readJsonIfExists(path.join(generatedDir, "buffs.json"), []));
  const keywords = KeywordSchema.array().parse(readJsonIfExists(path.join(generatedDir, "keywords.json"), []));
  const flavourTexts = FlavourTextSchema.array().parse(
    readJsonIfExists(path.join(generatedDir, "flavour_texts.json"), [])
  );
  const costTypes = CostTypeSchema.array().parse(readJsonIfExists(path.join(generatedDir, "cost_types.json"), []));
  const monsterLevelStats = MonsterLevelStatSchema.array().parse(
    readJsonIfExists(path.join(generatedDir, "monster_level_stats.json"), [])
  );

  // 2. Apply overrides (with strict stale-override detection)
  const overrides = loadOverridesDir(overridesDir);
  const collectionMap: Record<string, Array<{ id: string }>> = {
    item_class: itemClasses,
    tag: tags,
    stat: stats,
    stat_description: statDescriptions,
    base_item: baseItems,
    augment: augments,
    modifier: modifiers,
    skill_gem: skillGems,
    granted_effect: grantedEffects,
    unique_item: uniqueItems,
    character_class: characterClasses,
    ascendancy: ascendancies,
    passive_node: passiveTree.nodes,
    world_area: worldAreas,
    buff: buffs,
    keyword: keywords,
    flavour_text: flavourTexts,
    cost_type: costTypes,
  };

  for (const { file: ov, sourcePath } of overrides) {
    const list = collectionMap[ov.entityType];
    if (!list) throw new Error(`Unsupported override entityType "${ov.entityType}" in ${sourcePath}`);
    const idx = list.findIndex((e) => e.id === ov.targetId);
    if (idx === -1) {
      throw new Error(`Override target "${ov.targetId}" (${ov.entityType}) not found in ${sourcePath}`);
    }
    list[idx] = applyOverrideFile(list[idx] as Record<string, unknown>, ov, sourcePath) as { id: string };
  }

  // 3. Derive stat text for modifiers & passive nodes from StatDescriptions
  const renderer = new StatTextRenderer(statDescriptions);
  for (const mod of modifiers) {
    mod.derivedText = renderer.renderStats(mod.stats);
  }
  for (const node of passiveTree.nodes) {
    node.derivedText = renderer.renderStats(
      node.stats.map((s) => ({ statId: s.statId, min: s.value, max: s.value }))
    );
  }
  for (const tree of additionalTrees) {
    for (const node of tree.nodes) {
      node.derivedText = renderer.renderStats(
        node.stats.map((s) => ({ statId: s.statId, min: s.value, max: s.value }))
      );
    }
  }

  // 4. Load human-authored wiki articles & entity notes
  const { articles: wikiArticles, notes } = loadContentDir(contentDir);
  const noteMap = new Map<string, string>();
  for (const n of notes) {
    noteMap.set(`${n.entityType}:${n.targetId}`, n.bodyMarkdown);
  }

  // 5. Build master entity index & lookup maps
  const entities: CompiledEntityRow[] = [];
  const byTypeAndId = new Map<string, CompiledEntityRow>();
  const byTypeAndSlug = new Map<string, CompiledEntityRow>();

  const register = (row: CompiledEntityRow) => {
    const key = `${row.type}:${row.id}`;
    if (byTypeAndId.has(key)) {
      throw new Error(`Duplicate entity primary key: ${key}`);
    }
    byTypeAndId.set(key, row);
    byTypeAndSlug.set(`${row.type}:${row.slug}`, row);
    entities.push(row);
  };

  for (const x of itemClasses) {
    register({
      type: "item_class",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: x.categoryId ? `Item class (${x.categoryId})` : "Item class",
      derivedText: "",
      tags: [],
      noteMd: noteMap.get(`item_class:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of tags) {
    register({
      type: "tag",
      id: x.id,
      slug: x.slug,
      name: x.name || x.id,
      summary: x.usedInCrafting ? "Crafting tag" : "Item/game tag",
      derivedText: "",
      tags: [],
      noteMd: noteMap.get(`tag:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of stats) {
    register({
      type: "stat",
      id: x.id,
      slug: x.slug,
      name: x.id,
      summary: `Stat (${x.files.length} source file${x.files.length === 1 ? "" : "s"})`,
      derivedText: "",
      tags: [],
      noteMd: noteMap.get(`stat:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of baseItems) {
    register({
      type: "base_item",
      id: x.id,
      slug: x.slug,
      name: x.name || x.id,
      summary: `${x.itemClass} (Drop level ${x.dropLevel})`,
      derivedText: "",
      tags: x.tags,
      noteMd: noteMap.get(`base_item:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of augments) {
    const text = x.effects.flatMap((e) => e.derivedText).join(" | ");
    register({
      type: "augment",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: `Augment (${x.effects.map((e) => e.slot).join(", ")})`,
      derivedText: text,
      tags: [],
      noteMd: noteMap.get(`augment:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of modifiers) {
    register({
      type: "modifier",
      id: x.id,
      slug: x.slug,
      name: x.name || x.id,
      summary: `${x.domain} ${x.generationType} (req lvl ${x.requiredLevel})`,
      derivedText: (x.derivedText ?? []).join("\n"),
      tags: [...x.implicitTags, ...x.addsTags],
      noteMd: noteMap.get(`modifier:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of skillGems) {
    register({
      type: "skill_gem",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: `${x.gemType} gem (${x.color})`,
      derivedText: "",
      tags: x.tags,
      noteMd: noteMap.get(`skill_gem:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of grantedEffects) {
    register({
      type: "granted_effect",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: x.activeSkill?.description || (x.isSupport ? "Support effect" : "Active skill effect"),
      derivedText: "",
      tags: x.activeSkill?.types ?? [],
      noteMd: noteMap.get(`granted_effect:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of uniqueItems) {
    const modLines = [...(x.implicits ?? []), ...(x.explicits ?? [])];
    register({
      type: "unique_item",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: x.baseItemName ? `Unique ${x.baseItemName} (${x.itemClass})` : `Unique ${x.itemClass}`,
      derivedText: modLines.join("\n"),
      tags: x.league ? [x.itemClass, x.league] : [x.itemClass],
      noteMd: noteMap.get(`unique_item:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of characterClasses) {
    register({
      type: "character_class",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: x.description.slice(0, 200),
      derivedText: "",
      tags: [],
      noteMd: noteMap.get(`character_class:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of ascendancies) {
    register({
      type: "ascendancy",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: x.flavourText || `Ascendancy (${x.id})`,
      derivedText: "",
      tags: [],
      noteMd: noteMap.get(`ascendancy:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of passiveTree.nodes) {
    register({
      type: "passive_node",
      id: x.id,
      slug: x.slug,
      name: x.name || x.gameId || x.id,
      summary: `${x.nodeType} passive${x.ascendancyId ? ` (${x.ascendancyId})` : ""}`,
      derivedText: (x.derivedText ?? []).join("\n"),
      tags: x.ascendancyId ? [x.nodeType, x.ascendancyId] : [x.nodeType],
      noteMd: noteMap.get(`passive_node:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const tree of additionalTrees) {
    for (const x of tree.nodes) {
      register({
        type: "passive_node",
        id: x.id,
        slug: `${tree.treeId.toLowerCase()}-${x.slug}`,
        name: x.name || x.gameId || x.id,
        summary: `${tree.treeId} ${x.nodeType} passive`,
        derivedText: (x.derivedText ?? []).join("\n"),
        tags: [tree.treeId, x.nodeType],
        noteMd: noteMap.get(`passive_node:${x.id}`) ?? "",
        data: x as unknown as Record<string, unknown>,
      });
    }
  }
  for (const x of worldAreas) {
    register({
      type: "world_area",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: `Act ${x.act} · Area Level ${x.areaLevel}${x.isTown ? " (Town)" : ""}`,
      derivedText: x.bosses.length > 0 ? `Bosses: ${x.bosses.join(", ")}` : "",
      tags: [...x.tags, ...x.areaTypeTags],
      noteMd: noteMap.get(`world_area:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of buffs) {
    register({
      type: "buff",
      id: x.id,
      slug: x.slug,
      name: x.name,
      summary: x.category ? `${x.category}` : "Buff",
      derivedText: x.description,
      tags: x.category ? [x.category] : [],
      noteMd: noteMap.get(`buff:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of keywords) {
    register({
      type: "keyword",
      id: x.id,
      slug: x.slug,
      name: x.term,
      summary: "PoE 2 Keyword / Glossary",
      derivedText: x.definition,
      tags: ["keyword"],
      noteMd: noteMap.get(`keyword:${x.id}`) ?? "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of flavourTexts) {
    register({
      type: "flavour_text",
      id: x.id,
      slug: x.slug,
      name: x.id,
      summary: "Flavour text",
      derivedText: x.text,
      tags: [],
      noteMd: "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of costTypes) {
    register({
      type: "cost_type",
      id: x.id,
      slug: x.slug,
      name: x.id,
      summary: x.formatText,
      derivedText: "",
      tags: [],
      noteMd: "",
      data: x as unknown as Record<string, unknown>,
    });
  }
  for (const x of wikiArticles) {
    register({
      type: "wiki_article",
      id: x.id,
      slug: x.slug,
      name: x.title,
      summary: x.summary,
      derivedText: "",
      tags: x.tags,
      noteMd: x.bodyMarkdown,
      data: x as unknown as Record<string, unknown>,
    });
  }

  // Validate EntityNote targets exist
  for (const n of notes) {
    if (!byTypeAndId.has(`${n.entityType}:${n.targetId}`)) {
      throw new Error(`EntityNote target "${n.entityType}:${n.targetId}" does not exist (${n.sourcePath})`);
    }
  }

  // 6. Build cross-link graph and validate wiki-links
  const links: EntityLink[] = [];

  for (const u of uniqueItems) {
    if (u.baseItemId && byTypeAndId.has(`base_item:${u.baseItemId}`)) {
      links.push({
        sourceType: "unique_item",
        sourceId: u.id,
        targetType: "base_item",
        targetId: u.baseItemId,
        relation: "base_item",
      });
    }
  }

  for (const g of skillGems) {
    if (byTypeAndId.has(`base_item:${g.baseItemId}`)) {
      links.push({
        sourceType: "skill_gem",
        sourceId: g.id,
        targetType: "base_item",
        targetId: g.baseItemId,
        relation: "base_item",
      });
    }
    for (const effId of g.grantsSkills) {
      if (byTypeAndId.has(`granted_effect:${effId}`)) {
        links.push({
          sourceType: "skill_gem",
          sourceId: g.id,
          targetType: "granted_effect",
          targetId: effId,
          relation: "grants_effect",
        });
      }
    }
  }

  for (const aug of augments) {
    if (byTypeAndId.has(`base_item:${aug.baseItemId}`)) {
      links.push({
        sourceType: "augment",
        sourceId: aug.id,
        targetType: "base_item",
        targetId: aug.baseItemId,
        relation: "base_item",
      });
    }
  }

  for (const asc of ascendancies) {
    if (asc.characterId && byTypeAndId.has(`character_class:${asc.characterId}`)) {
      links.push({
        sourceType: "ascendancy",
        sourceId: asc.id,
        targetType: "character_class",
        targetId: asc.characterId,
        relation: "belongs_to_class",
      });
    }
  }

  const resolveLinkTarget = (ref: string): CompiledEntityRow | undefined => {
    return byTypeAndId.get(ref) ?? byTypeAndSlug.get(ref);
  };

  for (const article of wikiArticles) {
    const refs = new Set([...article.relatedIds, ...extractWikiLinks(article.bodyMarkdown)]);
    for (const ref of refs) {
      const target = resolveLinkTarget(ref);
      if (!target) {
        throw new Error(`Broken wiki-link "[[${ref}]]" in ${article.sourcePath}`);
      }
      links.push({
        sourceType: "wiki_article",
        sourceId: article.id,
        targetType: target.type,
        targetId: target.id,
        relation: "references",
      });
    }
  }

  if (validateOnly || !outDir) {
    return {
      entityCount: entities.length,
      linkCount: links.length,
      overrideCount: overrides.length,
    };
  }

  // 7. Emit deterministic SQLite + JSON/JSONL/gzip/schemas/manifest
  fs.mkdirSync(outDir, { recursive: true });
  const trackedFiles: ReleaseFileEntry[] = [];

  const sqliteEntry = emitSqliteDatabase({
    outPath: path.join(outDir, "freepoe.sqlite"),
    lock,
    releaseVersion,
    sourceDateEpoch,
    entities,
    links,
    itemClasses,
    tags,
    stats,
    statDescriptions,
    baseItems,
    augments,
    modifiers,
    skillGems,
    grantedEffects,
    uniqueItems,
    characterClasses,
    ascendancies,
    passiveTree,
    additionalTrees,
    worldAreas,
    buffs,
    keywords,
    flavourTexts,
    costTypes,
    monsterLevelStats,
    wikiArticles,
  });
  trackedFiles.push(sqliteEntry);

  const manifest = emitJsonArtifacts({
    outDir,
    collections: {
      item_classes: itemClasses,
      tags,
      stats,
      stat_descriptions: statDescriptions,
      base_items: baseItems,
      augments,
      modifiers,
      skill_gems: skillGems,
      granted_effects: grantedEffects,
      unique_items: uniqueItems,
      character_classes: characterClasses,
      ascendancies,
      passive_tree: passiveTree,
      additional_trees: additionalTrees,
      world_areas: worldAreas,
      buffs,
      keywords,
      flavour_texts: flavourTexts,
      cost_types: costTypes,
      monster_level_stats: monsterLevelStats,
      wiki_articles: wikiArticles,
    },
    entities,
    links,
    lock,
    releaseVersion,
    sourceDateEpoch,
    trackedFiles,
  });

  return {
    entityCount: entities.length,
    linkCount: links.length,
    overrideCount: overrides.length,
    manifest,
  };
}

export function loadSourcesLock(repoRoot: string): SourcesLock {
  return SourcesLockSchema.parse(JSON.parse(fs.readFileSync(path.join(repoRoot, "sources.lock.json"), "utf8")));
}
