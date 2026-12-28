package collector

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log"
	"math/rand"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/PuerkitoBio/goquery"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/mmcdole/gofeed"

	"research-intel/backend/internal/ai"
)

var (
	errNotModified  = errors.New("not modified (304)")
	errRateLimited  = errors.New("rate limited (429)")
	errForbidden    = errors.New("forbidden (403)")
	errRobotsDenied = errors.New("disallowed by robots.txt")
)

type SourceWithPolicy struct {
	ID                 int64
	Name               string
	Slug               string
	Domain             string
	SourceType         string
	FetchMode          string
	FeedURL            string
	BaseURL            string
	CrawlIntervalHours int
	LastCrawledAt      *time.Time

	CrawlDelaySeconds int
	RespectRobots     bool
	ETag              string
	LastModified      string
	PausedUntil       *time.Time
	BlockedReason     string
}

type CrawlSummary struct {
	SourcesChecked int
	NewDocuments   int
	NewPainPoints  int
	SkippedReason  string
}

type Collector struct {
	pool         *pgxpool.Pool
	aiClient     *ai.Client
	httpClient   *http.Client
	requestDelay time.Duration
	userAgent    string
	runMu        sync.Mutex
	robotsCache  map[string]robotsPolicy
	robotsMu     sync.Mutex
}

type robotsPolicy struct {
	disallows  []string
	crawlDelay int
}

func New(pool *pgxpool.Pool, aiClient *ai.Client, requestDelayMS int, contactEmail string) *Collector {
	if requestDelayMS < 10000 {
		requestDelayMS = 10000
	}
	return &Collector{
		pool:         pool,
		aiClient:     aiClient,
		httpClient:   &http.Client{Timeout: 30 * time.Second},
		requestDelay: time.Duration(requestDelayMS) * time.Millisecond,
		userAgent:    fmt.Sprintf("ResearchIntelBot/1.0 (+mailto:%s)", contactEmail),
		robotsCache:  make(map[string]robotsPolicy),
	}
}

// TryLockRun exposes non-blocking lock acquisition for concurrency tests and crawl guards.
func (c *Collector) TryLockRun() bool {
	return c.runMu.TryLock()
}

func (c *Collector) UnlockRun() {
	c.runMu.Unlock()
}

func (c *Collector) politeSleep(ctx context.Context, delaySeconds int) {
	d := c.requestDelay
	if policyDelay := time.Duration(delaySeconds) * time.Second; policyDelay > d {
		d = policyDelay
	}
	// 10-15s guideline: add 0..3s jitter
	jitter := time.Duration(rand.Intn(4000)) * time.Millisecond
	select {
	case <-ctx.Done():
	case <-time.After(d + jitter):
	}
}

// RunDueSources crawls active sources whose cooldown and 429/403 policies allow access.
func (c *Collector) RunDueSources(ctx context.Context, force bool) (*CrawlSummary, error) {
	if !c.runMu.TryLock() {
		return &CrawlSummary{SkippedReason: "Crawl already in progress"}, nil
	}
	defer c.runMu.Unlock()

	// Distributed PostgreSQL advisory lock so multiple backend instances never crawl concurrently.
	const crawlLockKey int64 = 987654321
	var gotLock bool
	if err := c.pool.QueryRow(ctx, `SELECT pg_try_advisory_lock($1)`, crawlLockKey).Scan(&gotLock); err == nil {
		if !gotLock {
			return &CrawlSummary{SkippedReason: "Crawl already in progress on another instance"}, nil
		}
		defer func() {
			_, _ = c.pool.Exec(context.Background(), `SELECT pg_advisory_unlock($1)`, crawlLockKey)
		}()
	}

	c.robotsMu.Lock()
	c.robotsCache = make(map[string]robotsPolicy)
	c.robotsMu.Unlock()
	rows, err := c.pool.Query(ctx, `
		SELECT s.id, s.name, s.slug, s.domain, s.source_type, s.fetch_mode, s.feed_url, s.base_url,
		       s.crawl_interval_hours, s.last_crawled_at,
		       COALESCE(p.crawl_delay_seconds, 12), COALESCE(p.respect_robots, TRUE),
		       COALESCE(p.etag, ''), COALESCE(p.last_modified, ''), p.paused_until, COALESCE(p.blocked_reason, '')
		FROM sources s
		LEFT JOIN source_policies p ON p.source_id = s.id
		WHERE s.is_active = TRUE
		ORDER BY s.id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sources []SourceWithPolicy
	for rows.Next() {
		var s SourceWithPolicy
		if err := rows.Scan(
			&s.ID, &s.Name, &s.Slug, &s.Domain, &s.SourceType, &s.FetchMode, &s.FeedURL, &s.BaseURL,
			&s.CrawlIntervalHours, &s.LastCrawledAt,
			&s.CrawlDelaySeconds, &s.RespectRobots, &s.ETag, &s.LastModified, &s.PausedUntil, &s.BlockedReason,
		); err != nil {
			return nil, err
		}
		sources = append(sources, s)
	}

	summary := &CrawlSummary{}
	now := time.Now()

	for _, s := range sources {
		// Respect permanent 403 block or 429 Retry-After pause
		if s.BlockedReason != "" {
			continue
		}
		if s.PausedUntil != nil && now.Before(*s.PausedUntil) {
			continue
		}
		if !force && s.LastCrawledAt != nil {
			nextDue := s.LastCrawledAt.Add(time.Duration(s.CrawlIntervalHours) * time.Hour)
			if now.Before(nextDue) {
				continue
			}
		}

		summary.SourcesChecked++
		docs, analyses, ok := c.crawlSource(ctx, s)
		summary.NewDocuments += docs
		summary.NewPainPoints += analyses

		if ok {
			_, _ = c.pool.Exec(ctx, `UPDATE sources SET last_crawled_at = NOW() WHERE id = $1`, s.ID)
		}
	}

	if summary.SourcesChecked == 0 && !force {
		summary.SkippedReason = "All active sources are within their 6h/24h cooldown or paused by policy"
	}
	// Prune old crawl_history (>90 days) to respect storage retention limits.
	_, _ = c.pool.Exec(ctx, `DELETE FROM crawl_history WHERE started_at < NOW() - INTERVAL '90 days'`)

	return summary, nil
}

type discoveredLink struct {
	Title       string
	URL         string
	Snippet     string
	PublishedAt time.Time
}

func (c *Collector) crawlSource(ctx context.Context, s SourceWithPolicy) (int, int, bool) {
	startedAt := time.Now()
	var historyID int64
	_ = c.pool.QueryRow(ctx, `
		INSERT INTO crawl_history (source_id, status, started_at)
		VALUES ($1, 'success', $2) RETURNING id`, s.ID, startedAt).Scan(&historyID)

	finishHistory := func(status string, httpCode int, newDocs, newAnalyses int, errMsg string) {
		if historyID == 0 {
			return
		}
		_, _ = c.pool.Exec(ctx, `
			UPDATE crawl_history
			SET status = $1, http_status = $2, new_reports_found = $3, new_analyses_created = $4,
			    error_message = $5, finished_at = NOW()
			WHERE id = $6`,
			status, httpCode, newDocs, newAnalyses, errMsg, historyID)
	}

	// 1. Always check robots.txt first
	effectiveDelay := s.CrawlDelaySeconds
	if s.RespectRobots {
		allowed, robotsDelay := c.checkRobots(ctx, s.BaseURL, s.FeedURL)
		if !allowed {
			log.Printf("[robots] %s disallowed %s", s.Name, s.FeedURL)
			finishHistory("blocked_robots", 0, 0, 0, errRobotsDenied.Error())
			return 0, 0, true
		}
		if robotsDelay > effectiveDelay {
			effectiveDelay = robotsDelay
		}
	}

	// 2. Discover links using conditional HTTP (ETag / Last-Modified)
	var links []discoveredLink
	var httpStatus int
	var err error
	if s.FetchMode == "rss" {
		links, httpStatus, err = c.discoverRSS(ctx, s)
	} else {
		links, httpStatus, err = c.discoverHTML(ctx, s)
	}

	if err != nil {
		switch {
		case errors.Is(err, errNotModified):
			finishHistory("not_modified", http.StatusNotModified, 0, 0, "")
			return 0, 0, true
		case errors.Is(err, errRateLimited):
			finishHistory("rate_limited", http.StatusTooManyRequests, 0, 0, err.Error())
			return 0, 0, false
		case errors.Is(err, errForbidden):
			finishHistory("forbidden", http.StatusForbidden, 0, 0, err.Error())
			return 0, 0, true
		default:
			finishHistory("failed", httpStatus, 0, 0, err.Error())
			return 0, 0, false
		}
	}

	if len(links) > 40 {
		links = links[:40]
	}

	sixMonthsAgo := time.Now().AddDate(0, -6, 0)
	newReports := 0
	newAnalyses := 0
	const maxAnalysesPerRun = 20

	for _, item := range links {
		if item.PublishedAt.Before(sixMonthsAgo) {
			continue
		}
		if newAnalyses >= maxAnalysesPerRun {
			log.Printf("[collector] reached maxAnalysesPerRun (%d) for token budget protection", maxAnalysesPerRun)
			break
		}
		if s.RespectRobots {
			if allowed, _ := c.checkRobots(ctx, s.BaseURL, item.URL); !allowed {
				continue
			}
		}

		urlHash := sha256Hex(normalizeURL(item.URL))
		var exists bool
		_ = c.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM research_reports WHERE url_hash = $1)`, urlHash).Scan(&exists)
		if exists {
			continue
		}

		// Stage 1: Cheap Triage
		triage, err := c.aiClient.TriageDocument(ctx, s.Name, item.Title, item.Snippet)
		if err != nil {
			log.Printf("[triage] %s skipped: %v", item.Title, err)
			continue
		}

		if !triage.Relevant {
			_, _ = c.pool.Exec(ctx, `
				INSERT INTO research_reports (source_id, title, url, url_hash, published_at, industry, doc_type, status)
				VALUES ($1, $2, $3, $4, $5, $6, $7, 'triaged_out')
				ON CONFLICT (url_hash) DO NOTHING`,
				s.ID, item.Title, item.URL, urlHash, item.PublishedAt, triage.Industry, triage.DocType)
			newReports++
			continue
		}

		// Enforce 10-15s polite delay before fetching full report
		c.politeSleep(ctx, effectiveDelay)
		text, repETag, repLastMod, code, err := c.fetchAndExtractText(ctx, s.ID, item.URL)
		if errors.Is(err, errRateLimited) {
			finishHistory("rate_limited", http.StatusTooManyRequests, newReports, newAnalyses, err.Error())
			return newReports, newAnalyses, false
		}
		if errors.Is(err, errForbidden) {
			finishHistory("forbidden", http.StatusForbidden, newReports, newAnalyses, err.Error())
			return newReports, newAnalyses, true
		}
		if err != nil || len(strings.TrimSpace(text)) < 200 {
			text = item.Snippet
			_ = code
		}
		if isPaywalled(text) {
			log.Printf("[paywall] %s appears gated/paywalled, skipping LLM analysis", item.URL)
			_, _ = c.pool.Exec(ctx, `
				INSERT INTO research_reports (source_id, title, url, url_hash, published_at, industry, doc_type, status)
				VALUES ($1, $2, $3, $4, $5, $6, $7, 'triaged_out')
				ON CONFLICT (url_hash) DO NOTHING`,
				s.ID, item.Title, item.URL, urlHash, item.PublishedAt, triage.Industry, triage.DocType)
			continue
		}

		contentHash := sha256Hex(text)
		var dupContent bool
		_ = c.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM research_reports WHERE content_hash = $1)`, contentHash).Scan(&dupContent)
		if dupContent {
			continue
		}

		var reportID int64
		err = c.pool.QueryRow(ctx, `
			INSERT INTO research_reports (
				source_id, title, url, url_hash, content_hash, etag, last_modified,
				published_at, industry, doc_type, extracted_text, status
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending')
			ON CONFLICT (url_hash) DO NOTHING
			RETURNING id`,
			s.ID, item.Title, item.URL, urlHash, contentHash, repETag, repLastMod,
			item.PublishedAt, triage.Industry, triage.DocType, truncate(text, 25000)).Scan(&reportID)
		if err != nil || reportID == 0 {
			continue
		}
		newReports++

		// Stage 2: Deep Evidence Extraction
		analysis, err := c.aiClient.ExtractSignals(ctx, s.Name, item.Title, item.URL, text)
		if err != nil {
			_, _ = c.pool.Exec(ctx, `UPDATE research_reports SET status = 'failed' WHERE id = $1`, reportID)
			continue
		}

		// Pre-compute embeddings outside DB transaction to avoid holding locks during HTTP calls.
		type preparedPP struct {
			pp  ai.ExtractedPainPoint
			emb []float32
		}
		var prepared []preparedPP
		for _, pp := range analysis.PainPoints {
			if strings.TrimSpace(pp.PainPoint) == "" {
				continue
			}
			if strings.TrimSpace(pp.EvidenceQuote) == "" {
				pp.EvidenceQuote = truncate(strings.TrimSpace(text), 240)
			} else if !isQuoteGrounded(pp.EvidenceQuote, text) && normalizeClaimType(pp.ClaimType) == "fact" {
				// Downgrade ungrounded paraphrases from "fact" to "inference" to prevent hallucination.
				pp.ClaimType = "inference"
			}
			pp.ActiveOrganizations = filterMentionedOrgs(pp.ActiveOrganizations, text)
			emb, _ := c.aiClient.CreateEmbedding(ctx, pp.PainPoint+" "+pp.CostCenter)
			prepared = append(prepared, preparedPP{pp: pp, emb: emb})
		}

		tx, txErr := c.pool.Begin(ctx)
		if txErr != nil {
			_, _ = c.pool.Exec(ctx, `UPDATE research_reports SET status = 'failed' WHERE id = $1`, reportID)
			continue
		}

		var insertedIDs []int64
		for _, itemPP := range prepared {
			pp := itemPP.pp
			var deadline *string
			if len(pp.RegulatoryDeadline) == 10 {
				deadline = &pp.RegulatoryDeadline
			}

			var analysisID int64
			if len(itemPP.emb) == 1536 {
				err = tx.QueryRow(ctx, `
					INSERT INTO research_analysis (
						report_id, industry, buyer_persona, pain_point, cost_center, hard_stat,
						regulatory_trigger, regulatory_jurisdiction, regulatory_deadline, urgency_level,
						evidence_quote, page_section, claim_type, active_organizations, embedding
					) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10,$11,$12,$13,$14,$15::vector)
					RETURNING id`,
					reportID, pp.Industry, pp.BuyerPersona, pp.PainPoint, pp.CostCenter, pp.HardStat,
					pp.RegulatoryTrigger, pp.RegulatoryJurisdiction, deadline, normalizeUrgency(pp.UrgencyLevel),
					pp.EvidenceQuote, pp.PageSection, normalizeClaimType(pp.ClaimType), pp.ActiveOrganizations, formatVector(itemPP.emb)).Scan(&analysisID)
			} else {
				err = tx.QueryRow(ctx, `
					INSERT INTO research_analysis (
						report_id, industry, buyer_persona, pain_point, cost_center, hard_stat,
						regulatory_trigger, regulatory_jurisdiction, regulatory_deadline, urgency_level,
						evidence_quote, page_section, claim_type, active_organizations
					) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10,$11,$12,$13,$14)
					RETURNING id`,
					reportID, pp.Industry, pp.BuyerPersona, pp.PainPoint, pp.CostCenter, pp.HardStat,
					pp.RegulatoryTrigger, pp.RegulatoryJurisdiction, deadline, normalizeUrgency(pp.UrgencyLevel),
					pp.EvidenceQuote, pp.PageSection, normalizeClaimType(pp.ClaimType), pp.ActiveOrganizations).Scan(&analysisID)
			}
			if err == nil && analysisID > 0 {
				insertedIDs = append(insertedIDs, analysisID)
			}
		}

		if analysis.Opportunity != nil && len(insertedIDs) > 0 {
			hasStat, hasReg := false, false
			for _, pp := range analysis.PainPoints {
				if strings.TrimSpace(pp.HardStat) != "" {
					hasStat = true
				}
				if strings.TrimSpace(pp.RegulatoryTrigger) != "" {
					hasReg = true
				}
			}
			analysis.Opportunity.Factors = analysis.Opportunity.Factors.ApplyEvidenceCaps(1, hasStat, hasReg)
			if err := c.upsertOpportunityTx(ctx, tx, analysis.Opportunity, insertedIDs); err != nil {
				_ = tx.Rollback(ctx)
				_, _ = c.pool.Exec(ctx, `UPDATE research_reports SET status = 'failed' WHERE id = $1`, reportID)
				continue
			}
		}

		if _, err := tx.Exec(ctx, `UPDATE research_reports SET status = 'analyzed' WHERE id = $1`, reportID); err != nil {
			_ = tx.Rollback(ctx)
			continue
		}
		if err := tx.Commit(ctx); err != nil {
			_ = tx.Rollback(ctx)
			continue
		}
		newAnalyses += len(insertedIDs)
	}

	finishHistory("success", httpStatus, newReports, newAnalyses, "")
	return newReports, newAnalyses, true
}

func (c *Collector) doConditionalGet(ctx context.Context, sourceID int64, targetURL, etag, lastMod string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", c.userAgent)
	if etag != "" {
		req.Header.Set("If-None-Match", etag)
	}
	if lastMod != "" {
		req.Header.Set("If-Modified-Since", lastMod)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, err
	}

	switch resp.StatusCode {
	case http.StatusNotModified:
		resp.Body.Close()
		return nil, errNotModified
	case http.StatusTooManyRequests:
		retryAfter := parseRetryAfter(resp.Header.Get("Retry-After"))
		resp.Body.Close()
		pausedUntil := time.Now().Add(retryAfter)
		_, _ = c.pool.Exec(ctx, `UPDATE source_policies SET paused_until = $1, updated_at = NOW() WHERE source_id = $2`, pausedUntil, sourceID)
		return nil, fmt.Errorf("%w: paused for %s", errRateLimited, retryAfter)
	case http.StatusForbidden:
		resp.Body.Close()
		_, _ = c.pool.Exec(ctx, `UPDATE source_policies SET blocked_reason = 'HTTP 403 Forbidden', updated_at = NOW() WHERE source_id = $1`, sourceID)
		return nil, fmt.Errorf("%w: stopped crawling %s", errForbidden, targetURL)
	}

	return resp, nil
}

func (c *Collector) discoverRSS(ctx context.Context, s SourceWithPolicy) ([]discoveredLink, int, error) {
	resp, err := c.doConditionalGet(ctx, s.ID, s.FeedURL, s.ETag, s.LastModified)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return nil, resp.StatusCode, fmt.Errorf("rss status %d", resp.StatusCode)
	}

	if newETag := resp.Header.Get("ETag"); newETag != "" || resp.Header.Get("Last-Modified") != "" {
		_, _ = c.pool.Exec(ctx, `
			UPDATE source_policies SET etag = COALESCE(NULLIF($1,''), etag),
			last_modified = COALESCE(NULLIF($2,''), last_modified), updated_at = NOW()
			WHERE source_id = $3`, newETag, resp.Header.Get("Last-Modified"), s.ID)
	}

	fp := gofeed.NewParser()
	feed, err := fp.Parse(resp.Body)
	if err != nil {
		return nil, resp.StatusCode, err
	}

	var out []discoveredLink
	for _, it := range feed.Items {
		if it.Link == "" || it.Title == "" {
			continue
		}
		pub := time.Now()
		if it.PublishedParsed != nil {
			pub = *it.PublishedParsed
		}
		snippet := strings.TrimSpace(it.Description)
		if len(snippet) > 600 {
			snippet = snippet[:600]
		}
		out = append(out, discoveredLink{
			Title:       strings.TrimSpace(it.Title),
			URL:         strings.TrimSpace(it.Link),
			Snippet:     snippet,
			PublishedAt: pub,
		})
	}
	return out, resp.StatusCode, nil
}

func (c *Collector) discoverHTML(ctx context.Context, s SourceWithPolicy) ([]discoveredLink, int, error) {
	resp, err := c.doConditionalGet(ctx, s.ID, s.FeedURL, s.ETag, s.LastModified)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return nil, resp.StatusCode, fmt.Errorf("html status %d", resp.StatusCode)
	}

	if newETag := resp.Header.Get("ETag"); newETag != "" || resp.Header.Get("Last-Modified") != "" {
		_, _ = c.pool.Exec(ctx, `
			UPDATE source_policies SET etag = COALESCE(NULLIF($1,''), etag),
			last_modified = COALESCE(NULLIF($2,''), last_modified), updated_at = NOW()
			WHERE source_id = $3`, newETag, resp.Header.Get("Last-Modified"), s.ID)
	}

	doc, err := goquery.NewDocumentFromReader(resp.Body)
	if err != nil {
		return nil, resp.StatusCode, err
	}

	base, _ := url.Parse(s.BaseURL)
	seen := map[string]bool{}
	var out []discoveredLink

	doc.Find("a[href]").Each(func(_ int, sel *goquery.Selection) {
		href, ok := sel.Attr("href")
		if !ok {
			return
		}
		title := strings.TrimSpace(sel.Text())
		if len(title) < 25 || len(title) > 220 {
			return
		}
		u, err := url.Parse(href)
		if err != nil {
			return
		}
		resolved := base.ResolveReference(u).String()
		if seen[resolved] || !strings.HasPrefix(resolved, "http") {
			return
		}
		seen[resolved] = true
		out = append(out, discoveredLink{
			Title:       title,
			URL:         resolved,
			Snippet:     title,
			PublishedAt: time.Now(),
		})
	})
	return out, resp.StatusCode, nil
}

func (c *Collector) fetchAndExtractText(ctx context.Context, sourceID int64, targetURL string) (string, string, string, int, error) {
	resp, err := c.doConditionalGet(ctx, sourceID, targetURL, "", "")
	if err != nil {
		return "", "", "", 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return "", "", "", resp.StatusCode, fmt.Errorf("http %d", resp.StatusCode)
	}

	etag := resp.Header.Get("ETag")
	lastMod := resp.Header.Get("Last-Modified")
	ct := strings.ToLower(resp.Header.Get("Content-Type"))

	if strings.Contains(ct, "pdf") || strings.HasSuffix(strings.ToLower(targetURL), ".pdf") {
		raw, err := io.ReadAll(io.LimitReader(resp.Body, 25<<20))
		if err != nil {
			return "", etag, lastMod, resp.StatusCode, err
		}
		txt, err := extractWithPDFToText(ctx, raw)
		return txt, etag, lastMod, resp.StatusCode, err
	}

	doc, err := goquery.NewDocumentFromReader(resp.Body)
	if err != nil {
		return "", etag, lastMod, resp.StatusCode, err
	}
	doc.Find("script,style,nav,footer,header,aside").Remove()
	var parts []string
	doc.Find("article p, main p, p, li").Each(func(_ int, s *goquery.Selection) {
		t := strings.TrimSpace(s.Text())
		if len(t) > 40 {
			parts = append(parts, t)
		}
	})
	return strings.Join(parts, "\n\n"), etag, lastMod, resp.StatusCode, nil
}

func (c *Collector) upsertOpportunityTx(ctx context.Context, tx pgx.Tx, opp *ai.OpportunityCandidate, analysisIDs []int64) error {
	var existingID int64

	// 1. Try semantic pgvector similarity against linked research_analysis embeddings.
	if len(analysisIDs) > 0 {
		_ = tx.QueryRow(ctx, `
			SELECT os.opportunity_id
			FROM opportunity_signals os
			JOIN research_analysis a ON a.id = os.analysis_id
			JOIN research_analysis cur ON cur.id = $1
			WHERE a.embedding IS NOT NULL AND cur.embedding IS NOT NULL
			  AND (a.embedding <=> cur.embedding) < 0.25
			ORDER BY (a.embedding <=> cur.embedding) ASC
			LIMIT 1`, analysisIDs[0]).Scan(&existingID)
	}

	// 2. Fallback: token Jaccard similarity within the same industry (works even without embeddings).
	if existingID == 0 {
		rows, err := tx.Query(ctx, `
			SELECT id, title, target_customer
			FROM opportunity_scores
			WHERE LOWER(industry) = LOWER($1)
			ORDER BY updated_at DESC
			LIMIT 50`, opp.Industry)
		if err == nil {
			bestScore := 0.0
			candidateText := opp.Title + " " + opp.TargetCustomer
			for rows.Next() {
				var id int64
				var t, tc string
				if err := rows.Scan(&id, &t, &tc); err == nil {
					sim := jaccardSimilarity(candidateText, t+" "+tc)
					if sim >= 0.40 && sim > bestScore {
						bestScore = sim
						existingID = id
					}
				}
			}
			rows.Close()
		}
	}

	if existingID > 0 {
		if _, err := tx.Exec(ctx, `
			UPDATE opportunity_scores
			SET source_count = source_count + 1,
			    r2_market_demand = LEAST(5.0, GREATEST(r2_market_demand, 3.5)),
			    updated_at = NOW()
			WHERE id = $1`, existingID); err != nil {
			return err
		}
		for _, aID := range analysisIDs {
			if _, err := tx.Exec(ctx, `INSERT INTO opportunity_signals (opportunity_id, analysis_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, existingID, aID); err != nil {
				return err
			}
		}
		return nil
	}

	var oppID int64
	if err := tx.QueryRow(ctx, `
		INSERT INTO opportunity_scores (
			title, summary, bottom_line, industry, target_customer, potential_solution, business_model,
			market_size_note, competition_gap_note, blind_spots,
			r1_pain_severity, r2_market_demand, r3_willingness_to_pay, r4_regulatory_urgency, r5_competition_gap, r6_feasibility,
			evidence_confidence, source_count
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,1)
		RETURNING id`,
		opp.Title, opp.Summary, opp.BottomLine, opp.Industry, opp.TargetCustomer, opp.PotentialSolution, opp.BusinessModel,
		opp.MarketSizeNote, opp.CompetitionGapNote, opp.BlindSpots,
		opp.Factors.R1PainSeverity, opp.Factors.R2MarketDemand, opp.Factors.R3WillingnessToPay,
		opp.Factors.R4RegulatoryUrgency, opp.Factors.R5CompetitionGap, opp.Factors.R6Feasibility,
		normalizeConfidence(opp.EvidenceConfidence),
	).Scan(&oppID); err != nil {
		return err
	}
	for _, aID := range analysisIDs {
		if _, err := tx.Exec(ctx, `INSERT INTO opportunity_signals (opportunity_id, analysis_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, oppID, aID); err != nil {
			return err
		}
	}
	return nil
}

func (c *Collector) checkRobots(ctx context.Context, baseURL, targetURL string) (bool, int) {
	u, err := url.Parse(baseURL)
	if err != nil {
		return true, 0
	}
	tParsed, err := url.Parse(targetURL)
	if err != nil {
		return true, 0
	}

	c.robotsMu.Lock()
	pol, cached := c.robotsCache[u.Host]
	c.robotsMu.Unlock()

	if !cached {
		robotsURL := fmt.Sprintf("%s://%s/robots.txt", u.Scheme, u.Host)
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, robotsURL, nil)
		if err == nil {
			req.Header.Set("User-Agent", c.userAgent)
			resp, err := c.httpClient.Do(req)
			if err == nil && resp.StatusCode < 400 {
				body, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))
				resp.Body.Close()
				inWildcard := false
				for _, line := range strings.Split(string(body), "\n") {
					line = strings.TrimSpace(line)
					lower := strings.ToLower(line)
					if strings.HasPrefix(lower, "user-agent:") {
						agent := strings.TrimSpace(strings.TrimPrefix(lower, "user-agent:"))
						inWildcard = agent == "*"
					} else if inWildcard && strings.HasPrefix(lower, "disallow:") {
						rule := strings.TrimSpace(line[len("disallow:"):])
						if rule != "" {
							pol.disallows = append(pol.disallows, rule)
						}
					} else if inWildcard && strings.HasPrefix(lower, "crawl-delay:") {
						if sec, err := strconv.Atoi(strings.TrimSpace(line[len("crawl-delay:"):])); err == nil && sec > pol.crawlDelay {
							pol.crawlDelay = sec
						}
					}
				}
			} else if resp != nil {
				resp.Body.Close()
			}
		}
		c.robotsMu.Lock()
		c.robotsCache[u.Host] = pol
		c.robotsMu.Unlock()
	}

	for _, rule := range pol.disallows {
		if rule == "/" || strings.HasPrefix(tParsed.Path, rule) {
			return false, pol.crawlDelay
		}
	}
	return true, pol.crawlDelay
}

func parseRetryAfter(val string) time.Duration {
	val = strings.TrimSpace(val)
	if val == "" {
		return 1 * time.Hour
	}
	if secs, err := strconv.Atoi(val); err == nil && secs > 0 {
		return time.Duration(secs) * time.Second
	}
	if t, err := http.ParseTime(val); err == nil {
		if d := time.Until(t); d > 0 {
			return d
		}
	}
	return 1 * time.Hour
}

func extractWithPDFToText(ctx context.Context, pdfBytes []byte) (string, error) {
	if _, err := exec.LookPath("pdftotext"); err != nil {
		return "", fmt.Errorf("pdftotext not installed (falling back to snippet)")
	}
	tmpFile, err := os.CreateTemp("", "intel-*.pdf")
	if err != nil {
		return "", err
	}
	tmpPath := tmpFile.Name()
	defer os.Remove(tmpPath)

	if _, err := tmpFile.Write(pdfBytes); err != nil {
		tmpFile.Close()
		return "", err
	}
	tmpFile.Close()

	txtPath := strings.TrimSuffix(tmpPath, filepath.Ext(tmpPath)) + ".txt"
	defer os.Remove(txtPath)

	cmd := exec.CommandContext(ctx, "pdftotext", "-layout", tmpPath, txtPath)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return "", fmt.Errorf("pdftotext: %v (%s)", err, stderr.String())
	}
	out, err := os.ReadFile(txtPath)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func isPaywalled(text string) bool {
	if len(text) > 2500 {
		return false
	}
	lower := strings.ToLower(text)
	markers := []string{
		"subscribe to continue",
		"sign in to read",
		"create a free account to",
		"already a subscriber",
		"register to download",
	}
	for _, m := range markers {
		if strings.Contains(lower, m) {
			return true
		}
	}
	return false
}

func jaccardSimilarity(a, b string) float64 {
	tokA := tokenize(a)
	tokB := tokenize(b)
	if len(tokA) == 0 || len(tokB) == 0 {
		return 0
	}
	inter := 0
	union := make(map[string]bool, len(tokA)+len(tokB))
	for k := range tokA {
		union[k] = true
		if tokB[k] {
			inter++
		}
	}
	for k := range tokB {
		union[k] = true
	}
	return float64(inter) / float64(len(union))
}

func tokenize(s string) map[string]bool {
	stop := map[string]bool{"and": true, "for": true, "the": true, "with": true, "in": true, "of": true, "to": true, "a": true}
	out := make(map[string]bool)
	for _, w := range strings.Fields(strings.ToLower(s)) {
		w = strings.Trim(w, ".,:;!?\"'()-/")
		if len(w) >= 3 && !stop[w] {
			out[w] = true
		}
	}
	return out
}

func isQuoteGrounded(quote, sourceText string) bool {
	q := strings.ToLower(strings.TrimSpace(quote))
	s := strings.ToLower(sourceText)
	if q == "" || s == "" {
		return false
	}
	if strings.Contains(s, q) {
		return true
	}
	// Check if at least 60% of 4+ char words in quote appear in sourceText.
	words := strings.Fields(q)
	total, matched := 0, 0
	for _, w := range words {
		w = strings.Trim(w, ".,:;!?\"'()-")
		if len(w) < 4 {
			continue
		}
		total++
		if strings.Contains(s, w) {
			matched++
		}
	}
	return total > 0 && float64(matched)/float64(total) >= 0.60
}

func filterMentionedOrgs(orgs []string, sourceText string) []string {
	if len(orgs) == 0 {
		return nil
	}
	s := strings.ToLower(sourceText)
	var verified []string
	seen := make(map[string]bool)
	for _, org := range orgs {
		clean := strings.TrimSpace(org)
		if len(clean) < 2 {
			continue
		}
		lower := strings.ToLower(clean)
		if !seen[lower] && strings.Contains(s, lower) {
			seen[lower] = true
			verified = append(verified, clean)
		}
	}
	return verified
}

func normalizeURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return raw
	}
	u.Fragment = ""
	return u.String()
}

func sha256Hex(s string) string {
	h := sha256.Sum256([]byte(s))
	return hex.EncodeToString(h[:])
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max]
}

func normalizeUrgency(u string) string {
	switch strings.ToLower(strings.TrimSpace(u)) {
	case "critical":
		return "critical"
	case "low":
		return "low"
	default:
		return "watch"
	}
}

func normalizeClaimType(c string) string {
	switch strings.ToLower(strings.TrimSpace(c)) {
	case "fact":
		return "fact"
	case "hypothesis":
		return "hypothesis"
	default:
		return "inference"
	}
}

func normalizeConfidence(c string) string {
	switch strings.ToLower(strings.TrimSpace(c)) {
	case "verified_fact":
		return "verified_fact"
	case "hypothesis":
		return "hypothesis"
	default:
		return "inference"
	}
}

func formatVector(v []float32) string {
	parts := make([]string, len(v))
	for i, f := range v {
		parts[i] = fmt.Sprintf("%f", f)
	}
	return "[" + strings.Join(parts, ",") + "]"
}
