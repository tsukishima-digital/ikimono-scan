import { AppLink } from "../components/AppLink";
import { ContentPageLayout } from "../components/ContentPageLayout";
import { Icon } from "../components/Icon";
import { photoGuideExample } from "../content/specimen-gallery";

export function HomePage() {
  return (
    <ContentPageLayout currentPage="home">
      <section
        className="scan-layout my-auto"
        aria-labelledby="home-title"
        data-testid="page-hero"
      >
        <div className="relative">
          <img
            className="h-[clamp(180px,38svh,480px)] max-h-[96vw] w-full rounded-2xl object-cover"
            src={photoGuideExample.photoUrl}
            alt={photoGuideExample.commonName}
          />
          <div className="viewfinder" aria-hidden="true" />
        </div>
        <div className="text-center min-[801px]:text-left">
          <h1 className="page-title" id="home-title">
            写真をとって調べよう
          </h1>
          <AppLink
            className="mt-3 inline-flex items-center gap-1 text-sm hover:underline"
            href="/supported-species"
          >
            昆虫・クモ・カニなど2,144種に対応
            <Icon name="next" size={16} />
          </AppLink>
          <div className="mt-7 grid gap-3 min-[801px]:mt-10">
            <AppLink className="action" href="/scan">
              <Icon name="camera" />
              カメラを開く
            </AppLink>
            <AppLink className="action secondary" href="/scan?mode=photo">
              <Icon name="photo" />
              写真を選ぶ
            </AppLink>
          </div>
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted">
            <Icon name="lock" size={14} />
            写真は外に送らず、この端末で調べます
          </p>
        </div>
      </section>
    </ContentPageLayout>
  );
}
