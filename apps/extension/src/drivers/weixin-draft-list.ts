interface DraftListRecord {
  id: string;
  title: string;
  updatedAt?: number;
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function jsonObject(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "string") return object(value);
  try {
    return object(JSON.parse(value));
  } catch {
    return undefined;
  }
}

function numericId(value: unknown): string | undefined {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return;
  if (typeof value !== "string" && typeof value !== "number") return;
  const id = String(value);
  return /^[1-9]\d*$/.test(id) ? id : undefined;
}

export function readWeixinDraftList(value: unknown): DraftListRecord[] {
  const response = jsonObject(value);
  if (!response) return [];
  const status = object(response.base_resp)?.ret ?? response.ret;
  if (status !== undefined && status !== 0 && status !== "0") return [];
  const draftList =
    jsonObject(response.appmsg_list) ??
    jsonObject(response.app_msg_list) ??
    jsonObject(response.appmsg_info);
  const rows = [
    response.app_msg_list,
    response.appmsg_list,
    response.item_list,
    draftList?.item,
    draftList?.item_list,
    draftList?.app_msg_list,
    draftList?.appmsg_list,
    draftList?.list,
  ].find(Array.isArray);
  if (!rows) return [];
  return rows.flatMap((row) => {
    const entry = jsonObject(row);
    const details = jsonObject(entry?.appmsg_info) ?? entry;
    if (!details) return [];
    const id = numericId(details.appmsgid ?? details.app_id ?? details.id ?? entry?.appmsgid);
    const firstArticle = Array.isArray(details.appmsgex) ? object(details.appmsgex[0]) : undefined;
    const title = details.title ?? firstArticle?.title;
    if (!id || typeof title !== "string") return [];
    const timestamp = details.update_time ?? entry?.update_time;
    const time =
      typeof timestamp === "number" || typeof timestamp === "string" ? Number(timestamp) : 0;
    return [{ id, title, ...(time > 0 ? { updatedAt: time < 1e12 ? time * 1000 : time } : {}) }];
  });
}

export async function lookupWeixinDraft(
  fetcher: typeof fetch,
  editorUrl: URL,
  title: string,
  attemptedAt: number,
): Promise<{ id: string; recent: boolean } | undefined> {
  if (editorUrl.origin !== "https://mp.weixin.qq.com" || !editorUrl.searchParams.get("token"))
    return;
  const url = new URL("/cgi-bin/appmsg", editorUrl.origin);
  url.search = new URLSearchParams({
    action: "list_ex",
    type: "77",
    sub: "all",
    begin: "0",
    count: "30",
    token: editorUrl.searchParams.get("token")!,
    lang: "zh_CN",
    f: "json",
    ajax: "1",
  }).toString();
  const normalize = (value: string) => value.replace(/[\s\u200b\ufeff]/gu, "");
  try {
    const response = await fetcher(url.href, {
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return;
    const matching = readWeixinDraftList(await response.json()).filter(
      (draft) =>
        normalize(draft.title) === normalize(title) &&
        (draft.updatedAt ?? attemptedAt) >= attemptedAt - 120_000,
    );
    const ids = new Set(matching.map((draft) => draft.id));
    if (ids.size === 1) {
      return {
        id: matching[0]!.id,
        recent: matching.some((draft) => draft.updatedAt !== undefined),
      };
    }
  } catch {
    // Lookup is read-only and optional. An unavailable list must never trigger another save.
  }
}
