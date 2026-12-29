import { useEffect } from "react";

import { ContentPageLayout } from "../components/ContentPageLayout";
import { Icon } from "../components/Icon";
import { ModelCropFrame } from "../components/ModelCropFrame";
import {
  MODEL_CROP_MEDIA_CLASS,
  MODEL_CROP_MEDIA_STYLE,
} from "../components/modelCropPresentation";
import { photoGuideExample } from "../content/specimen-gallery";
import type { SourceMode } from "./ScannerPage";

const photoTips = [
  ["中央に1匹だけ", "生き物の大きさは、枠の半分から3分の2が目安です。"],
  ["全体を写す", "触角や脚まで入れて、葉や指で隠れないようにします。"],
  ["明るい場所で撮る", "模様や輪郭にピントを合わせます。"],
  ["加工せずに使う", "フィルターや文字を入れる前の写真を選びます。"],
];

export function HowToPage({
  onStartScanner,
}: {
  onStartScanner: (mode: SourceMode) => void;
}) {
  useEffect(() => {
    if (window.location.hash === "#photo-guide") {
      document.getElementById("photo-guide")?.scrollIntoView?.();
    }
  }, []);

  return (
    <ContentPageLayout currentPage="how-to" title="使い方">
      <section
        className="scroll-mt-24 pb-10"
        id="photo-guide"
        aria-labelledby="photo-guide-title"
      >
        <h2 className="mb-5 text-xl font-bold" id="photo-guide-title">
          撮り方のコツ
        </h2>
        <div className="grid items-stretch gap-7 min-[761px]:grid-cols-[0.9fr_1.1fr] min-[761px]:gap-14">
          <figure className="self-center" data-testid="photo-guide-example">
            <ModelCropFrame
              className="w-full rounded-2xl bg-ink/5"
              label="大きさの見本"
              testId="model-crop-example"
            >
              <img
                className={MODEL_CROP_MEDIA_CLASS}
                style={MODEL_CROP_MEDIA_STYLE}
                src={photoGuideExample.photoUrl}
                alt="判定しやすい写真の見本"
              />
            </ModelCropFrame>
          </figure>
          <ol
            className="grid grid-rows-4 divide-y divide-line"
            aria-label="判定しやすい写真のポイント"
            data-testid="photo-guide-tips"
          >
            {photoTips.map(([title, description], index) => (
              <li className="flex items-center gap-4 py-3" key={title}>
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-ink/5 text-sm font-bold"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div>
                  <strong>{title}</strong>
                  <p className="mt-1 text-sm leading-6 text-muted">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="mx-auto mt-9 grid max-w-xl gap-3 min-[621px]:grid-cols-2">
          <button
            className="action"
            data-testid="how-to-action"
            type="button"
            onClick={() => onStartScanner("camera")}
          >
            <Icon name="camera" />
            カメラを開く
          </button>
          <button
            className="action secondary"
            data-testid="how-to-action"
            type="button"
            onClick={() => onStartScanner("library")}
          >
            <Icon name="photo" />
            写真を選ぶ
          </button>
        </div>
      </section>
    </ContentPageLayout>
  );
}
