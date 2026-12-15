import { expect, test } from "vitest";
import { articleCharacterCount, stripEditorialNotes } from "./editorial-text.ts";

test("clips terminal production notes and excludes evidence links from body length", () => {
  const original =
    "天气变化。[来源](evidence://weather)\n\n---\n\n**封面构思（编辑用）** 独立制作封面。";
  const readable = stripEditorialNotes(original);
  expect(readable).toBe("天气变化。[来源](evidence://weather)");
  expect(articleCharacterCount(readable)).toBe(4);
});

test("preserves ordinary prose mentioning a cover", () => {
  expect(stripEditorialNotes("她谈到了当年封面构思的由来。")).toBe("她谈到了当年封面构思的由来。");
});
