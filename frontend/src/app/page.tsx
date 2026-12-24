"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, FileText, Globe, ShieldAlert, TrendingUp, Search } from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { DocumentItem, GetOverviewResponse, rpc } from "@/lib/rpc";
import type * as echarts from "echarts";

export default function WhatIsHappeningPage() {
  const [overview, setOverview] = useState<GetOverviewResponse | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [search, setSearch] = useState("");
  const [sourceType, setSourceType] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rpc.getOverview()
      .then((res) => {
        setOverview(res);
        setDocs(res.recent_documents);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load overview"));
  }, []);

  useEffect(() => {
    rpc.listDocuments({ search, source_type: sourceType, limit: 40 })
      .then((res) => setDocs(res.documents))
      .catch(() => {});
  }, [search, sourceType]);

  const trendOption: echarts.EChartsOption = useMemo(() => {
    const months = Array.from(new Set((overview?.trends || []).map((t) => t.month)));
    const industries = Array.from(new Set((overview?.trends || []).map((t) => t.industry))).slice(0, 5);
    const palette = ["#f59e0b", "#38bdf8", "#10b981", "#a78bfa", "#fb7185"];

    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: {
        data: industries,
        textStyle: { color: "#94a3b8", fontSize: 11 },
        top: 0,
      },
      grid: { left: 40, right: 20, top: 36, bottom: 28 },
      xAxis: {
        type: "category",
        data: months.length ? months : ["No Data"],
        axisLine: { lineStyle: { color: "#222b3d" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1c2436", type: "dashed" } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
      },
      series: industries.map((ind, idx) => ({
        name: ind,
        type: "line",
        smooth: true,
        symbolSize: 7,
        lineStyle: { width: 2.5, color: palette[idx % palette.length] },
        itemStyle: { color: palette[idx % palette.length] },
        areaStyle: idx === 0 ? { color: "rgba(245, 158, 11, 0.12)" } : undefined,
        data: months.map(
          (m) => overview?.trends.find((t) => t.month === m && t.industry === ind)?.count ?? 0
        ),
      })),
    };
  }, [overview]);

  const heatmapOption: echarts.EChartsOption = useMemo(() => {
    const months = Array.from(new Set((overview?.heatmap || []).map((h) => h.month)));
    const industries = Array.from(new Set((overview?.heatmap || []).map((h) => h.industry))).slice(0, 6);
    const data = (overview?.heatmap || [])
      .filter((h) => industries.includes(h.industry))
      .map((h) => [months.indexOf(h.month), industries.indexOf(h.industry), h.intensity]);

    return {
      backgroundColor: "transparent",
      tooltip: { position: "top" },
      grid: { left: 105, right: 20, top: 16, bottom: 32 },
      xAxis: {
        type: "category",
        data: months.length ? months : ["No Data"],
        axisLabel: { color: "#94a3b8", fontSize: 11 },
        splitArea: { show: true },
      },
      yAxis: {
        type: "category",
        data: industries.length ? industries : ["General"],
        axisLabel: { color: "#cbd5e1", fontSize: 11 },
      },
      visualMap: {
        min: 0,
        max: 10,
        show: false,
        inRange: { color: ["#14532d", "#854d0e", "#ea580c", "#dc2626"] },
      },
      series: [
        {
          type: "heatmap",
          data,
          label: { show: true, color: "#fff", fontSize: 11 },
          itemStyle: { borderColor: "#0b0e14", borderWidth: 3, borderRadius: 4 },
        },
      ],
    };
  }, [overview]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Part 1 • Intelligence Radar
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">
            What is happening? — Research Library &amp; Emerging Trends
          </h1>
          <p className="text-sm text-slate-400">
            Live tracking across RBI, SEBI, MeitY, McKinsey, BCG, and Capgemini (24h polite cycle).
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          Backend not reachable yet ({error}). Start the Go server on port 8080 with your Neon DATABASE_URL.
        </div>
      )}

      {/* KPI Strip (NeuroSphere + RiskLattice style) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Reports & Circulars"
          value={overview?.kpis.total_documents ?? 0}
          badge="Deduplicated"
          icon={<FileText className="h-4 w-4 text-amber-400" />}
        />
        <KpiCard
          label="Active Sources"
          value={overview?.kpis.active_sources ?? 6}
          badge="24h Cooldown"
          icon={<Globe className="h-4 w-4 text-sky-400" />}
        />
        <KpiCard
          label="Regulatory Alerts"
          value={overview?.kpis.regulatory_alerts ?? 0}
          badge="Critical / Trigger"
          icon={<ShieldAlert className="h-4 w-4 text-rose-400" />}
        />
        <KpiCard
          label="Avg Opportunity Score"
          value={overview ? overview.kpis.avg_opportunity_score.toFixed(1) : "0.0"}
          badge="S = Σ(Wi·Ri)/5"
          icon={<TrendingUp className="h-4 w-4 text-emerald-400" />}
        />
      </div>

      {/* Charts Row: Trend Line + Activity Heatmap */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5 lg:col-span-7">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Emerging Industry Research Velocity</h2>
              <p className="text-xs text-slate-400">12-month publication momentum by sector</p>
            </div>
          </div>
          <EChartBox option={trendOption} height={270} />
        </div>

        <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5 lg:col-span-5">
          <div className="mb-2">
            <h2 className="text-sm font-semibold text-white">Sector Intensity Heatmap</h2>
            <p className="text-xs text-slate-400">Green = Low • Amber = Rising • Red = Surge</p>
          </div>
          <EChartBox option={heatmapOption} height={270} />
        </div>
      </div>

      {/* Research Library Table (LXIUM clean feed style) */}
      <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Research Library</h2>
            <p className="text-xs text-slate-400">
              Click any title to jump directly to the original publisher report or PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or publisher..."
                className="rounded-lg border border-[#222b3d] bg-[#0b0e14] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
              className="rounded-lg border border-[#222b3d] bg-[#0b0e14] px-3 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">All Sources</option>
              <option value="regulator">Regulators (RBI/SEBI/MeitY)</option>
              <option value="consulting">Consulting (McKinsey/BCG/Capgemini)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#222b3d] text-slate-400">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Document</th>
                <th className="py-2.5 pr-4 font-medium">Publisher</th>
                <th className="py-2.5 pr-4 font-medium">Industry</th>
                <th className="py-2.5 pr-4 font-medium">Type</th>
                <th className="py-2.5 pr-4 font-medium">Published</th>
                <th className="py-2.5 text-right font-medium">Original</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b2232]">
              {docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No documents collected yet. Click &ldquo;Sync Due Sources&rdquo; in the top bar once Go is running.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#171e2c]">
                    <td className="max-w-md py-3 pr-4 font-medium text-slate-100">{doc.title}</td>
                    <td className="py-3 pr-4 text-slate-300">{doc.source_name}</td>
                    <td className="py-3 pr-4">
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200">
                        {doc.industry}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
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
                        className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                      >
                        Read <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  badge,
  icon,
}: {
  label: string;
  value: string | number;
  badge: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#222b3d] bg-[#121722] p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
        {icon}
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span className="text-2xl font-bold text-white">{value}</span>
        <span className="rounded-full bg-[#1a2232] px-2 py-0.5 text-[11px] text-emerald-400">
          {badge}
        </span>
      </div>
    </div>
  );
}
