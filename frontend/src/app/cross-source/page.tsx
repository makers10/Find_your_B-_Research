"use client";

import { useEffect, useMemo, useState } from "react";
import { EChartBox } from "@/components/EChartBox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { GetCrossSourceGraphResponse, rpc } from "@/lib/rpc";
import type * as echarts from "echarts";

export default function CrossSourceIntelligencePage() {
  const [graph, setGraph] = useState<GetCrossSourceGraphResponse>({ nodes: [], links: [] });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rpc.getCrossSourceGraph()
      .then((res) => {
        setGraph(res);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Backend offline"));
  }, []);

  const graphOption: echarts.EChartsOption = useMemo(() => {
    const categories = [
      { name: "source", itemStyle: { color: "#38bdf8" } },
      { name: "pain_point", itemStyle: { color: "#f59e0b" } },
      { name: "opportunity", itemStyle: { color: "#a78bfa" } },
    ];
    const catIdx: Record<string, number> = { source: 0, pain_point: 1, opportunity: 2 };

    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "item" },
      legend: { data: ["source", "pain_point", "opportunity"], textStyle: { fontSize: 11 }, top: 8 },
      series: [
        {
          type: "graph",
          layout: "force",
          roam: true,
          draggable: true,
          force: { repulsion: 260, edgeLength: 110 },
          categories,
          label: { show: true, position: "bottom", fontSize: 10 },
          lineStyle: { width: 1.5, curveness: 0.12 },
          data: graph.nodes.map((n) => ({
            id: n.id,
            name: n.name.length > 32 ? n.name.slice(0, 32) + "…" : n.name,
            category: catIdx[n.category] ?? 0,
            symbolSize: n.category === "opportunity" ? 32 : n.category === "source" ? 26 : 20,
          })),
          links: graph.links,
        },
      ],
    };
  }, [graph]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Cross-Source Intelligence</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Force-directed network graph linking Publishers ↔ Cost Centers ↔ Scored Opportunities.
        </p>
      </div>

      {error && (
        <Alert>
          <AlertDescription className="text-xs">Backend offline ({error}).</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="pt-6">
          {graph.nodes.length === 0 ? (
            <div className="flex h-[480px] items-center justify-center text-xs text-muted-foreground">
              No cross-source links yet. Once multiple reports are analyzed, their convergence graph renders here.
            </div>
          ) : (
            <EChartBox option={graphOption} height={540} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
