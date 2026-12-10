export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.length > 0 ? base : "unnamed";
}

/**
 * Deterministic slug allocator for URL/wiki-link aliases.
 * Primary keys are always PoE 2 internal IDs; slugs are strictly unique aliases per category.
 */
export class SlugAllocator {
  private readonly used = new Set<string>();

  allocate(preferredName: string, internalId: string): string {
    const base = slugify(preferredName || internalId);
    if (!this.used.has(base)) {
      this.used.add(base);
      return base;
    }
    const idTail = slugify(internalId.split("/").pop() ?? internalId);
    const withId = `${base}-${idTail}`;
    if (!this.used.has(withId)) {
      this.used.add(withId);
      return withId;
    }
    let counter = 2;
    while (this.used.has(`${withId}-${counter}`)) {
      counter++;
    }
    const unique = `${withId}-${counter}`;
    this.used.add(unique);
    return unique;
  }
}

export function sortObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortObjectKeys);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined) {
        sorted[key] = sortObjectKeys(record[key]);
      }
    }
    return sorted;
  }
  return value;
}

export function stableJsonStringify(value: unknown, pretty = false): string {
  return JSON.stringify(sortObjectKeys(value), null, pretty ? 2 : undefined) + "\n";
}
