"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Quote, Search, ShieldAlert, TrendingUp } from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { CostCenterStat, PainPointItem, rpc } from "@/lib/rpc";
import type * as echarts from "echarts";

export default function WhatProblemsMatterPage() {
  const [painPoints, setPainPoints] = useState<PainPointItem[]>([]);
  const [stats, setStats] = useState<CostCenterStat[]>([]);
  const [urgency, setUrgency] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PainPointItem | null>(null);
  const [isPreview, setIsPreview] = useState(false);

  useEffect(() => {
    rpc.listPainPoints({ urgency_level: urgency, search }).then((res) => {
      setPainPoints(res.pain_points);
      setStats(res.cost_center_stats);
      setIsPreview(Boolean(res.is_preview));
      if (res.pain_points.length > 0) {
        setSelected((prev) => prev ?? res.pain_points[0]);
      }
    });
  }, [urgency, search]);

  const periodBarOption: echarts.EChartsOption = useMemo(() => {
    const top = stats.slice(0, 5);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: {
        data: ["Current 30d", "Previous 30d"],
        textStyle: { color: "#94a3b8", fontSize: 11 },
        top: 0,
      },
      grid: { left: 165, right: 24, top: 32, bottom: 20 },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1a2233", type: "dashed" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: top.map((s) => s.cost_center),
        axisLabel: { color: "#e2e8f0", fontSize: 11 },
      },
      series: [
        {
          name: "Current 30d",
          type: "bar",
          data: top.map((s) => s.current_count),
          itemStyle: { color: "#f59e0b", borderRadius: [0, 4, 4, 0] },
        },
        {
          name: "Previous 30d",
          type: "bar",
          data: top.map((s) => s.previous_count),
          itemStyle: { color: "#334155", borderRadius: [0, 4, 4, 0] },
        },
      ],
    };
  }, [stats]);

  const stackedOption: echarts.EChartsOption = useMemo(() => {
    const top = stats.slice(0, 5);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: {
        data: ["Critical", "Watch", "Low"],
        textStyle: { color: "#94a3b8", fontSize: 11 },
        top: 0,
      },
      grid: { left: 165, right: 24, top: 32, bottom: 20 },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1a2233", type: "dashed" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: top.map((s) => s.cost_center),
        axisLabel: { color: "#e2e8f0", fontSize: 11 },
      },
      series: [
        { name: "Critical", type: "bar", stack: "total", data: top.map((s) => s.critical_count), itemStyle: { color: "#ef4444" } },
        { name: "Watch", type: "bar", stack: "total", data: top.map((s) => s.watch_count), itemStyle: { color: "#f59e0b" } },
        { name: "Low", type: "bar", stack: "total", data: top.map((s) => s.low_count), itemStyle: { color: "#10b981" } },
      ],
    };
  }, [stats]);

  const totalCrit = painPoints.filter((p) => p.urgency_level === "critical").length;
  const totalWatch = painPoints.filter((p) => p.urgency_level === "watch").length;
  const totalLow = painPoints.filter((p) => p.urgency_level === "low").length;
  const totalAll = Math.max(totalCrit + totalWatch + totalLow, 1);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Part 2 • Pain Point &amp; Cost Center Explorer
          </span>
          {isPreview && (
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-medium text-sky-300">
              Preview Dataset
            </span>
          )}
        </div>
        <h1 className="mt-1 text-2xl font-bold text-white">
          What problems matter? — Cost Centers &amp; Regulatory Triggers
        </h1>
      </div>

      {/* LXIUM 3-Zone Urgency Status Bar */}
      <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-white">Overall Regulatory &amp; Pain Urgency Status</span>
          <span className="text-slate-400">
            {totalCrit} Critical • {totalWatch} Watch • {totalLow} Low
          </span>
        </div>
        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#090b10]">
          <div style={{ width: `${Math.max((totalLow / totalAll) * 100, 10)}%` }} className="bg-emerald-500" />
          <div style={{ width: `${Math.max((totalWatch / totalAll) * 100, 20)}%` }} className="bg-amber-500" />
          <div style={{ width: `${Math.max((totalCrit / totalAll) * 100, 20)}%` }} className="bg-rose-500" />
        </div>
        <div className="mt-2.5 grid grid-cols-3 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Good — Monitor only</div>
          <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> Watch — Rising cost signal</div>
          <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> Critical — Mandatory deadline / heavy loss</div>
        </div>
      </div>

      {/* Image 4 Style: Trending Cost Centers + Growth Badges + Stacked Severity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Trending Cost Centers (Current vs. Previous 30d)</h2>
              <p className="text-xs text-slate-400">Fastest-growing operational bottlenecks</p>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <EChartBox option={periodBarOption} height={240} />
          <div className="mt-3 flex flex-wrap gap-2">
            {stats.slice(0, 4).map((s) => (
              <span
                key={s.cost_center}
                className="rounded-lg border border-[#1f2738] bg-[#090b10] px-2.5 py-1 text-[11px] text-slate-300"
              >
                {s.cost_center}:{" "}
                <strong className={s.growth_pct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                  {s.growth_pct >= 0 ? `+${s.growth_pct.toFixed(1)}%` : `${s.growth_pct.toFixed(1)}%`}
                </strong>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
          <h2 className="text-sm font-semibold text-white">Severity Breakdown by Cost Center</h2>
          <p className="mb-2 text-xs text-slate-400">Critical vs. Watch vs. Low signal share</p>
          <EChartBox option={stackedOption} height={240} />
        </div>
      </div>

      {/* Explorer Split: Pain Point Cards + Evidence Drawer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter pain points or cost centers..."
                className="w-full rounded-lg border border-[#1f2738] bg-[#090b10] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              className="rounded-lg border border-[#1f2738] bg-[#090b10] px-3 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">All Urgency</option>
              <option value="critical">Critical</option>
              <option value="watch">Watch</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {painPoints.map((pp) => (
              <button
                key={pp.id}
                onClick={() => setSelected(pp)}
                className={`w-full rounded-xl border p-4 text-left transition ${
                  selected?.id === pp.id
                    ? "border-amber-500/60 bg-[#171e2e]"
                    : "border-[#1f2738] bg-[#0d111a] hover:border-slate-600"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-amber-400">
                    {pp.industry} • {pp.cost_center}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                      pp.urgency_level === "critical"
                        ? "bg-rose-500/15 text-rose-300"
                        : pp.urgency_level === "watch"
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {pp.urgency_level}
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-medium text-white">{pp.pain_point}</div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span>Buyer: <strong className="text-slate-200">{pp.buyer_persona}</strong></span>
                  {pp.hard_stat && <span className="text-emerald-400">• {pp.hard_stat}</span>}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Evidence Drawer */}
        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-white">Evidence &amp; Source Verification</h2>
          {selected && (
            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl border border-[#1f2738] bg-[#090b10] p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-amber-400">
                  <Quote className="h-3.5 w-3.5" />
                  Supporting Quote ({selected.claim_type})
                </div>
                <p className="mt-2 italic leading-relaxed text-slate-200">
                  &ldquo;{selected.evidence_quote}&rdquo;
                </p>
                {selected.page_section && (
                  <div className="mt-2 text-[11px] text-slate-400">Section: {selected.page_section}</div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#1f2738] bg-[#090b10] p-3">
                  <div className="text-[11px] text-slate-400">Affected Buyer</div>
                  <div className="mt-0.5 font-semibold text-white">{selected.buyer_persona}</div>
                </div>
                <div className="rounded-xl border border-[#1f2738] bg-[#090b10] p-3">
                  <div className="text-[11px] text-slate-400">Cost Center</div>
                  <div className="mt-0.5 font-semibold text-white">{selected.cost_center}</div>
                </div>
              </div>

              {selected.regulatory_trigger && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
                  <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5" /> Regulatory Trigger
                  </div>
                  <div className="mt-1 text-slate-100">{selected.regulatory_trigger}</div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    Jurisdiction: {selected.regulatory_jurisdiction || "Global"}
                    {selected.regulatory_deadline ? ` • Deadline: ${selected.regulatory_deadline}` : ""}
                  </div>
                </div>
              )}

              <div className="border-t border-[#1f2738] pt-3">
                <div className="text-[11px] text-slate-400">Original Source ({selected.source_name})</div>
                <a
                  href={selected.document_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 font-medium text-amber-400 hover:underline"
                >
                  {selected.document_title} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
