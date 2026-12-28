package rpc

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"connectrpc.com/connect"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"research-intel/backend/internal/auth"
	"research-intel/backend/internal/collector"
	"research-intel/backend/internal/scoring"
)

type ctxKey string

const claimsContextKey ctxKey = "auth_claims"

type Service struct {
	pool      *pgxpool.Pool
	collector *collector.Collector
	authToken string
	jwtSecret []byte
}

func NewService(pool *pgxpool.Pool, col *collector.Collector, authToken string, jwtSecret []byte) *Service {
	return &Service{
		pool:      pool,
		collector: col,
		authToken: strings.TrimSpace(authToken),
		jwtSecret: jwtSecret,
	}
}

func (s *Service) authMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rawAuth := r.Header.Get("Authorization")
		token := strings.TrimSpace(strings.TrimPrefix(rawAuth, "Bearer "))

		// Machine-to-machine static token fallback if configured
		if s.authToken != "" && subtle.ConstantTimeCompare([]byte(token), []byte(s.authToken)) == 1 {
			claims := &auth.Claims{UserID: 0, Email: "system@local", Name: "System", Role: "admin"}
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), claimsContextKey, claims)))
			return
		}

		if token == "" {
			http.Error(w, `{"code":"unauthenticated","message":"sign in required"}`, http.StatusUnauthorized)
			return
		}

		claims, err := auth.VerifyToken(s.jwtSecret, token)
		if err != nil {
			http.Error(w, `{"code":"unauthenticated","message":"invalid or expired session token"}`, http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), claimsContextKey, claims)))
	})
}

type jsonCodec struct{}

func (c *jsonCodec) Name() string                  { return "json" }
func (c *jsonCodec) Marshal(msg any) ([]byte, error) { return json.Marshal(msg) }
func (c *jsonCodec) Unmarshal(data []byte, msg any) error {
	if len(data) == 0 {
		return nil
	}
	return json.Unmarshal(data, msg)
}

func (s *Service) Mount(r chi.Router) {
	const prefix = "/intelligence.v1.IntelligenceService"
	codecOpt := connect.WithCodec(&jsonCodec{})

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	})

	startedAt := time.Now()
	r.Get("/metrics", func(w http.ResponseWriter, r *http.Request) {
		var totalDocs, activeSources, activeOpps, crawls24h, failed24h int64
		if s.pool != nil {
			_ = s.pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM research_reports`).Scan(&totalDocs)
			_ = s.pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM sources WHERE is_active = TRUE`).Scan(&activeSources)
			_ = s.pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM opportunity_scores WHERE status = 'active'`).Scan(&activeOpps)
			_ = s.pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM crawl_history WHERE started_at >= NOW() - INTERVAL '24 hours'`).Scan(&crawls24h)
			_ = s.pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM crawl_history WHERE started_at >= NOW() - INTERVAL '24 hours' AND status IN ('failed','rate_limited','forbidden')`).Scan(&failed24h)
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"uptime_seconds":        int64(time.Since(startedAt).Seconds()),
			"total_documents":       totalDocs,
			"active_sources":        activeSources,
			"active_opportunities":  activeOpps,
			"crawls_last_24h":       crawls24h,
			"failed_crawls_last_24h": failed24h,
		})
	})

	r.Handle(prefix+"/Register", connect.NewUnaryHandler(prefix+"/Register", s.Register, codecOpt))
	r.Handle(prefix+"/Login", connect.NewUnaryHandler(prefix+"/Login", s.Login, codecOpt))

	r.Group(func(pr chi.Router) {
		pr.Use(s.authMiddleware)
		pr.Handle(prefix+"/Me", connect.NewUnaryHandler(prefix+"/Me", s.Me, codecOpt))
		pr.Handle(prefix+"/GetOverview", connect.NewUnaryHandler(prefix+"/GetOverview", s.GetOverview, codecOpt))
		pr.Handle(prefix+"/ListDocuments", connect.NewUnaryHandler(prefix+"/ListDocuments", s.ListDocuments, codecOpt))
		pr.Handle(prefix+"/ListPainPoints", connect.NewUnaryHandler(prefix+"/ListPainPoints", s.ListPainPoints, codecOpt))
		pr.Handle(prefix+"/ListOpportunities", connect.NewUnaryHandler(prefix+"/ListOpportunities", s.ListOpportunities, codecOpt))
		pr.Handle(prefix+"/GetOpportunityDetail", connect.NewUnaryHandler(prefix+"/GetOpportunityDetail", s.GetOpportunityDetail, codecOpt))
		pr.Handle(prefix+"/GetCrossSourceGraph", connect.NewUnaryHandler(prefix+"/GetCrossSourceGraph", s.GetCrossSourceGraph, codecOpt))
		pr.Handle(prefix+"/ListSources", connect.NewUnaryHandler(prefix+"/ListSources", s.ListSources, codecOpt))
		pr.Handle(prefix+"/GetWeeklyDigest", connect.NewUnaryHandler(prefix+"/GetWeeklyDigest", s.GetWeeklyDigest, codecOpt))
		pr.Handle(prefix+"/TriggerCrawl", connect.NewUnaryHandler(prefix+"/TriggerCrawl", s.TriggerCrawl, codecOpt))
	})
}

type GetOverviewRequest struct {
	Industry string `json:"industry"`
}

type OverviewKPIs struct {
	TotalDocuments      int64   `json:"total_documents"`
	ActiveSources       int64   `json:"active_sources"`
	RegulatoryAlerts    int64   `json:"regulatory_alerts"`
	ActiveOpportunities int64   `json:"active_opportunities"`
	AvgOpportunityScore float64 `json:"avg_opportunity_score"`
}

type MonthlyTrendPoint struct {
	Month    string `json:"month"`
	Industry string `json:"industry"`
	Count    int64  `json:"count"`
}

type HeatmapCell struct {
	Industry  string `json:"industry"`
	Month     string `json:"month"`
	Intensity int64  `json:"intensity"`
}

type DocumentItem struct {
	ID          int64  `json:"id"`
	SourceName  string `json:"source_name"`
	SourceType  string `json:"source_type"`
	Title       string `json:"title"`
	URL         string `json:"url"`
	PublishedAt string `json:"published_at"`
	Industry    string `json:"industry"`
	DocType     string `json:"doc_type"`
	Status      string `json:"status"`
	Snippet     string `json:"snippet"`
}

type CategoryCount struct {
	Name  string `json:"name"`
	Count int64  `json:"count"`
}

type GetOverviewResponse struct {
	KPIs              OverviewKPIs        `json:"kpis"`
	Trends            []MonthlyTrendPoint `json:"trends"`
	Heatmap           []HeatmapCell       `json:"heatmap"`
	RecentDocuments   []DocumentItem      `json:"recent_documents"`
	SourceBreakdown   []CategoryCount     `json:"source_breakdown"`
	IndustryBreakdown []CategoryCount     `json:"industry_breakdown"`
}

func (s *Service) GetOverview(ctx context.Context, req *connect.Request[GetOverviewRequest]) (*connect.Response[GetOverviewResponse], error) {
	resp := &GetOverviewResponse{
		Trends:            []MonthlyTrendPoint{},
		Heatmap:           []HeatmapCell{},
		RecentDocuments:   []DocumentItem{},
		SourceBreakdown:   []CategoryCount{},
		IndustryBreakdown: []CategoryCount{},
	}

	_ = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM research_reports`).Scan(&resp.KPIs.TotalDocuments)
	_ = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM sources WHERE is_active = TRUE`).Scan(&resp.KPIs.ActiveSources)
	_ = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM research_analysis WHERE urgency_level = 'critical' OR regulatory_trigger <> ''`).Scan(&resp.KPIs.RegulatoryAlerts)
	_ = s.pool.QueryRow(ctx, `SELECT COUNT(*), COALESCE(AVG(opportunity_score), 0) FROM opportunity_scores WHERE status = 'active'`).Scan(&resp.KPIs.ActiveOpportunities, &resp.KPIs.AvgOpportunityScore)

	trendRows, err := s.pool.Query(ctx, `
		SELECT TO_CHAR(DATE_TRUNC('month', published_at), 'Mon YY') AS m,
		       industry,
		       COUNT(*)
		FROM research_reports
		WHERE published_at >= NOW() - INTERVAL '12 months'
		GROUP BY DATE_TRUNC('month', published_at), m, industry
		ORDER BY DATE_TRUNC('month', published_at) ASC`)
	if err == nil {
		defer trendRows.Close()
		for trendRows.Next() {
			var tp MonthlyTrendPoint
			if err := trendRows.Scan(&tp.Month, &tp.Industry, &tp.Count); err == nil {
				resp.Trends = append(resp.Trends, tp)
				resp.Heatmap = append(resp.Heatmap, HeatmapCell{
					Industry:  tp.Industry,
					Month:     tp.Month,
					Intensity: tp.Count,
				})
			}
		}
	}

	docRows, err := s.pool.Query(ctx, `
		SELECT r.id, s.name, s.source_type, r.title, r.url, r.published_at, r.industry, r.doc_type, r.status,
		       LEFT(COALESCE(r.extracted_text, ''), 600)
		FROM research_reports r
		JOIN sources s ON s.id = r.source_id
		ORDER BY r.published_at DESC
		LIMIT 12`)
	if err == nil {
		defer docRows.Close()
		for docRows.Next() {
			var d DocumentItem
			var pub time.Time
			if err := docRows.Scan(&d.ID, &d.SourceName, &d.SourceType, &d.Title, &d.URL, &pub, &d.Industry, &d.DocType, &d.Status, &d.Snippet); err == nil {
				d.PublishedAt = pub.Format("2006-01-02")
				resp.RecentDocuments = append(resp.RecentDocuments, d)
			}
		}
	}

	srcRows, err := s.pool.Query(ctx, `
		SELECT s.name, COUNT(r.id)
		FROM sources s
		LEFT JOIN research_reports r ON r.source_id = s.id
		GROUP BY s.name
		ORDER BY COUNT(r.id) DESC`)
	if err == nil {
		defer srcRows.Close()
		for srcRows.Next() {
			var c CategoryCount
			if err := srcRows.Scan(&c.Name, &c.Count); err == nil {
				resp.SourceBreakdown = append(resp.SourceBreakdown, c)
			}
		}
	}

	indRows, err := s.pool.Query(ctx, `
		SELECT industry, COUNT(*)
		FROM research_reports
		GROUP BY industry
		ORDER BY COUNT(*) DESC
		LIMIT 6`)
	if err == nil {
		defer indRows.Close()
		for indRows.Next() {
			var c CategoryCount
			if err := indRows.Scan(&c.Name, &c.Count); err == nil {
				resp.IndustryBreakdown = append(resp.IndustryBreakdown, c)
			}
		}
	}

	return connect.NewResponse(resp), nil
}

type ListDocumentsRequest struct {
	Search     string `json:"search"`
	SourceType string `json:"source_type"`
	Industry   string `json:"industry"`
	Limit      int32  `json:"limit"`
	Offset     int32  `json:"offset"`
}

type ListDocumentsResponse struct {
	Documents []DocumentItem `json:"documents"`
}

func (s *Service) ListDocuments(ctx context.Context, req *connect.Request[ListDocumentsRequest]) (*connect.Response[ListDocumentsResponse], error) {
	limit := req.Msg.Limit
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	offset := req.Msg.Offset
	if offset < 0 {
		offset = 0
	}
	search := "%" + strings.TrimSpace(req.Msg.Search) + "%"

	rows, err := s.pool.Query(ctx, `
		SELECT r.id, s.name, s.source_type, r.title, r.url, r.published_at, r.industry, r.doc_type, r.status,
		       LEFT(COALESCE(r.extracted_text, ''), 600)
		FROM research_reports r
		JOIN sources s ON s.id = r.source_id
		WHERE ($1 = '%%' OR LOWER(r.title) LIKE LOWER($1) OR LOWER(s.name) LIKE LOWER($1))
		  AND ($2 = '' OR s.source_type = $2)
		  AND ($3 = '' OR LOWER(r.industry) = LOWER($3))
		ORDER BY r.published_at DESC
		LIMIT $4 OFFSET $5`, search, req.Msg.SourceType, req.Msg.Industry, limit, offset)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	defer rows.Close()

	out := &ListDocumentsResponse{Documents: []DocumentItem{}}
	for rows.Next() {
		var d DocumentItem
		var pub time.Time
		if err := rows.Scan(&d.ID, &d.SourceName, &d.SourceType, &d.Title, &d.URL, &pub, &d.Industry, &d.DocType, &d.Status, &d.Snippet); err == nil {
			d.PublishedAt = pub.Format("2006-01-02")
			out.Documents = append(out.Documents, d)
		}
	}
	return connect.NewResponse(out), nil
}

type ListPainPointsRequest struct {
	Industry     string `json:"industry"`
	UrgencyLevel string `json:"urgency_level"`
	Search       string `json:"search"`
}

type PainPointItem struct {
	ID                     int64  `json:"id"`
	DocumentID             int64  `json:"document_id"`
	SourceName             string `json:"source_name"`
	DocumentTitle          string `json:"document_title"`
	DocumentURL            string `json:"document_url"`
	Industry               string `json:"industry"`
	BuyerPersona           string `json:"buyer_persona"`
	PainPoint              string `json:"pain_point"`
	CostCenter             string `json:"cost_center"`
	HardStat               string `json:"hard_stat"`
	RegulatoryTrigger      string `json:"regulatory_trigger"`
	RegulatoryJurisdiction string `json:"regulatory_jurisdiction"`
	RegulatoryDeadline     string `json:"regulatory_deadline"`
	UrgencyLevel           string `json:"urgency_level"`
	EvidenceQuote          string   `json:"evidence_quote"`
	PageSection            string   `json:"page_section"`
	ClaimType              string   `json:"claim_type"`
	ActiveOrganizations    []string `json:"active_organizations"`
	CreatedAt              string   `json:"created_at"`
}

type CostCenterStat struct {
	CostCenter    string  `json:"cost_center"`
	CurrentCount  int64   `json:"current_count"`
	PreviousCount int64   `json:"previous_count"`
	GrowthPct     float64 `json:"growth_pct"`
	CriticalCount int64   `json:"critical_count"`
	WatchCount    int64   `json:"watch_count"`
	LowCount      int64   `json:"low_count"`
}

type ListPainPointsResponse struct {
	PainPoints      []PainPointItem  `json:"pain_points"`
	CostCenterStats []CostCenterStat `json:"cost_center_stats"`
}

func (s *Service) ListPainPoints(ctx context.Context, req *connect.Request[ListPainPointsRequest]) (*connect.Response[ListPainPointsResponse], error) {
	search := "%" + strings.TrimSpace(req.Msg.Search) + "%"
	rows, err := s.pool.Query(ctx, `
		SELECT a.id, a.report_id, s.name, r.title, r.url, a.industry, a.buyer_persona,
		       a.pain_point, a.cost_center, COALESCE(a.hard_stat, ''), COALESCE(a.regulatory_trigger, ''),
		       COALESCE(a.regulatory_jurisdiction, ''), COALESCE(TO_CHAR(a.regulatory_deadline, 'YYYY-MM-DD'), ''),
		       a.urgency_level, a.evidence_quote, COALESCE(a.page_section, ''), a.claim_type, COALESCE(a.active_organizations, '{}'), a.created_at
		FROM research_analysis a
		JOIN research_reports r ON r.id = a.report_id
		JOIN sources s ON s.id = r.source_id
		WHERE ($1 = '%%' OR LOWER(a.pain_point) LIKE LOWER($1) OR LOWER(a.cost_center) LIKE LOWER($1))
		  AND ($2 = '' OR LOWER(a.industry) = LOWER($2))
		  AND ($3 = '' OR a.urgency_level = $3)
		ORDER BY a.created_at DESC
		LIMIT 100`, search, req.Msg.Industry, req.Msg.UrgencyLevel)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	defer rows.Close()

	resp := &ListPainPointsResponse{
		PainPoints:      []PainPointItem{},
		CostCenterStats: []CostCenterStat{},
	}
	for rows.Next() {
		var p PainPointItem
		var created time.Time
		if err := rows.Scan(
			&p.ID, &p.DocumentID, &p.SourceName, &p.DocumentTitle, &p.DocumentURL, &p.Industry, &p.BuyerPersona,
			&p.PainPoint, &p.CostCenter, &p.HardStat, &p.RegulatoryTrigger,
			&p.RegulatoryJurisdiction, &p.RegulatoryDeadline,
			&p.UrgencyLevel, &p.EvidenceQuote, &p.PageSection, &p.ClaimType, &p.ActiveOrganizations, &created,
		); err == nil {
			p.CreatedAt = created.Format("2006-01-02")
			resp.PainPoints = append(resp.PainPoints, p)
		}
	}

	statRows, err := s.pool.Query(ctx, `
		SELECT cost_center,
		       COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') AS cur_cnt,
		       COUNT(*) FILTER (WHERE created_at < NOW() - INTERVAL '30 days' AND created_at >= NOW() - INTERVAL '60 days') AS prev_cnt,
		       COUNT(*) FILTER (WHERE urgency_level = 'critical') AS crit_cnt,
		       COUNT(*) FILTER (WHERE urgency_level = 'watch') AS watch_cnt,
		       COUNT(*) FILTER (WHERE urgency_level = 'low') AS low_cnt
		FROM research_analysis
		GROUP BY cost_center
		ORDER BY cur_cnt DESC, crit_cnt DESC
		LIMIT 8`)
	if err == nil {
		defer statRows.Close()
		for statRows.Next() {
			var st CostCenterStat
			if err := statRows.Scan(&st.CostCenter, &st.CurrentCount, &st.PreviousCount, &st.CriticalCount, &st.WatchCount, &st.LowCount); err == nil {
				if st.PreviousCount > 0 {
					st.GrowthPct = float64(st.CurrentCount-st.PreviousCount) / float64(st.PreviousCount) * 100.0
				} else if st.CurrentCount > 0 {
					st.GrowthPct = 100.0
				}
				resp.CostCenterStats = append(resp.CostCenterStats, st)
			}
		}
	}

	return connect.NewResponse(resp), nil
}

type ListOpportunitiesRequest struct {
	Industry string  `json:"industry"`
	MinScore float64 `json:"min_score"`
}

type OpportunityItem struct {
	ID                 int64           `json:"id"`
	Title              string          `json:"title"`
	Summary            string          `json:"summary"`
	BottomLine         string          `json:"bottom_line"`
	Industry           string          `json:"industry"`
	TargetCustomer     string          `json:"target_customer"`
	PotentialSolution  string          `json:"potential_solution"`
	BusinessModel      string          `json:"business_model"`
	MarketSizeNote     string          `json:"market_size_note"`
	CompetitionGapNote string          `json:"competition_gap_note"`
	BlindSpots         []string        `json:"blind_spots"`
	Factors            scoring.Factors `json:"factors"`
	OpportunityScore   float64         `json:"opportunity_score"`
	EvidenceConfidence string          `json:"evidence_confidence"`
	SourceCount        int32           `json:"source_count"`
	Status             string          `json:"status"`
	UpdatedAt          string          `json:"updated_at"`
}

type ListOpportunitiesResponse struct {
	Opportunities []OpportunityItem `json:"opportunities"`
}

func (s *Service) ListOpportunities(ctx context.Context, req *connect.Request[ListOpportunitiesRequest]) (*connect.Response[ListOpportunitiesResponse], error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, title, summary, bottom_line, industry, target_customer, potential_solution, business_model,
		       COALESCE(market_size_note, ''), COALESCE(competition_gap_note, ''), blind_spots,
		       r1_pain_severity, r2_market_demand, r3_willingness_to_pay, r4_regulatory_urgency, r5_competition_gap, r6_feasibility,
		       opportunity_score, evidence_confidence, source_count, status, updated_at
		FROM opportunity_scores
		WHERE ($1 = '' OR LOWER(industry) = LOWER($1))
		  AND opportunity_score >= $2
		ORDER BY opportunity_score DESC, source_count DESC
		LIMIT 50`, req.Msg.Industry, req.Msg.MinScore)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	defer rows.Close()

	out := &ListOpportunitiesResponse{Opportunities: []OpportunityItem{}}
	for rows.Next() {
		var o OpportunityItem
		var upd time.Time
		if err := rows.Scan(
			&o.ID, &o.Title, &o.Summary, &o.BottomLine, &o.Industry, &o.TargetCustomer, &o.PotentialSolution, &o.BusinessModel,
			&o.MarketSizeNote, &o.CompetitionGapNote, &o.BlindSpots,
			&o.Factors.R1PainSeverity, &o.Factors.R2MarketDemand, &o.Factors.R3WillingnessToPay,
			&o.Factors.R4RegulatoryUrgency, &o.Factors.R5CompetitionGap, &o.Factors.R6Feasibility,
			&o.OpportunityScore, &o.EvidenceConfidence, &o.SourceCount, &o.Status, &upd,
		); err == nil {
			o.UpdatedAt = upd.Format("2006-01-02")
			out.Opportunities = append(out.Opportunities, o)
		}
	}
	return connect.NewResponse(out), nil
}

type GetOpportunityDetailRequest struct {
	ID int64 `json:"id"`
}

type GetOpportunityDetailResponse struct {
	Opportunity OpportunityItem `json:"opportunity"`
	Evidence    []PainPointItem `json:"evidence"`
}

func (s *Service) GetOpportunityDetail(ctx context.Context, req *connect.Request[GetOpportunityDetailRequest]) (*connect.Response[GetOpportunityDetailResponse], error) {
	var o OpportunityItem
	var upd time.Time
	err := s.pool.QueryRow(ctx, `
		SELECT id, title, summary, bottom_line, industry, target_customer, potential_solution, business_model,
		       COALESCE(market_size_note, ''), COALESCE(competition_gap_note, ''), blind_spots,
		       r1_pain_severity, r2_market_demand, r3_willingness_to_pay, r4_regulatory_urgency, r5_competition_gap, r6_feasibility,
		       opportunity_score, evidence_confidence, source_count, status, updated_at
		FROM opportunity_scores
		WHERE id = $1`, req.Msg.ID).Scan(
		&o.ID, &o.Title, &o.Summary, &o.BottomLine, &o.Industry, &o.TargetCustomer, &o.PotentialSolution, &o.BusinessModel,
		&o.MarketSizeNote, &o.CompetitionGapNote, &o.BlindSpots,
		&o.Factors.R1PainSeverity, &o.Factors.R2MarketDemand, &o.Factors.R3WillingnessToPay,
		&o.Factors.R4RegulatoryUrgency, &o.Factors.R5CompetitionGap, &o.Factors.R6Feasibility,
		&o.OpportunityScore, &o.EvidenceConfidence, &o.SourceCount, &o.Status, &upd,
	)
	if err != nil {
		return nil, connect.NewError(connect.CodeNotFound, err)
	}
	o.UpdatedAt = upd.Format("2006-01-02")

	evRows, err := s.pool.Query(ctx, `
		SELECT a.id, a.report_id, s.name, r.title, r.url, a.industry, a.buyer_persona,
		       a.pain_point, a.cost_center, COALESCE(a.hard_stat, ''), COALESCE(a.regulatory_trigger, ''),
		       COALESCE(a.regulatory_jurisdiction, ''), COALESCE(TO_CHAR(a.regulatory_deadline, 'YYYY-MM-DD'), ''),
		       a.urgency_level, a.evidence_quote, COALESCE(a.page_section, ''), a.claim_type, COALESCE(a.active_organizations, '{}'), a.created_at
		FROM research_analysis a
		JOIN opportunity_signals os ON os.analysis_id = a.id
		JOIN research_reports r ON r.id = a.report_id
		JOIN sources s ON s.id = r.source_id
		WHERE os.opportunity_id = $1
		ORDER BY a.created_at DESC`, o.ID)

	ev := []PainPointItem{}
	if err == nil {
		defer evRows.Close()
		for evRows.Next() {
			var p PainPointItem
			var created time.Time
			if err := evRows.Scan(
				&p.ID, &p.DocumentID, &p.SourceName, &p.DocumentTitle, &p.DocumentURL, &p.Industry, &p.BuyerPersona,
				&p.PainPoint, &p.CostCenter, &p.HardStat, &p.RegulatoryTrigger,
				&p.RegulatoryJurisdiction, &p.RegulatoryDeadline,
				&p.UrgencyLevel, &p.EvidenceQuote, &p.PageSection, &p.ClaimType, &p.ActiveOrganizations, &created,
			); err == nil {
				p.CreatedAt = created.Format("2006-01-02")
				ev = append(ev, p)
			}
		}
	}

	return connect.NewResponse(&GetOpportunityDetailResponse{
		Opportunity: o,
		Evidence:    ev,
	}), nil
}

type GraphNode struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"` // source | pain_point | opportunity
}

type GraphLink struct {
	Source string `json:"source"`
	Target string `json:"target"`
}

type GetCrossSourceGraphRequest struct{}

type GetCrossSourceGraphResponse struct {
	Nodes []GraphNode `json:"nodes"`
	Links []GraphLink `json:"links"`
}

func (s *Service) GetCrossSourceGraph(ctx context.Context, _ *connect.Request[GetCrossSourceGraphRequest]) (*connect.Response[GetCrossSourceGraphResponse], error) {
	resp := &GetCrossSourceGraphResponse{Nodes: []GraphNode{}, Links: []GraphLink{}}
	seen := map[string]bool{}
	addNode := func(id, name, cat string) {
		if !seen[id] {
			seen[id] = true
			resp.Nodes = append(resp.Nodes, GraphNode{ID: id, Name: name, Category: cat})
		}
	}

	rows, err := s.pool.Query(ctx, `
		SELECT s.id, s.name, a.id, a.cost_center, o.id, o.title
		FROM opportunity_signals os
		JOIN opportunity_scores o ON o.id = os.opportunity_id
		JOIN research_analysis a ON a.id = os.analysis_id
		JOIN research_reports r ON r.id = a.report_id
		JOIN sources s ON s.id = r.source_id
		LIMIT 60`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var sID, aID, oID int64
			var sName, costCenter, oTitle string
			if err := rows.Scan(&sID, &sName, &aID, &costCenter, &oID, &oTitle); err == nil {
				sn := "src:" + sName
				an := "pp:" + costCenter
				on := "opp:" + oTitle
				addNode(sn, sName, "source")
				addNode(an, costCenter, "pain_point")
				addNode(on, oTitle, "opportunity")
				resp.Links = append(resp.Links, GraphLink{Source: sn, Target: an}, GraphLink{Source: an, Target: on})
			}
		}
	}
	return connect.NewResponse(resp), nil
}

type TriggerCrawlRequest struct {
	Force bool `json:"force"`
}

type TriggerCrawlResponse struct {
	Status         string `json:"status"`
	SourcesChecked int32  `json:"sources_checked"`
	NewDocuments   int32  `json:"new_documents"`
	NewPainPoints  int32  `json:"new_pain_points"`
	Message        string `json:"message"`
}

type UserDTO struct {
	ID    int64  `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
	Role  string `json:"role"`
}

type RegisterRequest struct {
	Email    string `json:"email"`
	Name     string `json:"name"`
	Password string `json:"password"`
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type AuthResponse struct {
	Token string  `json:"token"`
	User  UserDTO `json:"user"`
}

type MeRequest struct{}

type MeResponse struct {
	User UserDTO `json:"user"`
}

func (s *Service) Register(ctx context.Context, req *connect.Request[RegisterRequest]) (*connect.Response[AuthResponse], error) {
	email := strings.ToLower(strings.TrimSpace(req.Msg.Email))
	name := strings.TrimSpace(req.Msg.Name)
	password := req.Msg.Password
	if !strings.Contains(email, "@") || len(name) < 2 || len(password) < 8 {
		return nil, connect.NewError(connect.CodeInvalidArgument, context.Canceled)
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}

	var userCount int64
	_ = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM users`).Scan(&userCount)
	role := "member"
	if userCount == 0 {
		role = "admin"
	}

	var id int64
	err = s.pool.QueryRow(ctx, `
		INSERT INTO users (email, name, password_hash, role)
		VALUES ($1, $2, $3, $4)
		RETURNING id`, email, name, hash, role).Scan(&id)
	if err != nil {
		return nil, connect.NewError(connect.CodeAlreadyExists, err)
	}

	tok, err := auth.SignToken(s.jwtSecret, auth.Claims{UserID: id, Email: email, Name: name, Role: role}, 7*24*time.Hour)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	return connect.NewResponse(&AuthResponse{
		Token: tok,
		User:  UserDTO{ID: id, Email: email, Name: name, Role: role},
	}), nil
}

func (s *Service) Login(ctx context.Context, req *connect.Request[LoginRequest]) (*connect.Response[AuthResponse], error) {
	email := strings.ToLower(strings.TrimSpace(req.Msg.Email))
	var u UserDTO
	var hash string
	err := s.pool.QueryRow(ctx, `SELECT id, email, name, role, password_hash FROM users WHERE email = $1`, email).Scan(
		&u.ID, &u.Email, &u.Name, &u.Role, &hash,
	)
	if err != nil || !auth.CheckPassword(hash, req.Msg.Password) {
		return nil, connect.NewError(connect.CodeUnauthenticated, context.Canceled)
	}

	tok, err := auth.SignToken(s.jwtSecret, auth.Claims{UserID: u.ID, Email: u.Email, Name: u.Name, Role: u.Role}, 7*24*time.Hour)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	return connect.NewResponse(&AuthResponse{Token: tok, User: u}), nil
}

func (s *Service) Me(ctx context.Context, _ *connect.Request[MeRequest]) (*connect.Response[MeResponse], error) {
	claims, ok := ctx.Value(claimsContextKey).(*auth.Claims)
	if !ok || claims == nil {
		return nil, connect.NewError(connect.CodeUnauthenticated, context.Canceled)
	}
	return connect.NewResponse(&MeResponse{
		User: UserDTO{ID: claims.UserID, Email: claims.Email, Name: claims.Name, Role: claims.Role},
	}), nil
}

type SourceStatusItem struct {
	ID                 int64  `json:"id"`
	Name               string `json:"name"`
	SourceType         string `json:"source_type"`
	FetchMode          string `json:"fetch_mode"`
	Domain             string `json:"domain"`
	CrawlIntervalHours int    `json:"crawl_interval_hours"`
	CrawlDelaySeconds  int    `json:"crawl_delay_seconds"`
	LastCrawledAt      string `json:"last_crawled_at"`
	LastStatus         string `json:"last_status"`
	LastHTTPStatus     int    `json:"last_http_status"`
	LastError          string `json:"last_error"`
	BlockedReason      string `json:"blocked_reason"`
}

type ListSourcesRequest struct{}

type ListSourcesResponse struct {
	Sources []SourceStatusItem `json:"sources"`
}

type GetWeeklyDigestRequest struct{}

type GetWeeklyDigestResponse struct {
	GeneratedAt       string            `json:"generated_at"`
	Markdown          string            `json:"markdown"`
	TopOpportunities  []OpportunityItem `json:"top_opportunities"`
	CriticalAlerts    []PainPointItem   `json:"critical_alerts"`
}

func (s *Service) GetWeeklyDigest(ctx context.Context, _ *connect.Request[GetWeeklyDigestRequest]) (*connect.Response[GetWeeklyDigestResponse], error) {
	oppResp, err := s.ListOpportunities(ctx, connect.NewRequest(&ListOpportunitiesRequest{MinScore: 0}))
	if err != nil {
		return nil, err
	}
	ppResp, err := s.ListPainPoints(ctx, connect.NewRequest(&ListPainPointsRequest{UrgencyLevel: "critical"}))
	if err != nil {
		return nil, err
	}

	topOpps := oppResp.Msg.Opportunities
	if len(topOpps) > 10 {
		topOpps = topOpps[:10]
	}
	alerts := ppResp.Msg.PainPoints
	if len(alerts) > 10 {
		alerts = alerts[:10]
	}

	var md strings.Builder
	md.WriteString("# Weekly Research & Opportunity Digest\n")
	md.WriteString("Generated: " + time.Now().Format("2006-01-02 15:04") + "\n\n")
	md.WriteString("## Top Emerging Opportunities\n")
	if len(topOpps) == 0 {
		md.WriteString("- No scored opportunities yet.\n")
	} else {
		for i, o := range topOpps {
			md.WriteString("- **" + o.Title + "** (Score: " +
				strings.TrimRight(strings.TrimRight(
					func(v float64) string { return jsonNumber(v) }(o.OpportunityScore), "0"), ".") +
				"/100 | " + o.Industry + ")\n")
			md.WriteString("  - Buyer: " + o.TargetCustomer + "\n")
			md.WriteString("  - Bottom Line: " + o.BottomLine + "\n")
			_ = i
		}
	}

	md.WriteString("\n## Critical Regulatory & Pain Signals\n")
	if len(alerts) == 0 {
		md.WriteString("- No critical alerts recorded.\n")
	} else {
		for _, a := range alerts {
			md.WriteString("- **" + a.PainPoint + "** (" + a.SourceName + ")\n")
			if a.RegulatoryTrigger != "" {
				md.WriteString("  - Trigger: " + a.RegulatoryTrigger + "\n")
			}
			md.WriteString("  - Source: " + a.DocumentURL + "\n")
		}
	}

	return connect.NewResponse(&GetWeeklyDigestResponse{
		GeneratedAt:      time.Now().Format(time.RFC3339),
		Markdown:         md.String(),
		TopOpportunities: topOpps,
		CriticalAlerts:   alerts,
	}), nil
}

func jsonNumber(v float64) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func (s *Service) ListSources(ctx context.Context, _ *connect.Request[ListSourcesRequest]) (*connect.Response[ListSourcesResponse], error) {
	rows, err := s.pool.Query(ctx, `
		SELECT s.id, s.name, s.source_type, s.fetch_mode, s.domain, s.crawl_interval_hours,
		       COALESCE(p.crawl_delay_seconds, 12),
		       COALESCE(TO_CHAR(s.last_crawled_at, 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(ch.status, 'pending'),
		       COALESCE(ch.http_status, 0),
		       COALESCE(ch.error_message, ''),
		       COALESCE(p.blocked_reason, '')
		FROM sources s
		LEFT JOIN source_policies p ON p.source_id = s.id
		LEFT JOIN LATERAL (
			SELECT status, http_status, error_message
			FROM crawl_history
			WHERE source_id = s.id
			ORDER BY started_at DESC
			LIMIT 1
		) ch ON TRUE
		WHERE s.is_active = TRUE
		ORDER BY s.id ASC`)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	defer rows.Close()

	out := &ListSourcesResponse{Sources: []SourceStatusItem{}}
	for rows.Next() {
		var it SourceStatusItem
		if err := rows.Scan(
			&it.ID, &it.Name, &it.SourceType, &it.FetchMode, &it.Domain, &it.CrawlIntervalHours,
			&it.CrawlDelaySeconds, &it.LastCrawledAt, &it.LastStatus, &it.LastHTTPStatus,
			&it.LastError, &it.BlockedReason,
		); err == nil {
			out.Sources = append(out.Sources, it)
		}
	}
	return connect.NewResponse(out), nil
}

func (s *Service) TriggerCrawl(ctx context.Context, req *connect.Request[TriggerCrawlRequest]) (*connect.Response[TriggerCrawlResponse], error) {
	claims, ok := ctx.Value(claimsContextKey).(*auth.Claims)
	if !ok || claims == nil || claims.Role != "admin" {
		return nil, connect.NewError(connect.CodePermissionDenied, context.Canceled)
	}
	if !s.collector.TryLockRun() {
		return connect.NewResponse(&TriggerCrawlResponse{
			Status:  "already_running",
			Message: "Crawl already in progress",
		}), nil
	}
	s.collector.UnlockRun()

	// Run asynchronously so the HTTP client/proxy does not time out during 12-15s/req polite crawls.
	go func(force bool) {
		bgCtx, cancel := context.WithTimeout(context.Background(), 20*time.Minute)
		defer cancel()
		_, _ = s.collector.RunDueSources(bgCtx, force)
	}(req.Msg.Force)

	return connect.NewResponse(&TriggerCrawlResponse{
		Status:  "started",
		Message: "Polite crawl started in background. Refresh Sources in a moment to view progress.",
	}), nil
}
