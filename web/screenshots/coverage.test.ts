// @vitest-environment node
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";

import { contentPageRoutes } from "../src/content-page-routes";
import {
  automaticShots,
  canonicalPath,
  checkCaptured,
  interactions,
  requiredShots,
  specialPages,
  specialPaths,
} from "./coverage";

// Pre-commit stashes unstaged edits but leaves unrelated untracked files on
// disk. A regular test run should also catch pages that aren't staged yet.
const files = process.env.PRE_COMMIT
  // Hooks in a linked worktree can inherit GIT_DIR without GIT_WORK_TREE.
  // Run from the repository root so Git resolves the same staged paths.
  ? execFileSync("git", ["-C", "..", "ls-files", "-z", "--", "web/src"], {
      encoding: "utf8",
    }).split("\0").map((file) => file.slice("web/".length))
  : readdirSync("src", { recursive: true, encoding: "utf8" }).map(
      (file) => "src/" + file.replaceAll("\\", "/"),
    );
const components = files.filter(
  (file) => /\.tsx$/.test(file) && !/\.(test|spec)\.tsx$/.test(file),
);
const routes = new Set<string>(contentPageRoutes.map(({ id }) => id));
const paths = new Set([
  ...contentPageRoutes.map(({ paths }) => paths[0]),
  ...Object.keys(specialPaths),
  "/__dev/result",
  "/__dev/preprocess",
]);

function walk(source: string, inspect: (node: ts.Node) => void) {
  const tree = ts.createSourceFile(
    "ui.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  function visit(node: ts.Node) {
    inspect(node);
    ts.forEachChild(node, visit);
  }
  visit(tree);
}

function literal(node?: ts.Node) {
  if (node && ts.isJsxExpression(node)) node = node.expression;
  return node && ts.isStringLiteralLike(node) ? node.text : undefined;
}

function inventory(sources: Map<string, string>) {
  const pages = new Set(Object.keys(specialPages));
  const unhandled = new Set(routes);
  const controls = new Map<string, number>();
  const issues: string[] = [];

  for (const [file, source] of sources) {
    if (specialPages[file] === null) continue;
    function checkPath(url?: string) {
      if (
        url?.startsWith("/") &&
        !url.startsWith("//") &&
        !paths.has(canonicalPath(url))
      ) {
        issues.push(`src/${file} の未登録の遷移先 ${url}`);
      }
    }
    walk(source, (node) => {
      if (file === "App.tsx" && ts.isCaseClause(node)) {
        const key = literal(node.expression);
        if (key) unhandled.delete(key);
        checkPath(key);
      }
      if (ts.isBinaryExpression(node)) {
        if (node.left.getText().endsWith("pathname"))
          checkPath(literal(node.right));
        if (node.right.getText().endsWith("pathname"))
          checkPath(literal(node.left));
      }
      if (!ts.isJsxOpeningElement(node) && !ts.isJsxSelfClosingElement(node))
        return;
      const tag = node.tagName.getText();
      if (file === "App.tsx") {
        const branch = ts.findAncestor(node, ts.isCaseClause);
        if (branch && routes.has(literal(branch.expression) ?? "")) {
          pages.add(`pages/${tag}.tsx`);
        }
      }
      const props = new Map(
        node.attributes.properties
          .filter(ts.isJsxAttribute)
          .map((attr) => [attr.name.getText(), literal(attr.initializer)]),
      );
      checkPath(props.get("href"));

      const role = props.get("role") ?? tag;
      if (tag === "details" && file === "pages/SupportedSpeciesPage.tsx")
        return;
      const kind = props.has("aria-expanded") ? "expanded" : role;
      if (
        ![
          "expanded",
          "details",
          "dialog",
          "alertdialog",
          "alert",
          "status",
          "menu",
          "tab",
          "tabpanel",
        ].includes(kind)
      )
        return;
      const key = `${file}:${kind}`;
      controls.set(key, (controls.get(key) ?? 0) + 1);
    });
  }
  for (const id of unhandled) {
    issues.push(`src/App.tsx に「${id}」の表示処理がありません。`);
  }
  for (const file of sources.keys()) {
    if (
      (file.startsWith("pages/") || file.endsWith("Page.tsx")) &&
      !pages.has(file)
    ) {
      issues.push(
        `src/${file} が未登録です。content-page-routes.ts と App.tsx に通常ページを登録するか、特別な画面の撮影手順を追加してください。`,
      );
    }
  }
  for (const key of new Set([
    ...controls.keys(),
    ...Object.keys(interactions),
  ])) {
    const count = controls.get(key) ?? 0;
    const shots = interactions[key] ?? [];
    if (count !== shots.length) {
      issues.push(
        `src/${key} は ${count} 件、登録した撮影手順は ${shots.length} 件です。`,
      );
    }
  }
  return issues;
}

const sources = new Map(
  components.map((file) => [file.slice(4), readFileSync(file, "utf8")]),
);

it("covers the application's pages, navigation and interactive UI", () => {
  const problems = inventory(sources);
  const recorded = new Set(automaticShots);
  walk(readFileSync("screenshots/scenes.ts", "utf8"), (node) => {
    if (!ts.isCallExpression(node) || node.expression.getText() !== "take")
      return;
    const id = literal(node.arguments[0]);
    if (id) recorded.add(id);
  });
  for (const id of requiredShots) {
    if (!recorded.has(id)) problems.push(`撮影手順がありません: ${id}`);
  }
  if (problems.length) {
    throw new Error(
      [
        ...problems,
        "web/screenshots/coverage.ts と scenes.ts を確認し、task ui:screenshots で撮影してください。",
      ].join("\n"),
    );
  }
});

it("detects an unregistered page, a link and another dialog in an existing component", () => {
  const added = new Map(sources);
  added.set(
    "pages/UnregisteredExamplePage.tsx",
    "export const UnregisteredExamplePage = () => <main />;",
  );
  const gallery = "components/SpeciesGallery.tsx";
  added.set(
    gallery,
    sources.get(gallery) +
      `\nconst Help = () => <a href="/unregistered-example"><dialog /></a>;`,
  );
  const issues = inventory(added).join("\n");
  expect(issues).toContain("pages/UnregisteredExamplePage.tsx");
  expect(issues).toContain("/unregistered-example");
  expect(issues).toContain("components/SpeciesGallery.tsx:dialog");
});

it("checks actual captures and treats aliases and fragments as the same screen", () => {
  expect(canonicalPath("/updates")).toBe("/changelog");
  expect(canonicalPath("/how-to#photo-guide")).toBe("/how-to");
  expect(() => checkCaptured([], new Set(["/extra"]))).toThrow("/extra");
  expect(() => checkCaptured([], new Set())).toThrow("photo-detail");
});
