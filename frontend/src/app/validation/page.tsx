"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Sliders } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OpportunityItem, rpc } from "@/lib/rpc";

const PHASES = [
  "Source Evidence Verified (Verbatim Quotes)",
  "Hard Cost / ₹-$ Figure Confirmed",
  "Regulatory Deadline or Mandate Checked",
  "Competitor Gap & Incumbent Failure Validated",
  "Buyer Persona & Willingness to Pay Confirmed",
  "MVP Scope & Business Model Locked",
];

export default function OpportunityValidationBuilderPage() {
  const [opps, setOpps] = useState<OpportunityItem[]>([]);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [r1, setR1] = useState(4.0);
  const [r2, setR2] = useState(3.5);
  const [r3, setR3] = useState(4.0);
  const [r4, setR4] = useState(3.0);
  const [r5, setR5] = useState(3.5);
  const [r6, setR6] = useState(4.0);

  useEffect(() => {
    rpc.listOpportunities()
      .then((res) => {
        setOpps(res.opportunities);
        if (res.opportunities.length > 0) {
          const f = res.opportunities[0].factors;
          setR1(f.r1_pain_severity);
          setR2(f.r2_market_demand);
          setR3(f.r3_willingness_to_pay);
          setR4(f.r4_regulatory_urgency);
          setR5(f.r5_competition_gap);
          setR6(f.r6_feasibility);
        }
      })
      .catch(() => {});
  }, []);

  function loadOpportunity(id: number) {
    const found = opps.find((o) => o.id === id);
    if (!found) return;
    setR1(found.factors.r1_pain_severity);
    setR2(found.factors.r2_market_demand);
    setR3(found.factors.r3_willingness_to_pay);
    setR4(found.factors.r4_regulatory_urgency);
    setR5(found.factors.r5_competition_gap);
    setR6(found.factors.r6_feasibility);
  }

  const simulatedScore = (25 * r1 + 20 * r2 + 20 * r3 + 15 * r4 + 10 * r5 + 10 * r6) / 5.0;
  const doneCount = Object.values(checked).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Opportunity Validation &amp; Business Builder</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Stress-test factor assumptions using the Strategy Simulator and complete validation gates before building.
          </p>
        </div>

        {opps.length > 0 && (
          <select
            onChange={(e) => loadOpportunity(Number(e.target.value))}
            aria-label="Load opportunity into simulator"
            className="h-9 rounded-md border border-input bg-card px-3 text-xs focus:border-primary focus:outline-none"
          >
            {opps.map((o) => (
              <option key={o.id} value={o.id}>
                Load: {o.title}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Validation Gate Checklist</CardTitle>
            <Badge variant="secondary">
              {doneCount} / {PHASES.length} Complete
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {PHASES.map((p, idx) => {
              const isDone = Boolean(checked[idx]);
              return (
                <button
                  key={p}
                  onClick={() => setChecked((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-xs transition ${
                    isDone
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                      : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <span>{p}</span>
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sliders className="h-4 w-4 text-primary" />
              Strategy &amp; Score Simulator (S = ΣWᵢRᵢ / 5)
            </CardTitle>
            <Badge className="text-sm font-bold">S = {simulatedScore.toFixed(1)} / 100</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <SliderRow label="R1 • Pain Severity (W=25)" value={r1} onChange={setR1} />
            <SliderRow label="R2 • Market Demand (W=20)" value={r2} onChange={setR2} />
            <SliderRow label="R3 • Willingness to Pay (W=20)" value={r3} onChange={setR3} />
            <SliderRow label="R4 • Regulatory Urgency (W=15)" value={r4} onChange={setR4} />
            <SliderRow label="R5 • Competition Gap (W=10)" value={r5} onChange={setR5} />
            <SliderRow label="R6 • Feasibility (W=10)" value={r6} onChange={setR6} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SliderRow({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold text-primary">{value.toFixed(1)} / 5.0</span>
      </div>
      <input
        type="range"
        min={0}
        max={5}
        step={0.1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary"
      />
    </div>
  );
}
