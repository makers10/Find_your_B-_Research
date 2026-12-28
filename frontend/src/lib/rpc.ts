const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const API_TOKEN = process.env.NEXT_PUBLIC_API_TOKEN || "";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "admin" | "member";
}

export function getStoredToken(): string {
  if (typeof window === "undefined") return API_TOKEN;
  return localStorage.getItem("auth_token") || API_TOKEN;
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("auth_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: AuthUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem("auth_token", token);
  localStorage.setItem("auth_user", JSON.stringify(user));
  window.dispatchEvent(new Event("auth-changed"));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("auth_token");
  localStorage.removeItem("auth_user");
  window.dispatchEvent(new Event("auth-changed"));
}

async function callConnect<TReq, TRes>(method: string, body: TReq): Promise<TRes> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Connect-Protocol-Version": "1",
  };
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}/intelligence.v1.IntelligenceService/${method}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (res.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    clearAuthSession();
  }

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

export interface SourceStatusItem {
  id: number;
  name: string;
  source_type: string;
  fetch_mode: string;
  domain: string;
  crawl_interval_hours: number;
  crawl_delay_seconds: number;
  last_crawled_at: string;
  last_status: string;
  last_http_status: number;
  last_error: string;
  blocked_reason: string;
}

export const rpc = {
  register: (payload: { email: string; name: string; password: string }) =>
    callConnect<typeof payload, { token: string; user: AuthUser }>("Register", payload),

  login: (payload: { email: string; password: string }) =>
    callConnect<typeof payload, { token: string; user: AuthUser }>("Login", payload),

  me: () => callConnect<Record<string, never>, { user: AuthUser }>("Me", {}),

  getOverview: (industry = "") =>
    callConnect<{ industry: string }, GetOverviewResponse>("GetOverview", { industry }),

  listDocuments: (params: { search?: string; source_type?: string; industry?: string; limit?: number; offset?: number } = {}) =>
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

  listSources: () =>
    callConnect<Record<string, never>, { sources: SourceStatusItem[] }>("ListSources", {}),

  getWeeklyDigest: () =>
    callConnect<Record<string, never>, { generated_at: string; markdown: string }>("GetWeeklyDigest", {}),

  triggerCrawl: (force = false) =>
    callConnect<{ force: boolean }, { status: string; sources_checked: number; new_documents: number; new_pain_points: number; message: string }>(
      "TriggerCrawl",
      { force }
    ),
};
