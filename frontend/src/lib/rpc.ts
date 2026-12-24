import {
  MOCK_OPPORTUNITIES,
  MOCK_OVERVIEW,
  MOCK_PAIN_POINTS,
  MOCK_PAIN_RESPONSE,
} from "./mockData";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

async function callConnect<TReq, TRes>(method: string, body: TReq): Promise<TRes> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${API_BASE}/intelligence.v1.IntelligenceService/${method}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Connect-Protocol-Version": "1",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`RPC ${method} failed (${res.status}): ${errText}`);
    }
    return (await res.json()) as TRes;
  } finally {
    clearTimeout(timeout);
  }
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
}

export interface GetOverviewResponse {
  kpis: OverviewKPIs;
  trends: MonthlyTrendPoint[];
  heatmap: HeatmapCell[];
  recent_documents: DocumentItem[];
  is_preview?: boolean;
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
  is_preview?: boolean;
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

export const rpc = {
  getOverview: async (industry = ""): Promise<GetOverviewResponse> => {
    try {
      const live = await callConnect<{ industry: string }, GetOverviewResponse>("GetOverview", { industry });
      if (live.kpis.total_documents === 0) {
        return { ...MOCK_OVERVIEW, is_preview: true };
      }
      return { ...live, is_preview: false };
    } catch {
      return { ...MOCK_OVERVIEW, is_preview: true };
    }
  },

  listDocuments: async (params: { search?: string; source_type?: string; industry?: string; limit?: number } = {}) => {
    try {
      const live = await callConnect<typeof params, { documents: DocumentItem[] }>("ListDocuments", params);
      if (live.documents.length > 0) return live;
    } catch {
      // fallback to filtered preview data
    }
    const q = (params.search || "").toLowerCase();
    const docs = MOCK_OVERVIEW.recent_documents.filter((d) => {
      const matchQ = !q || d.title.toLowerCase().includes(q) || d.source_name.toLowerCase().includes(q);
      const matchType = !params.source_type || d.source_type === params.source_type;
      return matchQ && matchType;
    });
    return { documents: docs };
  },

  listPainPoints: async (params: { industry?: string; urgency_level?: string; search?: string } = {}): Promise<ListPainPointsResponse> => {
    try {
      const live = await callConnect<typeof params, ListPainPointsResponse>("ListPainPoints", params);
      if (live.pain_points.length > 0) return { ...live, is_preview: false };
    } catch {
      // fallback to filtered preview data
    }
    const q = (params.search || "").toLowerCase();
    const filtered = MOCK_PAIN_POINTS.filter((p) => {
      const matchQ = !q || p.pain_point.toLowerCase().includes(q) || p.cost_center.toLowerCase().includes(q);
      const matchUrg = !params.urgency_level || p.urgency_level === params.urgency_level;
      return matchQ && matchUrg;
    });
    return { ...MOCK_PAIN_RESPONSE, pain_points: filtered, is_preview: true };
  },

  listOpportunities: async (params: { industry?: string; min_score?: number } = {}) => {
    try {
      const live = await callConnect<typeof params, { opportunities: OpportunityItem[] }>("ListOpportunities", {
        industry: params.industry ?? "",
        min_score: params.min_score ?? 0,
      });
      if (live.opportunities.length > 0) return { ...live, is_preview: false };
    } catch {
      // fallback
    }
    const min = params.min_score ?? 0;
    return {
      opportunities: MOCK_OPPORTUNITIES.filter((o) => o.opportunity_score >= min),
      is_preview: true,
    };
  },

  getOpportunityDetail: async (id: number) => {
    try {
      return await callConnect<{ id: number }, { opportunity: OpportunityItem; evidence: PainPointItem[] }>(
        "GetOpportunityDetail",
        { id }
      );
    } catch {
      const opp = MOCK_OPPORTUNITIES.find((o) => o.id === id) || MOCK_OPPORTUNITIES[0];
      const ev = MOCK_PAIN_POINTS.filter((p) => p.industry === opp.industry);
      return { opportunity: opp, evidence: ev };
    }
  },

  triggerCrawl: (force = false) =>
    callConnect<{ force: boolean }, { status: string; sources_checked: number; new_documents: number; new_pain_points: number; message: string }>(
      "TriggerCrawl",
      { force }
    ),
};
