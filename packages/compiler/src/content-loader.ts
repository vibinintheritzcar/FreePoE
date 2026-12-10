import fs from "node:fs";
import path from "node:path";
import { EntityNoteSchema, WikiArticleSchema, type EntityNote, type WikiArticle } from "@freepoe/schema";
import matter from "gray-matter";

function walkMarkdown(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMarkdown(full));
    } else if (entry.name.endsWith(".md")) {
      results.push(full);
    }
  }
  return results.sort();
}

export function extractWikiLinks(markdown: string): string[] {
  const regex = /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g;
  const targets: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const target = match[1]?.trim();
    if (target) targets.push(target);
  }
  return targets;
}

export function loadContentDir(contentDir: string): {
  articles: WikiArticle[];
  notes: EntityNote[];
} {
  const articlesDir = path.join(contentDir, "articles");
  const notesDir = path.join(contentDir, "notes");

  const articles: WikiArticle[] = walkMarkdown(articlesDir).map((filePath) => {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = matter(raw);
    const relPath = path.relative(contentDir, filePath).replace(/\\/g, "/");
    return WikiArticleSchema.parse({
      ...parsed.data,
      bodyMarkdown: parsed.content.trim(),
      sourcePath: relPath,
    });
  });

  const notes: EntityNote[] = walkMarkdown(notesDir).map((filePath) => {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = matter(raw);
    const relPath = path.relative(contentDir, filePath).replace(/\\/g, "/");
    return EntityNoteSchema.parse({
      ...parsed.data,
      bodyMarkdown: parsed.content.trim(),
      sourcePath: relPath,
    });
  });

  articles.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  notes.sort((a, b) => (a.targetId < b.targetId ? -1 : a.targetId > b.targetId ? 1 : 0));

  return { articles, notes };
}
