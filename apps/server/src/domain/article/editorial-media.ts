import type {
  ArticleContentSettings,
  ArticleDocument,
  ContentAsset,
} from "@trendpublish/contracts";

export interface EditorialImageRequest {
  key: string;
  role: "cover" | "body";
  prompt: string;
  alt: string;
  aspectRatio: string;
}

export async function buildArticleMedia({
  document,
  settings,
  assets = [],
  generate,
}: {
  document: ArticleDocument;
  settings: ArticleContentSettings;
  assets?: ContentAsset[];
  generate(request: EditorialImageRequest): Promise<ContentAsset>;
}): Promise<{ document: ArticleDocument; assets: ContentAsset[] }> {
  const blocks = document.root.children;
  const existingBody = new Set(
    blocks.flatMap((block) =>
      block.type === "paragraph"
        ? block.children.flatMap((node) => (node.type === "asset" ? [node.assetId] : []))
        : [],
    ),
  );
  const existingCover = assets.find(
    (asset) => asset.id === document.coverAssetId && !existingBody.has(asset.id),
  );
  const paragraphs = blocks.flatMap((block, index) => {
    if (block.type !== "paragraph") return [];
    const text = block.children
      .flatMap((node) => ("text" in node ? [node.text] : []))
      .join("")
      .trim();
    return text ? [{ index, text }] : [];
  });
  const bodyLength = paragraphs.reduce((length, paragraph) => length + paragraph.text.length, 0);
  const imageTarget = Math.min(
    settings.maxBodyImages,
    Math.max(settings.minBodyImages, Math.ceil(bodyLength / 700)),
  );
  const count = Math.max(0, imageTarget - existingBody.size);
  if (count && !paragraphs.length) throw new Error("没有可用于选择内文配图的正文段落");
  const style =
    "使用清楚的编辑插画，避免文字、标志、真实人物面容或仿现场摄影。不得添加稿件未证实的场景。";
  const cover =
    existingCover ??
    (settings.separateCover
      ? await generate({
          key: "cover",
          role: "cover",
          prompt: `为「${document.title}」制作独立横版封面。${document.digest}。围绕一个醒目主体构图，手机裁切后仍能识别。${style}`,
          alt: `封面示意图：${document.title}`,
          aspectRatio: "16:9",
        })
      : undefined);

  const illustrations = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const paragraph = paragraphs[Math.floor(((index + 0.5) * paragraphs.length) / count)]!;
      const focus = paragraph.text.slice(0, 210);
      return {
        index: paragraph.index,
        asset: await generate({
          key: `body-${index + 1}`,
          role: "body",
          prompt: `为「${document.title}」的这一段单独制作配图：${focus}。解释该段的事物或关系，与封面和其他配图采用不同的构图。${style}`,
          alt: `内文示意图 ${index + 1}：${focus.slice(0, 50)}`,
          aspectRatio: "4:3",
        }),
      };
    }),
  );
  const ids = [
    ...existingBody,
    ...illustrations.map(({ asset }) => asset.id),
    ...(cover ? [cover.id] : []),
  ];
  if (new Set(ids).size !== ids.length) throw new Error("封面和内文图必须使用不同素材");
  const added = [cover, ...illustrations.map(({ asset }) => asset)].filter(
    (asset): asset is ContentAsset =>
      Boolean(asset && !assets.some((item) => item.id === asset.id)),
  );
  return {
    document: {
      ...document,
      coverAssetId: cover?.id,
      root: {
        ...document.root,
        children: blocks.flatMap((block, index) => [
          block,
          ...illustrations
            .filter((image) => image.index === index)
            .map(({ asset }) => ({
              id: `editorial-picture-${asset.id}`,
              type: "paragraph" as const,
              children: [
                {
                  id: `editorial-picture-node-${asset.id}`,
                  type: "asset" as const,
                  assetId: asset.id,
                  alt: asset.alt ?? "内文示意图",
                  caption: "示意图",
                },
              ],
            })),
        ]),
      },
    },
    assets: added,
  };
}

export function preserveArticleMedia(
  source: ArticleDocument,
  adapted: ArticleDocument,
): ArticleDocument {
  let precedingBlocks = 0;
  const images = source.root.children.flatMap((block) => {
    if (
      block.type === "paragraph" &&
      block.children.length === 1 &&
      block.children[0]?.type === "asset"
    ) {
      return [{ precedingBlocks, block }];
    }
    precedingBlocks++;
    return [];
  });
  if (!images.length && !source.coverAssetId) return adapted;
  const children: ArticleDocument["root"]["children"] = [];
  for (let index = 0; index <= adapted.root.children.length; index++) {
    for (const image of images) {
      const insertion = precedingBlocks
        ? Math.round((image.precedingBlocks / precedingBlocks) * adapted.root.children.length)
        : 0;
      if (insertion === index) children.push(structuredClone(image.block));
    }
    const block = adapted.root.children[index];
    if (block) children.push(block);
  }
  return {
    ...adapted,
    coverAssetId: source.coverAssetId,
    root: { ...adapted.root, children },
  };
}
