"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Layers } from "lucide-react";
import { OpportunityItem, rpc } from "@/lib/rpc";

export default function OpportunityDiscoveryPage() {
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [minScore, setMinScore] = useState(0);

  useEffect(() => {
    rpc.listOpportunities({ min_score: minScore })
      .then((res) => setOpportunities(res.opportunities))
      .catch(() => {});
  }, [minScore]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Part 3 • Opportunity Discovery
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">
            What should I pursue? — Ranked Opportunities
          </h1>
          <p className="text-sm text-slate-400">
            Scored via S = Σ(Wᵢ · Rᵢ) / 5 across Pain Severity (25), Demand (20), WTP (20), Regulatory (15), Gap (10), Feasibility (10).
          </p>
        </div>

        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="rounded-lg border border-[#222b3d] bg-[#121722] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
        >
          <option value={0}>All Scores (0+)</option>
          <option value={60}>Strong (60+)</option>
          <option value={80}>Elite (80+)</option>
        </select>
      </div>

      {opportunities.length === 0 ? (
        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-12 text-center text-sm text-slate-400">
          No scored opportunities yet. Once reports are analyzed by OpenRouter, ranked opportunities appear here.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {opportunities.map((opp) => {
            const tier =
              opp.opportunity_score >= 85
                ? { label: "ELITE", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" }
                : opp.opportunity_score >= 65
                ? { label: "STRONG", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" }
                : { label: "WATCH", cls: "bg-slate-700/40 text-slate-300 border-slate-600" };

            return (
              <Link
                key={opp.id}
                href={`/opportunities/${opp.id}`}
                className="group rounded-2xl border border-[#222b3d] bg-[#121722] p-5 transition hover:border-amber-500/50 hover:bg-[#161c29]"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${tier.cls}`}>
                        {tier.label}
                      </span>
                      <span className="text-xs text-slate-400">{opp.industry}</span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-white group-hover:text-amber-300">
                      {opp.title}
                    </h2>
                  </div>

                  <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border-2 border-emerald-500/60 bg-emerald-500/10">
                    <span className="text-lg font-bold leading-none text-emerald-300">
                      {Math.round(opp.opportunity_score)}
                    </span>
                    <span className="text-[9px] text-slate-400">/100</span>
                  </div>
                </div>

                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-300">{opp.summary}</p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2636] pt-3 text-[11px] text-slate-400">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-sky-400" /> {opp.source_count} sources
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> {opp.evidence_confidence.replace("_", " ")}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-medium text-amber-400">
                    View Memo <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
