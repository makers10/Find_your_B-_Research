package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"golang.org/x/net/http2"
	"golang.org/x/net/http2/h2c"

	"research-intel/backend/internal/ai"
	"research-intel/backend/internal/auth"
	"research-intel/backend/internal/collector"
	"research-intel/backend/internal/config"
	"research-intel/backend/internal/db"
	"research-intel/backend/internal/rpc"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	cfg := config.Load()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("Neon connection failed", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := db.RunMigrations(ctx, pool); err != nil {
		slog.Error("Migrations failed", "err", err)
		os.Exit(1)
	}
	slog.Info("Connected to Neon Postgres and verified schema")

	aiClient := ai.NewClient(
		cfg.OpenRouterAPIKey,
		cfg.OpenRouterModelTriage,
		cfg.OpenRouterModelAnalyst,
		cfg.OpenRouterEmbeddingModel,
	)
	col := collector.New(pool, aiClient, cfg.RequestDelayMS, cfg.CrawlerContactEmail)

	// Polite background scheduler: checks every 1 hour which sources have passed their 1-week cooldown.
	go func() {
		ticker := time.NewTicker(1 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				summary, err := col.RunDueSources(ctx, false)
				if err != nil {
					slog.Error("scheduler run failed", "err", err)
					continue
				}
				if summary.SourcesChecked > 0 {
					slog.Info("scheduler run complete", "checked", summary.SourcesChecked, "new_reports", summary.NewDocuments, "new_analyses", summary.NewPainPoints)
				}
			}
		}
	}()

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Header().Set("X-Frame-Options", "DENY")
			w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
			next.ServeHTTP(w, r)
		})
	})
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3001", "http://127.0.0.1:3001", "http://localhost:3030", "http://127.0.0.1:3030", "http://localhost:4000", "http://127.0.0.1:4000"},
		AllowedMethods:   []string{"GET", "POST", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "Connect-Protocol-Version", "Connect-Timeout-Ms"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	jwtSecret := auth.ResolveSecret(cfg.JWTSecret)
	svc := rpc.NewService(pool, col, cfg.APIAuthToken, jwtSecret)
	svc.Mount(r)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           h2c.NewHandler(r, &http2.Server{}),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		slog.Info("server listening", "port", cfg.Port, "crawl_interval_hours", cfg.CrawlIntervalHours, "request_delay_ms", cfg.RequestDelayMS)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server error", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}
