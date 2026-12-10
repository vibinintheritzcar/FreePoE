import type { APIRoute } from "astro";
import { getNotableAndKeystonePassives, getPassiveTree } from "../../lib/data.js";

export const GET: APIRoute = () => {
  const tree = getPassiveTree();
  const groupMap = new Map(tree.groups.map((g) => [g.id, g]));
  const browsable = new Set(getNotableAndKeystonePassives().map((n) => n.slug));

  const nodes = tree.nodes
    .map((n) => {
      if (n.groupId == null) return null;
      const g = groupMap.get(n.groupId);
      if (!g) return null;
      const orbit = n.orbit ?? 0;
      const orbitIdx = n.orbitIndex ?? 0;
      const radius = tree.orbitRadii[orbit] ?? 0;
      const count = tree.skillsPerOrbit[orbit] ?? 1;
      const angle = (2 * Math.PI * orbitIdx) / Math.max(count, 1);
      const x = Math.round((g.x + radius * Math.sin(angle)) * 10) / 10;
      const y = Math.round((g.y - radius * Math.cos(angle)) * 10) / 10;
      return {
        h: n.hash,
        g: n.gameId,
        s: browsable.has(n.slug) ? n.slug : "",
        n: n.name,
        t: n.nodeType,
        x,
        y,
        d: n.derivedText ?? [],
      };
    })
    .filter((n): n is NonNullable<typeof n> => n !== null);

  const edges = tree.edges.map((e) => [e.fromHash, e.toHash]);

  return new Response(JSON.stringify({ roots: tree.roots, nodes, edges }), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
