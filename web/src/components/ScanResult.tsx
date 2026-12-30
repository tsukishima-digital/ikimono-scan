import { useId, useState } from "react";

import { AppLink } from "./AppLink";
import { contentPageFrameClassName } from "./content-page-frame";
import { Icon } from "./Icon";
import {
  MODEL_CROP_MEDIA_CLASS,
  MODEL_CROP_MEDIA_STYLE,
} from "./modelCropPresentation";
import { SiteHeader } from "./SiteHeader";
import externalLinks from "../content/external-links.json";
import type { ClassificationResult } from "../inference/types";
import {
  formatConfidencePercentage,
  visibleAlternativePredictions,
} from "../results/presentation";

export type ResultPhase =
  | "idle"
  | "loading-model"
  | "classifying"
  | "complete"
  | "error";

interface ScanResultProps {
  phase: ResultPhase;
  result?: ClassificationResult;
  error?: string;
  photoUrl?: string;
  fromCamera: boolean;
  onReset: () => void;
  onSwitch: () => void;
}

export function ScanResult({
  phase,
  result,
  error,
  photoUrl,
  fromCamera,
  onReset,
  onSwitch,
}: ScanResultProps) {
  const showPhoto = photoUrl && phase !== "error";
  return (
    <>
      <SiteHeader howToHref="/how-to#photo-guide" />
      <main
        className={`${contentPageFrameClassName} flex min-h-dvh flex-col pt-[78px] max-[720px]:pt-[68px]`}
      >
        <div
          className={
            showPhoto
              ? "scan-layout result-layout"
              : "m-auto w-full max-w-md py-8"
          }
        >
          {showPhoto && (
            <figure
              className="mx-auto aspect-square w-full overflow-hidden rounded-2xl bg-ink/5"
              data-testid="scanner-crop-preview"
            >
              <img
                className={MODEL_CROP_MEDIA_CLASS}
                style={MODEL_CROP_MEDIA_STYLE}
                src={photoUrl}
                alt="判定する写真"
              />
              <figcaption className="sr-only">判定範囲</figcaption>
            </figure>
          )}
          <div className="@container min-w-0">
            <div aria-live="polite">
              {(phase === "loading-model" || phase === "classifying") && (
                <div className="flex items-center gap-4">
                  <span
                    className="size-7 shrink-0 animate-spin rounded-full border-3 border-line border-t-ink"
                    aria-hidden="true"
                  />
                  <div>
                    <strong className="text-lg">
                      {phase === "loading-model"
                        ? "判定モデルを準備しています"
                        : "写真を判定しています"}
                    </strong>
                    <p className="mt-1 text-sm text-muted">
                      {phase === "loading-model"
                        ? "初回は少し時間がかかります。"
                        : "写真は外部に送信しません。"}
                    </p>
                  </div>
                </div>
              )}
              {phase === "error" && (
                <div role="alert">
                  <h1 className="text-2xl font-bold">判定できませんでした</h1>
                  <p className="mt-3 text-sm leading-6">{error}</p>
                </div>
              )}
              {phase === "complete" && result && <Prediction result={result} />}
            </div>
            <div className="result-actions mt-4 grid grid-cols-2 gap-3 pb-[env(safe-area-inset-bottom)]">
              <button className="action" type="button" onClick={onReset}>
                <Icon name={fromCamera ? "camera" : "photo"} />
                {fromCamera ? "撮り直す" : "選び直す"}
              </button>
              <button
                type="button"
                className="action secondary"
                onClick={onSwitch}
              >
                <Icon name={fromCamera ? "photo" : "camera"} />
                {fromCamera ? "写真を選ぶ" : "カメラを開く"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

function PredictionScore({ confidence }: { confidence: number }) {
  const [expanded, setExpanded] = useState(false);
  const descriptionId = useId();
  return (
    <div className="mt-1 text-sm">
      <div className="flex items-center">
        <span>判定スコア</span>
        <strong className="ml-2 tabular-nums">
          {formatConfidencePercentage(confidence)}%
        </strong>
        <button
          type="button"
          aria-label="判定スコアとは"
          aria-expanded={expanded}
          aria-controls={descriptionId}
          className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-ink/5 focus-visible:outline-2 aria-expanded:bg-ink/5"
          onClick={() => setExpanded(!expanded)}
        >
          <Icon name="info" size={20} />
        </button>
      </div>
      <p
        id={descriptionId}
        hidden={!expanded}
        className="mt-1 rounded-xl bg-ink/5 px-4 py-3 leading-6"
      >
        写真の生き物がどの候補に近いかの目安です。
        <span className="block">
          スコアが高くても、別の種類かもしれません。
        </span>
      </p>
    </div>
  );
}

function Prediction({ result }: { result: ClassificationResult }) {
  const [first] = result.predictions;
  if (!result.accepted || !first) {
    return (
      <>
        <h1 className="text-[clamp(20px,6.5cqi,30px)] font-bold">
          名前がわかりませんでした
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          生き物の全体がまん中に写った、明るい写真を使ってみてください。昆虫やクモ、カニなど、判定できる種類は限られています。
        </p>
        <AppLink
          className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-bold underline decoration-apple decoration-3 underline-offset-4"
          href="/how-to#photo-guide"
        >
          撮り方のコツ <Icon name="next" size={16} />
        </AppLink>
      </>
    );
  }

  const { commonName, scientificName } = first.classInfo;
  const alternatives = visibleAlternativePredictions(result.predictions);
  const includesInvasiveLonghorn = [first, ...alternatives].some(
    ({ classInfo }) => classInfo.id === "494519" || classInfo.id === "128525",
  );
  // Leave room for font rounding on phones, including 15-character names.
  const nameSize =
    commonName && commonName.length >= 14
      ? "text-[clamp(20px,6.5cqi,34px)]"
      : "text-[clamp(20px,7.2cqi,34px)]";
  return (
    <>
      <h1
        className={`${nameSize} leading-snug font-bold tracking-tight text-balance wrap-anywhere`}
      >
        {commonName || scientificName}
      </h1>
      {commonName && (
        <p className="mt-1 text-sm text-muted italic wrap-anywhere">
          {scientificName}
        </p>
      )}
      <PredictionScore confidence={first.confidence} />
      {scientificName === "Aromia bungii" && (
        <section
          aria-label="取り扱いの注意"
          className="mt-2 border-l-4 border-caution py-2 pl-3 text-sm"
        >
          <h2 className="text-[1.1875rem] leading-snug font-bold tracking-tight break-keep wrap-anywhere text-caution-text">
            生きたまま<wbr />持ち運ばないでください
          </h2>
          <p className="mt-1">
            特定外来生物の可能性があります。この判定だけで捕獲・駆除しないでください。
          </p>
          <a
            className="mt-1 inline-flex min-h-7 items-center gap-1 text-[13px] underline underline-offset-4"
            href={externalLinks.environmentMinistryAromia}
            target="_blank"
            rel="noreferrer"
          >
            環境省の情報を見る <span aria-hidden="true">↗</span>
          </a>
        </section>
      )}
      {includesInvasiveLonghorn && scientificName !== "Aromia bungii" && (
        <p className="mt-3 border-l-4 border-caution py-2 pl-3 text-sm">
          似た種類がいます。この判定だけで捕獲・駆除しないでください。
        </p>
      )}
      {alternatives.length > 0 && (
        <ol
          aria-label="ほかの候補"
          className="mt-4 grid gap-1.5 border-t border-line pt-3 text-sm"
        >
          {alternatives.map(({ classInfo, confidence }) => (
            <li key={classInfo.id} className="flex justify-between gap-3">
              <span className="wrap-anywhere">
                {classInfo.commonName || classInfo.scientificName}
              </span>
              <span className="shrink-0 tabular-nums text-muted">
                {formatConfidencePercentage(confidence)}%
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
