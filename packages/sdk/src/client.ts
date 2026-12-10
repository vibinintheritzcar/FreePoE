import type {
  Ascendancy,
  Augment,
  BaseItem,
  CharacterClass,
  EntityType,
  GrantedEffect,
  ItemClass,
  Modifier,
  PassiveNode,
  PassiveTree,
  ReleaseManifest,
  SkillGem,
  Stat,
  StatDescription,
  Tag,
  UniqueItem,
  WikiArticle,
} from "@freepoe/schema";

export interface FreePoEBundleCollections {
  item_classes?: ItemClass[];
  tags?: Tag[];
  stats?: Stat[];
  stat_descriptions?: StatDescription[];
  base_items?: BaseItem[];
  augments?: Augment[];
  modifiers?: Modifier[];
  skill_gems?: SkillGem[];
  granted_effects?: GrantedEffect[];
  unique_items?: UniqueItem[];
  character_classes?: CharacterClass[];
  ascendancies?: Ascendancy[];
  passive_tree?: PassiveTree;
  wiki_articles?: WikiArticle[];
}

export interface FreePoELink {
  sourceType: EntityType;
  sourceId: string;
  targetType: EntityType;
  targetId: string;
  relation: string;
}

export interface FreePoEBundle {
  schemaVersion: string;
  releaseVersion: string;
  gamePatch: string;
  sourceDateEpoch: number;
  collections: FreePoEBundleCollections;
  links?: FreePoELink[];
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentPatch: string;
  latestPatch: string;
  latestReleaseVersion: string;
  manifest: ReleaseManifest;
}

export interface SearchHit {
  type: EntityType;
  id: string;
  slug: string;
  name: string;
  score: number;
}

export class FreePoEClient {
  public readonly gamePatch: string;
  public readonly releaseVersion: string;
  public readonly schemaVersion: string;
  public readonly collections: FreePoEBundleCollections;
  public readonly links: FreePoELink[];

  private readonly byTypeId = new Map<string, Record<string, unknown>>();
  private readonly byTypeSlug = new Map<string, Record<string, unknown>>();
  private readonly backlinks = new Map<string, FreePoELink[]>();
  private readonly passiveAdj = new Map<number, number[]>();
  private readonly passiveByHash = new Map<number, PassiveNode>();
  private readonly searchable: Array<{ type: EntityType; id: string; slug: string; name: string; haystack: string }> =
    [];

  constructor(bundle: FreePoEBundle) {
    this.gamePatch = bundle.gamePatch;
    this.releaseVersion = bundle.releaseVersion;
    this.schemaVersion = bundle.schemaVersion;
    this.collections = bundle.collections;
    this.links = bundle.links ?? [];

    const indexList = <T extends { id: string; slug: string; name?: string; title?: string }>(
      type: EntityType,
      items: T[] | undefined
    ) => {
      for (const item of items ?? []) {
        const rec = item as unknown as Record<string, unknown>;
        this.byTypeId.set(`${type}:${item.id}`, rec);
        this.byTypeSlug.set(`${type}:${item.slug}`, rec);
        const displayName = item.name ?? item.title ?? item.id;
        this.searchable.push({
          type,
          id: item.id,
          slug: item.slug,
          name: displayName,
          haystack: `${displayName} ${item.id} ${item.slug}`.toLowerCase(),
        });
      }
    };

    indexList("item_class", this.collections.item_classes);
    indexList("tag", this.collections.tags);
    indexList("stat", this.collections.stats);
    indexList("base_item", this.collections.base_items);
    indexList("augment", this.collections.augments);
    indexList("modifier", this.collections.modifiers);
    indexList("skill_gem", this.collections.skill_gems);
    indexList("granted_effect", this.collections.granted_effects);
    indexList("unique_item", this.collections.unique_items);
    indexList("character_class", this.collections.character_classes);
    indexList("ascendancy", this.collections.ascendancies);
    indexList("passive_node", this.collections.passive_tree?.nodes);
    indexList("wiki_article", this.collections.wiki_articles);

    for (const link of this.links) {
      const key = `${link.targetType}:${link.targetId}`;
      const list = this.backlinks.get(key) ?? [];
      list.push(link);
      this.backlinks.set(key, list);
    }

    if (this.collections.passive_tree) {
      for (const n of this.collections.passive_tree.nodes) {
        this.passiveByHash.set(n.hash, n);
      }
      const adjSets = new Map<number, Set<number>>();
      for (const e of this.collections.passive_tree.edges) {
        if (!adjSets.has(e.fromHash)) adjSets.set(e.fromHash, new Set());
        if (!adjSets.has(e.toHash)) adjSets.set(e.toHash, new Set());
        adjSets.get(e.fromHash)!.add(e.toHash);
        adjSets.get(e.toHash)!.add(e.fromHash);
      }
      for (const [k, set] of adjSets) {
        this.passiveAdj.set(k, Array.from(set).sort((a, b) => a - b));
      }
    }
  }

  static fromBundle(bundle: FreePoEBundle): FreePoEClient {
    return new FreePoEClient(bundle);
  }

  static async fromUrl(bundleUrl: string, fetchImpl: typeof fetch = fetch): Promise<FreePoEClient> {
    const res = await fetchImpl(bundleUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch FreePoE bundle from ${bundleUrl}: HTTP ${res.status}`);
    }
    const bundle = (await res.json()) as FreePoEBundle;
    return new FreePoEClient(bundle);
  }

  static async checkForUpdate(
    manifestUrl: string,
    currentPatch: string,
    fetchImpl: typeof fetch = fetch
  ): Promise<UpdateCheckResult> {
    const res = await fetchImpl(manifestUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch FreePoE manifest from ${manifestUrl}: HTTP ${res.status}`);
    }
    const manifest = (await res.json()) as ReleaseManifest;
    return {
      hasUpdate: manifest.gamePatch !== currentPatch,
      currentPatch,
      latestPatch: manifest.gamePatch,
      latestReleaseVersion: manifest.releaseVersion,
      manifest,
    };
  }

  getById<T = Record<string, unknown>>(type: EntityType, id: string): T | undefined {
    return this.byTypeId.get(`${type}:${id}`) as T | undefined;
  }

  getBySlug<T = Record<string, unknown>>(type: EntityType, slug: string): T | undefined {
    return this.byTypeSlug.get(`${type}:${slug}`) as T | undefined;
  }

  getBacklinks(type: EntityType, id: string): FreePoELink[] {
    return this.backlinks.get(`${type}:${id}`) ?? [];
  }

  getGrantedEffectsForGem(gemIdOrSlug: string): GrantedEffect[] {
    const gem =
      this.getById<SkillGem>("skill_gem", gemIdOrSlug) ?? this.getBySlug<SkillGem>("skill_gem", gemIdOrSlug);
    if (!gem) return [];
    return gem.grantsSkills
      .map((id) => this.getById<GrantedEffect>("granted_effect", id))
      .filter((e): e is GrantedEffect => Boolean(e));
  }

  getPassiveNeighbors(hash: number): PassiveNode[] {
    const hashes = this.passiveAdj.get(hash) ?? [];
    return hashes.map((h) => this.passiveByHash.get(h)).filter((n): n is PassiveNode => Boolean(n));
  }

  search(query: string, options?: { types?: EntityType[]; limit?: number }): SearchHit[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const allowed = options?.types ? new Set(options.types) : null;
    const limit = options?.limit ?? 25;

    const hits: SearchHit[] = [];
    for (const item of this.searchable) {
      if (allowed && !allowed.has(item.type)) continue;
      if (!item.haystack.includes(q)) continue;
      let score = 1;
      const lowerName = item.name.toLowerCase();
      if (lowerName === q || item.id.toLowerCase() === q) score = 100;
      else if (lowerName.startsWith(q)) score = 50;
      else if (lowerName.includes(q)) score = 20;
      hits.push({ type: item.type, id: item.id, slug: item.slug, name: item.name, score });
    }
    hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return hits.slice(0, limit);
  }
}
