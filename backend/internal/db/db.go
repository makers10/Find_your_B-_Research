package db

import (
	"context"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func Connect(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	if databaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is empty")
	}
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}

	// Neon pooled connection settings: low max conns + reasonable idle/connect timeouts.
	cfg.MaxConns = 8
	cfg.MinConns = 1
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.MaxConnIdleTime = 5 * time.Minute
	cfg.ConnConfig.ConnectTimeout = 10 * time.Second

	// Fallback to Google DNS (8.8.8.8) if local Windows/ISP DNS fails to resolve .neon.tech.
	cfg.ConnConfig.LookupFunc = func(lctx context.Context, host string) ([]string, error) {
		addrs, err := net.DefaultResolver.LookupHost(lctx, host)
		if err == nil && len(addrs) > 0 {
			return addrs, nil
		}
		fallback := &net.Resolver{
			PreferGo: true,
			Dial: func(dctx context.Context, network, _ string) (net.Conn, error) {
				d := net.Dialer{Timeout: 5 * time.Second}
				return d.DialContext(dctx, "udp", "8.8.8.8:53")
			},
		}
		return fallback.LookupHost(lctx, host)
	}

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pgxpool: %w", err)
	}

	pingCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping Neon postgres: %w", err)
	}
	return pool, nil
}

func RunMigrations(ctx context.Context, pool *pgxpool.Pool) error {
	candidates := []string{
		filepath.Join("db", "migrations", "001_init.sql"),
		filepath.Join("..", "db", "migrations", "001_init.sql"),
	}
	var sqlBytes []byte
	var err error
	for _, p := range candidates {
		sqlBytes, err = os.ReadFile(p)
		if err == nil {
			break
		}
	}
	if err != nil {
		return fmt.Errorf("read 001_init.sql: %w", err)
	}

	if _, err := pool.Exec(ctx, string(sqlBytes)); err != nil {
		return fmt.Errorf("execute migration 001_init.sql: %w", err)
	}
	return nil
}
