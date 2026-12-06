import type { ReactNode } from "react";

/** Compact title block for app pages: a terminal page names itself and gets out of the way. */
export function PageHeader({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 border-b border-border px-4 py-6 lg:px-6">
      <div className="flex max-w-[720px] flex-col gap-1.5">
        <h1 className="text-[20px] leading-tight font-medium tracking-[-0.02em]">{title}</h1>
        {children ? <p className="text-[13px] leading-relaxed text-muted">{children}</p> : null}
      </div>
      {aside}
    </header>
  );
}
