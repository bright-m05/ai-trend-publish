import { describe, expect, test } from "vitest";
import { ExtensionPlatformId, type ExtensionAccountSlot } from "@trendpublish/contracts";
import { resolveAccountImport } from "./account-import.ts";

function slot(slotId: string, platform: ExtensionPlatformId): ExtensionAccountSlot {
  return {
    slotId,
    platform,
    platformUserId: "user-" + slotId,
    username: slotId,
    status: "active",
    createdAt: "2026-12-15T00:00:00.000Z",
    lastVerifiedAt: "2026-12-15T00:00:00.000Z",
  };
}

describe("publishing account import", () => {
  const first = slot("weixin-first", ExtensionPlatformId.WeixinWeb);
  const second = slot("weixin-second", ExtensionPlatformId.WeixinWeb);
  const other = slot("other", ExtensionPlatformId.Weibo);
  const vault = [first, { ...second, cookies: [{ name: "test", value: "not public" }] }, other];

  test("selects exactly the checked account and sends only public fields", () => {
    expect(resolveAccountImport(vault, { slotIds: [second.slotId, second.slotId] })).toEqual({
      slots: [
        {
          slotId: second.slotId,
          platform: second.platform,
          platformUserId: second.platformUserId,
          username: second.username,
        },
      ],
      missing: false,
    });
  });

  test("an empty or invalid selection never broadens to the full vault", () => {
    expect(resolveAccountImport(vault, { slotIds: [] })).toEqual({ slots: [], missing: false });
    expect(resolveAccountImport(vault, { slotIds: [first.slotId, "removed"] })).toEqual({
      slots: [],
      missing: true,
    });
  });

  test("a platform-scoped scan only offers accounts from that platform", () => {
    const result = resolveAccountImport(vault, { platforms: [ExtensionPlatformId.WeixinWeb] });
    expect(result.slots.map(({ slotId }) => slotId)).toEqual([first.slotId, second.slotId]);
  });
});
