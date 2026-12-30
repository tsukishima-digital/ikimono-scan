// Business: exploratory movement returns to rest; a deliberate pull or quick downward flick dismisses.
const DISMISS_DISTANCE_RATIO = 0.28;
const DISMISS_VELOCITY = 850;

interface SheetMotion {
  position: number;
  velocity: number;
}

// Use the full time between frames. Small integration steps keep the spring
// stable when rendering a gallery on a slow device or resuming a hidden tab.
export function advancePhotoSheet(
  { position, velocity }: SheetMotion,
  target: number,
  elapsedMs: number,
): SheetMotion {
  if (elapsedMs >= 600) return { position: target, velocity: 0 };
  const steps = Math.max(1, Math.ceil(elapsedMs / (1000 / 60)));
  const seconds = Math.max(0, elapsedMs) / 1000 / steps;
  for (let step = 0; step < steps; step++) {
    const acceleration = -460 * (position - target) - 38 * velocity;
    velocity += acceleration * seconds;
    position = Math.max(0, position + velocity * seconds);
  }
  return { position, velocity };
}

interface PhotoSheetRelease {
  offset: number;
  sheetHeight: number;
  velocity: number;
}

export function shouldDismissPhotoSheet({
  offset,
  sheetHeight,
  velocity,
}: PhotoSheetRelease) {
  return (
    offset > sheetHeight * DISMISS_DISTANCE_RATIO ||
    velocity > DISMISS_VELOCITY
  );
}
