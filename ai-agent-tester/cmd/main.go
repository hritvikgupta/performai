package main

import (
	"ai-agent-tester/internal/api"
	"ai-agent-tester/internal/store"
	"ai-agent-tester/pkg/evaluator"
	"flag"
	"fmt"
	"os"

	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Load()

	var (
		port          = flag.String("port", "8080", "Server port")
		openRouterKey = flag.String("openrouter-key", "", "OpenRouter API key")
		model         = flag.String("model", "", "OpenRouter model")
		dataDir       = flag.String("data-dir", ".data", "Directory for persistent storage")
	)
	flag.Parse()

	if *openRouterKey == "" { *openRouterKey = os.Getenv("OPENROUTER_API_KEY") }
	if *model == "" { *model = os.Getenv("OPENROUTER_MODEL") }

	if *openRouterKey == "" {
		fmt.Println("ERROR: OpenRouter API key is required.")
		fmt.Println("Set OPENROUTER_API_KEY in .env or use -openrouter-key flag")
		os.Exit(1)
	}

	var dataStore store.Store
	dbURL := os.Getenv("DATABASE_URL")

	if dbURL != "" {
		pg, err := store.NewPgStore(dbURL)
		if err != nil {
			fmt.Printf("Failed to connect to Postgres: %v\n", err)
			os.Exit(1)
		}
		dataStore = pg
		fmt.Println("Storage: PostgreSQL (Neon)")
	} else {
		fs, err := store.NewFileStore(*dataDir)
		if err != nil {
			fmt.Printf("Failed to initialize file store: %v\n", err)
			os.Exit(1)
		}
		dataStore = fs
		fmt.Printf("Storage: File (%s)\n", *dataDir)
	}

	evalEngine := evaluator.NewOpenRouterClient(*openRouterKey, *model)
	server := api.NewServer(evalEngine, dataStore)

	fmt.Printf("AI Agent Tester starting on http://localhost:%s\n", *port)
	fmt.Printf("Model: %s\n", evalEngine.GetModel())

	if err := server.Start(*port); err != nil {
		fmt.Printf("Server error: %v\n", err)
		os.Exit(1)
	}
}
