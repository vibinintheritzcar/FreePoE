import type { APIRoute } from "astro";
import {
  getAugments,
  getGrantedEffectsMap,
  getNotableAndKeystonePassives,
  getSkillGems,
  getUniqueItems,
  stripPoeMarkup,
} from "../../lib/data.js";

export const GET: APIRoute = () => {
  const tooltips: Record<
    string,
    { type: string; id: string; name: string; subtitle: string; lines: string[]; url: string }
  > = {};

  const effectsMap = getGrantedEffectsMap();

  for (const g of getSkillGems()) {
    const firstEff = g.grantsSkills[0] ? effectsMap.get(g.grantsSkills[0]) : undefined;
    const desc = firstEff?.activeSkill?.description ? stripPoeMarkup(firstEff.activeSkill.description) : "";
    tooltips[`gem:${g.slug}`] = {
      type: "gem",
      id: g.id,
      name: g.name,
      subtitle: `${g.gemType} gem · ${g.tags.slice(0, 4).join(", ")}`,
      lines: desc ? [desc] : [],
      url: `/gems/${g.slug}/`,
    };
  }

  for (const u of getUniqueItems()) {
    tooltips[`unique:${u.slug}`] = {
      type: "unique",
      id: u.id,
      name: u.name,
      subtitle: u.baseItemName ? `Unique ${u.baseItemName}` : `Unique ${u.itemClass}`,
      lines:
        u.explicits && u.explicits.length > 0
          ? [...(u.implicits ?? []), ...u.explicits].slice(0, 6)
          : [`Size: ${u.inventoryWidth}×${u.inventoryHeight}`],
      url: `/uniques/${u.slug}/`,
    };
  }

  for (const a of getAugments()) {
    tooltips[`augment:${a.slug}`] = {
      type: "augment",
      id: a.id,
      name: a.name,
      subtitle: `Augment (${a.effects.map((e) => e.slot).join(", ")})`,
      lines: a.effects.slice(0, 3).map((e) => `${e.slot}: ${e.derivedText.join("; ")}`),
      url: `/augments/${a.slug}/`,
    };
  }

  for (const p of getNotableAndKeystonePassives()) {
    tooltips[`passive:${p.slug}`] = {
      type: "passive",
      id: p.id,
      name: p.name,
      subtitle: `${p.nodeType} passive (hash ${p.hash})`,
      lines: (p.derivedText ?? []).slice(0, 5),
      url: `/passives/${p.slug}/`,
    };
  }

  return new Response(JSON.stringify(tooltips), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
