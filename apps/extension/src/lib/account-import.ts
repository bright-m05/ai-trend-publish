import type {
  ExtensionAccountSlot,
  ExtensionAutoBindSlotInput,
  ExtensionPlatformId,
} from "@trendpublish/contracts";

type AccountImportSelection =
  | { slotIds: readonly string[] }
  | { platforms?: readonly ExtensionPlatformId[] };

export function resolveAccountImport(
  vault: readonly ExtensionAccountSlot[],
  selection: AccountImportSelection,
): { slots: ExtensionAutoBindSlotInput[]; missing: boolean } {
  const eligible = vault.filter((slot) => slot.status === "active");
  let selected: ExtensionAccountSlot[];
  if ("slotIds" in selection) {
    const selectedIds = new Set(selection.slotIds);
    selected = eligible.filter((slot) => selectedIds.has(slot.slotId));
    if (selected.length !== selectedIds.size) return { slots: [], missing: true };
  } else {
    selected = eligible.filter((slot) => selection.platforms?.includes(slot.platform) ?? true);
  }
  return {
    slots: selected.map(({ slotId, platform, label, platformUserId, username }) => ({
      slotId,
      platform,
      ...(label ? { label } : {}),
      platformUserId,
      username,
    })),
    missing: false,
  };
}
