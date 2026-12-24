"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Quote, Search, ShieldAlert } from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { CostCenterStat, PainPointItem, rpc } from "@/lib/rpc";
import type * as echarts from "echarts";

export default function WhatProblemsMatterPage() {
  const [painPoints, setPainPoints] = useState<PainPointItem[]>([]);
  const [stats, setStats] = useState<CostCenterStat[]>([]);
  const [urgency, setUrgency] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PainPointItem | null>(null);

  useEffect(() => {
    rpc.listPainPoints({ urgency_level: urgency, search })
      .then((res) => {
        setPainPoints(res.pain_points);
        setStats(res.cost_center_stats);
        if (!selected && res.pain_points.length > 0) {
          setSelected(res.pain_points[0]);
        }
      })
      .catch(() => {});
  }, [urgency, search]);

  const periodBarOption: echarts.EChartsOption = useMemo(() => {
    const top = stats.slice(0, 6);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: {
        data: ["Current 30d", "Previous 30d"],
        textStyle: { color: "#94a3b8", fontSize: 11 },
        top: 0,
      },
      grid: { left: 140, right: 24, top: 32, bottom: 24 },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1c2436", type: "dashed" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: top.length ? top.map((s) => s.cost_center) : ["No Cost Centers Yet"],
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
    const top = stats.slice(0, 6);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: {
        data: ["Critical", "Watch", "Low"],
        textStyle: { color: "#94a3b8", fontSize: 11 },
        top: 0,
      },
      grid: { left: 140, right: 24, top: 32, bottom: 24 },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1c2436", type: "dashed" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: top.length ? top.map((s) => s.cost_center) : ["No Data"],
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
        <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
          Part 2 • Pain Point &amp; Cost Center Explorer
        </span>
        <h1 className="mt-1 text-2xl font-bold text-white">
          What problems matter? — Cost Centers &amp; Regulatory Triggers
        </h1>
        <p className="text-sm text-slate-400">
          Compare rising operational bottlenecks, regulatory deadlines, and verbatim evidence quotes.
        </p>
      </div>

      {/* 3-Zone Urgency Bar (LXIUM style) */}
      <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-white">Overall Regulatory &amp; Pain Urgency Split</span>
          <span className="text-slate-400">
            {totalCrit} Critical • {totalWatch} Watch • {totalLow} Low
          </span>
        </div>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#0b0e14]">
          <div style={{ width: `${(totalLow / totalAll) * 100}%` }} className="bg-emerald-500" />
          <div style={{ width: `${(totalWatch / totalAll) * 100}%` }} className="bg-amber-500" />
          <div style={{ width: `${(totalCrit / totalAll) * 100}%` }} className="bg-rose-500" />
        </div>
      </div>

      {/* Charts Row (Image 4 style: Period comparison + Stacked severity) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5">
          <h2 className="text-sm font-semibold text-white">Trending Cost Centers (Current vs. Previous 30d)</h2>
          <p className="mb-2 text-xs text-slate-400">Detects accelerating operational spend</p>
          <EChartBox option={periodBarOption} height={250} />
        </div>

        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5">
          <h2 className="text-sm font-semibold text-white">Severity Breakdown by Cost Center</h2>
          <p className="mb-2 text-xs text-slate-400">Critical vs. Watch vs. Low signals</p>
          <EChartBox option={stackedOption} height={250} />
        </div>
      </div>

      {/* Explorer Split: List + Evidence Drawer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter pain points or cost centers..."
                className="w-full rounded-lg border border-[#222b3d] bg-[#0b0e14] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              className="rounded-lg border border-[#222b3d] bg-[#0b0e14] px-3 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">All Urgency</option>
              <option value="critical">Critical</option>
              <option value="watch">Watch</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {painPoints.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No extracted pain points yet. Run a sync or check your OpenRouter key.
              </div>
            ) : (
              painPoints.map((pp) => (
                <button
                  key={pp.id}
                  onClick={() => setSelected(pp)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    selected?.id === pp.id
                      ? "border-amber-500/60 bg-[#1a2232]"
                      : "border-[#222b3d] bg-[#0f141e] hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-amber-400">
                      {pp.industry} • {pp.cost_center}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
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
                  <div className="mt-1 text-sm font-medium text-white">{pp.pain_point}</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span>Buyer: {pp.buyer_persona}</span>
                    {pp.hard_stat && <span className="text-emerald-400">Stat: {pp.hard_stat}</span>}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Evidence Drawer */}
        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-white">Evidence &amp; Source Verification</h2>
          {!selected ? (
            <p className="mt-4 text-xs text-slate-500">Select a pain point on the left to inspect its quote and source.</p>
          ) : (
            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4">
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
                <div className="rounded-lg border border-[#222b3d] bg-[#0b0e14] p-3">
                  <div className="text-[11px] text-slate-400">Affected Buyer</div>
                  <div className="mt-0.5 font-medium text-white">{selected.buyer_persona}</div>
                </div>
                <div className="rounded-lg border border-[#222b3d] bg-[#0b0e14] p-3">
                  <div className="text-[11px] text-slate-400">Cost Center</div>
                  <div className="mt-0.5 font-medium text-white">{selected.cost_center}</div>
                </div>
              </div>

              {selected.regulatory_trigger && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5" /> Regulatory Trigger
                  </div>
                  <div className="mt-1 text-slate-200">{selected.regulatory_trigger}</div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Jurisdiction: {selected.regulatory_jurisdiction || "Global"}{" "}
                    {selected.regulatory_deadline ? `• Deadline: ${selected.regulatory_deadline}` : ""}
                  </div>
                </div>
              )}

              <div className="border-t border-[#222b3d] pt-3">
                <div className="text-[11px] text-slate-400">Source Document ({selected.source_name})</div>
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
