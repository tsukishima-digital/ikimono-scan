import { describe, expect, it } from "vitest";

import { advancePhotoSheet, shouldDismissPhotoSheet } from "./photo-sheet-motion";

describe("photo sheet animation", () => {
  it("handles dropped frames without stretching the closing motion", () => {
    const start = { position: 0, velocity: 0 };
    const delayed = advancePhotoSheet(start, 884, 200);
    let regular = start;
    for (let frame = 0; frame < 12; frame++) {
      regular = advancePhotoSheet(regular, 884, 1000 / 60);
    }
    expect(delayed.position).toBeCloseTo(regular.position);
    expect(delayed.position).toBeGreaterThan(800);
    expect(advancePhotoSheet(delayed, 884, 10_000)).toEqual({
      position: 884,
      velocity: 0,
    });
  });

  it("does not move above the resting position on a fast swipe up", () => {
    const start = { position: 1, velocity: -2000 };
    expect(advancePhotoSheet(start, 0, 16).position).toBe(0);
    expect(advancePhotoSheet(start, 0, -1)).toEqual(start);
  });
});

describe("photo sheet dismissal", () => {
  it("returns a short, slow drag to its resting position", () => {
    expect(
      shouldDismissPhotoSheet({
        offset: 110,
        sheetHeight: 776,
        velocity: 440,
      }),
    ).toBe(false);
  });

  it("dismisses after a sufficiently long downward drag", () => {
    expect(
      shouldDismissPhotoSheet({
        offset: 220,
        sheetHeight: 776,
        velocity: 0,
      }),
    ).toBe(true);
  });

  it("dismisses a short drag when its downward velocity is high", () => {
    expect(
      shouldDismissPhotoSheet({
        offset: 90,
        sheetHeight: 776,
        velocity: 900,
      }),
    ).toBe(true);
  });
});
