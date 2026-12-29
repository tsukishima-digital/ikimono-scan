import type { ReactNode } from "react";

import type { ContentPageId } from "../content-page-routes";
import externalLinks from "../content/external-links.json";
import { AppLink } from "./AppLink";
import { contentPageFrameClassName } from "./content-page-frame";
import { SiteHeader } from "./SiteHeader";

interface ContentPageLayoutProps {
  children: ReactNode;
  currentPage: ContentPageId;
  title?: string;
  description?: ReactNode;
}

export function ContentPageLayout({
  children,
  currentPage,
  description,
  title,
}: ContentPageLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col" data-testid="content-page-layout">
      <SiteHeader currentPage={currentPage} contentFrame />
      <main
        className={`${contentPageFrameClassName} flex flex-1 flex-col pt-[78px] max-[720px]:pt-[68px]`}
        data-testid="content-page-frame"
      >
        {title && (
          <header
            className="pt-10 pb-7 max-[720px]:pt-5 max-[720px]:pb-5"
            data-testid="page-hero"
          >
            <h1 className="page-title">{title}</h1>
            {description && (
              <p className="mt-3 text-sm leading-6 text-muted">{description}</p>
            )}
          </header>
        )}
        {children}
      </main>
      <footer
        className={`${contentPageFrameClassName} flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line py-6 text-xs text-muted [&_a:hover]:underline`}
        data-testid="content-page-frame"
      >
        <AppLink href="/how-to">使い方</AppLink>
        <AppLink href="/changelog">更新情報</AppLink>
        <a
          className="ml-auto"
          href={externalLinks.githubRepository}
          target="_blank"
          rel="noreferrer"
        >
          GitHub <span aria-hidden="true">↗</span>
        </a>
      </footer>
    </div>
  );
}
