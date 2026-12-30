import { contentPageRoutes } from "../src/content-page-routes";
import { resultFixtures } from "../src/pages/result-fixtures";

// Pages outside the content menu have their own capture steps. The pixel
// preprocessing harness is a developer-only input for the image tests.
export const specialPages: Record<string, string | null> = {
  "pages/ScannerPage.tsx": "camera",
  "pages/NotFoundPage.tsx": "not-found",
  "pages/ResultFixturePage.tsx": "result-normal",
  "pages/PreprocessFixturePage.tsx": null,
};

export const specialPaths: Record<string, string> = {
  "/scan": "camera",
  "/scan?mode=photo": "photo",
  "/not-found": "not-found",
};

// One capture per interactive surface in the source. Labels and visual
// styles can change without invalidating the capture plan.
export const interactions: Record<string, string[]> = {
  "components/SiteHeader.tsx:expanded": ["menu"],
  "components/ScanResult.tsx:expanded": ["result-normal-score"],
  "components/ScanResult.tsx:alert": ["model-error"],
  "components/SpeciesGallery.tsx:expanded": ["search"],
  "components/SpeciesGallery.tsx:dialog": ["photo-detail"],
  "pages/ScannerPage.tsx:tab": ["camera", "photo"],
  "pages/ScannerPage.tsx:status": ["camera-denied"],
  "pages/SupportedSpeciesPage.tsx:alert": ["gallery-error"],
  "pages/SupportedSpeciesPage.tsx:status": ["gallery-loading"],
};

export const automaticShots = new Set([
  ...contentPageRoutes.map(({ id }) => id),
  ...Object.entries(resultFixtures).flatMap(([id, fixture]) => {
    const name = `result-${id}`;
    return fixture.phase === "complete" && fixture.result.accepted
      ? [name, name + "-score"]
      : [name];
  }),
]);

export const requiredShots = new Set([
  ...automaticShots,
  ...Object.values(specialPages).filter((id) => id !== null),
  ...Object.values(specialPaths),
  ...Object.values(interactions).flat(),
]);

export function canonicalPath(url: string) {
  const { pathname, search } = new URL(url, "https://ikimono-scan.app");
  const route = contentPageRoutes.find(({ paths }) =>
    paths.some((path) => path === pathname),
  );
  return (route?.paths[0] ?? pathname) + search;
}

export function checkCaptured(
  shots: { id: string; url: string }[],
  links: Set<string>,
) {
  const byId = new Map(shots.map(({ id, url }) => [id, canonicalPath(url)]));
  const visited = new Set(byId.values());
  const missing = [...requiredShots].filter((id) => !byId.has(id));
  for (const [url, id] of Object.entries(specialPaths)) {
    if (byId.get(id) !== url) missing.push(url);
  }
  for (const { id, paths } of contentPageRoutes) {
    if (byId.get(id) !== paths[0]) missing.push(paths[0]);
  }
  for (const link of links) {
    if (!visited.has(canonicalPath(link))) missing.push(link);
  }
  if (missing.length) {
    throw new Error(
      `撮影漏れ: ${[...new Set(missing)].join(", ")}。web/screenshots/scenes.ts の撮影手順を確認してください。`,
    );
  }
}
