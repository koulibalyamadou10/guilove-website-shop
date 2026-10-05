import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="pb-12">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        <p className="mt-3 text-muted-foreground">{intro}</p>
        <div className="mt-8 space-y-8 text-sm leading-relaxed [&_h2]:mb-3 [&_h2]:text-xl [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
          {children}
        </div>
        <p className="mt-10 text-xs text-muted-foreground">Dernière mise à jour : octobre 2026.</p>
      </main>
    </div>
  );
}
