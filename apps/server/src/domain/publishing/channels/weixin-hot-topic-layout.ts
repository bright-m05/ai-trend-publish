import { DEFAULT_ARTICLE_CONTENT_SETTINGS } from "@trendpublish/contracts";
import { buildArticleMedia } from "../../article/editorial-media.ts";
import type { ContentPackage } from "#article";
import type { ImageClient } from "#connectors";
import type { TaskContext } from "#runtime";
import type { ObjectStorage } from "#storage";
import type { PublicationDestination } from "../domain.ts";
import type { ImageDeliverySpec } from "../image-delivery.ts";
import type { ResolvedPublicationLayout } from "../layout-policy.ts";
import { compileWeixinLayout, createAdaptiveWeixinLayoutPlan } from "./weixin-layout/index.ts";
import { createWeixinGeneratedAsset } from "./weixin-preparation-agent.ts";

export const WEIXIN_HOT_TOPIC_TEMPLATE_ID = "editorial-weixin-cross-platform-hotspots";
export const WEIXIN_HOT_TOPIC_MEDIA_VERSION = "2";

export async function prepareWeixinHotTopicLayout(input: {
  contentPackage: ContentPackage;
  destination: PublicationDestination;
  layout: ResolvedPublicationLayout;
  image?: ImageClient;
  coverSpec: ImageDeliverySpec;
  contentImageSpec: ImageDeliverySpec;
  task: TaskContext;
  objectStorage?: ObjectStorage;
  fetcher?: typeof fetch;
}) {
  const { contentPackage, destination, layout, image, task } = input;
  if (!layout.dsl) throw new Error("全网热点排版缺少固定版式");
  const existingCoverId = contentPackage.document.coverAssetId;
  const hasBodyImages = contentPackage.document.root.children.some(
    (block) => block.type === "paragraph" && block.children.some((node) => node.type === "asset"),
  );
  const hasCover = contentPackage.assets.some((asset) => asset.id === existingCoverId);
  const { document: illustratedDocument, assets: generatedAssets } = await buildArticleMedia({
    document: contentPackage.document,
    assets: contentPackage.assets,
    settings:
      hasCover && hasBodyImages
        ? { ...DEFAULT_ARTICLE_CONTENT_SETTINGS, minBodyImages: 0, maxBodyImages: 0 }
        : DEFAULT_ARTICLE_CONTENT_SETTINGS,
    generate: async (request) => {
      if (!image) throw new Error("旧内容包缺少图文素材，请关联生图连接或按新版内容方案重新生成");
      return await task.scope("hot-topic-images").run(
        {
          id: request.key,
          version: WEIXIN_HOT_TOPIC_MEDIA_VERSION,
          input: request,
        },
        (signal, imageTask) =>
          createWeixinGeneratedAsset({
            image,
            ...request,
            signal,
            traceId: imageTask.jobId,
            taskId: imageTask.taskId,
            task: imageTask,
            fetcher: input.fetcher ?? fetch,
            objectStorage: input.objectStorage,
            source: request.role === "cover" ? "create_cover_asset" : "create_layout_asset",
            deliverySpec: request.role === "cover" ? input.coverSpec : input.contentImageSpec,
          }),
      );
    },
  });
  const coverId = illustratedDocument.coverAssetId;
  if (!coverId) throw new Error("全网热点排版缺少独立封面");

  const illustrated = { ...contentPackage, document: illustratedDocument };
  const render = await compileWeixinLayout({
    contentPackage: illustrated,
    destinationId: destination.id,
    strategy: layout.selection,
    dsl: layout.dsl,
    templateChecksum: layout.templateChecksum,
    layoutPlan: createAdaptiveWeixinLayoutPlan(illustrated, layout.dsl),
    additionalAssets: generatedAssets,
  });
  const bodyImageCount = render.html.match(/<img\s/gu)?.length ?? 0;
  if (bodyImageCount < 1 || bodyImageCount > 4) {
    throw new Error("全网热点排版要求正文有 1–4 张内文图");
  }
  if (render.contentAssetIds.includes(coverId)) {
    throw new Error("封面素材出现在正文中，无法准备独立封面");
  }
  return {
    payload: {
      title: illustratedDocument.title,
      digest: illustratedDocument.digest,
      renderId: render.renderId,
      coverAssetId: coverId,
    },
    render,
    generatedAssets,
    templateAssets: [],
  };
}
