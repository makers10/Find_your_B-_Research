-- Enable pgvector for semantic clustering of research_analysis
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. sources: Publishers & regulatory bodies (McKinsey, BCG, Capgemini, RBI, SEBI, MeitY)
CREATE TABLE IF NOT EXISTS sources (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    domain TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('regulator', 'consulting', 'industry')),
    fetch_mode TEXT NOT NULL CHECK (fetch_mode IN ('rss', 'sitemap', 'html')),
    feed_url TEXT NOT NULL,
    base_url TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    crawl_interval_hours INT NOT NULL DEFAULT 168,
    last_crawled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. source_policies: Per-domain crawl rules, conditional HTTP headers, 429/403 state
CREATE TABLE IF NOT EXISTS source_policies (
    id BIGSERIAL PRIMARY KEY,
    source_id BIGINT NOT NULL UNIQUE REFERENCES sources(id) ON DELETE CASCADE,
    domain TEXT NOT NULL,
    crawl_delay_seconds INT NOT NULL DEFAULT 12 CHECK (crawl_delay_seconds >= 10),
    respect_robots BOOLEAN NOT NULL DEFAULT TRUE,
    etag TEXT,
    last_modified TEXT,
    paused_until TIMESTAMPTZ,
    blocked_reason TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. crawl_history: Audit log of every crawl run (status, HTTP code, errors)
CREATE TABLE IF NOT EXISTS crawl_history (
    id BIGSERIAL PRIMARY KEY,
    source_id BIGINT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('success', 'not_modified', 'rate_limited', 'forbidden', 'blocked_robots', 'failed')),
    http_status INT,
    new_reports_found INT NOT NULL DEFAULT 0,
    new_analyses_created INT NOT NULL DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_crawl_history_source_started ON crawl_history (source_id, started_at DESC);

-- 4. research_reports: Research metadata, conditional headers, and deduplication hashes
CREATE TABLE IF NOT EXISTS research_reports (
    id BIGSERIAL PRIMARY KEY,
    source_id BIGINT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    url_hash TEXT NOT NULL UNIQUE,
    content_hash TEXT,
    etag TEXT,
    last_modified TEXT,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    industry TEXT NOT NULL DEFAULT 'General',
    doc_type TEXT NOT NULL DEFAULT 'Report',
    extracted_text TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'triaged_out', 'analyzed', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_research_reports_published_at ON research_reports (published_at DESC);
CREATE INDEX IF NOT EXISTS idx_research_reports_status ON research_reports (status);

-- 5. research_analysis: AI-generated analysis (pain points, cost centers, regulatory triggers, quotes)
CREATE TABLE IF NOT EXISTS research_analysis (
    id BIGSERIAL PRIMARY KEY,
    report_id BIGINT NOT NULL REFERENCES research_reports(id) ON DELETE CASCADE,
    industry TEXT NOT NULL,
    buyer_persona TEXT NOT NULL,
    pain_point TEXT NOT NULL,
    cost_center TEXT NOT NULL,
    hard_stat TEXT,
    regulatory_trigger TEXT,
    regulatory_jurisdiction TEXT,
    regulatory_deadline DATE,
    urgency_level TEXT NOT NULL DEFAULT 'watch' CHECK (urgency_level IN ('critical', 'watch', 'low')),
    evidence_quote TEXT NOT NULL,
    page_section TEXT,
    claim_type TEXT NOT NULL DEFAULT 'fact' CHECK (claim_type IN ('fact', 'inference', 'hypothesis')),
    active_organizations TEXT[] NOT NULL DEFAULT '{}',
    embedding vector(1536),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE research_analysis ADD COLUMN IF NOT EXISTS active_organizations TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_research_analysis_industry ON research_analysis (industry);
CREATE INDEX IF NOT EXISTS idx_research_analysis_urgency ON research_analysis (urgency_level);
CREATE INDEX IF NOT EXISTS idx_research_analysis_created_at ON research_analysis (created_at DESC);

-- 6. opportunity_scores: Business potential scored via S = (sum_{i=1..6} W_i * R_i) / 5
CREATE TABLE IF NOT EXISTS opportunity_scores (
    id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    bottom_line TEXT NOT NULL,
    industry TEXT NOT NULL,
    target_customer TEXT NOT NULL,
    potential_solution TEXT NOT NULL,
    business_model TEXT NOT NULL,
    market_size_note TEXT,
    competition_gap_note TEXT,
    blind_spots TEXT[] NOT NULL DEFAULT '{}',
    r1_pain_severity NUMERIC(3,2) NOT NULL DEFAULT 0,
    r2_market_demand NUMERIC(3,2) NOT NULL DEFAULT 0,
    r3_willingness_to_pay NUMERIC(3,2) NOT NULL DEFAULT 0,
    r4_regulatory_urgency NUMERIC(3,2) NOT NULL DEFAULT 0,
    r5_competition_gap NUMERIC(3,2) NOT NULL DEFAULT 0,
    r6_feasibility NUMERIC(3,2) NOT NULL DEFAULT 0,
    opportunity_score NUMERIC(5,2) GENERATED ALWAYS AS (
        (25 * r1_pain_severity + 20 * r2_market_demand + 20 * r3_willingness_to_pay +
         15 * r4_regulatory_urgency + 10 * r5_competition_gap + 10 * r6_feasibility) / 5.0
    ) STORED,
    evidence_confidence TEXT NOT NULL DEFAULT 'inference' CHECK (evidence_confidence IN ('verified_fact', 'inference', 'hypothesis')),
    source_count INT NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'investigating', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opportunity_scores_score ON opportunity_scores (opportunity_score DESC);

CREATE TABLE IF NOT EXISTS opportunity_signals (
    opportunity_id BIGINT NOT NULL REFERENCES opportunity_scores(id) ON DELETE CASCADE,
    analysis_id BIGINT NOT NULL REFERENCES research_analysis(id) ON DELETE CASCADE,
    PRIMARY KEY (opportunity_id, analysis_id)
);

-- 7. users: Multi-user accounts & role-based access control
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed initial sources and per-domain crawl policies (12s default delay, robots.txt enforced)
INSERT INTO sources (name, slug, domain, source_type, fetch_mode, feed_url, base_url, crawl_interval_hours)
VALUES
    ('RBI Notifications', 'rbi-notifications', 'www.rbi.org.in', 'regulator', 'rss', 'https://www.rbi.org.in/notifications_rss.xml', 'https://www.rbi.org.in', 24),
    ('SEBI Circulars', 'sebi-circulars', 'www.sebi.gov.in', 'regulator', 'rss', 'https://www.sebi.gov.in/sebirss.xml', 'https://www.sebi.gov.in', 24),
    ('MeitY / PIB Releases', 'meity-pib', 'pib.gov.in', 'regulator', 'rss', 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', 'https://pib.gov.in', 24),
    ('McKinsey Insights', 'mckinsey-insights', 'www.mckinsey.com', 'consulting', 'rss', 'https://www.mckinsey.com/insights/rss', 'https://www.mckinsey.com', 24),
    ('BCG Insights', 'bcg-insights', 'www.bcg.com', 'consulting', 'html', 'https://www.bcg.com/publications', 'https://www.bcg.com', 24),
    ('Capgemini Research', 'capgemini-research', 'www.capgemini.com', 'consulting', 'html', 'https://www.capgemini.com/insights/research-library/', 'https://www.capgemini.com', 24),
    ('J.P. Morgan Insights', 'jpmorgan-insights', 'www.jpmorgan.com', 'industry', 'html', 'https://www.jpmorgan.com/insights', 'https://www.jpmorgan.com', 24),
    ('BlackRock Investment Institute', 'blackrock-bii', 'www.blackrock.com', 'industry', 'html', 'https://www.blackrock.com/corporate/insights/blackrock-investment-institute/publications', 'https://www.blackrock.com', 24),
    ('Deloitte Insights', 'deloitte-insights', 'www.deloitte.com', 'consulting', 'html', 'https://www.deloitte.com/us/en/insights.html', 'https://www.deloitte.com', 24),
    ('EY Insights', 'ey-insights', 'www.ey.com', 'consulting', 'html', 'https://www.ey.com/en_gl/insights', 'https://www.ey.com', 24),
    ('Bain & Company Insights', 'bain-insights', 'www.bain.com', 'consulting', 'html', 'https://www.bain.com/insights/', 'https://www.bain.com', 24),
    ('Accenture Research', 'accenture-research', 'www.accenture.com', 'consulting', 'html', 'https://www.accenture.com/en/insights-index', 'https://www.accenture.com', 168),
    ('KPMG Insights', 'kpmg-insights', 'kpmg.com', 'consulting', 'html', 'https://kpmg.com/xx/en/our-insights.html', 'https://kpmg.com', 168),
    ('Google Research', 'google-research', 'research.google', 'industry', 'html', 'https://research.google/blog/', 'https://research.google', 168),
    ('Meta Engineering', 'meta-engineering', 'engineering.fb.com', 'industry', 'rss', 'https://engineering.fb.com/feed/', 'https://engineering.fb.com', 168),
    ('Microsoft Research', 'microsoft-research', 'www.microsoft.com', 'industry', 'rss', 'https://www.microsoft.com/en-us/research/feed/', 'https://www.microsoft.com', 168),
    ('Netflix TechBlog', 'netflix-techblog', 'netflixtechblog.com', 'industry', 'rss', 'https://netflixtechblog.com/feed', 'https://netflixtechblog.com', 168),
    ('Palantir Blog', 'palantir-blog', 'blog.palantir.com', 'industry', 'rss', 'https://blog.palantir.com/feed', 'https://blog.palantir.com', 168),
    ('NVIDIA Developer Blog', 'nvidia-blog', 'developer.nvidia.com', 'industry', 'rss', 'https://developer.nvidia.com/blog/feed/', 'https://developer.nvidia.com', 168),
    ('AWS Machine Learning', 'aws-ml-blog', 'aws.amazon.com', 'industry', 'rss', 'https://aws.amazon.com/blogs/machine-learning/feed/', 'https://aws.amazon.com', 168),
    ('OpenAI News & Research', 'openai-news', 'openai.com', 'industry', 'rss', 'https://openai.com/news/rss.xml', 'https://openai.com', 168),
    ('SpaceX Updates', 'spacex-updates', 'www.spacex.com', 'industry', 'html', 'https://www.spacex.com/updates/', 'https://www.spacex.com', 168)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO source_policies (source_id, domain, crawl_delay_seconds, respect_robots)
SELECT id, domain, 12, TRUE FROM sources
ON CONFLICT (source_id) DO NOTHING;
