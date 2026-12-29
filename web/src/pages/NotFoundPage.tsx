import { AppLink } from "../components/AppLink";
import { SiteHeader } from "../components/SiteHeader";

export function NotFoundPage() {
  return (
    <>
      <SiteHeader currentPage={null} contentFrame />
      <main className="grid min-h-dvh place-content-center justify-items-center gap-8 px-5 text-center">
        <h1 className="page-title">ページが見つかりません</h1>
        <AppLink className="action" href="/">
          ホームに戻る
        </AppLink>
      </main>
    </>
  );
}
