"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, FileText, Search } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DocumentItem, rpc } from "@/lib/rpc";
import { safeExternalUrl } from "@/lib/utils";

export default function ResearchMonitorPage() {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [selected, setSelected] = useState<DocumentItem | null>(null);
  const [search, setSearch] = useState("");
  const [sourceType, setSourceType] = useState("");
  const [industryFilter, setIndustryFilter] = useState("");
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 25;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) setSearch(q);
  }, []);

  useEffect(() => {
    setPage(0);
  }, [search, sourceType, industryFilter]);

  useEffect(() => {
    rpc.listDocuments({ search, source_type: sourceType, industry: industryFilter, limit: pageSize, offset: page * pageSize })
      .then((res) => {
        setDocs(res.documents);
        setError(null);
        if (res.documents.length > 0) {
          setSelected((prev) => prev ?? res.documents[0]);
        } else {
          setSelected(null);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Backend offline"));
  }, [search, sourceType, industryFilter, page]);

  const industries = Array.from(new Set(docs.map((d) => d.industry))).filter(Boolean);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Research Monitor</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Filter collected reports &amp; circulars and inspect extracted text before opening the source.
        </p>
      </div>

      {error && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{error.includes("401") ? "Sign in to browse collected reports." : `Backend offline (${error}).`}</span>
            {error.includes("401") && (
              <Link href="/login" className={buttonVariants({ size: "xs" })}>
                Sign In →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      <Card className="grid min-h-[560px] grid-cols-1 overflow-hidden p-0 lg:h-[calc(100vh-11rem)] lg:grid-cols-12">
        {/* Pane 1: Quick Filters */}
        <aside className="overflow-y-auto border-b border-border bg-muted/40 p-4 lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Source Type</div>
          <div className="mt-2 space-y-1 text-xs">
            {[
              { val: "", label: "All Publishers" },
              { val: "regulator", label: "Regulators (RBI / SEBI / MeitY)" },
              { val: "consulting", label: "Consulting (McKinsey / BCG / Big 4)" },
              { val: "industry", label: "Tech Giants & Institutions" },
            ].map((opt) => (
              <button
                key={opt.val}
                onClick={() => setSourceType(opt.val)}
                className={`block w-full rounded-lg px-2.5 py-1.5 text-left transition ${
                  sourceType === opt.val ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground hover:bg-accent"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="mt-6 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Industries</div>
          <div className="mt-2 space-y-1 text-xs">
            <button
              onClick={() => setIndustryFilter("")}
              className={`block w-full rounded-lg px-2.5 py-1.5 text-left ${
                industryFilter === "" ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All Industries
            </button>
            {industries.map((ind) => (
              <button
                key={ind}
                onClick={() => setIndustryFilter(ind)}
                className={`block w-full rounded-lg px-2.5 py-1.5 text-left ${
                  industryFilter === ind ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {ind}
              </button>
            ))}
          </div>
        </aside>

        {/* Pane 2: Report List */}
        <div className="flex min-h-0 flex-col border-b border-border lg:col-span-5 lg:border-b-0 lg:border-r">
          <div className="border-b border-border p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or publisher..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-border overflow-y-auto">
            {docs.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">No documents found.</div>
            ) : (
              docs.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => setSelected(doc)}
                  className={`w-full px-4 py-3 text-left transition ${
                    selected?.id === doc.id ? "bg-accent" : "hover:bg-muted/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-primary">{doc.source_name}</span>
                    <span className="text-muted-foreground">{doc.published_at}</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold line-clamp-2">{doc.title}</div>
                  <div className="mt-1.5 flex items-center gap-2 text-[10px]">
                    <Badge variant="secondary">{doc.industry}</Badge>
                    <Badge variant="outline">{doc.doc_type}</Badge>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-md border border-border px-2.5 py-1 text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-[11px] text-muted-foreground">Page {page + 1}</span>
            <button
              type="button"
              disabled={docs.length < pageSize}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-border px-2.5 py-1 text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>

        {/* Pane 3: Instant Abstract Inspector */}
        <div className="min-h-0 overflow-y-auto p-5 lg:col-span-4">
          {!selected ? (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Select a report to inspect its extracted content.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <Badge>{selected.doc_type}</Badge>
                <span className="text-muted-foreground">{selected.published_at}</span>
              </div>

              <h2 className="text-base font-bold">{selected.title}</h2>
              <div className="text-muted-foreground">
                Publisher: <strong className="text-foreground">{selected.source_name}</strong> • {selected.industry}
              </div>

              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <FileText className="h-3.5 w-3.5 text-primary" /> Extracted Excerpt
                </div>
                <p className="whitespace-pre-line leading-relaxed text-muted-foreground">
                  {selected.snippet || "No full-text excerpt stored (triaged or metadata-only)."}
                </p>
              </div>

              <a
                href={safeExternalUrl(selected.url)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ className: "w-full" })}
              >
                Read Original Report <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
