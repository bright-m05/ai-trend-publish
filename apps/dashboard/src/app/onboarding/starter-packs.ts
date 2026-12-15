import {
  ContentStrategyId,
  EmptySignalPolicy,
  type SaveContentPlanPayload,
  type SaveIdentityPayload,
} from "#platform/api/types.ts";

export interface OnboardingStarterPack {
  id: string;
  name: string;
  badge: string;
  summary: string;
  sourcePackId: string;
  sourceTags: string[];
  strategyId: ContentStrategyId;
  planName: string;
  sampleTopic: string;
  identity: SaveIdentityPayload;
}

export const ONBOARDING_STARTER_PACKS: readonly OnboardingStarterPack[] = [
  {
    id: "ai-engineering",
    name: "AI 工程与前沿论文雷达",
    badge: "零 Key · 开发者最爱",
    summary: "自动追踪 Hugging Face 论文、GitHub AI 热榜、HN、r/LocalLLaMA 与 Anthropic 动态。",
    sourcePackId: "ai-engineering-frontier",
    sourceTags: ["AI", "工程"],
    strategyId: ContentStrategyId.DeepAnalysis,
    planName: "AI 工程前沿深度观察",
    sampleTopic: "梳理近 3 天最值得工程落地的开源 AI Agent 与推理优化项目",
    identity: {
      name: "AI 工程观察笔记",
      enabled: true,
      positioning: "聚焦 AI 工程落地、开源框架源码演进与一线性能基准，只讲可复现的技术事实。",
      audience: "软件工程师、AI 应用开发者、技术负责人",
      tone: "克制、实证、结构清晰，拒绝空洞宏大叙事与营销套话",
      forbiddenTopics: ["未经核实的融资传闻", "情绪化标题党"],
    },
  },
  {
    id: "cn-tech",
    name: "中文科技与创投日报",
    badge: "零 Key · 国内直连",
    summary: "聚合 36 氪、少数派、V2EX 热榜、IT 之家与虎嗅，开箱即跑中文科技快讯与评述。",
    sourcePackId: "cn-tech-express",
    sourceTags: ["中文科技"],
    strategyId: ContentStrategyId.DailyBrief,
    planName: "中文科技与效率每日简报",
    sampleTopic: "今日值得关注的 3 个中文科技与产品效率新动态",
    identity: {
      name: "科技与产品观察",
      enabled: true,
      positioning: "每天从中文科技与效率社区筛选真正影响产品与商业决策的一手信号。",
      audience: "产品经理、互联网从业者、独立创作者",
      tone: "利落精炼、先给结论再给证据，带原句来源链接",
      forbiddenTopics: ["低质八卦", "软文广告"],
    },
  },
  {
    id: "indie-saas",
    name: "独立开发与出海增长观察",
    badge: "零 Key · 独立开发者",
    summary: "盯紧 Product Hunt 每日新品、Show HN、GitHub TypeScript 周榜与 r/SaaS 实战复盘。",
    sourcePackId: "indie-saas-radar",
    sourceTags: ["出海", "产品"],
    strategyId: ContentStrategyId.PracticalGuide,
    planName: "独立开发与 SaaS 出海拆解",
    sampleTopic: "拆解本周 Product Hunt 与 Show HN 上增长最快的独立工具定位",
    identity: {
      name: "一人公司出海手记",
      enabled: true,
      positioning: "拆解全球独立开发者的冷启动路径、定价策略、SEO 与产品设计取舍。",
      audience: "独立开发者、一人公司创始人、出海增长团队",
      tone: "务实复盘、给可执行的动作清单，引用一手公开数据",
      forbiddenTopics: ["速成暴富承诺", "无出处数据编造"],
    },
  },
  {
    id: "cn-social",
    name: "中文深度生态与剪藏工作流",
    badge: "零 Key · 配合插件剪藏",
    summary: "涵盖知乎热榜、公众号深度检索，并内置「浏览器剪藏信号源」供日常阅读随时投喂。",
    sourcePackId: "cn-social-ecosystem",
    sourceTags: ["中文生态"],
    strategyId: ContentStrategyId.DeepAnalysis,
    planName: "中文深度观察与剪藏精编",
    sampleTopic: "结合近期行业讨论，提炼 AI 工作流在内容团队中的真实提效边界",
    identity: {
      name: "深度专栏主笔",
      enabled: true,
      positioning: "基于一手案例与日常剪藏资料，输出经得起推敲的中文深度评论与方法论。",
      audience: "内容团队、知识工作者、行业研究者",
      tone: "有观点有克制、每一条论据都能回溯原文出处",
      forbiddenTopics: ["空泛鸡汤", "未经查证的二手转述"],
    },
  },
  {
    id: "cn-hot-topics",
    name: "全网热点 · 跨平台热榜",
    badge: "4 主榜 · 6 辅榜",
    summary:
      "优先看微博、百度、今日头条和公众号 24h 热文的同题热点，再用抖音、知乎、腾讯新闻、澎湃、凤凰网和小红书补角度。",
    sourcePackId: "cn-cross-platform-hotlists",
    sourceTags: ["全网热点"],
    strategyId: ContentStrategyId.DailyBrief,
    planName: "全网热点 · 跨平台热榜",
    sampleTopic: "找出今天至少两个主榜共同关注的话题，给出原始链接，并用辅榜补充角度。",
    identity: {
      name: "全网热点主编",
      enabled: true,
      positioning:
        "按事件合并同题，优先选至少两个主榜（微博、百度、今日头条、公众号 24h 热文）共同覆盖的事件。辅榜（抖音、知乎、腾讯新闻、澎湃、凤凰网、小红书）补充角度与验证热度。标明每条来自哪些平台，区分上榜热度、已核实事实和评论；主榜无共振时如实说明。",
      audience: "热点内容编辑、中文资讯创作者和需要快速核对热搜的读者",
      tone: "先说发生了什么，再列跨平台证据和差异；每条要点附原始来源链接。",
      forbiddenTopics: ["未经证实的网传消息", "搬运通稿冒充多源核验", "编造榜单名次或热度"],
    },
  },
  {
    id: "cn-sports",
    name: "中国体育热点",
    badge: "赛果 · 赛程 · 热议",
    summary:
      "追踪中国队、国内联赛和乒羽等奥运项目，用央视网、新华网、体育总局和中国足协核对事实，再看微博讨论。",
    sourcePackId: "cn-sports-highlights",
    sourceTags: ["中国体育"],
    strategyId: ContentStrategyId.DailyBrief,
    planName: "中国体育热点日报",
    sampleTopic: "选出今天最值得关注的中国体育动态，核对赛果、赛程和中国选手表现。",
    identity: {
      name: "中国体育观察",
      enabled: true,
      positioning:
        "重点覆盖国足与中超、中国篮球与排球、乒乓球、羽毛球及其他奥运项目。优先报道与中国队、国内联赛和中国运动员直接相关的消息。比分、赛程、伤停和处罚以赛事方、协会公告或权威媒体为准，社交讨论只作热度线索。",
      audience: "关注中国队、国内联赛和中国运动员的体育读者",
      tone: "用北京时间写明赛事阶段和对阵，先给赛果，再交代关键转折与下一场看点。",
      forbiddenTopics: ["博彩引导", "未经证实的伤病或转会", "编造比分、赛程或成绩"],
    },
  },
] as const;

export function buildStarterContentPlanPayload(
  pack: OnboardingStarterPack,
  input: {
    identityId: string;
    sourceIds: string[];
    modelConnectionId: string;
  },
): SaveContentPlanPayload {
  return {
    name: pack.planName,
    enabled: true,
    identityId: input.identityId,
    knowledgeBaseIds: [],
    sourceIds: input.sourceIds,
    sourceTags: pack.sourceTags,
    emptySignalPolicy: EmptySignalPolicy.Skip,
    connections: {
      chat: input.modelConnectionId,
    },
    agent: {
      modelConnectionId: input.modelConnectionId,
      strategyId: pack.strategyId,
      toolConnectionIds: [],
      allowAdHocSearch: true,
    },
    publishing: {
      destinations: [],
    },
  };
}

export const DEMO_GROUNDED_DRAFT = {
  title: "从「调参」到「控流」：为什么 2026 年的开源 AI Agent 都在回归确定性编排？",
  digest:
    "对比近期 GitHub Trending 与 HN 上 3 个高星 Agent 仓库的架构变更：它们不约而同把状态落盘、原句核验与有界步数放在提示词优化之前。",
  citations: [
    {
      label: "来源 1 · GitHub Trending",
      detail: "核心调度层改为 SQLite 检查点落盘，失败只重跑失败节点而非整条流水线。",
    },
    {
      label: "来源 2 · Hacker News 首页讨论",
      detail: "开发者共识：脱离原文溯源的纯摘要生成，在技术与商业专栏中人工复核成本反而更高。",
    },
  ],
  adaptations: [
    {
      channel: "微信公众号（长文排版）",
      preview: "完整保留 2400 字深度结构、引言卡片与文末参考出处列表，自动推送草稿箱。",
    },
    {
      channel: "小红书（图文卡片）",
      preview: "自动改写为 18 字吸睛短标题 + 4 段口语化要点 + 话题标签，避免「论文味」。",
    },
    {
      channel: "知乎 / 掘金（技术专栏）",
      preview: "保留 Markdown 代码块与对比表格，本地 AES 加密插件一键直写草稿箱。",
    },
  ],
} as const;
