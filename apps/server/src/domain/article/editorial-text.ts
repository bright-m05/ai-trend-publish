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

export function articleCharacterCount(markdown: string): number {
  const body = markdown
    .replace(/!?\[([^\]]*)\]\(evidence:\/\/[^)]+\)/gu, "")
    .replace(/!\[[^\]]*\]\([^)]+\)/gu, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1");
  return body.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
}
