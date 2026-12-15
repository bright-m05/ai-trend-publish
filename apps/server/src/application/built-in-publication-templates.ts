import {
  ChannelId,
  ChannelTemplateSourceKind,
  WorkspaceKind,
  type JsonObject,
} from "@trendpublish/contracts";
import { fingerprint } from "#runtime";
import {
  createWorkspaceEntity,
  WorkspaceRevisionConflictError,
  type WorkspaceRepository,
} from "#workspace";
import {
  parseWeixinLayoutDsl,
  WEIXIN_LAYOUT_COMPILER_VERSION,
  WEIXIN_LAYOUT_SCHEMA_VERSION,
  WEIXIN_LAYOUT_SPEC_EXAMPLE,
  WEIXIN_LAYOUT_TEMPLATE_KIND,
} from "../domain/publishing/channels/weixin-layout/index.ts";
import { WEIXIN_TEMPLATE_ARTIFACT_SCHEMA_VERSION } from "../domain/chatbot/weixin-template-artifact.ts";
import {
  WEIXIN_TEMPLATE_CHATBOT_PROFILE_ID,
  WEIXIN_TEMPLATE_CHATBOT_PROFILE_VERSION,
} from "../domain/chatbot/weixin-template-chatbot-profile.ts";

const sportsTemplateId = "preset-weixin-sports-hotspots";

export async function ensureBuiltInPublicationTemplates(workspace: WorkspaceRepository) {
  if (await workspace.get(WorkspaceKind.ChannelTemplate, sportsTemplateId)) return;

  const base = WEIXIN_LAYOUT_SPEC_EXAMPLE;
  const dsl = parseWeixinLayoutDsl({
    ...base,
    tokens: {
      ...base.tokens,
      colors: {
        ...base.tokens.colors,
        text: "#17262b",
        muted: "#405c57",
        accent: "#177b55",
        surface: "#ebf6ef",
        border: "#a8cbbb",
      },
      spacing: { ...base.tokens.spacing, section: 24 },
    },
    styles: {
      ...base.styles,
      header: {
        box: { margin: "0 0 $spacing.section", padding: "$spacing.block" },
        background: { color: "$colors.surface" },
        border: { leftWidth: 4, leftColor: "$colors.accent", radius: "$radii.panel" },
      },
      title: {
        ...base.styles.title,
        typography: { color: "$colors.text", fontSize: 24, fontWeight: 700, lineHeight: 1.4 },
      },
      heading: {
        ...base.styles.heading,
        box: { margin: "$spacing.section 0 $spacing.sm", padding: "0 0 0 $spacing.sm" },
        typography: { color: "$colors.accent", fontSize: 19, fontWeight: 700 },
      },
      lead: { typography: { color: "$colors.text", fontSize: "$fontSizes.body", lineHeight: 1.7 } },
      scorecard: {
        box: { padding: "$spacing.block", margin: "0 0 $spacing.block" },
        background: { color: "$colors.surface" },
        border: { radius: "$radii.panel", leftWidth: 3, leftColor: "$colors.accent" },
      },
    },
    components: {
      ...base.components,
      scorecard: { kind: "group", styleIds: ["scorecard"] },
    },
    assetSlots: [],
  });
  const designSummary =
    "深墨文字、球场绿标题和浅绿信息卡。用左竖线区分重点，保留适合手机阅读的段间距。";
  const tags = ["中国体育", "赛事快报", "体育热点"];
  const artifact: JsonObject = {
    outputMode: "prompt_with_dsl",
    prompt: [
      "为中国体育热点生成手机端公众号排版。导语突出已核实的赛果或官方回应，用小标题拆分关键转折及后续看点。",
      "只用 scorecard 高亮母稿中已有的比分、名次、时间或关键结论。非比赛新闻直接突出官方回应和后续时间节点。",
      "保留正文全部内容、原始顺序和来源。遇到未公布的赛果、名单或赛程，保持原文的不确定性，不补造信息。",
      "留白适度；引用和出处用弱化色。沿用母稿已有图片，没有图片时使用纯文字排版。",
    ].join("\n"),
    dsl: dsl as unknown as JsonObject,
    designSummary,
    provenance: { method: "consultation", tags },
    compilerVersion: WEIXIN_LAYOUT_COMPILER_VERSION,
  };
  const checksum = await fingerprint({
    profileId: WEIXIN_TEMPLATE_CHATBOT_PROFILE_ID,
    profileVersion: WEIXIN_TEMPLATE_CHATBOT_PROFILE_VERSION,
    kind: WEIXIN_LAYOUT_TEMPLATE_KIND,
    schemaVersion: WEIXIN_TEMPLATE_ARTIFACT_SCHEMA_VERSION,
    payload: artifact,
  });
  const versionId = `template-version-${checksum.slice(0, 24)}`;
  const now = new Date();
  const template = createWorkspaceEntity(
    {
      id: sportsTemplateId,
      name: "体育热点 · 赛场快报",
      description: designSummary,
      enabled: true,
      channel: ChannelId.WeixinOfficialAccount,
      publicationType: "article",
      templateKind: WEIXIN_LAYOUT_TEMPLATE_KIND,
      activeVersionId: versionId,
      versions: [
        {
          id: versionId,
          version: 1,
          schemaVersion: WEIXIN_LAYOUT_SCHEMA_VERSION,
          checksum,
          compilerVersion: WEIXIN_LAYOUT_COMPILER_VERSION,
          artifact,
          artifactSchemaVersion: WEIXIN_TEMPLATE_ARTIFACT_SCHEMA_VERSION,
          profileId: WEIXIN_TEMPLATE_CHATBOT_PROFILE_ID,
          profileVersion: WEIXIN_TEMPLATE_CHATBOT_PROFILE_VERSION,
          artifactChecksum: checksum,
          source: { kind: ChannelTemplateSourceKind.BuiltIn, tags },
          createdAt: now.toISOString(),
        },
      ],
    },
    now,
  );
  try {
    await workspace.save(WorkspaceKind.ChannelTemplate, template);
  } catch (error) {
    if (!(error instanceof WorkspaceRevisionConflictError)) throw error;
  }
}
