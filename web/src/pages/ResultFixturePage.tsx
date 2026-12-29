import { ScanResult } from "../components/ScanResult";
import { photoGuideExample, specimenPhotos } from "../content/specimen-gallery";
import { resultFixtures } from "./result-fixtures";

export function ResultFixturePage() {
  const params = new URLSearchParams(window.location.search);
  const name = params.get("case") ?? "target";
  const fixture = Object.hasOwn(resultFixtures, name)
    ? resultFixtures[name]
    : resultFixtures.target;
  const fromCamera = params.get("source") === "camera";
  const photos: Record<string, string> = {
    target: specimenPhotos[0].photoUrl,
    example: photoGuideExample.photoUrl,
  };
  const camera = "/scan";
  const library = "/scan?mode=photo";
  return (
    <ScanResult
      phase={fixture.phase}
      photoUrl={photos[fixture.photo] ?? fixture.photo}
      result={fixture.phase === "complete" ? fixture.result : undefined}
      fromCamera={fromCamera}
      onReset={() => window.location.assign(fromCamera ? camera : library)}
      onSwitch={() => window.location.assign(fromCamera ? library : camera)}
    />
  );
}
