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
  GrantedEffectLevel,
  ItemClass,
  Keyword,
  Modifier,
  MonsterLevelStat,
  PassiveEdge,
  PassiveGroup,
  PassiveNode,
  PassiveNodeType,
  PassiveTree,
  SkillGem,
  Stat,
  StatDescription,
  Tag,
  UniqueItem,
  WorldArea,
} from "@freepoe/schema";
import { loadPoB2Uniques } from "./pob2-uniques.js";
import { SlugAllocator, stableJsonStringify } from "./utils.js";

export interface ImportedDataset {
  patch: string;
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
}

export interface ImportOptions {
  pob2UniquesDir?: string;
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

function readJsonIfExists<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  return readJson<T>(filePath);
}

function byId<T extends { id: string }>(a: T, b: T): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function importFromRePoE2(
  upstreamDataDir: string,
  patch: string,
  options: ImportOptions = {}
): ImportedDataset {
  // 1. Item Classes
  const rawItemClasses = readJsonIfExists<Record<string, { name?: string; category_id?: string | null }>>(
    path.join(upstreamDataDir, "item_classes.json"),
    {}
  );
  const itemClassSlugs = new SlugAllocator();
  const itemClasses: ItemClass[] = Object.keys(rawItemClasses)
    .sort()
    .map((id) => {
      const entry = rawItemClasses[id]!;
      const name = entry.name ?? id;
      return {
        id,
        slug: itemClassSlugs.allocate(name, id),
        name,
        categoryId: entry.category_id ?? null,
      };
    });

  // 2. Tags
  const rawTags = readJsonIfExists<string[]>(path.join(upstreamDataDir, "tags.json"), []);
  const rawTagDetails = readJsonIfExists<Record<string, { name?: string; used_in_crafting?: boolean }>>(
    path.join(upstreamDataDir, "tag_details.json"),
    {}
  );
  const tagIdSet = new Set<string>([...rawTags, ...Object.keys(rawTagDetails)]);
  const tagSlugs = new SlugAllocator();
  const tags: Tag[] = Array.from(tagIdSet)
    .sort()
    .map((id) => {
      const detail = rawTagDetails[id];
      return {
        id,
        slug: tagSlugs.allocate(id, id),
        name: detail?.name ?? "",
        usedInCrafting: Boolean(detail?.used_in_crafting),
      };
    });

  // 3. Stat Descriptions & Stats
  const statDescDir = path.join(upstreamDataDir, "stat_translations");
  const statDescriptions: StatDescription[] = [];
  const statFileMap = new Map<string, Set<string>>();

  if (fs.existsSync(statDescDir)) {
    const descFiles = fs
      .readdirSync(statDescDir)
      .filter((f) => f.endsWith(".json"))
      .sort();

    for (const file of descFiles) {
      const entries = readJson<
        Array<{
          ids?: string[];
          hidden?: boolean | null;
          English?: Array<{
            condition?: Array<{ min?: number | null; max?: number | null; negated?: boolean | null }>;
            format?: string[];
            index_handlers?: string[][];
            string?: string;
            reminder_text?: string | null;
            is_markup?: boolean | null;
          }>;
        }>
      >(path.join(statDescDir, file));

      entries.forEach((entry, idx) => {
        const statIds = (entry.ids ?? []).filter((s): s is string => typeof s === "string" && s.length > 0);
        if (statIds.length === 0) return;

        for (const sid of statIds) {
          let files = statFileMap.get(sid);
          if (!files) {
            files = new Set<string>();
            statFileMap.set(sid, files);
          }
          files.add(file);
        }

        const english = (entry.English ?? []).map((v) => ({
          condition: (v.condition ?? []).map((c) => ({
            min: c.min ?? null,
            max: c.max ?? null,
            negated: c.negated ?? null,
          })),
          format: v.format ?? [],
          indexHandlers: v.index_handlers ?? [],
          string: v.string ?? "",
          reminderText: v.reminder_text ?? null,
          isMarkup: v.is_markup ?? null,
        }));

        statDescriptions.push({
          id: `${file}#${idx}:${statIds.join("+")}`,
          statIds,
          hidden: Boolean(entry.hidden),
          english,
          sourceFile: file,
        });
      });
    }
  }
  statDescriptions.sort(byId);

  // 4. Base Items
  const rawBaseItems = readJsonIfExists<
    Record<
      string,
      {
        name?: string;
        item_class?: string;
        domain?: string;
        drop_level?: number;
        inventory_width?: number;
        inventory_height?: number;
        inherits_from?: string | null;
        implicits?: string[];
        tags?: string[];
        release_state?: string;
        requirements?: {
          level?: number;
          strength?: number;
          dexterity?: number;
          intelligence?: number;
        } | null;
        properties?: Record<string, unknown>;
      }
    >
  >(path.join(upstreamDataDir, "base_items.json"), {});

  const baseItemSlugs = new SlugAllocator();
  const baseItems: BaseItem[] = Object.keys(rawBaseItems)
    .sort()
    .map((id) => {
      const b = rawBaseItems[id]!;
      const name = b.name ?? "";
      return {
        id,
        slug: baseItemSlugs.allocate(name || id, id),
        name,
        itemClass: b.item_class ?? "Unknown",
        domain: b.domain ?? "undefined",
        dropLevel: b.drop_level ?? 0,
        inventoryWidth: b.inventory_width ?? 1,
        inventoryHeight: b.inventory_height ?? 1,
        inheritsFrom: b.inherits_from ?? null,
        implicits: [...(b.implicits ?? [])],
        tags: [...(b.tags ?? [])].sort(),
        releaseState: b.release_state,
        requirements: b.requirements
          ? {
              level: b.requirements.level,
              strength: b.requirements.strength,
              dexterity: b.requirements.dexterity,
              intelligence: b.requirements.intelligence,
            }
          : null,
        properties: b.properties ?? {},
      };
    });

  // 5. Augments (Runes, Soul Cores, Talismans)
  const rawAugments = readJsonIfExists<
    Record<
      string,
      {
        categories?: Record<
          string,
          {
            stat_text?: string[];
            stats?: Array<{ id?: string; local?: boolean }>;
            target?: string[];
          }
        >;
      }
    >
  >(path.join(upstreamDataDir, "augments.json"), {});

  const baseItemMap = new Map(baseItems.map((b) => [b.id, b]));
  const augmentSlugs = new SlugAllocator();
  const augments: Augment[] = Object.keys(rawAugments)
    .sort()
    .map((id) => {
      const raw = rawAugments[id]!;
      const base = baseItemMap.get(id);
      const name = base?.name || id.split("/").pop() || id;
      const effects = Object.keys(raw.categories ?? {})
        .sort()
        .map((slot) => {
          const cat = raw.categories![slot]!;
          const stats = (cat.stats ?? [])
            .filter((s): s is { id: string; local?: boolean } => typeof s.id === "string" && s.id.length > 0)
            .map((s) => {
              if (!statFileMap.has(s.id)) statFileMap.set(s.id, new Set(["augments.json"]));
              return { statId: s.id, local: Boolean(s.local) };
            });
          return {
            slot,
            targets: [...(cat.target ?? [])].sort(),
            stats,
            derivedText: [...(cat.stat_text ?? [])],
          };
        });
      return {
        id,
        slug: augmentSlugs.allocate(name, id),
        name,
        baseItemId: id,
        effects,
      };
    });

  // 6. Modifiers
  const rawMods = readJsonIfExists<
    Record<
      string,
      {
        name?: string;
        domain?: string;
        generation_type?: string;
        type?: string;
        groups?: string[];
        required_level?: number;
        is_essence_only?: boolean;
        adds_tags?: string[];
        implicit_tags?: string[];
        spawn_weights?: Array<{ tag: string; weight: number }>;
        stats?: Array<{ id: string; min: number; max: number }>;
      }
    >
  >(path.join(upstreamDataDir, "mods.json"), {});

  const modSlugs = new SlugAllocator();
  const modifiers: Modifier[] = Object.keys(rawMods)
    .sort()
    .map((id) => {
      const m = rawMods[id]!;
      const stats = (m.stats ?? []).map((s) => {
        if (!statFileMap.has(s.id)) statFileMap.set(s.id, new Set(["mods.json"]));
        return { statId: s.id, min: s.min, max: s.max };
      });
      return {
        id,
        slug: modSlugs.allocate(m.name || id, id),
        name: m.name ?? "",
        domain: m.domain ?? "undefined",
        generationType: m.generation_type ?? "unknown",
        type: m.type ?? "",
        groups: [...(m.groups ?? [])],
        requiredLevel: m.required_level ?? 0,
        isEssenceOnly: Boolean(m.is_essence_only),
        addsTags: [...(m.adds_tags ?? [])].sort(),
        implicitTags: [...(m.implicit_tags ?? [])].sort(),
        spawnWeights: (m.spawn_weights ?? []).map((w) => ({ tag: w.tag, weight: w.weight })),
        stats,
      };
    });

  // 7. Skill Gems
  const rawSkillGems = readJsonIfExists<
    Record<
      string,
      {
        base_item?: { id?: string; display_name?: string; release_state?: string } | null;
        color?: string;
        gem_type?: string;
        crafting_level?: number;
        crafting_types?: string[] | null;
        grants_skills?: string[];
        recommended_supports?: string[];
        tags?: string[];
      }
    >
  >(path.join(upstreamDataDir, "skill_gems.json"), {});

  const gemSlugs = new SlugAllocator();
  const skillGems: SkillGem[] = Object.keys(rawSkillGems)
    .sort()
    .map((id) => {
      const g = rawSkillGems[id]!;
      const name = g.base_item?.display_name ?? id.split("/").pop() ?? id;
      return {
        id,
        slug: gemSlugs.allocate(name, id),
        name,
        baseItemId: g.base_item?.id ?? id,
        releaseState: g.base_item?.release_state,
        color: g.color ?? "w",
        gemType: g.gem_type ?? "unknown",
        craftingLevel: g.crafting_level ?? 0,
        craftingTypes: g.crafting_types ?? null,
        grantsSkills: [...(g.grants_skills ?? [])],
        recommendedSupports: [...(g.recommended_supports ?? [])],
        tags: [...(g.tags ?? [])].sort(),
      };
    });

  // 8. Granted Effects (Skills with per-level tables)
  const rawSkills = readJsonIfExists<
    Record<
      string,
      {
        is_support?: boolean;
        cast_time?: number | null;
        active_skill?: {
          id?: string;
          display_name?: string;
          description?: string;
          types?: string[];
          weapon_restrictions?: string[];
          is_manually_casted?: boolean;
        } | null;
        support_gem?: {
          letter?: string;
          supports_gems_only?: boolean;
          allowed_types?: string[];
          excluded_types?: string[];
          added_types?: string[];
        } | null;
        static?: Record<string, unknown>;
        per_level?: Record<string, Record<string, unknown>>;
        stat_sets?: Array<{
          static?: { stats?: Array<{ id?: string; value?: number }> };
          per_level?: Record<string, { stats?: Array<{ id?: string; value?: number }> }>;
        }>;
      }
    >
  >(path.join(upstreamDataDir, "skills.json"), {});

  const effectSlugs = new SlugAllocator();
  const grantedEffects: GrantedEffect[] = Object.keys(rawSkills)
    .sort()
    .map((id) => {
      const s = rawSkills[id]!;
      const displayName = s.active_skill?.display_name || id;
      const staticStats: Record<string, number> = {};
      for (const set of s.stat_sets ?? []) {
        for (const st of set.static?.stats ?? []) {
          if (st && st.id && typeof st.value === "number") {
            staticStats[st.id] = st.value;
            if (!statFileMap.has(st.id)) statFileMap.set(st.id, new Set(["skills.json"]));
          }
        }
      }

      const levelKeys = new Set<number>();
      for (const k of Object.keys(s.per_level ?? {})) {
        const n = Number(k);
        if (Number.isInteger(n)) levelKeys.add(n);
      }
      for (const set of s.stat_sets ?? []) {
        for (const k of Object.keys(set.per_level ?? {})) {
          const n = Number(k);
          if (Number.isInteger(n)) levelKeys.add(n);
        }
      }

      const perLevel: GrantedEffectLevel[] = Array.from(levelKeys)
        .sort((a, b) => a - b)
        .map((level) => {
          const lvlRaw = (s.per_level?.[String(level)] ?? {}) as Record<string, unknown>;
          const levelStats: Record<string, number> = {};
          for (const set of s.stat_sets ?? []) {
            const setLvl = set.per_level?.[String(level)];
            for (const st of setLvl?.stats ?? []) {
              if (st && st.id && typeof st.value === "number") {
                levelStats[st.id] = st.value;
                if (!statFileMap.has(st.id)) statFileMap.set(st.id, new Set(["skills.json"]));
              }
            }
          }
          const entry: GrantedEffectLevel = { level };
          if (typeof lvlRaw["required_level"] === "number") entry.requiredLevel = lvlRaw["required_level"];
          if (lvlRaw["costs"] && typeof lvlRaw["costs"] === "object") {
            entry.costs = lvlRaw["costs"] as Record<string, number>;
          }
          if (typeof lvlRaw["spirit_reservation_flat"] === "number") {
            entry.spiritReservationFlat = lvlRaw["spirit_reservation_flat"];
          }
          if (typeof lvlRaw["cost_multiplier"] === "number") entry.costMultiplier = lvlRaw["cost_multiplier"];
          if (typeof lvlRaw["cooldown"] === "number") entry.cooldown = lvlRaw["cooldown"];
          if (typeof lvlRaw["crit_chance"] === "number") entry.critChance = lvlRaw["crit_chance"];
          if (typeof lvlRaw["damage_effectiveness"] === "number") {
            entry.damageEffectiveness = lvlRaw["damage_effectiveness"];
          }
          if (Object.keys(levelStats).length > 0) entry.stats = levelStats;
          return entry;
        });

      return {
        id,
        slug: effectSlugs.allocate(displayName, id),
        name: displayName,
        isSupport: Boolean(s.is_support),
        castTime: s.cast_time ?? null,
        activeSkill: s.active_skill
          ? {
              id: s.active_skill.id ?? id,
              displayName: s.active_skill.display_name ?? "",
              description: s.active_skill.description ?? "",
              types: [...(s.active_skill.types ?? [])],
              weaponRestrictions: [...(s.active_skill.weapon_restrictions ?? [])],
              isManuallyCasted: s.active_skill.is_manually_casted,
            }
          : null,
        supportGem: s.support_gem
          ? {
              letter: s.support_gem.letter ?? undefined,
              supportsGemsOnly: s.support_gem.supports_gems_only,
              allowedTypes: [...(s.support_gem.allowed_types ?? [])],
              excludedTypes: [...(s.support_gem.excluded_types ?? [])],
              addedTypes: [...(s.support_gem.added_types ?? [])],
            }
          : null,
        staticStats,
        perLevel,
      };
    });

  // 9. Unique Items
  const rawUniques = readJsonIfExists<
    Record<
      string,
      {
        id?: string;
        name?: string;
        item_class?: string;
        inventory_width?: number;
        inventory_height?: number;
        is_alternate_art?: boolean;
        base_version?: string | null;
        renamed_version?: string | null;
      }
    >
  >(path.join(upstreamDataDir, "uniques.json"), {});

  const uniqueSlugs = new SlugAllocator();
  const uniqueMap = new Map<string, UniqueItem>();
  for (const key of Object.keys(rawUniques).sort()) {
    const u = rawUniques[key]!;
    const id = u.id && u.id.length > 0 ? u.id : `unique_${key}`;
    const name = u.name ?? id;
    // Deduplicate if upstream has alternate art entries with identical IDs
    const finalId = uniqueMap.has(id) ? `${id}#${key}` : id;
    uniqueMap.set(finalId, {
      id: finalId,
      slug: uniqueSlugs.allocate(name, finalId),
      name,
      itemClass: u.item_class ?? "Unknown",
      inventoryWidth: u.inventory_width ?? 1,
      inventoryHeight: u.inventory_height ?? 1,
      isAlternateArt: Boolean(u.is_alternate_art),
      baseVersion: u.base_version ?? null,
      renamedVersion: u.renamed_version ?? null,
      baseItemName: null,
      baseItemId: null,
      league: null,
      source: null,
      variants: [],
      implicits: [],
      explicits: [],
    });
  }

  // Enrich uniques with PathOfBuilding-PoE2 real explicit/implicit mods & base items
  if (options.pob2UniquesDir && fs.existsSync(options.pob2UniquesDir)) {
    const baseByName = new Map<string, BaseItem>();
    for (const b of baseItems) {
      if (b.name && !baseByName.has(b.name.toLowerCase())) {
        baseByName.set(b.name.toLowerCase(), b);
      }
    }

    const uniqueByName = new Map<string, UniqueItem[]>();
    for (const u of uniqueMap.values()) {
      const key = u.name.toLowerCase();
      const arr = uniqueByName.get(key) ?? [];
      arr.push(u);
      uniqueByName.set(key, arr);
    }

    const pob2Records = loadPoB2Uniques(options.pob2UniquesDir);
    for (const rec of pob2Records) {
      const matchedBase = baseByName.get(rec.baseItemName.toLowerCase()) ?? null;
      const existingList = uniqueByName.get(rec.name.toLowerCase());
      if (existingList && existingList.length > 0) {
        for (const target of existingList) {
          if (target.explicits.length === 0) {
            target.baseItemName = rec.baseItemName;
            target.baseItemId = matchedBase?.id ?? null;
            target.league = rec.league;
            target.source = rec.source;
            target.variants = rec.variants;
            target.implicits = rec.implicits;
            target.explicits = rec.explicits;
          }
        }
      } else {
        const id = `pob2:${rec.name}`;
        if (!uniqueMap.has(id)) {
          uniqueMap.set(id, {
            id,
            slug: uniqueSlugs.allocate(rec.name, id),
            name: rec.name,
            itemClass: matchedBase?.itemClass ?? rec.categoryFile.replace(/\.lua$/, ""),
            inventoryWidth: matchedBase?.inventoryWidth ?? 1,
            inventoryHeight: matchedBase?.inventoryHeight ?? 1,
            isAlternateArt: false,
            baseVersion: null,
            renamedVersion: null,
            baseItemName: rec.baseItemName,
            baseItemId: matchedBase?.id ?? null,
            league: rec.league,
            source: rec.source,
            variants: rec.variants,
            implicits: rec.implicits,
            explicits: rec.explicits,
          });
        }
      }
    }
  }

  const uniqueItems = Array.from(uniqueMap.values()).sort(byId);

  // 10. Character Classes
  const rawCharacters = readJsonIfExists<
    Array<{
      integer_id: number;
      metadata_id: string;
      name: string;
      description?: string;
      base_stats: {
        strength: number;
        dexterity: number;
        intelligence: number;
        life: number;
        mana: number;
        unarmed: {
          attack_time: number;
          min_physical_damage: number;
          max_physical_damage: number;
          range: number;
        };
      };
    }>
  >(path.join(upstreamDataDir, "characters.json"), []);

  const charSlugs = new SlugAllocator();
  const characterClasses: CharacterClass[] = [...rawCharacters]
    .sort((a, b) => a.metadata_id.localeCompare(b.metadata_id))
    .map((c) => ({
      id: c.metadata_id,
      integerId: c.integer_id,
      slug: charSlugs.allocate(c.name, c.metadata_id),
      name: c.name,
      description: c.description ?? "",
      baseStats: {
        strength: c.base_stats.strength,
        dexterity: c.base_stats.dexterity,
        intelligence: c.base_stats.intelligence,
        life: c.base_stats.life,
        mana: c.base_stats.mana,
        unarmed: {
          attackTime: c.base_stats.unarmed.attack_time,
          minPhysicalDamage: c.base_stats.unarmed.min_physical_damage,
          maxPhysicalDamage: c.base_stats.unarmed.max_physical_damage,
          range: c.base_stats.unarmed.range,
        },
      },
    }));

  // 11. Ascendancies
  const rawAscendancies = readJsonIfExists<
    Record<
      string,
      {
        name?: string;
        class_number?: number;
        disabled?: boolean;
        flavour_text?: string;
        tree_region_angle?: number | null;
        tree_region_vector?: number | null;
        character?: unknown[];
      }
    >
  >(path.join(upstreamDataDir, "ascendancies.json"), {});

  const ascSlugs = new SlugAllocator();
  const ascendancies: Ascendancy[] = Object.keys(rawAscendancies)
    .sort()
    .map((id) => {
      const a = rawAscendancies[id]!;
      const name = a.name || id;
      const charId =
        Array.isArray(a.character) && typeof a.character[0] === "string" ? a.character[0] : null;
      return {
        id,
        slug: ascSlugs.allocate(name, id),
        name,
        classNumber: a.class_number ?? 0,
        characterId: charId,
        disabled: Boolean(a.disabled),
        flavourText: a.flavour_text ?? "",
        treeRegionAngle: a.tree_region_angle ?? null,
        treeRegionVector: a.tree_region_vector ?? null,
      };
    });

  // 12. Passive Skill Tree (Default.json)
  const rawTree = readJsonIfExists<{
    title?: string;
    roots?: number[];
    orbit_radii?: number[];
    skills_per_orbit?: number[];
    groups?: Record<
      string,
      {
        flag?: number;
        x: number;
        y: number;
        passives?: Array<{
          hash: number;
          connections?: number[];
          splines?: number[];
          radius?: number;
          position_clockwise?: number;
        }>;
      }
    >;
    passives?: Record<
      string,
      {
        id?: string;
        hash: number;
        name?: string;
        stats?: Record<string, number>;
        is_keystone?: boolean;
        is_notable?: boolean;
        is_jewel_socket?: boolean;
        is_ascendancy_starting_node?: boolean;
        is_multiple_choice?: boolean;
        is_multiple_choice_option?: boolean;
        is_free?: boolean;
        skill_points?: number;
        weapon_set_points?: number;
        ascendancy?: string | null;
        reminder_text?: string[];
        flavour_text?: string;
      }
    >;
  }>(path.join(upstreamDataDir, "passive_skill_trees", "Default.json"), {});

  const rootSet = new Set<number>(rawTree.roots ?? []);
  const groups: PassiveGroup[] = [];
  const edges: PassiveEdge[] = [];
  const nodePlacement = new Map<number, { groupId: number; orbit: number; orbitIndex: number }>();

  for (const gKey of Object.keys(rawTree.groups ?? {}).sort((a, b) => Number(a) - Number(b))) {
    const groupId = Number(gKey);
    const g = rawTree.groups![gKey]!;
    const nodeHashes: number[] = [];
    for (const gp of g.passives ?? []) {
      nodeHashes.push(gp.hash);
      nodePlacement.set(gp.hash, {
        groupId,
        orbit: gp.radius ?? 0,
        orbitIndex: gp.position_clockwise ?? 0,
      });
      const conns = gp.connections ?? [];
      const splines = gp.splines ?? [];
      for (let i = 0; i < conns.length; i++) {
        const target = conns[i]!;
        edges.push({
          fromHash: gp.hash,
          toHash: target,
          spline: splines[i] ?? null,
        });
      }
    }
    groups.push({
      id: groupId,
      x: g.x,
      y: g.y,
      flag: g.flag ?? 0,
      nodeHashes: nodeHashes.sort((a, b) => a - b),
    });
  }

  edges.sort((a, b) => a.fromHash - b.fromHash || a.toHash - b.toHash);

  const passiveSlugs = new SlugAllocator();
  const passiveNodes: PassiveNode[] = Object.keys(rawTree.passives ?? {})
    .sort((a, b) => Number(a) - Number(b))
    .map((pKey) => {
      const p = rawTree.passives![pKey]!;
      const placement = nodePlacement.get(p.hash);
      let nodeType: PassiveNodeType = "small";
      if (rootSet.has(p.hash)) nodeType = "class_start";
      else if (p.is_ascendancy_starting_node) nodeType = "ascendancy_start";
      else if (p.is_keystone) nodeType = "keystone";
      else if (p.is_notable) nodeType = "notable";
      else if (p.is_jewel_socket) nodeType = "jewel_socket";
      else if (p.is_multiple_choice) nodeType = "multiple_choice";
      else if (p.is_multiple_choice_option) nodeType = "multiple_choice_option";

      const stats = Object.keys(p.stats ?? {})
        .sort()
        .map((statId) => {
          if (!statFileMap.has(statId)) statFileMap.set(statId, new Set(["passive_skill_trees/Default.json"]));
          return { statId, value: p.stats![statId]! };
        });

      const id = String(p.hash);
      const name = p.name ?? "";
      return {
        id,
        hash: p.hash,
        gameId: p.id ?? "",
        slug: passiveSlugs.allocate(name || p.id || id, id),
        name,
        nodeType,
        groupId: placement?.groupId ?? null,
        orbit: placement?.orbit ?? null,
        orbitIndex: placement?.orbitIndex ?? null,
        ascendancyId: p.ascendancy ?? null,
        isFree: Boolean(p.is_free),
        skillPoints: p.skill_points ?? 0,
        weaponSetPoints: p.weapon_set_points ?? 0,
        stats,
        reminderText: [...(p.reminder_text ?? [])],
        flavourText: p.flavour_text ?? "",
      };
    });

  const passiveTree: PassiveTree = {
    treeId: "Default",
    title: rawTree.title ?? "Passive Skill Tree",
    roots: [...(rawTree.roots ?? [])].sort((a, b) => a - b),
    orbitRadii: [...(rawTree.orbit_radii ?? [])],
    skillsPerOrbit: [...(rawTree.skills_per_orbit ?? [])],
    groups,
    nodes: passiveNodes,
    edges,
  };

  const parseRawTree = (treeFile: string, treeId: string): PassiveTree | null => {
    const full = path.join(upstreamDataDir, "passive_skill_trees", treeFile);
    if (!fs.existsSync(full)) return null;
    const raw = readJson<typeof rawTree>(full);
    const rSet = new Set<number>(raw.roots ?? []);
    const tGroups: PassiveGroup[] = [];
    const tEdges: PassiveEdge[] = [];
    const tPlacement = new Map<number, { groupId: number; orbit: number; orbitIndex: number }>();

    for (const gKey of Object.keys(raw.groups ?? {}).sort((a, b) => Number(a) - Number(b))) {
      const groupId = Number(gKey);
      const g = raw.groups![gKey]!;
      const nodeHashes: number[] = [];
      for (const gp of g.passives ?? []) {
        nodeHashes.push(gp.hash);
        tPlacement.set(gp.hash, {
          groupId,
          orbit: gp.radius ?? 0,
          orbitIndex: gp.position_clockwise ?? 0,
        });
        const conns = gp.connections ?? [];
        const splines = gp.splines ?? [];
        for (let i = 0; i < conns.length; i++) {
          tEdges.push({ fromHash: gp.hash, toHash: conns[i]!, spline: splines[i] ?? null });
        }
      }
      tGroups.push({ id: groupId, x: g.x, y: g.y, flag: g.flag ?? 0, nodeHashes: nodeHashes.sort((a, b) => a - b) });
    }
    tEdges.sort((a, b) => a.fromHash - b.fromHash || a.toHash - b.toHash);

    const tSlugs = new SlugAllocator();
    const tNodes: PassiveNode[] = Object.keys(raw.passives ?? {})
      .sort((a, b) => Number(a) - Number(b))
      .map((pKey) => {
        const p = raw.passives![pKey]!;
        const placement = tPlacement.get(p.hash);
        let nodeType: PassiveNodeType = "small";
        if (rSet.has(p.hash)) nodeType = "class_start";
        else if (p.is_ascendancy_starting_node) nodeType = "ascendancy_start";
        else if (p.is_keystone) nodeType = "keystone";
        else if (p.is_notable) nodeType = "notable";
        else if (p.is_jewel_socket) nodeType = "jewel_socket";
        else if (p.is_multiple_choice) nodeType = "multiple_choice";
        else if (p.is_multiple_choice_option) nodeType = "multiple_choice_option";

        const st = Object.keys(p.stats ?? {})
          .sort()
          .map((statId) => {
            if (!statFileMap.has(statId)) statFileMap.set(statId, new Set([`passive_skill_trees/${treeFile}`]));
            return { statId, value: p.stats![statId]! };
          });

        const id = `${treeId}:${p.hash}`;
        const name = p.name ?? "";
        return {
          id,
          hash: p.hash,
          gameId: p.id ?? "",
          slug: tSlugs.allocate(name || p.id || id, id),
          name,
          nodeType,
          groupId: placement?.groupId ?? null,
          orbit: placement?.orbit ?? null,
          orbitIndex: placement?.orbitIndex ?? null,
          ascendancyId: p.ascendancy ?? null,
          isFree: Boolean(p.is_free),
          skillPoints: p.skill_points ?? 0,
          weaponSetPoints: p.weapon_set_points ?? 0,
          stats: st,
          reminderText: [...(p.reminder_text ?? [])],
          flavourText: p.flavour_text ?? "",
        };
      });

    return {
      treeId,
      title: raw.title ?? treeId,
      roots: [...(raw.roots ?? [])].sort((a, b) => a - b),
      orbitRadii: [...(raw.orbit_radii ?? [])],
      skillsPerOrbit: [...(raw.skills_per_orbit ?? [])],
      groups: tGroups,
      nodes: tNodes,
      edges: tEdges,
    };
  };

  const additionalTrees: PassiveTree[] = [];
  for (const [file, id] of [
    ["Atlas.json", "Atlas"],
    ["EndgameMap.json", "EndgameMap"],
    ["BrequelTree.json", "BrequelTree"],
  ] as const) {
    const parsed = parseRawTree(file, id);
    if (parsed) additionalTrees.push(parsed);
  }

  // 13. World Areas
  const rawWorldAreas = readJsonIfExists<
    Record<
      string,
      {
        id?: string;
        name?: string;
        act?: number;
        area_level?: number;
        is_town?: boolean;
        has_waypoint?: boolean;
        parent_town?: string | null;
        connections?: string[];
        bosses?: Array<{ id?: string; name?: string } | string>;
        tags?: string[];
        area_type_tags?: string[] | null;
      }
    >
  >(path.join(upstreamDataDir, "world_areas.json"), {});

  const areaSlugs = new SlugAllocator();
  const worldAreas: WorldArea[] = Object.keys(rawWorldAreas)
    .sort()
    .map((id) => {
      const a = rawWorldAreas[id]!;
      const name = a.name || id;
      const bosses = (a.bosses ?? [])
        .map((b) => (typeof b === "string" ? b : b.name || b.id || ""))
        .filter((s) => s.length > 0);
      return {
        id,
        slug: areaSlugs.allocate(name, id),
        name,
        act: a.act ?? 0,
        areaLevel: a.area_level ?? 0,
        isTown: Boolean(a.is_town),
        hasWaypoint: Boolean(a.has_waypoint),
        parentTown: a.parent_town ?? null,
        connections: [...(a.connections ?? [])].sort(),
        bosses,
        tags: [...(a.tags ?? [])].sort(),
        areaTypeTags: [...(a.area_type_tags ?? [])].sort(),
      };
    });

  // 14. Buffs & Debuffs
  const rawBuffs = readJsonIfExists<
    Record<
      string,
      {
        name?: string;
        category?: string | null;
        description?: string;
        invisible?: boolean;
        removable?: boolean;
        stack_limit?: number | null;
        stats?: string[];
      }
    >
  >(path.join(upstreamDataDir, "buffs.json"), {});

  const buffSlugs = new SlugAllocator();
  const buffs: Buff[] = Object.keys(rawBuffs)
    .sort()
    .map((id) => {
      const b = rawBuffs[id]!;
      const st = [...(b.stats ?? [])].sort();
      for (const sid of st) {
        if (!statFileMap.has(sid)) statFileMap.set(sid, new Set(["buffs.json"]));
      }
      const name = b.name || id;
      return {
        id,
        slug: buffSlugs.allocate(name, id),
        name,
        category: b.category ?? null,
        description: b.description ?? "",
        invisible: Boolean(b.invisible),
        removable: Boolean(b.removable),
        stackLimit: b.stack_limit ?? null,
        stats: st,
      };
    });

  // 15. Keywords / Glossary
  const rawKeywords = readJsonIfExists<Record<string, { term?: string; definition?: string }>>(
    path.join(upstreamDataDir, "keywords.json"),
    {}
  );
  const kwSlugs = new SlugAllocator();
  const keywords: Keyword[] = Object.keys(rawKeywords)
    .sort()
    .map((id) => {
      const k = rawKeywords[id]!;
      const term = k.term || id;
      return {
        id,
        slug: kwSlugs.allocate(term, id),
        term,
        definition: k.definition ?? "",
      };
    });

  // 16. Flavour Texts
  const rawFlavour = readJsonIfExists<Record<string, string>>(path.join(upstreamDataDir, "flavour.json"), {});
  const flavSlugs = new SlugAllocator();
  const flavourTexts: FlavourText[] = Object.keys(rawFlavour)
    .sort()
    .map((id) => ({
      id,
      slug: flavSlugs.allocate(id, id),
      text: rawFlavour[id] ?? "",
    }));

  // 17. Cost Types
  const rawCostTypes = readJsonIfExists<Record<string, { format_text?: string; stat?: string | null }>>(
    path.join(upstreamDataDir, "cost_types.json"),
    {}
  );
  const costSlugs = new SlugAllocator();
  const costTypes: CostType[] = Object.keys(rawCostTypes)
    .sort()
    .map((id) => {
      const c = rawCostTypes[id]!;
      return {
        id,
        slug: costSlugs.allocate(id, id),
        formatText: c.format_text ?? id,
        statId: c.stat ?? null,
      };
    });

  // 18. Default Monster Level Stats
  const rawMonsterStats = readJsonIfExists<
    Record<
      string,
      {
        life: number;
        ally_life: number;
        armour: number;
        evasion: number;
        accuracy: number;
        experience: number;
        physical_damage: number;
      }
    >
  >(path.join(upstreamDataDir, "default_monster_stats.json"), {});

  const monsterLevelStats: MonsterLevelStat[] = Object.keys(rawMonsterStats)
    .map((k) => Number(k))
    .filter((n) => Number.isInteger(n))
    .sort((a, b) => a - b)
    .map((level) => {
      const m = rawMonsterStats[String(level)]!;
      return {
        level,
        life: m.life,
        allyLife: m.ally_life,
        armour: m.armour,
        evasion: m.evasion,
        accuracy: m.accuracy,
        experience: m.experience,
        physicalDamage: m.physical_damage,
      };
    });

  // Finalize first-class Stats table from all observed stat IDs
  const statSlugs = new SlugAllocator();
  const stats: Stat[] = Array.from(statFileMap.keys())
    .sort()
    .map((id) => ({
      id,
      slug: statSlugs.allocate(id, id),
      files: Array.from(statFileMap.get(id)!).sort(),
    }));

  return {
    patch,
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
  };
}

export const GENERATED_FILES: Array<[keyof Omit<ImportedDataset, "patch">, string]> = [
  ["itemClasses", "item_classes.json"],
  ["tags", "tags.json"],
  ["stats", "stats.json"],
  ["statDescriptions", "stat_descriptions.json"],
  ["baseItems", "base_items.json"],
  ["augments", "augments.json"],
  ["modifiers", "modifiers.json"],
  ["skillGems", "skill_gems.json"],
  ["grantedEffects", "granted_effects.json"],
  ["uniqueItems", "unique_items.json"],
  ["characterClasses", "character_classes.json"],
  ["ascendancies", "ascendancies.json"],
  ["passiveTree", "passive_tree.json"],
  ["additionalTrees", "additional_trees.json"],
  ["worldAreas", "world_areas.json"],
  ["buffs", "buffs.json"],
  ["keywords", "keywords.json"],
  ["flavourTexts", "flavour_texts.json"],
  ["costTypes", "cost_types.json"],
  ["monsterLevelStats", "monster_level_stats.json"],
];

export function writeGeneratedDataset(dataset: ImportedDataset, outDir: string): void {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [key, filename] of GENERATED_FILES) {
    const content = stableJsonStringify(dataset[key], false);
    fs.writeFileSync(path.join(outDir, filename), content, "utf8");
  }
  const meta = {
    patch: dataset.patch,
    generatedBy: "@freepoe/importers",
    notice: "GENERATED FILE — DO NOT HAND-EDIT. Edit overrides/ or content/ instead.",
  };
  fs.writeFileSync(path.join(outDir, "_meta.json"), stableJsonStringify(meta, true), "utf8");
}

export function checkGeneratedDataset(dataset: ImportedDataset, outDir: string): string[] {
  const mismatches: string[] = [];
  for (const [key, filename] of GENERATED_FILES) {
    const filePath = path.join(outDir, filename);
    const expected = stableJsonStringify(dataset[key], false);
    if (!fs.existsSync(filePath)) {
      mismatches.push(`Missing generated file: ${filename}`);
      continue;
    }
    const actual = fs.readFileSync(filePath, "utf8");
    if (actual !== expected) {
      mismatches.push(`Diverged generated file: ${filename}`);
    }
  }
  return mismatches;
}

export function loadGeneratedDataset(dir: string): ImportedDataset {
  const meta = readJson<{ patch: string }>(path.join(dir, "_meta.json"));
  const result = { patch: meta.patch } as Record<string, unknown>;
  for (const [key, filename] of GENERATED_FILES) {
    result[key] = readJson(path.join(dir, filename));
  }
  return result as unknown as ImportedDataset;
}
