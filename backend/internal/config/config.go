package config

import (
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	DatabaseURL              string
	OpenRouterAPIKey         string
	OpenRouterModelTriage    string
	OpenRouterModelAnalyst   string
	OpenRouterEmbeddingModel string
	CrawlIntervalHours       int
	RequestDelayMS           int
	CrawlerContactEmail      string
	APIAuthToken             string
	JWTSecret                string
	Port                     string
}

func Load() *Config {
	_ = godotenv.Load("../.env")
	_ = godotenv.Load(".env")

	delay := getEnvInt("REQUEST_DELAY_MS", 12000)
	if delay < 10000 {
		delay = 10000 // Enforce minimum 10s polite delay per domain
	}

	return &Config{
		DatabaseURL:              getEnv("DATABASE_URL", ""),
		OpenRouterAPIKey:         getEnv("OPENROUTER_API_KEY", ""),
		OpenRouterModelTriage:    getEnv("OPENROUTER_MODEL_TRIAGE", "nvidia/nemotron-3.5-lightning:free"),
		OpenRouterModelAnalyst:   getEnv("OPENROUTER_MODEL_ANALYST", "nvidia/nemotron-3.5-lightning:free"),
		OpenRouterEmbeddingModel: getEnv("OPENROUTER_EMBEDDING_MODEL", "openai/text-embedding-3-small"),
		CrawlIntervalHours:       getEnvInt("CRAWL_INTERVAL_HOURS", 168),
		RequestDelayMS:           delay,
		CrawlerContactEmail:      getEnv("CRAWLER_CONTACT_EMAIL", "research-bot@example.com"),
		APIAuthToken:             getEnv("API_AUTH_TOKEN", ""),
		JWTSecret:                getEnv("JWT_SECRET", ""),
		Port:                     getEnv("PORT", "8080"),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return n
		}
	}
	return fallback
}
