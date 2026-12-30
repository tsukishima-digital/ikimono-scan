import { expect, type Page } from "@playwright/test";
import { contentPageRoutes } from "../src/content-page-routes";
import { resultFixtures } from "../src/pages/result-fixtures";

export type Take = (
  id: string,
  title: string,
  fullPage?: boolean,
) => Promise<void>;

async function openMenu(page: Page) {
  await page.locator('button[aria-controls="site-menu"]').click();
  await page.getByRole("navigation").waitFor();
}

export async function pages(page: Page, take: Take) {
  for (const { id, paths, menuLabel } of contentPageRoutes) {
    // Aliases such as /updates share the same screen as the canonical path.
    await page.goto(paths[0]);
    await page.getByTestId("content-page-layout").waitFor();
    if (id === "supported-species") await page.getByRole("combobox").waitFor();
    await take(id, menuLabel, true);
    if (id === "home") {
      await openMenu(page);
      await take("menu", "メニュー");
    }
    if (id === "how-to") {
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      await take("how-to-actions", "撮り方のコツと開始ボタン");
    }
  }
  await page.goto("/not-found");
  await page.locator('main a[href="/"]').waitFor();
  await take("not-found", "ページが見つからない場合");
}

export async function scanner(page: Page, take: Take) {
  // Never request a physical camera. Hold the permission prompt until the
  // waiting screen is captured, then feed a local specimen into the video.
  await page.addInitScript(() => {
    const ready = new Promise<void>((resolve) => {
      window.addEventListener("start-camera", () => resolve(), { once: true });
    });
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        async getUserMedia() {
          await ready;
          const image = new Image();
          image.src = "/species/494519.webp";
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          canvas.getContext("2d")!.drawImage(image, 0, 0);
          return canvas.captureStream(10);
        },
      },
    });
  });
  await page.goto("/scan");
  const shutter = page.locator("main section button:not([role=tab])");
  await expect(shutter).toBeDisabled();
  await take("camera-pending", "カメラの準備中");
  await page.evaluate(() => window.dispatchEvent(new Event("start-camera")));
  await expect(shutter).toBeEnabled();
  await page.waitForFunction(
    () => document.querySelector("video")!.readyState >= 2,
  );
  await take("camera", "撮影");
  await openMenu(page);
  await take("camera-menu", "撮影中のメニュー");
  await page.keyboard.press("Escape");

  // A failed download exercises the real shutter and retry UI without weights.
  await page.route("**/*.onnx", (route) => route.fulfill({ status: 503 }));
  await shutter.click();
  await page.getByRole("alert").waitFor();
  await take("model-error", "判定モデルの取得失敗");

  await page.goto("/scan?mode=photo");
  const input = page.locator('input[type="file"]');
  await input.waitFor({ state: "attached" });
  await take("photo", "写真を選ぶ");
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Permission denied", "NotAllowedError");
    };
  });
  await page.getByRole("tab").first().click();
  await page.getByRole("status").waitFor();
  await take("camera-denied", "カメラが使えない場合");
  await input.setInputFiles({
    name: "unsupported.gif",
    mimeType: "image/gif",
    buffer: Buffer.from("GIF89a"),
  });
  await page.getByRole("alert").waitFor();
  await take("format-error", "未対応の写真形式");
}

export async function results(page: Page, take: Take) {
  for (const [id, fixture] of Object.entries(resultFixtures)) {
    const source = id === "target" ? "&source=camera" : "";
    await page.goto(`/__dev/result?case=${id}${source}`);
    await page.getByTestId("scanner-crop-preview").waitFor();
    await take(`result-${id}`, fixture.title, true);
    if (fixture.phase === "complete" && fixture.result.accepted) {
      const info = page.locator("main button[aria-expanded]");
      await info.click();
      await expect(info).toHaveAttribute("aria-expanded", "true");
      await take(`result-${id}-score`, `${fixture.title}・スコアの説明`, true);
    }
  }
}

export async function species(page: Page, take: Take) {
  const { paths } = contentPageRoutes.find(
    (route) => route.id === "supported-species",
  )!;
  await page.goto(paths[0]);
  const search = page.getByRole("combobox");
  await search.waitFor();
  await take("gallery", "一覧の先頭");
  await search.fill("クワガタ");
  await page.locator("#species-search-suggestions").waitFor();
  await take("search", "検索候補");
  await search.fill("該当なしの検索例");
  await expect(page.locator("#species-search-suggestions")).toHaveCount(0);
  await take("search-empty", "検索結果なし");
  await search.fill("カブトムシ");
  await search.press("Enter");
  const selected = page.locator('li[aria-current="true"]');
  await expect(selected).toBeInViewport();
  await take("search-result", "検索した生き物の位置");
  await selected.getByRole("button").click();
  await page.getByRole("dialog").waitFor();
  await take("photo-detail", "写真の拡大");

  await page.goto(paths[0]);
  await search.waitFor();
  const gallery = page.getByTestId("species-gallery");
  const more = gallery.getByRole("button", { name: "さらに表示" });
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await take("gallery-end", "一覧の末尾");
  const count = await gallery.getByRole("listitem").count();
  await more.click();
  await expect(gallery.getByRole("listitem").nth(count)).toBeVisible();
  await take("gallery-more", "さらに表示したあと");

  // Include every disclosure, including new ones added to this page.
  for (const [index, summary] of (
    await page.locator("details summary").all()
  ).entries()) {
    await summary.click();
    await summary.evaluate((el) =>
      scrollBy(0, el.getBoundingClientRect().top - 100),
    );
    await take(`details-${index + 1}`, await summary.innerText());
    await summary.click();
  }
  let finishRequest!: () => void;
  const pending = new Promise<void>((resolve) => {
    finishRequest = resolve;
  });
  await page.route("**/models/manifest.json", async (route) => {
    await pending;
    await route.fulfill({ status: 503 });
  });
  await page.goto(paths[0]);
  await page.getByRole("status").waitFor();
  await take("gallery-loading", "一覧の読み込み中");
  finishRequest();
  await page.getByRole("alert").waitFor();
  await take("gallery-error", "一覧の読み込み失敗");
}
