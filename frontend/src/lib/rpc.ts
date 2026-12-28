const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const API_TOKEN = process.env.NEXT_PUBLIC_API_TOKEN || "";

async function callConnect<TReq, TRes>(method: string, body: TReq): Promise<TRes> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Connect-Protocol-Version": "1",
  };
  if (API_TOKEN) {
    headers.Authorization = `Bearer ${API_TOKEN}`;
  }

  const res = await fetch(`${API_BASE}/intelligence.v1.IntelligenceService/${method}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`RPC ${method} failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as TRes;
}

export interface OverviewKPIs {
  total_documents: number;
  active_sources: number;
  regulatory_alerts: number;
  active_opportunities: number;
  avg_opportunity_score: number;
}

export interface MonthlyTrendPoint {
  month: string;
  industry: string;
  count: number;
}

export interface HeatmapCell {
  industry: string;
  month: string;
  intensity: number;
}

export interface CategoryCount {
  name: string;
  count: number;
}

export interface DocumentItem {
  id: number;
  source_name: string;
  source_type: string;
  title: string;
  url: string;
  published_at: string;
  industry: string;
  doc_type: string;
  status: string;
  snippet: string;
}

export interface GetOverviewResponse {
  kpis: OverviewKPIs;
  trends: MonthlyTrendPoint[];
  heatmap: HeatmapCell[];
  recent_documents: DocumentItem[];
  source_breakdown: CategoryCount[];
  industry_breakdown: CategoryCount[];
}

export interface PainPointItem {
  id: number;
  document_id: number;
  source_name: string;
  document_title: string;
  document_url: string;
  industry: string;
  buyer_persona: string;
  pain_point: string;
  cost_center: string;
  hard_stat: string;
  regulatory_trigger: string;
  regulatory_jurisdiction: string;
  regulatory_deadline: string;
  urgency_level: "critical" | "watch" | "low";
  evidence_quote: string;
  page_section: string;
  claim_type: "fact" | "inference" | "hypothesis";
  active_organizations: string[];
  created_at: string;
}

export interface CostCenterStat {
  cost_center: string;
  current_count: number;
  previous_count: number;
  growth_pct: number;
  critical_count: number;
  watch_count: number;
  low_count: number;
}

export interface ListPainPointsResponse {
  pain_points: PainPointItem[];
  cost_center_stats: CostCenterStat[];
}

export interface FactorBreakdown {
  r1_pain_severity: number;
  r2_market_demand: number;
  r3_willingness_to_pay: number;
  r4_regulatory_urgency: number;
  r5_competition_gap: number;
  r6_feasibility: number;
}

export interface OpportunityItem {
  id: number;
  title: string;
  summary: string;
  bottom_line: string;
  industry: string;
  target_customer: string;
  potential_solution: string;
  business_model: string;
  market_size_note: string;
  competition_gap_note: string;
  blind_spots: string[];
  factors: FactorBreakdown;
  opportunity_score: number;
  evidence_confidence: "verified_fact" | "inference" | "hypothesis";
  source_count: number;
  status: string;
  updated_at: string;
}

export interface GraphNode {
  id: string;
  name: string;
  category: "source" | "pain_point" | "opportunity";
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface GetCrossSourceGraphResponse {
  nodes: GraphNode[];
  links: GraphLink[];
}

export const rpc = {
  getOverview: (industry = "") =>
    callConnect<{ industry: string }, GetOverviewResponse>("GetOverview", { industry }),

  listDocuments: (params: { search?: string; source_type?: string; industry?: string; limit?: number } = {}) =>
    callConnect<typeof params, { documents: DocumentItem[] }>("ListDocuments", params),

  listPainPoints: (params: { industry?: string; urgency_level?: string; search?: string } = {}) =>
    callConnect<typeof params, ListPainPointsResponse>("ListPainPoints", params),

  listOpportunities: (params: { industry?: string; min_score?: number } = {}) =>
    callConnect<typeof params, { opportunities: OpportunityItem[] }>("ListOpportunities", {
      industry: params.industry ?? "",
      min_score: params.min_score ?? 0,
    }),

  getOpportunityDetail: (id: number) =>
    callConnect<{ id: number }, { opportunity: OpportunityItem; evidence: PainPointItem[] }>(
      "GetOpportunityDetail",
      { id }
    ),

  getCrossSourceGraph: () =>
    callConnect<Record<string, never>, GetCrossSourceGraphResponse>("GetCrossSourceGraph", {}),

  triggerCrawl: (force = false) =>
    callConnect<{ force: boolean }, { status: string; sources_checked: number; new_documents: number; new_pain_points: number; message: string }>(
      "TriggerCrawl",
      { force }
    ),
};
