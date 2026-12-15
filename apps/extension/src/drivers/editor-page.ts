import type { SerializedFileAsset } from "../lib/tab-injector.ts";

export interface EditorPageOptions {
  mode: "html" | "markdown" | "short-note";
  loginUrlPattern?: string;
  tabSwitchText?: string;
  fileInputSelectors?: string[];
  titleSelectors: string[];
  bodySelectors: string[];
  draftButtonPattern?: string;
  notFoundHint?: string;
  messages: { loginRedirect: string; titleNotFound: string; bodyNotFound: string };
}

export interface EditorContent {
  title: string;
  html: string;
  markdown: string;
  plain: string;
  files: SerializedFileAsset[];
  cover?: SerializedFileAsset;
}

export interface NavigatingEditorOptions {
  loginSelectors: string[];
  bodyFrameSelectors: string[];
  imageHostPattern: string;
}

interface PageGuard extends NavigatingEditorOptions {
  url: string;
  documentKey: string;
}

type EditorCommand =
  | { phase: "legacy"; content: EditorContent; draftOnly: boolean }
  | { phase: "probe"; guard: PageGuard }
  | { phase: "fill"; guard: PageGuard; content: EditorContent }
  | { phase: "check" | "save"; guard: PageGuard; title: string }
  | { phase: "cover"; guard: PageGuard; cover: SerializedFileAsset }
  | { phase: "verify"; guard: PageGuard; title: string; html: string; coverExpected?: boolean };

type PageResult =
  | { status: "complete"; url: string }
  | { status: "missing" | "login"; message: string }
  | { status: "filled"; imageCount: number }
  | { status: "ready" | "changed" | "waiting" | "images" | "dispatched" };

// Chrome serializes this function. All runtime dependencies must live inside it.
export async function runEditorPage(
  options: EditorPageOptions,
  command: EditorCommand,
): Promise<PageResult> {
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const find = <T extends Element>(selectors: string[], root: Document = document): T | null => {
    for (const selector of selectors) {
      const element = root.querySelector<T>(selector);
      if (element) return element;
    }
    return null;
  };
  const waitFor = async <T extends Element>(selectors: string[], timeoutMs: number) => {
    const deadline = Date.now() + timeoutMs;
    do {
      const element = find<T>(selectors);
      if (element) return element;
      await sleep(300);
    } while (Date.now() < deadline);
    return null;
  };
  const login = () => ({
    status: "login" as const,
    message: options.messages.loginRedirect,
  });
  const matchesLoginUrl = () =>
    !!options.loginUrlPattern && new RegExp(options.loginUrlPattern, "i").test(location.href);
  const enabled = (element: HTMLElement) =>
    element.getClientRects().length > 0 &&
    !element.closest(
      "[hidden], [inert], [aria-hidden='true'], [aria-disabled='true'], .weui-desktop-btn_disabled",
    ) &&
    !element.matches(":disabled, [readonly]");
  const draftButton = (requireEnabled: boolean) => {
    if (!options.draftButtonPattern) return;
    const regex = new RegExp(options.draftButtonPattern, "i");
    const buttons = document.querySelectorAll<HTMLElement>(
      requireEnabled
        ? "button, a[role='button'], [role='button'], #js_submit"
        : "button, a[role='button']",
    );
    for (const candidate of buttons) {
      const target = candidate.matches("button, a[role='button'], [role='button']")
        ? candidate
        : (candidate.querySelector<HTMLElement>("button, a[role='button'], [role='button']") ??
          candidate);
      if (regex.test(target.textContent?.trim() ?? "") && (!requireEnabled || enabled(target))) {
        return target;
      }
    }
  };
  const setText = (element: HTMLElement, value: string) => {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      const proto =
        element instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      element.focus();
      element.textContent = value;
      element.dispatchEvent(new InputEvent("input", { bubbles: true, data: value }));
    }
  };
  const fillBody = async (element: HTMLElement, content: EditorContent, replace: boolean) => {
    if (
      element.tagName === "TEXTAREA" ||
      element.tagName === "INPUT" ||
      options.mode === "markdown"
    ) {
      setText(element, options.mode === "markdown" ? content.markdown : content.plain);
    } else if (options.mode === "html") {
      element.focus();
      if (replace) {
        const owner = element.ownerDocument;
        const range = owner.createRange();
        range.selectNodeContents(element);
        const selection = owner.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      const original = element.innerHTML;
      const clipboard = new DataTransfer();
      clipboard.setData("text/html", content.html);
      clipboard.setData("text/plain", content.plain);
      const useDefault = element.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: clipboard, bubbles: true, cancelable: true }),
      );
      if (!replace) await sleep(400);
      if (replace ? useDefault && original === element.innerHTML : !element.textContent?.trim()) {
        element.innerHTML = content.html;
        element.dispatchEvent(new InputEvent("input", { bubbles: true }));
      }
    } else {
      element.focus();
      element.replaceChildren();
      for (const paragraph of content.plain.split(/\n{2,}/)) {
        const p = document.createElement("p");
        p.textContent = paragraph;
        element.appendChild(p);
      }
      element.dispatchEvent(new InputEvent("input", { bubbles: true, data: content.plain }));
    }
  };

  if (matchesLoginUrl()) return login();

  if (command.phase !== "legacy") {
    const { guard } = command;
    const pageState = window as Window & {
      trendPublishEditor?: {
        key: string;
        body?: HTMLElement;
        expectedChunks?: string[];
        imageCount?: number;
        coverExpected?: boolean;
        coverOriginal?: string;
        coverStep?: "open" | "library" | "upload" | "select" | "crop" | "confirm" | "finish";
      };
    };
    const loginVisible = () => {
      const marker = find<HTMLElement>(guard.loginSelectors);
      return !!marker?.getClientRects().length;
    };
    if (loginVisible()) return login();
    if (location.href !== guard.url) return { status: "changed" };
    // The isolated-world marker also protects browsers without InjectionResult.documentId.
    if (
      command.phase !== "probe" &&
      command.phase !== "verify" &&
      pageState.trendPublishEditor?.key !== guard.documentKey
    ) {
      return { status: "changed" };
    }
    const coverRoot = () =>
      document.querySelector<HTMLElement>(
        "#js_cover_area, #js_appmsg_cover, #js_cover, .js_appmsg_cover, .js_cover_area, .cover-setting, .appmsg_cover_area, [data-field='cover']",
      );
    const nativeCoverUrl = () => {
      const root = coverRoot();
      if (!root) return;
      const previews = [
        root,
        ...root.querySelectorAll<HTMLElement>(
          "img, .js_cover_preview, .appmsg_thumb, [data-src], [data-cover-url]",
        ),
      ];
      const imageHost = new RegExp(guard.imageHostPattern, "i");
      for (const preview of previews) {
        const values = [
          preview.getAttribute("data-cover-url"),
          preview.getAttribute("data-src"),
          preview.getAttribute("src"),
          preview.style.backgroundImage.match(/url\(["']?(.*?)["']?\)/u)?.[1],
        ];
        const url = values.find((source) => {
          const candidate = source && URL.parse(source, location.href);
          return candidate && candidate.protocol === "https:" && imageHost.test(candidate.hostname);
        });
        if (url) return url;
      }
    };
    const exactButton = (scope: ParentNode, label: RegExp) =>
      [
        ...scope.querySelectorAll<HTMLElement>(
          "button, a, [role='button'], [role='menuitem'], li, label",
        ),
      ].find((item) => enabled(item) && label.test(item.textContent?.trim() ?? ""));
    const visibleCoverDialog = () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          "[role='dialog'], .weui-desktop-dialog, .weui-dialog, .dialog",
        ),
      ]
        .reverse()
        .find(
          (item) =>
            item.getClientRects().length &&
            !item.closest("[hidden], [aria-hidden='true']") &&
            /封面|裁剪|图片库|选择图片|上传图片/.test(item.textContent ?? ""),
        );
    const fillFile = (field: HTMLInputElement, file: SerializedFileAsset) => {
      const bytes = Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], file.filename, { type: file.mimeType }));
      field.files = transfer.files;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };
    if (command.phase === "cover") {
      const state = pageState.trendPublishEditor!;
      const root = coverRoot();
      if (!root) return { status: "waiting" };
      const preview = nativeCoverUrl();
      if (state.coverStep && preview && preview !== state.coverOriginal && !visibleCoverDialog()) {
        state.coverExpected = true;
        return { status: "ready" };
      }
      const dialog = visibleCoverDialog();
      const exactInput = (scope: ParentNode) => {
        const fields = scope.querySelectorAll<HTMLInputElement>(
          'input[type="file"]:not([disabled])',
        );
        return fields.length === 1 ? fields[0] : undefined;
      };
      const input = exactInput(dialog ?? root);
      if (
        (!state.coverStep || state.coverStep === "open" || state.coverStep === "library") &&
        input
      ) {
        state.coverOriginal = preview ?? undefined;
        state.coverStep = dialog ? "select" : "upload";
        fillFile(input, command.cover);
        return { status: "waiting" };
      }
      if (!state.coverStep) {
        const open = exactButton(
          root,
          /^(选择封面|添加封面|从图片库选择|从图片库中选择|从素材库选择)$/u,
        );
        if (open) {
          state.coverOriginal = preview ?? undefined;
          state.coverStep = "open";
          open.click();
        }
        return { status: "waiting" };
      }
      if (state.coverStep === "open") {
        const pick = exactButton(root, /^(从图片库选择|从图片库中选择|从素材库选择)$/u);
        if (pick && !dialog) {
          state.coverStep = "library";
          pick.click();
        }
        return { status: "waiting" };
      }
      if (!dialog || state.coverStep === "library" || state.coverStep === "finish")
        return { status: "waiting" };
      if (state.coverStep === "select") {
        // Gallery mode: select only the newly uploaded file by its exact filename.
        const imageItems = [
          ...dialog.querySelectorAll<HTMLElement>("[title], [data-filename], img[alt]"),
        ].filter((el) =>
          ["title", "data-filename", "alt"].some(
            (key) => el.getAttribute(key) === command.cover.filename,
          ),
        );
        const matches = new Set(
          imageItems.map(
            (el) => el.closest<HTMLElement>("button,[role='button'],[role='option'],label") ?? el,
          ),
        );
        if (matches.size === 1) {
          const item = [...matches][0]!;
          if (enabled(item)) {
            state.coverStep = "crop";
            item.click();
          }
        }
        return { status: "waiting" };
      }
      const confirming = exactButton(
        dialog,
        state.coverStep === "confirm" ? /^(确定|完成)$/u : /^(下一步|确定|完成)$/u,
      );
      if (confirming && /封面|裁剪/.test(dialog.textContent ?? "")) {
        state.coverStep = confirming.textContent?.trim() === "下一步" ? "confirm" : "finish";
        confirming.click();
      }
      return { status: "waiting" };
    }
    const title = find<HTMLElement>(options.titleSelectors);
    const body =
      find<HTMLElement>(options.bodySelectors) ??
      (guard.bodyFrameSelectors.length > 0
        ? [...document.querySelectorAll<HTMLIFrameElement>(guard.bodyFrameSelectors.join(","))]
            .map((frame) => frame.contentDocument?.body)
            .find((candidate) => candidate?.isContentEditable)
        : undefined);
    if (
      !title ||
      !enabled(title) ||
      !body ||
      !enabled(body) ||
      title.contains(body) ||
      body.contains(title)
    ) {
      return { status: command.phase === "probe" ? "waiting" : "changed" };
    }
    const normalize = (value: string) => value.replace(/[\s\u200b\ufeff]/g, "");
    const parseBody = (html: string) => {
      const template = document.createElement("template");
      template.innerHTML = html;
      return template.content;
    };
    const extractTextChunks = (root: DocumentFragment): string[] => {
      const chunks: string[] = [];
      const walk = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const normalized = normalize(node.nodeValue ?? "");
          if (normalized) chunks.push(normalized);
          return;
        }
        if (node.nodeType === Node.ELEMENT_NODE) {
          const tag = (node as Element).tagName;
          if (tag === "STYLE" || tag === "SCRIPT" || tag === "NOSCRIPT") return;
        }
        for (const child of node.childNodes) walk(child);
      };
      walk(root);
      return chunks;
    };
    const imagesReady = (expectedCount: number) => {
      if (!expectedCount) return true;
      const imageHost = new RegExp(guard.imageHostPattern, "i");
      const uploaded = [...body.querySelectorAll("img")].filter((image) =>
        [image.getAttribute("data-src"), image.getAttribute("src")].some((source) => {
          if (!source) return false;
          const url = URL.parse(source, location.href);
          return url?.protocol === "https:" && imageHost.test(url.hostname);
        }),
      );
      return uploaded.length >= expectedCount;
    };
    const textMatches = (expectedChunks: string[]) => {
      if (!expectedChunks.length) return true;
      const actual = normalize(body.textContent ?? "");
      let cursor = 0;
      for (const chunk of expectedChunks) {
        const index = actual.indexOf(chunk, cursor);
        if (index < 0) return false;
        cursor = index + chunk.length;
      }
      return true;
    };
    const titleValue =
      title instanceof HTMLInputElement || title instanceof HTMLTextAreaElement
        ? title.value
        : (title.textContent ?? "");
    if (command.phase === "verify") {
      const expectedBody = parseBody(command.html);
      const expectedChunks = extractTextChunks(expectedBody);
      return {
        status:
          normalize(titleValue) === normalize(command.title) &&
          textMatches(expectedChunks) &&
          imagesReady(expectedBody.querySelectorAll("img").length) &&
          (!command.coverExpected || Boolean(nativeCoverUrl()))
            ? "ready"
            : "waiting",
      };
    }
    if (command.phase === "probe") {
      pageState.trendPublishEditor = { key: guard.documentKey };
      return { status: "ready" };
    }
    const state = pageState.trendPublishEditor!;
    if (command.phase === "fill") {
      const expectedBody = parseBody(command.content.html);
      state.body = body;
      state.expectedChunks = extractTextChunks(expectedBody);
      state.imageCount = expectedBody.querySelectorAll("img").length;
      setText(title, command.content.title);
      if (!body.isConnected || location.href !== guard.url) return { status: "changed" };
      await fillBody(body, command.content, true);
      return { status: "filled", imageCount: state.imageCount };
    }
    if (state.body !== body) {
      return { status: "changed" };
    }
    if (!imagesReady(state.imageCount ?? 0)) return { status: "images" };
    if (state.coverExpected && !nativeCoverUrl()) return { status: "waiting" };
    const button = draftButton(true);
    const expectedChunks = state.expectedChunks ?? [];
    if (
      !button ||
      normalize(titleValue) !== normalize(command.title) ||
      !textMatches(expectedChunks) ||
      (!expectedChunks.length && !state.imageCount)
    ) {
      return { status: "waiting" };
    }
    if (command.phase === "check") return { status: "ready" };
    button.click();
    return { status: "dispatched" };
  }

  // Keep the existing workflow for platforms that use tab switches and file inputs.
  const { content } = command;
  if (options.tabSwitchText) {
    const candidates = [
      ...document.querySelectorAll<HTMLElement>("[role='tab'], button, a, span, div"),
    ];
    const match = candidates.find((el) => el.textContent?.trim() === options.tabSwitchText);
    if (match) {
      match.click();
      await sleep(600);
    }
  }
  if (content.files.length > 0 && options.fileInputSelectors?.length) {
    const fileInput = await waitFor<HTMLInputElement>(options.fileInputSelectors, 12_000);
    if (fileInput) {
      const clipboard = new DataTransfer();
      for (const item of content.files) {
        const bin = atob(item.base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        clipboard.items.add(new File([bytes], item.filename, { type: item.mimeType }));
      }
      fileInput.files = clipboard.files;
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(2000);
    }
  }
  if (options.titleSelectors.length > 0) {
    const title = await waitFor<HTMLElement>(options.titleSelectors, 15_000);
    if (!title)
      return { status: "missing", message: options.notFoundHint || options.messages.titleNotFound };
    setText(title, content.title);
  }
  const body = await waitFor<HTMLElement>(options.bodySelectors, 12_000);
  if (!body)
    return { status: "missing", message: options.notFoundHint || options.messages.bodyNotFound };
  await fillBody(body, content, false);
  await sleep(900);
  if (command.draftOnly) {
    const button = draftButton(false);
    if (button) {
      button.click();
      await sleep(1200);
    }
  }
  return { status: "complete", url: location.href };
}
