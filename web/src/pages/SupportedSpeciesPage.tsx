import { useEffect, useMemo, useState } from "react";

import { ContentPageLayout } from "../components/ContentPageLayout";
import { SpeciesGallery } from "../components/SpeciesGallery";
import { buildPhotoCredits } from "../content/photo-credits";
import { specimenPhotos } from "../content/specimen-gallery";
import { fetchModelManifest } from "../inference/classifier";
import type { ModelManifest } from "../inference/types";

const japaneseNameCollator = new Intl.Collator("ja", {
  sensitivity: "base",
  usage: "sort",
});

export function SupportedSpeciesPage() {
  const [manifest, setManifest] = useState<ModelManifest>();
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchModelManifest("/models/manifest.json")
      .then((value) => {
        if (!cancelled) setManifest(value);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sortedClasses = useMemo(
    () =>
      [...(manifest?.classes ?? [])].sort((first, second) => {
        if (!first.commonName) return second.commonName ? 1 : 0;
        if (!second.commonName) return -1;
        return japaneseNameCollator.compare(
          first.commonName,
          second.commonName,
        );
      }),
    [manifest],
  );

  const photoCredits = useMemo(
    () => buildPhotoCredits(sortedClasses),
    [sortedClasses],
  );

  return (
    <ContentPageLayout
      currentPage="supported-species"
      title="判定できる生き物"
      description={
        <>
          日本で見られる甲虫
          {manifest && (
            <strong>{manifest.classes.length.toLocaleString("ja-JP")}種</strong>
          )}
          が対象です。
        </>
      }
    >
      <section className="pb-9" aria-label="対応種">
        {loadFailed && (
          <p
            className="border-l-4 border-current py-1 pl-3 text-sm font-bold"
            role="alert"
          >
            一覧を読み込めませんでした。時間をおいてもう一度お試しください。
          </p>
        )}
        {manifest && <SpeciesGallery species={sortedClasses} />}

        <details className="mt-10 border-t border-line py-4 text-sm leading-7">
          <summary className="cursor-pointer py-1 font-bold">
            判定精度について
          </summary>
          {manifest?.evaluation && (
            <p className="mt-3 max-w-2xl">
              最初に出た名前の正解率は、テストで
              <strong>
                約{Math.round(manifest.evaluation.accuracy * 10)}割
              </strong>
              でした。
            </p>
          )}
          <p className="mt-3 max-w-2xl">
            写真に写った生き物の名前を、この一覧から選びます。一覧にない生き物にも名前が出ることがあります。
          </p>
        </details>

        <details className="border-t border-line py-4 text-sm">
          <summary className="cursor-pointer py-1 font-bold">
            判定できる生き物の例
          </summary>
          <div className="mt-4 grid gap-5 sm:grid-cols-3">
            {specimenPhotos.map((specimen) => (
              <figure key={specimen.scientificName}>
                <img
                  className="aspect-[4/3] w-full rounded-xl object-cover"
                  src={specimen.photoUrl}
                  alt={`${specimen.commonName}の観察写真`}
                  loading="lazy"
                />
                <figcaption className="mt-3">
                  <strong>{specimen.commonName}</strong>
                  {specimen.designation && (
                    <span className="ml-2 text-xs font-bold">
                      {specimen.designation}
                    </span>
                  )}
                  <em className="mt-1 block text-xs text-muted">
                    {specimen.scientificName}
                  </em>
                </figcaption>
              </figure>
            ))}
          </div>
        </details>

        <details
          aria-label="写真クレジット"
          className="border-t border-line py-4 text-xs leading-6 text-muted"
          role="note"
        >
          <summary className="cursor-pointer py-1 text-sm font-bold text-ink">
            写真クレジット
          </summary>
          <ul className="mt-4 mb-0 grid list-none gap-2 p-0">
            {photoCredits.map(({ commonName, photo }) => (
              <li key={photo.photoId}>
                <a
                  className="underline underline-offset-2"
                  href={photo.sourcePhotoUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {commonName}: {photo.attribution}
                </a>{" "}
                /{" "}
                <a
                  className="underline underline-offset-2"
                  href={photo.licenseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {photo.license}
                </a>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </ContentPageLayout>
  );
}
