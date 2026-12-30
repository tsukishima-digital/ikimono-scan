import { AppLink } from "../components/AppLink";
import { ContentPageLayout } from "../components/ContentPageLayout";

export function UpdatesPage() {
  return (
    <ContentPageLayout currentPage="changelog" title="更新情報">
      <article className="grid gap-5 border-t border-line py-8 md:grid-cols-[200px_1fr]">
        <div className="flex items-baseline gap-3 text-sm text-muted">
          <time dateTime="2026-12">2026年12月</time>
          <span>v0.2.0</span>
        </div>
        <div>
          <h2 className="text-xl font-bold text-balance">
            節足動物2,144種に対応しました
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-7">
            これまでの甲虫422種に加えて、チョウやトンボ、クモ、カニなども調べられます。初回にダウンロードする判定モデルは約7.1MBです。
          </p>
          <AppLink
            className="mt-2 inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4"
            href="/supported-species"
          >
            判定できる生き物を見る
          </AppLink>
        </div>
      </article>
      <article className="grid gap-5 border-t border-line py-8 md:grid-cols-[200px_1fr]">
        <time className="text-sm text-muted" dateTime="2026-12">
          2026年12月
        </time>
        <h2 className="text-xl font-bold">画面を見やすくしました</h2>
      </article>
      <article className="grid gap-5 border-t border-line py-8 md:grid-cols-[200px_1fr]">
        <div className="flex items-baseline gap-3 text-sm text-muted">
          <time dateTime="2026-08">2026年8月</time>
          <span>v0.1.0</span>
        </div>
        <div>
          <h2 className="text-xl font-bold">甲虫422種に対応しました</h2>
          <p className="mt-4 max-w-xl text-sm leading-7">
            写真で生き物の名前を調べられます。
            <br />
            一度判定すると、その画面を閉じるまでオフラインでも使えます。
          </p>
        </div>
      </article>
    </ContentPageLayout>
  );
}
