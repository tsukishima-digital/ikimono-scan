import { useEffect, useRef, useState } from "react";

import { captureVideoFrame } from "../camera/captureVideoFrame";
import { ModelCropFrame } from "../components/ModelCropFrame";
import {
  MODEL_CROP_MEDIA_CLASS,
  MODEL_CROP_MEDIA_STYLE,
} from "../components/modelCropPresentation";
import { Icon } from "../components/Icon";
import { ScanResult, type ResultPhase } from "../components/ScanResult";
import { SiteHeader } from "../components/SiteHeader";
import { createClassifier } from "../inference/classifier";
import { validateImageFile } from "../inference/preprocess";
import type { ClassificationResult, Classifier } from "../inference/types";

export type SourceMode = "camera" | "library";
type CameraStatus = "requesting" | "active" | "denied" | "unavailable";
const CAMERA_FALLBACK_MESSAGE =
  "カメラが使えません。保存した写真を選んでください。";

export function ScannerPage({
  initialSourceMode = "camera",
}: {
  initialSourceMode?: SourceMode;
}) {
  const classifier = useRef<Promise<Classifier> | null>(null);
  const objectUrl = useRef<string | null>(null);
  const requestGeneration = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraSupported = Boolean(navigator.mediaDevices?.getUserMedia);
  const [sourceMode, setSourceMode] = useState<SourceMode>(() =>
    initialSourceMode === "library" || !cameraSupported ? "library" : "camera",
  );
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>(
    cameraSupported ? "requesting" : "unavailable",
  );
  const [cameraMessage, setCameraMessage] = useState<string | undefined>(
    cameraSupported ? undefined : CAMERA_FALLBACK_MESSAGE,
  );
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [phase, setPhase] = useState<ResultPhase>("idle");
  const [result, setResult] = useState<ClassificationResult>();
  const [error, setError] = useState<string>();

  const cameraEnabled = sourceMode === "camera" && phase === "idle";

  useEffect(() => {
    if (!cameraEnabled) {
      stopCamera(streamRef);
      return;
    }

    let cancelled = false;
    void navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCameraStatus("active");
      })
      .catch(() => {
        if (cancelled) return;
        setCameraStatus("denied");
        setCameraMessage(CAMERA_FALLBACK_MESSAGE);
        setSourceMode("library");
      });

    return () => {
      cancelled = true;
      stopCamera(streamRef);
    };
  }, [cameraEnabled]);

  useEffect(
    () => () => {
      requestGeneration.current += 1;
      stopCamera(streamRef);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  async function handleFile(file?: File) {
    if (!file) return;
    const requestId = ++requestGeneration.current;
    await classifyFile(file, requestId);
  }

  async function classifyFile(file: File, requestId: number) {
    try {
      validateImageFile(file);
    } catch (caught) {
      if (requestGeneration.current !== requestId) return;
      setPhase("error");
      setError(
        caught instanceof Error
          ? caught.message
          : "画像ファイルを選んでください。",
      );
      return;
    }

    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    setPreviewUrl(objectUrl.current);
    setResult(undefined);
    setError(undefined);

    setPhase("loading-model");
    let classifierPromise = classifier.current;
    let loadedClassifier: Classifier;
    try {
      if (!classifierPromise) {
        classifierPromise = createClassifier();
        classifier.current = classifierPromise;
      }
      loadedClassifier = await classifierPromise;
    } catch (caught) {
      if (classifier.current === classifierPromise) classifier.current = null;
      if (requestGeneration.current !== requestId) return;
      setPhase("error");
      setError(
        caught instanceof Error
          ? caught.message
          : "判定中に問題が発生しました。",
      );
      return;
    }
    if (requestGeneration.current !== requestId) return;

    setPhase("classifying");
    try {
      const classification = await loadedClassifier.classify(file);
      if (requestGeneration.current !== requestId) return;
      setResult(classification);
      setPhase("complete");
    } catch (caught) {
      if (requestGeneration.current !== requestId) return;
      if (classifier.current === classifierPromise) classifier.current = null;
      setPhase("error");
      setError(
        caught instanceof Error
          ? caught.message
          : "判定中に問題が発生しました。",
      );
    }
  }

  async function capturePhoto() {
    if (!videoRef.current) return;
    const requestId = ++requestGeneration.current;
    try {
      const file = await captureVideoFrame(videoRef.current);
      if (requestGeneration.current !== requestId) return;
      await classifyFile(file, requestId);
    } catch (caught) {
      if (requestGeneration.current !== requestId) return;
      setPhase("error");
      setError(
        caught instanceof Error
          ? caught.message
          : "写真を撮影できませんでした。",
      );
    }
  }

  function resetScanner() {
    requestGeneration.current += 1;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setPreviewUrl(undefined);
    setResult(undefined);
    setError(undefined);
    setPhase("idle");
    if (sourceMode === "camera") setCameraStatus("requesting");
  }

  function switchSource(mode: SourceMode) {
    resetScanner();
    if (mode === "camera" && !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("unavailable");
      setCameraMessage(CAMERA_FALLBACK_MESSAGE);
      setSourceMode("library");
      return;
    }
    setCameraStatus("requesting");
    setCameraMessage(undefined);
    setSourceMode(mode);
  }

  if (phase !== "idle") {
    return (
      <ScanResult
        phase={phase}
        photoUrl={previewUrl}
        result={result}
        error={error}
        fromCamera={sourceMode === "camera"}
        onReset={resetScanner}
        onSwitch={() =>
          switchSource(sourceMode === "camera" ? "library" : "camera")
        }
      />
    );
  }

  return (
    <main
      className="h-dvh overflow-hidden bg-ink text-white"
      data-scanner-viewport
    >
      <SiteHeader overlay howToHref="/how-to#photo-guide" />
      <section
        className="relative h-full w-full overflow-hidden bg-ink"
        aria-label="生き物を撮影して判定"
      >
        <div
          className="absolute top-[calc(84px+env(safe-area-inset-top))] left-1/2 z-12 flex -translate-x-1/2 rounded-full border border-white/16 bg-ink/60 p-1 backdrop-blur-[20px] backdrop-saturate-140 max-[720px]:top-[calc(70px+env(safe-area-inset-top))] [@media(prefers-contrast:more)]:border-2 [@media(prefers-contrast:more)]:border-current [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none"
          role="tablist"
          aria-label="写真の入力方法"
        >
          <button
            className="min-w-[108px] cursor-pointer rounded-full border-0 bg-transparent px-[18px] py-2.5 text-sm font-[750] text-white/68 transition-[color,background,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white aria-selected:bg-white/94 aria-selected:text-ink aria-selected:shadow-[0_4px_18px_rgb(0_0_0/18%)] max-[720px]:min-w-[94px] max-[720px]:px-3.5 max-[720px]:py-[9px]"
            type="button"
            role="tab"
            aria-selected={sourceMode === "camera"}
            onClick={() => switchSource("camera")}
          >
            撮影
          </button>
          <button
            className="min-w-[108px] cursor-pointer rounded-full border-0 bg-transparent px-[18px] py-2.5 text-sm font-[750] text-white/68 transition-[color,background,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white aria-selected:bg-white/94 aria-selected:text-ink aria-selected:shadow-[0_4px_18px_rgb(0_0_0/18%)] max-[720px]:min-w-[94px] max-[720px]:px-3.5 max-[720px]:py-[9px]"
            type="button"
            role="tab"
            aria-selected={sourceMode === "library"}
            onClick={() => switchSource("library")}
          >
            写真
          </button>
        </div>

        <div className="absolute inset-0 grid place-items-center overflow-hidden bg-ink after:pointer-events-none after:absolute after:inset-0 after:bg-[linear-gradient(to_bottom,rgb(0_0_0/28%),transparent_26%),linear-gradient(to_top,rgb(0_0_0/52%),transparent_32%)] after:content-['']">
          {sourceMode === "camera" ? (
            <ModelCropFrame
              className="z-2 w-[min(640px,68vw,68dvh)] rounded-2xl bg-ink shadow-[0_24px_80px_rgb(0_0_0/32%)] max-[720px]:w-[min(calc(100vw_-_36px),54dvh)]"
              hint="生き物の全体を中央に"
              testId="scanner-crop-preview"
            >
              <video
                className={MODEL_CROP_MEDIA_CLASS}
                style={MODEL_CROP_MEDIA_STYLE}
                ref={videoRef}
                aria-label="カメラ映像"
                autoPlay
                muted
                playsInline
              />
              {cameraStatus === "requesting" && (
                <div
                  className="absolute top-1/2 left-1/2 z-2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-full whitespace-nowrap border border-white/12 bg-ink/60 px-[18px] py-[13px] text-sm backdrop-blur-[18px]"
                  aria-live="polite"
                >
                  <span
                    className="size-5 shrink-0 animate-spin rounded-full border-3 border-white/28 border-t-white"
                    aria-hidden="true"
                  />
                  <strong>カメラを準備しています</strong>
                </div>
              )}
            </ModelCropFrame>
          ) : (
            <label className="relative z-2 grid min-h-[300px] w-[min(460px,calc(100%_-_40px))] cursor-pointer content-center justify-items-center gap-2.5 rounded-2xl border border-dashed border-white/34 bg-white/7 text-white transition-[background,border-color,transform] duration-150 ease-out hover:border-white hover:bg-white/11 active:scale-[0.97] focus-within:outline-3 focus-within:outline-offset-4 focus-within:outline-white max-[720px]:min-h-[260px]">
              <input
                className="absolute size-px opacity-0"
                type="file"
                aria-label="写真を選ぶ"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                onChange={(event) => void handleFile(event.target.files?.[0])}
              />
              <span
                className="mb-2 grid size-16 place-items-center rounded-[21px] bg-apple text-[32px] text-ink"
                aria-hidden="true"
              >
                <Icon name="photo" size={32} />
              </span>
              <strong className="text-xl">写真を選ぶ</strong>
              <small className="text-white/58">JPEG・PNG・WebP・HEIC</small>
            </label>
          )}

          {cameraMessage && sourceMode === "library" && (
            <p
              className="absolute bottom-[30px] z-3 m-0 text-[13px] text-white/66 max-[720px]:right-6 max-[720px]:bottom-[calc(28px+env(safe-area-inset-bottom))] max-[720px]:left-6 max-[720px]:text-center"
              role="status"
            >
              {cameraMessage}
            </p>
          )}

          {sourceMode === "camera" && (
            <div className="absolute right-0 bottom-[calc(24px+env(safe-area-inset-bottom))] left-0 z-4 grid grid-cols-[1fr_auto_1fr] items-end px-[max(30px,env(safe-area-inset-left))] max-[720px]:px-[18px]">
              <p className="m-0 max-w-[260px] text-[13px] leading-[1.6] text-white/76 max-[720px]:hidden">
                生き物の大きさは枠の半分から3分の2が目安です。
              </p>
              <button
                className="grid size-[78px] cursor-pointer place-items-center rounded-full border-3 border-white bg-white/18 p-[5px] transition-[opacity,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white disabled:cursor-wait disabled:opacity-36 max-[720px]:col-start-2 max-[720px]:size-[72px]"
                type="button"
                aria-label="撮影する"
                disabled={cameraStatus !== "active"}
                onClick={() => void capturePhoto()}
              >
                <span className="size-[60px] rounded-full bg-white max-[720px]:size-[54px]" />
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function stopCamera(streamRef: { current: MediaStream | null }) {
  streamRef.current?.getTracks().forEach((track) => track.stop());
  streamRef.current = null;
}
