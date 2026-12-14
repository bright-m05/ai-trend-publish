import {
  SourceKind,
  type SaveSourcePayload,
  type SourcePackDefinition,
} from "@trendpublish/contracts";

const hotTopicsTag = "全网热点";
const sportsTag = "中国体育";
const snapshotsUrl = "https://solarhell.github.io/hot-search-crawler/latest.json";

function hotListApi(
  name: string,
  tier: "主榜" | "辅榜",
  config: Extract<SaveSourcePayload, { kind: "custom-api" }>["config"],
): SaveSourcePayload {
  return {
    name,
    enabled: true,
    kind: SourceKind.CustomApi,
    tags: [hotTopicsTag, tier],
    priorityWeight: tier === "主榜" ? 2 : 0.9,
    config,
    filters: { limit: tier === "主榜" ? 15 : 10 },
  };
}

function siteMonitor(
  name: string,
  tags: string[],
  priorityWeight: number,
  url: string,
  linkPattern: string,
): SaveSourcePayload {
  return {
    name,
    enabled: true,
    kind: SourceKind.SiteMonitor,
    tags,
    priorityWeight,
    config: { url, linkPattern },
    filters: { limit: 15 },
  };
}

export const TRENDING_SOURCE_PACKS: readonly SourcePackDefinition[] = [
  {
    id: "cn-cross-platform-hotlists",
    name: "全网热点 · 跨平台热榜",
    description:
      "用微博、百度、今日头条和公众号 24h 热文发现同题热点，再用六个辅榜补充视角和核对热度。部分榜单依赖公开聚合服务。",
    tags: [hotTopicsTag],
    sources: [
      hotListApi("微博热搜", "主榜", {
        url: snapshotsUrl,
        itemsPath: "boards.0.items",
        titleField: "title",
        urlField: "url",
      }),
      hotListApi("百度热搜", "主榜", {
        url: "https://top.baidu.com/api/board?platform=wise&tab=realtime",
        itemsPath: "data.cards.0.content.0.content",
        titleField: "word",
        urlField: "url",
      }),
      hotListApi("今日头条热榜", "主榜", {
        url: "https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc",
        itemsPath: "data",
        titleField: "Title",
        urlField: "Url",
      }),
      siteMonitor(
        "公众号 24h 热文",
        [hotTopicsTag, "主榜"],
        2,
        "https://tophub.today/n/WnBe01o371",
        String.raw`/^https:\/\/mp\.weixin\.qq\.com\/s(?:[/?]|$)/`,
      ),
      hotListApi("抖音热搜词", "辅榜", {
        url: snapshotsUrl,
        itemsPath: "boards.1.items",
        titleField: "title",
        urlField: "url",
      }),
      hotListApi("知乎热榜", "辅榜", {
        url: "https://www.zhihu.com/api/v3/feed/topstory/hot-list-web?limit=20&desktop=true",
        itemsPath: "data",
        titleField: "target.title_area.text",
        urlField: "target.link.url",
        summaryField: "target.excerpt_area.text",
      }),
      hotListApi("腾讯新闻热点榜", "辅榜", {
        url: "https://r.inews.qq.com/gw/event/hot_ranking_list?page_size=20",
        itemsPath: "idlist.0.newslist",
        titleField: "title",
        urlField: "url",
        summaryField: "abstract",
        publishedAtField: "timestamp",
      }),
      hotListApi("澎湃新闻热榜", "辅榜", {
        url: "https://dailyhot-api.vercel.app/thepaper",
        itemsPath: "data",
        titleField: "title",
        urlField: "url",
      }),
      siteMonitor(
        "凤凰网资讯",
        [hotTopicsTag, "辅榜"],
        0.9,
        "https://news.ifeng.com/",
        String.raw`/^https:\/\/[^/]+\.ifeng\.com\/c\//`,
      ),
      hotListApi("小红书热榜", "辅榜", {
        url: snapshotsUrl,
        itemsPath: "boards.2.items",
        titleField: "title",
        urlField: "url",
      }),
    ],
  },
  {
    id: "cn-sports-highlights",
    name: "中国体育热点",
    description:
      "聚焦中国队战报、国足和国内联赛、乒羽及奥运项目，用官方资讯核对赛果，用社交热搜补充讨论角度。",
    tags: [sportsTag],
    sources: [
      siteMonitor(
        "央视网体育",
        [sportsTag, "赛事报道"],
        1.8,
        "https://sports.cctv.cn/",
        String.raw`/^https:\/\/sports\.cctv\.cn\/\d{4}\/\d{2}\/\d{2}\/ARTI/`,
      ),
      siteMonitor(
        "新华网体育",
        [sportsTag, "赛事报道"],
        1.8,
        "https://www.news.cn/sports/",
        String.raw`/^https:\/\/www\.news\.cn\/sports\/\d{8}\//`,
      ),
      siteMonitor(
        "国家体育总局资讯",
        [sportsTag, "官方"],
        2,
        "https://www.sport.gov.cn/n20001280/index.html",
        String.raw`/^https:\/\/www\.sport\.gov\.cn\/.*\/c\d+\/content\.html$/`,
      ),
      siteMonitor(
        "中国足协新闻",
        [sportsTag, "官方"],
        2,
        "https://www.thecfa.cn/",
        String.raw`/^https:\/\/www\.thecfa\.cn\/[^/]+\/\d{8}\/\d+\.html$/`,
      ),
      {
        name: "微博体育热点",
        kind: SourceKind.CustomApi,
        enabled: true,
        tags: [sportsTag, "社交热度"],
        priorityWeight: 0.9,
        config: {
          url: snapshotsUrl,
          itemsPath: "boards.0.items",
          titleField: "title",
          urlField: "url",
        },
        filters: {
          limit: 12,
          includeKeywords: [
            "国足",
            "中超",
            "中国队",
            "男篮",
            "女篮",
            "CBA",
            "WCBA",
            "女排",
            "男排",
            "乒乓",
            "国乒",
            "WTT",
            "孙颖莎",
            "王楚钦",
            "羽毛球",
            "国羽",
            "游泳",
            "田径",
            "跳水",
            "体操",
            "网球",
            "郑钦文",
            "冬奥",
            "奥运",
            "全运会",
            "冰雪",
            "短道速滑",
            "滑雪",
            "举重",
            "马拉松",
          ],
        },
      },
    ],
  },
];
