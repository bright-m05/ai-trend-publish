import { z } from "zod";
import { ConnectorCategory, defineConnector, type ConnectorCreateContext } from "../definition.ts";
import { ConnectorError } from "../errors.ts";
import type { CallContext, ImageClient, ImageInput, SourceSearchInput } from "../types.ts";
import { openAICompatibleConnector } from "./openai-compatible.ts";
import { assertPublicHttpUrl } from "../url-policy.ts";
import { filterCandidatesByDomains, filterCandidatesByTimeRange } from "./source-parsers.ts";

const settingsSchema = z.object({
  baseUrl: z.string().trim().url(),
  model: z.literal("codex").default("codex"),
});
const credentialsSchema = z.object({ apiKey: z.string().trim().min(32) });
type Settings = z.infer<typeof settingsSchema>;
type Credentials = z.infer<typeof credentialsSchema>;

const sharedDefinition = {
  category: ConnectorCategory.Model,
  version: 1,
  settingsSchema,
  credentialsSchema,
  requestOverrides: false,
  fields: [
    {
      key: "baseUrl",
      location: "settings",
      label: "本地AI连接地址",
      input: "url",
      required: true,
      placeholder: "http://127.0.0.1:18081/v1",
      description: "填写 TrendPublish 服务能访问的桥接地址，以 /v1 结尾。",
      order: 10,
    },
    {
      key: "apiKey",
      location: "credentials",
      label: "桥接密钥",
      input: "password",
      required: true,
      description: "填写本地AI连接 config.json 中的 token。",
      order: 20,
    },
  ],
} as const;

export const localChatConnector = defineConnector({
  ...sharedDefinition,
  fields: [...sharedDefinition.fields],
  id: "local-ai-chat",
  displayName: "本地对话",
  description: "通过本地AI连接复用 Codex 登录进行对话、写作和工具调用。",
  group: "对话与向量模型",
  capabilities: ["chat", "tool-calling"],
  create(context) {
    return { chat: openAICompatibleConnector.create(context).chat };
  },
  async check(context, signal) {
    const status = await readBridgeStatus(context, "chat", signal);
    if (status?.chat !== true) {
      throw new ConnectorError({ kind: "configuration", message: "本地AI连接未启用对话" });
    }
    return "连接成功，Codex 已登录且桥接已开启对话";
  },
});

const imageGeneration = { name: "image.generate", capability: "image" } as const;

interface LocalImageResponse {
  data?: Array<{ b64_json?: string; mime_type?: string }>;
}

function bridgeUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path}`;
}

function authorize(apiKey: string): Record<string, string> {
  return { Authorization: `Bearer ${apiKey}` };
}

async function readBridgeStatus(
  context: ConnectorCreateContext<Settings, Credentials>,
  capability: "chat" | "image" | "source-search",
  signal?: AbortSignal,
) {
  const response = await context.execute(
    { name: "connection.check", capability },
    { url: bridgeUrl(context.settings.baseUrl, "status"), method: "GET" },
    { signal },
    authorize(context.credentials.apiKey),
  );
  return response.json<{ chat?: boolean; images?: boolean; search?: boolean }>();
}

class LocalImageClient implements ImageClient {
  constructor(private readonly context: ConnectorCreateContext<Settings, Credentials>) {}

  async generate(input: ImageInput, callContext?: CallContext) {
    const { settings, credentials } = this.context;
    const response = await this.context.execute(
      imageGeneration,
      {
        method: "POST",
        url: bridgeUrl(settings.baseUrl, "images/generations"),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: settings.model,
          prompt: input.prompt,
          response_format: "b64_json",
          n: input.n ?? 1,
          ...(input.size ? { size: input.size } : {}),
          ...(input.aspect_ratio ? { aspect_ratio: input.aspect_ratio } : {}),
        }),
      },
      callContext,
      authorize(credentials.apiKey),
    );
    const item = response.json<LocalImageResponse>()?.data?.[0];
    if (
      !item?.b64_json ||
      !item.mime_type ||
      !["image/png", "image/jpeg", "image/webp"].includes(item.mime_type)
    ) {
      throw new ConnectorError({ kind: "invalid_response", message: "本地生图未返回有效图片" });
    }
    return { images: [{ base64: item.b64_json, mimeType: item.mime_type }] };
  }
}

export const localImageConnector = defineConnector({
  ...sharedDefinition,
  fields: [...sharedDefinition.fields],
  id: "local-ai-image",
  displayName: "本地生图",
  description: "通过本地AI连接调用 Codex 的内置生图工具。",
  group: "图片生成",
  capabilities: ["image"],
  create(context) {
    return { image: new LocalImageClient(context) };
  },
  async check(context, signal) {
    const status = await readBridgeStatus(context, "image", signal);
    if (status?.images !== true) {
      throw new ConnectorError({ kind: "configuration", message: "请在本地AI连接中启用 images" });
    }
    return "连接成功，Codex 已登录且桥接已开启生图";
  },
});

const localSearchResponse = z.object({
  results: z.array(
    z.object({
      title: z.string().trim().min(1),
      url: z.string().url(),
      snippet: z.string().optional(),
      publishedAt: z.string().nullable().optional(),
    }),
  ),
});

export const localSearchConnector = defineConnector({
  ...sharedDefinition,
  category: ConnectorCategory.Source,
  fields: [...sharedDefinition.fields],
  id: "local-ai-search",
  displayName: "本地搜索",
  description: "通过本地AI连接复用 Codex 登录，搜索公开网页并返回标题、原文链接和摘要。",
  group: "联网搜索引擎",
  capabilities: ["source-search"],
  create(context) {
    return {
      "source-search": {
        async search(input: SourceSearchInput, call: CallContext = {}) {
          const limit = Math.min(input.limit ?? 8, 20);
          const includeDomains = input.includeDomains?.flatMap((domain) => {
            const value = domain.trim();
            if (!value) return [];
            const host = URL.parse(value.includes("://") ? value : `https://${value}`)?.hostname;
            return host && host.includes(".") ? [host] : [];
          });
          const response = await context.execute(
            { name: "source.search", capability: "source-search" },
            {
              url: bridgeUrl(context.settings.baseUrl, "search"),
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...input, limit, includeDomains }),
            },
            call,
            authorize(context.credentials.apiKey),
          );
          const payload = localSearchResponse.safeParse(response.json());
          if (!payload.success) {
            throw new ConnectorError({
              kind: "invalid_response",
              message: "本地搜索没有返回有效结果列表",
            });
          }
          const seen = new Set<string>();
          const candidates = payload.data.results.flatMap((item) => {
            const url = new URL(item.url);
            try {
              assertPublicHttpUrl(url.href);
            } catch {
              return [];
            }
            if (url.username || url.password) return [];
            url.hash = "";
            if (seen.has(url.href)) return [];
            seen.add(url.href);
            const date = item.publishedAt ? Date.parse(item.publishedAt) : NaN;
            return [
              {
                id: url.href,
                title: item.title.slice(0, 300),
                url: url.href,
                ...(item.snippet?.trim() ? { snippet: item.snippet.trim().slice(0, 800) } : {}),
                ...(Number.isFinite(date) ? { publishedAt: new Date(date).toISOString() } : {}),
                sourceName: "local-ai-search",
              },
            ];
          });
          return filterCandidatesByDomains(
            filterCandidatesByTimeRange(candidates, input.timeRange),
            includeDomains,
          ).slice(0, limit);
        },
      },
    };
  },
  async check(context, signal) {
    const status = await readBridgeStatus(context, "source-search", signal);
    if (status?.search !== true) {
      throw new ConnectorError({ kind: "configuration", message: "请更新本地AI桥接并启用 search" });
    }
    return "连接成功，Codex 已登录且桥接已开启联网搜索";
  },
});
