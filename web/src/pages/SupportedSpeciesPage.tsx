import { useEffect, useMemo, useState } from "react";

import { ContentPageLayout } from "../components/ContentPageLayout";
import { specimenPhotos } from "../content/specimen-gallery";
import { fetchModelManifest } from "../inference/classifier";

const japaneseNameCollator = new Intl.Collator("ja", {
  sensitivity: "base",
  usage: "sort",
});

// Keep the photo catalog off the home and scan routes.
async function loadGallery() {
  const [manifest, { SpeciesGallery }, { buildPhotoCredits }] = await Promise.all([
    fetchModelManifest("/models/manifest.json"),
    import("../components/SpeciesGallery"),
    import("../content/photo-credits"),
  ]);
  return { manifest, SpeciesGallery, buildPhotoCredits };
}

export function SupportedSpeciesPage() {
  const [gallery, setGallery] = useState<Awaited<ReturnType<typeof loadGallery>>>();
  const manifest = gallery?.manifest;
  const [showCredits, setShowCredits] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadGallery()
      .then((value) => {
        if (!cancelled) setGallery(value);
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
    () => (showCredits && gallery ? gallery.buildPhotoCredits(sortedClasses) : []),
    [gallery, showCredits, sortedClasses],
  );

  return (
    <ContentPageLayout
      currentPage="supported-species"
      title="判定できる生き物"
      description={
        <>
          日本で見られる昆虫やクモ、カニなどの節足動物
          {manifest && (
            <strong className="whitespace-nowrap">
              {manifest.classes.length.toLocaleString("ja-JP")}種
            </strong>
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
        {!gallery && !loadFailed && <p role="status">一覧を読み込んでいます。</p>}
        {gallery && <gallery.SpeciesGallery species={sortedClasses} />}

        <details className="mt-10 border-t border-line py-4 text-sm leading-7">
          <summary className="cursor-pointer py-1 font-bold">
            判定精度について
          </summary>
          {manifest?.evaluation && (
            <p className="mt-3 max-w-2xl">
              対応する生き物の検証用写真で、第一候補が正解だった割合は
              <strong>
                約{Math.round(manifest.evaluation.accuracy * 100)}%
              </strong>
              でした。名前の表示を見送った写真も含みます。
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
          onToggle={(event) => setShowCredits(event.currentTarget.open)}
          className="border-t border-line py-4 text-xs leading-6 text-muted"
          role="note"
        >
          <summary className="cursor-pointer py-1 text-sm font-bold text-ink">
            写真クレジット
          </summary>
          <p className="mt-3">
            一覧の写真はiNaturalistの投稿をもとに、表示用にサイズを調整してWebP形式に変換しています。写真を開くと、出典と利用条件を確認できます。
          </p>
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
