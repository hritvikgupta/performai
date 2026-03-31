.PHONY: build run test clean release-sdks release-node-sdk release-python-sdk release-sdks-dry-run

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

release-sdks:
	./scripts/release-sdks.sh

release-node-sdk:
	./scripts/release-sdks.sh --node-only

release-python-sdk:
	./scripts/release-sdks.sh --python-only

release-sdks-dry-run:
	./scripts/release-sdks.sh --dry-run

.DEFAULT_GOAL := build
