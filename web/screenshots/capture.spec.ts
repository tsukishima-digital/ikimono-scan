import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createServer } from "vite";
import { checkCaptured } from "./coverage";
import { pages, results, scanner, species, type Take } from "./scenes";

const devices = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
};
const groups = [
  ["基本", pages],
  ["撮影", scanner],
  ["判定結果", results],
  ["生き物", species],
] as const;

async function capture(page: Page, fullPage: boolean) {
  await page.mouse.move(0, 0);
  await page.evaluate(async (full) => {
    await document.fonts.ready;
    const images = Array.from(document.images).filter((image) => {
      const rect = image.getBoundingClientRect();
      return (
        rect.height && (full || (rect.bottom > 0 && rect.top < innerHeight))
      );
    });
    await Promise.all(
      images.map((image) => {
        image.loading = "eager";
        return image.decode();
      }),
    );
  }, fullPage);
  return page.screenshot({ fullPage, animations: "disabled", caret: "hide" });
}

async function collect(page: Page) {
  const shots: {
    id: string;
    title: string;
    group: string;
    url: string;
    png: Buffer;
  }[] = [];
  const ids = new Set<string>();
  const links = new Set<string>();
  for (const [group, visit] of groups) {
    const take: Take = async (id, title, fullPage = false) => {
      if (ids.has(id)) throw new Error(`Duplicate screenshot: ${id}`);
      ids.add(id);
      const { pathname, search } = new URL(page.url());
      const png = await capture(page, fullPage);
      const destinations = await page
        .locator("a[href]")
        .evaluateAll((anchors) =>
          anchors.flatMap((anchor) => {
            const link = anchor as HTMLAnchorElement;
            return link.origin === location.origin
              ? [link.pathname + link.search]
              : [];
          }),
        );
      for (const url of destinations) links.add(url);
      shots.push({ id, title, group, url: pathname + search, png });
    };
    await test.step(group, () => visit(page, take));
  }
  checkCaptured(shots, links);
  return shots;
}

test("生き物スキャンの画面一覧", async ({ browser }) => {
  const label = process.env.SCREENSHOT_LABEL || "latest";
  if (!/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(label)) {
    throw new Error(
      "LABEL は英数字や日本語で始め、区切りには . _ - を使ってください。",
    );
  }
  const out = resolve("../artifacts/ui-screenshots", label);
  // Use an isolated local server even if task dev or the E2E preview is running.
  const server = await createServer({
    configFile: "vite.e2e.config.ts",
    cacheDir: "node_modules/.vite-screenshots",
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
    logLevel: "error",
  });
  try {
    await server.listen();
    const baseURL = server.resolvedUrls!.local[0];
    const origin = new URL(baseURL).origin;
    const captures = await Promise.all(
      Object.entries(devices).map(async ([name, viewport]) => {
        const page = await browser.newPage({
          baseURL,
          viewport,
          hasTouch: name === "mobile",
        });
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.addInitScript(() => sessionStorage.clear());
        await page.route(
          (url) => url.origin !== origin,
          (route) => route.abort(),
        );
        try {
          const shots = await collect(page);
          expect(errors).toEqual([]);
          return { name, shots };
        } finally {
          await page.close();
        }
      }),
    );

    const screens = captures[0].shots.map(({ id, group, title, url }) => ({
      id,
      group,
      title,
      url,
    }));
    const images: Record<string, string[]> = {};
    for (const { name, shots } of captures) {
      expect(shots.map(({ id }) => id)).toEqual(screens.map(({ id }) => id));
      await mkdir(join(out, name), { recursive: true });
      for (const { id, png } of shots) {
        await writeFile(join(out, name, id + ".png"), png);
      }
      images[name] = shots.map(({ png }) => png.toString("base64"));
    }

    const { buildPhotoCredits } = await server.ssrLoadModule(
      "/src/content/photo-credits.ts",
    );
    const manifest = JSON.parse(
      await readFile("public/models/manifest.json", "utf8"),
    );
    const credits = buildPhotoCredits(manifest.classes);
    const data = JSON.stringify({
      label,
      devices,
      screens,
      images,
      credits,
    }).replaceAll("<", "\\u003c");
    const template = await readFile("screenshots/gallery.html", "utf8");
    const path = join(out, "index.html");
    const html = template.replace("/* GALLERY_DATA */", () => data);
    const review = await browser.newPage({ offline: true });
    await review.setContent(html);
    await expect(review.locator("article")).toHaveCount(screens.length);
    await review.locator("#devices button").last().click();
    await review.locator("article button").first().click();
    await expect(review.locator("dialog img")).toHaveJSProperty(
      "naturalWidth",
      devices.desktop.width,
    );
    await review.close();
    await writeFile(path, html);
    console.log(`${screens.length} 画面 × ${captures.length} サイズ → ${path}`);
  } finally {
    await server.close();
  }
});
