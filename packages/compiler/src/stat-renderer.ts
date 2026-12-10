import type { StatDescription, StatDescriptionCondition, StatDescriptionVariant } from "@freepoe/schema";

export interface StatInput {
  statId: string;
  min: number;
  max: number;
}

function stripPoeMarkup(text: string): string {
  // Replace [Key|Display] -> Display and [Display] -> Display
  return text.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");
}

function applyHandlers(value: number, handlers: string[]): number {
  let v = value;
  for (const h of handlers) {
    switch (h) {
      case "negate":
      case "negate_and_double":
        v = h === "negate_and_double" ? -v * 2 : -v;
        break;
      case "divide_by_one_hundred":
      case "divide_by_one_hundred_2dp":
      case "divide_by_one_hundred_2dp_if_required":
      case "divide_by_one_hundred_and_negate":
        v = h === "divide_by_one_hundred_and_negate" ? -v / 100 : v / 100;
        break;
      case "divide_by_ten_0dp":
      case "divide_by_ten_1dp":
      case "divide_by_ten_1dp_if_required":
        v = v / 10;
        break;
      case "divide_by_one_thousand":
      case "milliseconds_to_seconds":
      case "milliseconds_to_seconds_0dp":
      case "milliseconds_to_seconds_1dp":
      case "milliseconds_to_seconds_2dp":
      case "milliseconds_to_seconds_2dp_if_required":
        v = v / 1000;
        break;
      case "deciseconds_to_seconds":
        v = v / 10;
        break;
      case "per_minute_to_per_second":
      case "per_minute_to_per_second_0dp":
      case "per_minute_to_per_second_1dp":
      case "per_minute_to_per_second_2dp":
      case "per_minute_to_per_second_2dp_if_required":
        v = v / 60;
        break;
      case "times_twenty":
        v = v * 20;
        break;
      case "times_one_point_five":
        v = v * 1.5;
        break;
      default:
        break;
    }
  }
  return Math.round(v * 100) / 100;
}

function matchesCondition(value: number, cond: StatDescriptionCondition | undefined): boolean {
  if (!cond) return true;
  let ok = true;
  if (typeof cond.min === "number" && value < cond.min) ok = false;
  if (typeof cond.max === "number" && value > cond.max) ok = false;
  return cond.negated ? !ok : ok;
}

function formatNumber(min: number, max: number, fmt: string): string {
  const isRange = min !== max;
  const raw = isRange ? `(${min}-${max})` : String(min);
  if (fmt === "+#" || fmt === "+#%") {
    const prefix = min >= 0 ? "+" : "";
    return `${prefix}${raw}`;
  }
  return raw;
}

const FILE_PRIORITY: Record<string, number> = {
  "stat_descriptions.json": 1,
  "passive_skill_stat_descriptions.json": 2,
  "active_skill_gem_stat_descriptions.json": 3,
  "gem_stat_descriptions.json": 4,
};

export class StatTextRenderer {
  private readonly singleStatIndex = new Map<string, StatDescription>();
  private readonly multiStatIndex = new Map<string, StatDescription[]>();

  constructor(descriptions: StatDescription[]) {
    const sorted = [...descriptions].sort((a, b) => {
      const pa = FILE_PRIORITY[a.sourceFile] ?? 100;
      const pb = FILE_PRIORITY[b.sourceFile] ?? 100;
      if (pa !== pb) return pa - pb;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

    for (const desc of sorted) {
      if (desc.hidden || desc.english.length === 0) continue;
      if (desc.statIds.length === 1) {
        const sid = desc.statIds[0]!;
        if (!this.singleStatIndex.has(sid)) {
          this.singleStatIndex.set(sid, desc);
        }
      } else if (desc.statIds.length > 1) {
        const firstId = desc.statIds[0]!;
        const list = this.multiStatIndex.get(firstId) ?? [];
        list.push(desc);
        this.multiStatIndex.set(firstId, list);
      }
    }
  }

  private renderWithDescription(desc: StatDescription, matchedStats: StatInput[]): string | null {
    const variant: StatDescriptionVariant | undefined = desc.english.find((v) =>
      matchedStats.every((st, idx) => {
        const rep = st.max !== 0 ? st.max : st.min;
        return matchesCondition(rep, v.condition[idx]);
      })
    );
    if (!variant || !variant.string) return null;

    let rendered = variant.string;
    for (let idx = 0; idx < matchedStats.length; idx++) {
      const st = matchedStats[idx]!;
      const handlers = variant.indexHandlers[idx] ?? [];
      const minVal = applyHandlers(st.min, handlers);
      const maxVal = applyHandlers(st.max, handlers);
      const fmt = variant.format[idx] ?? "#";
      const formatted = formatNumber(minVal, maxVal, fmt);
      const placeholder = new RegExp(`\\{${idx}(?::[^}]+)?\\}`, "g");
      rendered = rendered.replace(placeholder, formatted);
    }

    return stripPoeMarkup(rendered);
  }

  renderStat(stat: StatInput): string | null {
    const desc = this.singleStatIndex.get(stat.statId);
    if (!desc) return null;
    return this.renderWithDescription(desc, [stat]);
  }

  renderStats(stats: StatInput[]): string[] {
    const lines: string[] = [];
    const byId = new Map<string, StatInput>();
    for (const st of stats) {
      byId.set(st.statId, st);
    }
    const consumed = new Set<string>();

    // First pass: match multi-stat descriptions (e.g., "Adds X to Y Lightning Damage")
    for (const st of stats) {
      if (consumed.has(st.statId)) continue;
      const candidates = this.multiStatIndex.get(st.statId);
      if (!candidates) continue;
      for (const desc of candidates) {
        if (desc.statIds.every((id) => byId.has(id) && !consumed.has(id))) {
          const matched = desc.statIds.map((id) => byId.get(id)!);
          const line = this.renderWithDescription(desc, matched);
          if (line) {
            lines.push(line);
            for (const id of desc.statIds) consumed.add(id);
            break;
          }
        }
      }
    }

    // Second pass: render remaining individual stats
    for (const st of stats) {
      if (consumed.has(st.statId)) continue;
      const line = this.renderStat(st);
      if (line) {
        lines.push(line);
        consumed.add(st.statId);
      }
    }

    return lines;
  }
}
