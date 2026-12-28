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
  Target,
} from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OpportunityItem, PainPointItem, rpc } from "@/lib/rpc";
import { safeExternalUrl } from "@/lib/utils";
import type * as echarts from "echarts";

export default function OpportunityDetailPage() {
  const params = useParams<{ id: string }>();
  const [opp, setOpp] = useState<OpportunityItem | null>(null);
  const [evidence, setEvidence] = useState<PainPointItem[]>([]);
  const [tab, setTab] = useState("analysis");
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

  function jumpToSection(id: string) {
    setSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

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
            itemStyle: { color: score >= 85 ? "#10b981" : "#f59e0b" },
          },
          axisLine: { lineStyle: { width: 14, color: [[1, "rgba(148,163,184,0.2)"]] } },
          splitLine: { show: false },
          axisTick: { show: false },
          axisLabel: { show: false },
          data: [{ value: score }],
          detail: {
            valueAnimation: true,
            fontSize: 30,
            fontWeight: 800,
            offsetCenter: [0, "-8%"],
            formatter: "{value}/100",
          },
        },
      ],
    };
  }, [opp]);

  if (!opp) {
    return (
      <Card>
        <CardContent className="p-12 text-center text-sm text-muted-foreground">
          Loading opportunity memo...
        </CardContent>
      </Card>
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
        <Link href="/opportunities" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Opportunity Discovery
        </Link>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="analysis">Analysis</TabsTrigger>
            <TabsTrigger value="summary">Executive Summary</TabsTrigger>
            <TabsTrigger value="action">Action Plan</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="space-y-1.5 lg:col-span-3">
          {[
            { id: "overview", label: `Overview (${Math.round(opp.opportunity_score)})` },
            { id: "evidence", label: `Evidence (${evidence.length})` },
            { id: "scoring", label: "Scoring Breakdown" },
            { id: "model", label: "Business Model" },
            { id: "blindspots", label: `Blind Spots (${opp.blind_spots.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => jumpToSection(item.id)}
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-left text-xs font-medium transition ${
                section === item.id
                  ? "border-primary/50 bg-accent text-accent-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{item.label}</span>
              <span>›</span>
            </button>
          ))}
        </aside>

        <div className="space-y-5 lg:col-span-9">
          {/* Overview Card (shown in all tabs) */}
          <Card id="overview">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center gap-6 md:flex-row">
                <div className="w-48 shrink-0 text-center">
                  <EChartBox option={gaugeOption} height={180} />
                  <Badge variant="secondary" className="mt-1 inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    {opp.evidence_confidence.replace("_", " ")}
                  </Badge>
                </div>

                <div className="flex-1 space-y-3">
                  <Badge className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {tierLabel}
                  </Badge>
                  <h1 className="text-xl font-bold">{opp.title}</h1>
                  <p className="text-xs leading-relaxed text-muted-foreground">{opp.summary}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Executive Summary & Thesis */}
          {(tab === "analysis" || tab === "summary") && (
            <>
              <Card>
                <CardContent className="pt-6">
                  <div className="border-l-2 border-primary pl-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-primary">The Bottom Line</div>
                    <p className="mt-1.5 text-sm leading-relaxed">{opp.bottom_line}</p>
                  </div>
                </CardContent>
              </Card>

              <div id="model" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-[11px] uppercase tracking-wider text-muted-foreground">Market Size / Signal</CardTitle>
                  </CardHeader>
                  <CardContent className="text-base font-bold text-primary">
                    {opp.market_size_note || "Verified Signal"}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-[11px] uppercase tracking-wider text-muted-foreground">Business Model</CardTitle>
                  </CardHeader>
                  <CardContent className="text-base font-bold text-emerald-500">
                    {opp.business_model}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-[11px] uppercase tracking-wider text-muted-foreground">Independent Sources</CardTitle>
                  </CardHeader>
                  <CardContent className="flex items-center gap-1.5 text-base font-bold">
                    <Layers className="h-4 w-4 text-primary" /> {opp.source_count} report(s)
                  </CardContent>
                </Card>
              </div>
            </>
          )}

          {/* Action Plan & Blind Spots */}
          {(tab === "analysis" || tab === "action") && (
            <Card id="blindspots">
              <CardHeader>
                <CardTitle className="text-sm">Validation Action Plan &amp; Blind Spots</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-3.5">
                  <Target className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <strong>Next Step:</strong> Validate <strong>{opp.target_customer}</strong> willingness to pay against{" "}
                    {opp.competition_gap_note || "incumbent tools"} with solution: <strong>{opp.potential_solution}</strong>.
                  </div>
                </div>
                {opp.blind_spots.length > 0 && (
                  <div className="space-y-1.5">
                    {opp.blind_spots.map((b, i) => (
                      <div key={i} className="flex items-start gap-2 text-primary">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          <strong>Blind Spot:</strong> {b}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Scoring Breakdown */}
          {tab === "analysis" && (
            <Card id="scoring">
              <CardHeader>
                <CardTitle className="text-sm">
                  Score Breakdown: S = Σ(Wᵢ · Rᵢ) / 5 = {opp.opportunity_score.toFixed(1)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {factors.map((f) => (
                    <div key={f.label} className="rounded-xl border border-border bg-muted/40 p-3.5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          {f.label} <span className="opacity-70">(W={f.w})</span>
                        </span>
                        <span className="font-semibold text-primary">R = {f.r.toFixed(1)} / 5</span>
                      </div>
                      <Progress value={(f.r / 5) * 100} className="h-1.5" />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Evidence */}
          <Card id="evidence">
            <CardHeader>
              <CardTitle className="text-sm">Supporting Evidence &amp; Original Reports</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {evidence.length === 0 ? (
                <div className="text-xs text-muted-foreground">No linked pain-point quotes yet.</div>
              ) : (
                evidence.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-border bg-muted/40 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline">{ev.source_name}</Badge>
                      <a href={safeExternalUrl(ev.document_url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                        <FileText className="h-3.5 w-3.5" /> {ev.document_title} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="mt-2 italic text-muted-foreground">&ldquo;{ev.evidence_quote}&rdquo;</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
