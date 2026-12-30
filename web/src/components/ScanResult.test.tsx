import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Classification } from "../inference/types";
import { ScanResult } from "./ScanResult";

const native = {
  id: "199326",
  scientificName: "Anoplophora chinensis",
  commonName: "ゴマダラカミキリ",
};
const invasive = {
  id: "128525",
  scientificName: "Anoplophora glabripennis",
  commonName: "ツヤハダゴマダラカミキリ",
};

function show(predictions: Classification[], accepted = true) {
  render(
    <ScanResult
      phase="complete"
      result={{ predictions, accepted, executionProvider: "wasm" }}
      fromCamera={false}
      onReset={() => {}}
      onSwitch={() => {}}
    />,
  );
}

describe("Look-alike longhorns", () => {
  it("warns when the invasive species is first", () => {
    show([{ classInfo: invasive, confidence: 0.8 }]);
    expect(screen.getByText(/この判定だけで捕獲・駆除しない/)).toBeVisible();
  });

  it("warns when a displayed alternative could prompt removal of a native beetle", () => {
    show([
      { classInfo: native, confidence: 0.75 },
      { classInfo: invasive, confidence: 0.15 },
    ]);
    expect(screen.getByRole("heading", { name: native.commonName })).toBeVisible();
    expect(screen.getByText(invasive.commonName)).toBeVisible();
    expect(screen.getByText(/この判定だけで捕獲・駆除しない/)).toBeVisible();
    expect(screen.queryByText(/特定外来生物の可能性/)).toBeNull();
  });

  it("does not imply danger from a hidden alternative", () => {
    show([
      { classInfo: native, confidence: 0.95 },
      { classInfo: invasive, confidence: 0.0001 },
    ]);
    expect(screen.queryByText(invasive.commonName)).toBeNull();
    expect(screen.queryByText(/捕獲・駆除/)).toBeNull();
  });

  it("withholds names and warnings together on uncertain photos", () => {
    show([{ classInfo: invasive, confidence: 0.3 }], false);
    expect(screen.getByText("名前がわかりませんでした")).toBeVisible();
    expect(screen.queryByText(invasive.commonName)).toBeNull();
    expect(screen.queryByText(/捕獲・駆除/)).toBeNull();
  });
});
