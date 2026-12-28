package collector

import (
	"testing"
	"time"
)

func TestIsPaywalled(t *testing.T) {
	if !isPaywalled("Please subscribe to continue reading this report.") {
		t.Fatal("expected paywall detection for subscribe marker")
	}
	if !isPaywalled("Sign in to read the full article.") {
		t.Fatal("expected paywall detection for sign in marker")
	}
	if isPaywalled(string(make([]byte, 3000))) {
		t.Fatal("expected long full-text article not to trigger short paywall heuristic")
	}
}

func TestParseRetryAfter(t *testing.T) {
	if d := parseRetryAfter("120"); d != 120*time.Second {
		t.Fatalf("expected 120s, got %v", d)
	}
	if d := parseRetryAfter(""); d != time.Hour {
		t.Fatalf("expected 1h default, got %v", d)
	}
}

func TestNormalizeURLAndRunLock(t *testing.T) {
	if got := normalizeURL(" https://example.com/a#section "); got != "https://example.com/a" {
		t.Fatalf("unexpected normalized URL: %q", got)
	}

	c := New(nil, nil, 500, "test@example.com")
	if c.requestDelay < 10*time.Second {
		t.Fatalf("expected minimum 10s polite delay floor, got %v", c.requestDelay)
	}
	if !c.TryLockRun() {
		t.Fatal("expected first TryLockRun to succeed")
	}
	if c.TryLockRun() {
		t.Fatal("expected concurrent TryLockRun to fail while locked")
	}
	c.UnlockRun()
	if !c.TryLockRun() {
		t.Fatal("expected TryLockRun to succeed after UnlockRun")
	}
	c.UnlockRun()
}

func TestJaccardSimilarityForCrossSourceClustering(t *testing.T) {
	a := "Automated Nostro Reconciliation Engine Mid-Market CFOs"
	b := "Nostro Reconciliation Automation for Mid-Market CFOs"
	if sim := jaccardSimilarity(a, b); sim < 0.40 {
		t.Fatalf("expected >= 0.40 similarity for related opportunities, got %.2f", sim)
	}

	c := "Pre-Port Customs Bill-of-Lading Mismatch Detector"
	if sim := jaccardSimilarity(a, c); sim >= 0.40 {
		t.Fatalf("expected < 0.40 similarity for unrelated opportunities, got %.2f", sim)
	}
}

func TestAIHallucinationGrounding(t *testing.T) {
	source := "Mid-market treasury teams reconcile 42% of cross-border Nostro statements manually. Stripe and Wise are building automated rails."
	if !isQuoteGrounded("reconcile 42% of cross-border Nostro statements manually", source) {
		t.Fatal("expected exact quote to be grounded")
	}
	if isQuoteGrounded("quantum blockchain drones save 99% of hospital surgery costs", source) {
		t.Fatal("expected fabricated quote not to be grounded")
	}

	orgs := filterMentionedOrgs([]string{"Stripe", "Wise", "HallucinatedCorp"}, source)
	if len(orgs) != 2 || orgs[0] != "Stripe" || orgs[1] != "Wise" {
		t.Fatalf("expected only Stripe and Wise, got %+v", orgs)
	}
}
