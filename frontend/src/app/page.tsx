"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ExternalLink,
  FileText,
  Globe,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { DocumentItem, GetOverviewResponse, OpportunityItem, rpc } from "@/lib/rpc";
import type * as echarts from "echarts";

export default function WhatIsHappeningPage() {
  const [overview, setOverview] = useState<GetOverviewResponse | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [topOpps, setTopOpps] = useState<OpportunityItem[]>([]);
  const [search, setSearch] = useState("");
  const [sourceType, setSourceType] = useState("");

  useEffect(() => {
    rpc.getOverview().then((res) => {
      setOverview(res);
      setDocs(res.recent_documents);
    });
    rpc.listOpportunities().then((res) => setTopOpps(res.opportunities.slice(0, 2)));
  }, []);

  useEffect(() => {
    rpc.listDocuments({ search, source_type: sourceType, limit: 40 }).then((res) => {
      setDocs(res.documents);
    });
  }, [search, sourceType]);

  const trendOption: echarts.EChartsOption = useMemo(() => {
    const months = Array.from(new Set((overview?.trends || []).map((t) => t.month)));
    const industries = Array.from(new Set((overview?.trends || []).map((t) => t.industry))).slice(0, 4);
    const palette = ["#f59e0b", "#38bdf8", "#10b981", "#a78bfa"];

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0f141f",
        borderColor: "#263044",
        textStyle: { color: "#f8fafc", fontSize: 12 },
      },
      legend: {
        data: industries,
        textStyle: { color: "#94a3b8", fontSize: 11 },
        top: 0,
      },
      grid: { left: 38, right: 16, top: 36, bottom: 26 },
      xAxis: {
        type: "category",
        data: months,
        axisLine: { lineStyle: { color: "#1f2738" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1a2233", type: "dashed" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      series: industries.map((ind, idx) => ({
        name: ind,
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 7,
        lineStyle: { width: 2.5, color: palette[idx % palette.length] },
        itemStyle: { color: palette[idx % palette.length] },
        areaStyle:
          idx === 0
            ? {
                color: {
                  type: "linear",
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    { offset: 0, color: "rgba(245, 158, 11, 0.28)" },
                    { offset: 1, color: "rgba(245, 158, 11, 0.0)" },
                  ],
                },
              }
            : undefined,
        data: months.map(
          (m) => overview?.trends.find((t) => t.month === m && t.industry === ind)?.count ?? 0
        ),
      })),
    };
  }, [overview]);

  const heatmapOption: echarts.EChartsOption = useMemo(() => {
    const months = Array.from(new Set((overview?.heatmap || []).map((h) => h.month)));
    const industries = Array.from(new Set((overview?.heatmap || []).map((h) => h.industry))).slice(0, 5);
    const data = (overview?.heatmap || [])
      .filter((h) => industries.includes(h.industry))
      .map((h) => [months.indexOf(h.month), industries.indexOf(h.industry), h.intensity]);

    return {
      backgroundColor: "transparent",
      tooltip: {
        position: "top",
        backgroundColor: "#0f141f",
        borderColor: "#263044",
        textStyle: { color: "#f8fafc", fontSize: 12 },
      },
      grid: { left: 135, right: 16, top: 12, bottom: 28 },
      xAxis: {
        type: "category",
        data: months,
        axisLabel: { color: "#94a3b8", fontSize: 11 },
        axisLine: { show: false },
      },
      yAxis: {
        type: "category",
        data: industries,
        axisLabel: { color: "#cbd5e1", fontSize: 11 },
        axisLine: { show: false },
      },
      visualMap: {
        min: 1,
        max: 14,
        show: false,
        inRange: { color: ["#15803d", "#ca8a04", "#ea580c", "#dc2626"] },
      },
      series: [
        {
          type: "heatmap",
          data,
          label: { show: true, color: "#ffffff", fontSize: 11, fontWeight: 600 },
          itemStyle: { borderColor: "#121723", borderWidth: 4, borderRadius: 6 },
        },
      ],
    };
  }, [overview]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Part 1 • Intelligence Overview
            </span>
            {overview?.is_preview && (
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-medium text-sky-300">
                Preview Dataset (Connect Neon for Live Sync)
              </span>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            What is happening? — Research Library &amp; Emerging Trends
          </h1>
        </div>
      </div>

      {/* KPI Strip with Sparklines (NeuroSphere + RiskLattice hybrid) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SparkKpiCard
          label="Reports & Circulars"
          value={overview?.kpis.total_documents ?? 0}
          delta="+18%"
          positive
          color="#f59e0b"
          spark={[12, 16, 14, 19, 24, 28, 35]}
          icon={<FileText className="h-4 w-4 text-amber-400" />}
        />
        <SparkKpiCard
          label="Active Sources"
          value={overview?.kpis.active_sources ?? 6}
          delta="24h Safe"
          positive
          color="#38bdf8"
          spark={[6, 6, 6, 6, 6, 6, 6]}
          icon={<Globe className="h-4 w-4 text-sky-400" />}
        />
        <SparkKpiCard
          label="Regulatory Alerts"
          value={overview?.kpis.regulatory_alerts ?? 0}
          delta="+24%"
          positive={false}
          color="#fb7185"
          spark={[5, 7, 6, 9, 12, 15, 19]}
          icon={<ShieldAlert className="h-4 w-4 text-rose-400" />}
        />
        <SparkKpiCard
          label="Avg Opportunity Score"
          value={overview ? overview.kpis.avg_opportunity_score.toFixed(1) : "0.0"}
          delta="+12%"
          positive
          color="#10b981"
          spark={[68, 71, 74, 73, 78, 80, 81.4]}
          icon={<TrendingUp className="h-4 w-4 text-emerald-400" />}
        />
      </div>

      {/* NeuroSphere Grid: Velocity Chart + AI Recommendations & Connected Sources */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Predictive Research Velocity</h2>
              <p className="text-xs text-slate-400">12-month signal acceleration across sectors</p>
            </div>
            <span className="rounded-lg border border-[#1f2738] bg-[#0d111a] px-3 py-1 text-xs text-slate-300">
              Last 12 Months
            </span>
          </div>
          <EChartBox option={trendOption} height={290} />
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          {/* AI Recommendations (NeuroSphere right rail) */}
          <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-amber-400" /> AI Top Signals
              </h2>
              <Link href="/opportunities" className="text-xs text-amber-400 hover:underline">
                See All →
              </Link>
            </div>
            <div className="space-y-3">
              {topOpps.map((o) => (
                <Link
                  key={o.id}
                  href={`/opportunities/${o.id}`}
                  className="block rounded-xl border border-[#1f2738] bg-[#0d111a] p-3.5 transition hover:border-amber-500/40"
                >
                  <div className="text-xs font-medium text-white line-clamp-2">{o.title}</div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {o.opportunity_score.toFixed(0)}/100 ↑
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                      View Details <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Connected Sources Strip (NeuroSphere style) */}
          <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Connected Publishers</span>
              <span className="text-[11px] text-emerald-400">6 Active</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["RBI", "SEBI", "MeitY", "McKinsey", "BCG", "Capgemini"].map((name) => (
                <span
                  key={name}
                  className="rounded-lg border border-[#1f2738] bg-[#0d111a] px-2.5 py-1 text-[11px] font-medium text-slate-300"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* RiskLattice Sector Intensity Heatmap */}
      <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">Sector Exposure &amp; Trend Heatmap</h2>
            <p className="text-xs text-slate-400">Monthly signal density across consulting &amp; regulatory feeds</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Low</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-yellow-600" /> Moderate</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> High</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Surge</span>
          </div>
        </div>
        <EChartBox option={heatmapOption} height={220} />
      </div>

      {/* Research Library Table (LXIUM clean activity table style) */}
      <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Research Library</h2>
            <p className="text-xs text-slate-400">
              Deduplicated reports &amp; regulatory circulars with direct links to original sources.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search report or publisher..."
                className="rounded-lg border border-[#1f2738] bg-[#090b10] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
              className="rounded-lg border border-[#1f2738] bg-[#090b10] px-3 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">All Sources</option>
              <option value="regulator">Regulators (RBI / SEBI / MeitY)</option>
              <option value="consulting">Consulting (McKinsey / BCG / Capgemini)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1f2738] text-slate-400">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Report / Circular</th>
                <th className="py-2.5 pr-4 font-medium">Publisher</th>
                <th className="py-2.5 pr-4 font-medium">Industry</th>
                <th className="py-2.5 pr-4 font-medium">Type</th>
                <th className="py-2.5 pr-4 font-medium">Published</th>
                <th className="py-2.5 text-right font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2233]">
              {docs.map((doc) => (
                <tr key={doc.id} className="transition hover:bg-[#171e2e]">
                  <td className="max-w-md py-3 pr-4 font-medium text-slate-100">{doc.title}</td>
                  <td className="py-3 pr-4 text-slate-300">{doc.source_name}</td>
                  <td className="py-3 pr-4">
                    <span className="rounded-md bg-[#1a2234] px-2 py-0.5 text-[11px] text-slate-200">
                      {doc.industry}
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        doc.source_type === "regulator"
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-sky-500/15 text-sky-300"
                      }`}
                    >
                      {doc.doc_type}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-slate-400">{doc.published_at}</td>
                  <td className="py-3 text-right">
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-amber-400 hover:underline"
                    >
                      Read <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SparkKpiCard({
  label,
  value,
  delta,
  positive,
  color,
  spark,
  icon,
}: {
  label: string;
  value: string | number;
  delta: string;
  positive: boolean;
  color: string;
  spark: number[];
  icon: React.ReactNode;
}) {
  const sparkOpt: echarts.EChartsOption = {
    grid: { left: 0, right: 0, top: 4, bottom: 2 },
    xAxis: { type: "category", show: false, data: spark.map((_, i) => i) },
    yAxis: { type: "value", show: false },
    series: [
      {
        type: "line",
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2, color },
        areaStyle: { color: `${color}22` },
        data: spark,
      },
    ],
  };

  return (
    <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
        {icon}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold text-white">{value}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            positive ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
          }`}
        >
          {delta}
        </span>
      </div>
      <div className="mt-2">
        <EChartBox option={sparkOpt} height={34} />
      </div>
    </div>
  );
}
