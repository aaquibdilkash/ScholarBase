import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { buildMetadata } from "@/lib/seo";
import NetnoKitStudio from "@/components/netnokit/NetnoKitStudio";

export const metadata: Metadata = buildMetadata({
  title: "NetnoKit — Netnography Comment Exporter | ScholarBase",
  description:
    "Export YouTube and Instagram comments as CSV or Excel for netnographic research. IRB-friendly anonymization, threaded comments, and a reproducibility metadata sheet.",
  path: "/research-tools/netnography-exporter",
  section: "Research Tools",
});

export default function NetnoKitPage() {
  return (
    <main className="sb-shell mx-auto max-w-5xl py-6 sm:py-8">
      <Link
        prefetch={false}
        href="/research-tools"
        className="mb-6 inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <ChevronLeft className="h-4 w-4" />
        Back to Research Tools
      </Link>
      <NetnoKitStudio />
    </main>
  );
}
