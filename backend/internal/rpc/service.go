package rpc

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"connectrpc.com/connect"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"research-intel/backend/internal/collector"
	"research-intel/backend/internal/scoring"
)

type Service struct {
	pool      *pgxpool.Pool
	collector *collector.Collector
}

func NewService(pool *pgxpool.Pool, col *collector.Collector) *Service {
	return &Service{pool: pool, collector: col}
}

func (s *Service) Mount(r chi.Router) {
	const prefix = "/intelligence.v1.IntelligenceService"

	r.Handle(prefix+"/GetOverview", connect.NewUnaryHandler(prefix+"/GetOverview", s.GetOverview))
	r.Handle(prefix+"/ListDocuments", connect.NewUnaryHandler(prefix+"/ListDocuments", s.ListDocuments))
	r.Handle(prefix+"/ListPainPoints", connect.NewUnaryHandler(prefix+"/ListPainPoints", s.ListPainPoints))
	r.Handle(prefix+"/ListOpportunities", connect.NewUnaryHandler(prefix+"/ListOpportunities", s.ListOpportunities))
	r.Handle(prefix+"/GetOpportunityDetail", connect.NewUnaryHandler(prefix+"/GetOpportunityDetail", s.GetOpportunityDetail))
	r.Handle(prefix+"/TriggerCrawl", connect.NewUnaryHandler(prefix+"/TriggerCrawl", s.TriggerCrawl))

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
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
}

type GetOverviewResponse struct {
	KPIs            OverviewKPIs        `json:"kpis"`
	Trends          []MonthlyTrendPoint `json:"trends"`
	Heatmap         []HeatmapCell       `json:"heatmap"`
	RecentDocuments []DocumentItem      `json:"recent_documents"`
}

func (s *Service) GetOverview(ctx context.Context, req *connect.Request[GetOverviewRequest]) (*connect.Response[GetOverviewResponse], error) {
	resp := &GetOverviewResponse{
		Trends:          []MonthlyTrendPoint{},
		Heatmap:         []HeatmapCell{},
		RecentDocuments: []DocumentItem{},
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
		SELECT r.id, s.name, s.source_type, r.title, r.url, r.published_at, r.industry, r.doc_type, r.status
		FROM research_reports r
		JOIN sources s ON s.id = r.source_id
		ORDER BY r.published_at DESC
		LIMIT 12`)
	if err == nil {
		defer docRows.Close()
		for docRows.Next() {
			var d DocumentItem
			var pub time.Time
			if err := docRows.Scan(&d.ID, &d.SourceName, &d.SourceType, &d.Title, &d.URL, &pub, &d.Industry, &d.DocType, &d.Status); err == nil {
				d.PublishedAt = pub.Format("2006-01-02")
				resp.RecentDocuments = append(resp.RecentDocuments, d)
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
}

type ListDocumentsResponse struct {
	Documents []DocumentItem `json:"documents"`
}

func (s *Service) ListDocuments(ctx context.Context, req *connect.Request[ListDocumentsRequest]) (*connect.Response[ListDocumentsResponse], error) {
	limit := req.Msg.Limit
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	search := "%" + strings.TrimSpace(req.Msg.Search) + "%"

	rows, err := s.pool.Query(ctx, `
		SELECT r.id, s.name, s.source_type, r.title, r.url, r.published_at, r.industry, r.doc_type, r.status
		FROM research_reports r
		JOIN sources s ON s.id = r.source_id
		WHERE ($1 = '%%' OR LOWER(r.title) LIKE LOWER($1) OR LOWER(s.name) LIKE LOWER($1))
		  AND ($2 = '' OR s.source_type = $2)
		  AND ($3 = '' OR LOWER(r.industry) = LOWER($3))
		ORDER BY r.published_at DESC
		LIMIT $4`, search, req.Msg.SourceType, req.Msg.Industry, limit)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	defer rows.Close()

	out := &ListDocumentsResponse{Documents: []DocumentItem{}}
	for rows.Next() {
		var d DocumentItem
		var pub time.Time
		if err := rows.Scan(&d.ID, &d.SourceName, &d.SourceType, &d.Title, &d.URL, &pub, &d.Industry, &d.DocType, &d.Status); err == nil {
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
	EvidenceQuote          string `json:"evidence_quote"`
	PageSection            string `json:"page_section"`
	ClaimType              string `json:"claim_type"`
	CreatedAt              string `json:"created_at"`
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
		       a.urgency_level, a.evidence_quote, COALESCE(a.page_section, ''), a.claim_type, a.created_at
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
			&p.UrgencyLevel, &p.EvidenceQuote, &p.PageSection, &p.ClaimType, &created,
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
		       a.urgency_level, a.evidence_quote, COALESCE(a.page_section, ''), a.claim_type, a.created_at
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
				&p.UrgencyLevel, &p.EvidenceQuote, &p.PageSection, &p.ClaimType, &created,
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

func (s *Service) TriggerCrawl(ctx context.Context, req *connect.Request[TriggerCrawlRequest]) (*connect.Response[TriggerCrawlResponse], error) {
	summary, err := s.collector.RunDueSources(ctx, req.Msg.Force)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	msg := "Crawl completed politely"
	if summary.SkippedReason != "" {
		msg = summary.SkippedReason
	}
	return connect.NewResponse(&TriggerCrawlResponse{
		Status:         "ok",
		SourcesChecked: int32(summary.SourcesChecked),
		NewDocuments:   int32(summary.NewDocuments),
		NewPainPoints:  int32(summary.NewPainPoints),
		Message:        msg,
	}), nil
}
