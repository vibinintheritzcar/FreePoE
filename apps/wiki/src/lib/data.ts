import fs from "node:fs";
import path from "node:path";
import type {
  Ascendancy,
  Augment,
  BaseItem,
  Buff,
  CharacterClass,
  GrantedEffect,
  Keyword,
  PassiveNode,
  PassiveTree,
  ReleaseManifest,
  SkillGem,
  UniqueItem,
  WikiArticle,
  WorldArea,
} from "@freepoe/schema";
import { marked } from "marked";

const REPO_ROOT = path.resolve(process.cwd(), "..", "..");
const RELEASE_DIR = path.join(REPO_ROOT, "dist", "release");
const CHANGELOGS_DIR = path.join(REPO_ROOT, "changelogs");

const cache = new Map<string, unknown>();

function readCachedJson<T>(relPath: string): T {
  const full = path.join(RELEASE_DIR, relPath);
  if (!cache.has(full)) {
    cache.set(full, JSON.parse(fs.readFileSync(full, "utf8")));
  }
  return cache.get(full) as T;
}

export function getManifest(): ReleaseManifest {
  return readCachedJson<ReleaseManifest>("manifest.json");
}

export function getSkillGems(): SkillGem[] {
  return readCachedJson<SkillGem[]>("json/skill_gems.json");
}

export function getGrantedEffects(): GrantedEffect[] {
  return readCachedJson<GrantedEffect[]>("json/granted_effects.json");
}

export function getGrantedEffectsMap(): Map<string, GrantedEffect> {
  const key = "__grantedEffectsMap";
  if (!cache.has(key)) {
    cache.set(key, new Map(getGrantedEffects().map((e) => [e.id, e])));
  }
  return cache.get(key) as Map<string, GrantedEffect>;
}

export function getUniqueItems(): UniqueItem[] {
  return readCachedJson<UniqueItem[]>("json/unique_items.json");
}

export function getAugments(): Augment[] {
  return readCachedJson<Augment[]>("json/augments.json");
}

export function getBaseItems(): BaseItem[] {
  return readCachedJson<BaseItem[]>("json/base_items.json");
}

export function getCharacterClasses(): CharacterClass[] {
  return readCachedJson<CharacterClass[]>("json/character_classes.json");
}

export function getAscendancies(): Ascendancy[] {
  return readCachedJson<Ascendancy[]>("json/ascendancies.json");
}

export function getPassiveTree(): PassiveTree {
  return readCachedJson<PassiveTree>("json/passive_tree.json");
}

export function getNotableAndKeystonePassives(): PassiveNode[] {
  const key = "__notableKeystones";
  if (!cache.has(key)) {
    const tree = getPassiveTree();
    cache.set(
      key,
      tree.nodes.filter(
        (n) =>
          (n.nodeType === "keystone" || n.nodeType === "notable" || n.nodeType === "ascendancy_start") &&
          n.name.trim().length > 0
      )
    );
  }
  return cache.get(key) as PassiveNode[];
}

export function getPassiveNodeMap(): Map<number, PassiveNode> {
  const key = "__passiveNodeMap";
  if (!cache.has(key)) {
    cache.set(key, new Map(getPassiveTree().nodes.map((n) => [n.hash, n])));
  }
  return cache.get(key) as Map<number, PassiveNode>;
}

export function getPassiveNeighbors(hash: number): PassiveNode[] {
  const key = "__passiveAdj";
  if (!cache.has(key)) {
    const adj = new Map<number, Set<number>>();
    for (const e of getPassiveTree().edges) {
      if (!adj.has(e.fromHash)) adj.set(e.fromHash, new Set());
      if (!adj.has(e.toHash)) adj.set(e.toHash, new Set());
      adj.get(e.fromHash)!.add(e.toHash);
      adj.get(e.toHash)!.add(e.fromHash);
    }
    cache.set(key, adj);
  }
  const adj = cache.get(key) as Map<number, Set<number>>;
  const nodeMap = getPassiveNodeMap();
  const ids = Array.from(adj.get(hash) ?? []).sort((a, b) => a - b);
  return ids.map((h) => nodeMap.get(h)).filter((n): n is PassiveNode => Boolean(n));
}

export function getWikiArticles(): WikiArticle[] {
  return readCachedJson<WikiArticle[]>("json/wiki_articles.json");
}

export function getWorldAreas(): WorldArea[] {
  return readCachedJson<WorldArea[]>("json/world_areas.json");
}

export function getBuffs(): Buff[] {
  return readCachedJson<Buff[]>("json/buffs.json");
}

export function getKeywords(): Keyword[] {
  return readCachedJson<Keyword[]>("json/keywords.json");
}

export function getAdditionalTrees(): PassiveTree[] {
  return readCachedJson<PassiveTree[]>("json/additional_trees.json");
}

export interface ChangelogDoc {
  id: string;
  title: string;
  markdown: string;
  html: string;
}

export function getChangelogs(): ChangelogDoc[] {
  if (!fs.existsSync(CHANGELOGS_DIR)) return [];
  return fs
    .readdirSync(CHANGELOGS_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .reverse()
    .map((file) => {
      const id = file.replace(/\.md$/, "");
      const md = fs.readFileSync(path.join(CHANGELOGS_DIR, file), "utf8");
      const firstLine = md.split("\n")[0]?.replace(/^#\s*/, "") || id;
      return {
        id,
        title: firstLine,
        markdown: md,
        html: marked.parse(md, { async: false }) as string,
      };
    });
}

export function renderMarkdown(md: string): string {
  return marked.parse(md, { async: false }) as string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function stripPoeMarkup(text: string): string {
  return text.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");
}

export function formatCosts(costs?: Record<string, number>): string {
  if (!costs) return "—";
  const entries = Object.entries(costs);
  if (entries.length === 0) return "—";
  return entries.map(([k, v]) => `${v} ${k}`).join(", ");
}

export function withBase(pathname: string): string {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
  const clean = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${base}${clean}`;
}
