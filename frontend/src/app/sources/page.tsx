"use client";

import { useState } from "react";
import { CheckCircle2, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import { rpc } from "@/lib/rpc";

const SOURCES = [
  { name: "RBI Notifications", type: "Regulator", mode: "RSS", domain: "www.rbi.org.in", interval: "24h" },
  { name: "SEBI Circulars", type: "Regulator", mode: "RSS", domain: "www.sebi.gov.in", interval: "24h" },
  { name: "MeitY / PIB Releases", type: "Regulator", mode: "RSS", domain: "pib.gov.in", interval: "24h" },
  { name: "McKinsey Insights", type: "Consulting", mode: "RSS", domain: "www.mckinsey.com", interval: "24h" },
  { name: "BCG Insights", type: "Consulting", mode: "HTML", domain: "www.bcg.com", interval: "24h" },
  { name: "Capgemini Research", type: "Consulting", mode: "HTML", domain: "www.capgemini.com", interval: "24h" },
];

const WEIGHTS = [
  { factor: "Pain Severity (R1)", weight: 25, desc: "Quantified financial loss or operational breakdown" },
  { factor: "Market Demand (R2)", weight: 20, desc: "Recurring mentions across independent publishers" },
  { factor: "Willingness to Pay (R3)", weight: 20, desc: "Clear budget owner (CFO, CISO, CCO)" },
  { factor: "Regulatory Urgency (R4)", weight: 15, desc: "Mandatory legal deadlines or penalty exposure" },
  { factor: "Competition Gap (R5)", weight: 10, desc: "Current tools cited as missing or failing" },
  { factor: "Feasibility (R6)", weight: 10, desc: "Buildable as a focused software or service wedge" },
];

export default function SourcesAndScoringPage() {
  const [crawling, setCrawling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleSync(force = false) {
    setCrawling(true);
    setStatusMsg(null);
    try {
      const res = await rpc.triggerCrawl(force);
      setStatusMsg(`${res.message} — ${res.new_documents} new reports, ${res.new_pain_points} new signals.`);
    } catch {
      setStatusMsg("Go backend is not reachable on port 8080. Start it with Neon DATABASE_URL to run live crawls.");
    } finally {
      setCrawling(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Sources, Crawl Policies &amp; Scoring</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage monitored publishers, rate-limit safeguards, and the opportunity scoring formula.
          </p>
        </div>

        <button
          onClick={() => handleSync(false)}
          disabled={crawling}
          className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${crawling ? "animate-spin" : ""}`} />
          {crawling ? "Syncing..." : "Sync Due Sources"}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
          {statusMsg}
        </div>
      )}

      {/* Polite Crawl Rules */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <ShieldCheck className="h-4 w-4" /> robots.txt &amp; HTTP 403/429
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Checks robots.txt before every fetch, honors Retry-After on HTTP 429, and stops immediately on HTTP 403.
          </p>
        </div>
        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
            <Clock className="h-4 w-4" /> 24h Cooldown &amp; 12–15s Delay
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Each source is checked once every 24h (configurable to 6h) with 12–15s delay between requests to the same domain.
          </p>
        </div>
        <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
            <CheckCircle2 className="h-4 w-4" /> ETag &amp; Last-Modified
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Sends conditional HTTP headers so unchanged feeds return 304 Not Modified without re-downloading.
          </p>
        </div>
      </div>

      {/* Monitored Sources Table */}
      <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
        <h2 className="mb-3 text-base font-semibold text-white">Monitored Sources</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1f2738] text-slate-400">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Publisher</th>
                <th className="py-2.5 pr-4 font-medium">Type</th>
                <th className="py-2.5 pr-4 font-medium">Mode</th>
                <th className="py-2.5 pr-4 font-medium">Domain</th>
                <th className="py-2.5 font-medium">Interval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2233]">
              {SOURCES.map((s) => (
                <tr key={s.name}>
                  <td className="py-3 pr-4 font-medium text-white">{s.name}</td>
                  <td className="py-3 pr-4 text-slate-300">{s.type}</td>
                  <td className="py-3 pr-4 text-slate-300">{s.mode}</td>
                  <td className="py-3 pr-4 text-slate-400">{s.domain}</td>
                  <td className="py-3 text-emerald-400">{s.interval}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scoring Formula Card */}
      <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Opportunity Scoring Model</h2>
            <p className="text-xs text-slate-400">Each factor Rᵢ is rated 0–5 and combined into a 0–100 score.</p>
          </div>
          <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 font-mono text-xs text-amber-300">
            S = Σ(Wᵢ · Rᵢ) / 5
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {WEIGHTS.map((w) => (
            <div key={w.factor} className="rounded-xl border border-[#1f2738] bg-[#090b10] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{w.factor}</span>
                <span className="font-semibold text-amber-400">W = {w.weight}</span>
              </div>
              <p className="mt-1 text-slate-400">{w.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
