import { describe, expect, it } from "vitest";
import {
  exportAllJsonSchemas,
  ModifierSchema,
  OverrideFileSchema,
  PassiveTreeSchema,
  SCHEMA_REGISTRY,
} from "@freepoe/schema";

describe("@freepoe/schema", () => {
  it("exports Draft 2020-12 JSON Schemas natively via Zod 4 for every registered schema", () => {
    const schemas = exportAllJsonSchemas();
    const expectedKeys = Object.keys(SCHEMA_REGISTRY).sort();
    expect(Object.keys(schemas).sort()).toEqual(expectedKeys);

    for (const key of expectedKeys) {
      const js = schemas[key as keyof typeof schemas];
      expect(js["$schema"]).toBe("https://json-schema.org/draft/2020-12/schema");
      expect(js["type"]).toBe("object");
    }
  });

  it("validates Modifier keyed by internal ID with structured stat ranges", () => {
    const parsed = ModifierSchema.parse({
      id: "Strength1",
      slug: "of-the-brute",
      name: "of the Brute",
      domain: "item",
      generationType: "suffix",
      type: "Strength",
      groups: ["Strength"],
      requiredLevel: 1,
      isEssenceOnly: false,
      addsTags: [],
      implicitTags: ["attribute"],
      spawnWeights: [{ tag: "ring", weight: 1 }],
      stats: [{ statId: "additional_strength", min: 5, max: 8 }],
    });
    expect(parsed.id).toBe("Strength1");
    expect(parsed.stats[0]?.statId).toBe("additional_strength");
  });

  it("validates PassiveTree graph schema with nodes, groups, edges, and orbits", () => {
    const tree = PassiveTreeSchema.parse({
      treeId: "Default",
      title: "Passive Skill Tree",
      roots: [50459],
      orbitRadii: [0, 82],
      skillsPerOrbit: [1, 12],
      groups: [{ id: 1, x: 10, y: 20, flag: 0, nodeHashes: [50459, 4] }],
      nodes: [
        {
          id: "50459",
          hash: 50459,
          gameId: "root_str",
          slug: "root-str",
          name: "Root",
          nodeType: "class_start",
          groupId: 1,
          orbit: 0,
          orbitIndex: 0,
          stats: [],
        },
      ],
      edges: [{ fromHash: 50459, toHash: 4, spline: 0 }],
    });
    expect(tree.edges).toHaveLength(1);
    expect(tree.nodes[0]?.nodeType).toBe("class_start");
  });

  it("requires explicit expected value in OverrideFileSchema", () => {
    expect(() =>
      OverrideFileSchema.parse({
        entityType: "modifier",
        targetId: "Strength1",
        reason: "Missing op",
        patches: [{ path: "requiredLevel", op: "unknown", value: 2 }],
      })
    ).toThrow();
  });
});
