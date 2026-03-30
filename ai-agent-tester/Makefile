.PHONY: build run test clean

build:
	go build -o ai-agent-tester cmd/main.go

run:
	go run cmd/main.go

run-with-key:
	OPENROUTER_API_KEY=$(OPENROUTER_API_KEY) go run cmd/main.go

test:
	go test ./...

clean:
	rm -f ai-agent-tester

deps:
	go mod download
	go mod tidy

fmt:
	go fmt ./...

.DEFAULT_GOAL := build
