import type { ArticleDocument } from "@trendpublish/contracts";

const editorialHeading =
  /^\s*(?:#{1,6}\s*)?(?:(?:\*\*|__|【)\s*)?(?:封面构思|封面设计|内文配图建议|配图提示词|编辑备注)\s*(?:[（(](?:编辑用|编辑备注|内部|仅供编辑)[）)])?(?:\*\*|__|】|[：:]|\s*$)/mu;

export function stripEditorialNotes(markdown: string): string {
  const note = editorialHeading.exec(markdown);
  if (!note) return markdown.trim();
  return markdown
    .slice(0, note.index)
    .replace(/\n\s*(?:---|\*\*\*)\s*$/u, "")
    .trimEnd();
}

export function stripDocumentEditorialNotes(document: ArticleDocument): ArticleDocument {
  const blocks = document.root.children;
  const note = blocks.findIndex((block) => {
    if (block.type !== "paragraph" && block.type !== "heading") return false;
    const first = block.children[0];
    if (first?.type === "text") return editorialHeading.test(first.text);
    if (first?.type !== "strong" && first?.type !== "emphasis") return false;
    const label = first.children[0];
    return label?.type === "text" && editorialHeading.test(label.text);
  });
  if (note < 0) return document;

  const end = blocks[note - 1]?.type === "thematic-break" ? note - 1 : note;
  return { ...document, root: { ...document.root, children: blocks.slice(0, end) } };
}

export function articleCharacterCount(markdown: string): number {
  const body = markdown
    .replace(/!?\[([^\]]*)\]\(evidence:\/\/[^)]+\)/gu, "")
    .replace(/!\[[^\]]*\]\([^)]+\)/gu, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1");
  return body.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
}
