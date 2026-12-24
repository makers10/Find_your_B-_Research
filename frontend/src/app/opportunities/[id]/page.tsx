"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { OpportunityItem, PainPointItem, rpc } from "@/lib/rpc";
import type * as echarts from "echarts";

type Tab = "analysis" | "summary" | "action";

export default function OpportunityDetailPage() {
  const params = useParams<{ id: string }>();
  const [opp, setOpp] = useState<OpportunityItem | null>(null);
  const [evidence, setEvidence] = useState<PainPointItem[]>([]);
  const [tab, setTab] = useState<Tab>("analysis");
  const [section, setSection] = useState("overview");

  useEffect(() => {
    const id = Number(params.id);
    if (!id) return;
    rpc.getOpportunityDetail(id)
      .then((res) => {
        setOpp(res.opportunity);
        setEvidence(res.evidence);
      })
      .catch(() => {});
  }, [params.id]);

  const gaugeOption: echarts.EChartsOption = useMemo(() => {
    const score = Math.round(opp?.opportunity_score ?? 0);
    return {
      series: [
        {
          type: "gauge",
          startAngle: 90,
          endAngle: -270,
          pointer: { show: false },
          progress: {
            show: true,
            overlap: false,
            roundCap: true,
            clip: false,
            itemStyle: { color: score >= 80 ? "#10b981" : "#f59e0b" },
          },
          axisLine: { lineStyle: { width: 12, color: [[1, "#1e293b"]] } },
          splitLine: { show: false },
          axisTick: { show: false },
          axisLabel: { show: false },
          data: [{ value: score }],
          detail: {
            valueAnimation: true,
            fontSize: 28,
            fontWeight: 700,
            color: "#ffffff",
            offsetCenter: [0, "-4%"],
            formatter: "{value}/100",
          },
        },
      ],
    };
  }, [opp]);

  if (!opp) {
    return (
      <div className="space-y-4">
        <Link href="/opportunities" className="inline-flex items-center gap-1.5 text-xs text-amber-400">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Opportunities
        </Link>
        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-10 text-center text-sm text-slate-400">
          Loading opportunity memo...
        </div>
      </div>
    );
  }

  const factors = [
    { label: "Pain Severity", w: 25, r: opp.factors.r1_pain_severity },
    { label: "Market Demand", w: 20, r: opp.factors.r2_market_demand },
    { label: "Willingness to Pay", w: 20, r: opp.factors.r3_willingness_to_pay },
    { label: "Regulatory Urgency", w: 15, r: opp.factors.r4_regulatory_urgency },
    { label: "Competition Gap", w: 10, r: opp.factors.r5_competition_gap },
    { label: "Feasibility", w: 10, r: opp.factors.r6_feasibility },
  ];

  const tierLabel = opp.opportunity_score >= 85 ? "EXCEPTIONAL" : opp.opportunity_score >= 65 ? "STRONG" : "WATCH";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/opportunities" className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> All Opportunities
        </Link>

        {/* Top Tabs (Image 5 style) */}
        <div className="flex gap-1 rounded-lg border border-[#222b3d] bg-[#121722] p-1 text-xs">
          {(["analysis", "summary", "action"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1 font-medium capitalize transition ${
                tab === t ? "bg-amber-500 text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              {t === "summary" ? "Executive Summary" : t === "action" ? "Action Plan" : "Analysis"}
            </button>
          ))}
        </div>
      </div>

      {/* Image 5 Layout: Left Section Rail + Main Memo Canvas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="space-y-1.5 lg:col-span-3">
          {[
            { id: "overview", label: `Overview (${Math.round(opp.opportunity_score)})` },
            { id: "evidence", label: `Evidence (${evidence.length})` },
            { id: "scoring", label: "Scoring Breakdown" },
            { id: "model", label: "Business Model" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                section === item.id
                  ? "border-amber-500/50 bg-[#171f2e] text-white"
                  : "border-[#222b3d] bg-[#121722] text-slate-400 hover:text-slate-200"
              }`}
            >
              <span>{item.label}</span>
              <span>›</span>
            </button>
          ))}
        </aside>

        <div className="space-y-5 lg:col-span-9">
          {/* Hero Score Card (Image 5 style) */}
          <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-6">
            <div className="flex flex-col items-center gap-6 md:flex-row">
              <div className="w-44 shrink-0">
                <EChartBox option={gaugeOption} height={175} />
                <div className="mt-1 flex items-center justify-center gap-1 text-[11px] text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> {opp.evidence_confidence.replace("_", " ")}
                </div>
              </div>

              <div className="flex-1 space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {tierLabel}
                </span>
                <h1 className="text-xl font-bold text-white">{opp.title}</h1>
                <p className="text-xs leading-relaxed text-slate-300">{opp.summary}</p>

                {opp.blind_spots.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {opp.blind_spots.map((b, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-amber-300">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          <strong>Blind Spot:</strong> {b}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* THE BOTTOM LINE Callout (Image 5 style) */}
          <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5">
            <div className="border-l-2 border-amber-500 pl-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                The Bottom Line
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{opp.bottom_line}</p>
            </div>
          </div>

          {/* 3 Metric Cards (Image 5 bottom cards) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-4">
              <div className="text-[11px] uppercase text-slate-400">Target Customer</div>
              <div className="mt-1 text-sm font-semibold text-white">{opp.target_customer}</div>
            </div>
            <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-4">
              <div className="text-[11px] uppercase text-slate-400">Business Model</div>
              <div className="mt-1 text-sm font-semibold text-white">{opp.business_model}</div>
            </div>
            <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-4">
              <div className="text-[11px] uppercase text-slate-400">Independent Sources</div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
                <Layers className="h-4 w-4" /> {opp.source_count} report(s)
              </div>
            </div>
          </div>

          {/* Scoring Formula Breakdown */}
          <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5">
            <h2 className="text-sm font-semibold text-white">
              Score Breakdown: S = Σ(Wᵢ · Rᵢ) / 5 = {opp.opportunity_score.toFixed(1)}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {factors.map((f) => (
                <div key={f.label} className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      {f.label} <span className="text-slate-500">(W={f.w})</span>
                    </span>
                    <span className="font-semibold text-amber-400">R = {f.r.toFixed(1)} / 5</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      style={{ width: `${(f.r / 5) * 100}%` }}
                      className="h-full bg-amber-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Linked Evidence Quotes + Original Publisher Links */}
          <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5">
            <h2 className="text-sm font-semibold text-white">Supporting Evidence &amp; Original Reports</h2>
            <div className="mt-3 space-y-3">
              {evidence.length === 0 ? (
                <div className="text-xs text-slate-500">No linked pain-point quotes yet.</div>
              ) : (
                evidence.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-amber-400">{ev.source_name}</span>
                      <a
                        href={ev.document_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" /> {ev.document_title} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="mt-2 italic text-slate-200">&ldquo;{ev.evidence_quote}&rdquo;</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
