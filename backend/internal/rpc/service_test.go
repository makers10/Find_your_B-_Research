package rpc

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"research-intel/backend/internal/auth"
)

func TestAuthMiddlewareAndAdminRBAC(t *testing.T) {
	secret := auth.ResolveSecret("test-secret")
	svc := NewService(nil, nil, "", secret)

	r := chi.NewRouter()
	svc.Mount(r)

	// 1. Unauthenticated TriggerCrawl -> 401
	req := httptest.NewRequest(http.MethodPost, "/intelligence.v1.IntelligenceService/TriggerCrawl", strings.NewReader(`{"force":true}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated TriggerCrawl, got %d", rec.Code)
	}

	// 2. Unauthenticated GetOverview -> 401
	req2 := httptest.NewRequest(http.MethodPost, "/intelligence.v1.IntelligenceService/GetOverview", strings.NewReader(`{}`))
	req2.Header.Set("Content-Type", "application/json")
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated GetOverview, got %d", rec2.Code)
	}

	// 3. Member JWT on TriggerCrawl -> 403 PermissionDenied
	memberTok, err := auth.SignToken(secret, auth.Claims{UserID: 2, Email: "m@test.com", Name: "Member", Role: "member"}, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	req3 := httptest.NewRequest(http.MethodPost, "/intelligence.v1.IntelligenceService/TriggerCrawl", strings.NewReader(`{"force":true}`))
	req3.Header.Set("Content-Type", "application/json")
	req3.Header.Set("Authorization", "Bearer "+memberTok)
	rec3 := httptest.NewRecorder()
	r.ServeHTTP(rec3, req3)
	if rec3.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for member TriggerCrawl, got %d (%s)", rec3.Code, rec3.Body.String())
	}

	// 4. Public /health -> 200
	req4 := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec4 := httptest.NewRecorder()
	r.ServeHTTP(rec4, req4)
	if rec4.Code != http.StatusOK {
		t.Fatalf("expected 200 for /health, got %d", rec4.Code)
	}
}
