"use client";

import { useEffect, useState } from "react";
import { EChartBox } from "@/components/EChartBox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OpportunityItem, rpc } from "@/lib/rpc";
import type * as echarts from "echarts";

function semiGauge(value: number, color: string, label: string): echarts.EChartsOption {
  return {
    series: [
      {
        type: "gauge",
        startAngle: 180,
        endAngle: 0,
        min: 0,
        max: 100,
        pointer: { show: false },
        progress: { show: true, width: 12, roundCap: true, itemStyle: { color } },
        axisLine: { lineStyle: { width: 12, color: [[1, "rgba(148,163,184,0.2)"]] } },
        splitLine: { show: false },
        axisTick: { show: false },
        axisLabel: { show: false },
        data: [{ value: Math.round(value), name: label }],
        title: { offsetCenter: [0, "10%"], fontSize: 11 },
        detail: {
          offsetCenter: [0, "-22%"],
          fontSize: 24,
          fontWeight: 700,
          formatter: "{value}%",
        },
      },
    ],
  };
}

export default function CompetitorMarketPage() {
  const [opps, setOpps] = useState<OpportunityItem[]>([]);
  const [selectedId, setSelectedId] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rpc.listOpportunities()
      .then((res) => {
        setOpps(res.opportunities);
        setError(null);
        if (res.opportunities.length > 0) setSelectedId(res.opportunities[0].id);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Backend offline"));
  }, []);

  const current = opps.find((o) => o.id === selectedId) || null;
  const painPct = current ? (current.factors.r1_pain_severity / 5) * 100 : 0;
  const satPct = current ? ((5 - current.factors.r5_competition_gap) / 5) * 100 : 0;
  const wedgePct = current ? current.opportunity_score : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Competitor &amp; Market Intelligence</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Strategic scorecards comparing ICP pain, category saturation, and wedge gaps.
          </p>
        </div>

        {opps.length > 0 && (
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            aria-label="Select opportunity to inspect"
            className="h-9 rounded-md border border-input bg-card px-3 text-xs focus:border-primary focus:outline-none"
          >
            {opps.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <Alert>
          <AlertDescription className="text-xs">Backend offline ({error}).</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">ICP Pain Score</CardTitle>
            <CardDescription className="text-[10px] uppercase tracking-wider">OPPORTUNITY SIGNAL</CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={semiGauge(painPct, "#10b981", "PAIN INTENSITY")} height={180} />
            <p className="text-xs text-muted-foreground">{current ? current.summary : "No opportunity selected."}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">Market Saturation Score</CardTitle>
            <CardDescription className="text-[10px] uppercase tracking-wider">CROWDING RISK SIGNAL</CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={semiGauge(satPct, "#ef4444", "SATURATION")} height={180} />
            <p className="text-xs text-muted-foreground">{current?.competition_gap_note || "No competitor gap data yet."}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">Wedge Opportunity Score</CardTitle>
            <CardDescription className="text-[10px] uppercase tracking-wider">COMPOSITE S SCORE</CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={semiGauge(wedgePct, "#f59e0b", "WEDGE FIT")} height={180} />
            <p className="text-xs text-muted-foreground">{current?.potential_solution || "No solution wedge mapped yet."}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Market Validation Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="text-[10px] uppercase text-muted-foreground">Primary Segment</div>
              <div className="mt-1 text-sm font-semibold">{current?.target_customer || "—"}</div>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="text-[10px] uppercase text-muted-foreground">Industry</div>
              <div className="mt-1 text-sm font-semibold text-primary">{current?.industry || "—"}</div>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="text-[10px] uppercase text-muted-foreground">Market Size Note</div>
              <div className="mt-1 text-sm font-semibold">{current?.market_size_note || "—"}</div>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="text-[10px] uppercase text-muted-foreground">Independent Sources</div>
              <div className="mt-1 text-sm font-semibold text-emerald-500">
                {current ? `${current.source_count} report(s)` : "0"}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
