# Development Guide

This guide covers setting up The Forge for local development. Follow these steps to get the project running on your machine.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Backend Setup](#backend-setup)
- [Frontend Setup](#frontend-setup)
- [SDK Development](#sdk-development)
- [Database Setup](#database-setup)
- [Running Tests](#running-tests)
- [Debugging](#debugging)
- [Building for Production](#building-for-production)

## Prerequisites

### Required Software

- **Go** 1.21 or higher ([Download](https://golang.org/dl/))
- **Node.js** 18 or higher ([Download](https://nodejs.org/))
- **Python** 3.9 or higher ([Download](https://www.python.org/downloads/))
- **Git** ([Download](https://git-scm.com/))

### Optional Tools

- **Make** - For running makefile commands
- **Docker** - For containerized development
- **PostgreSQL** - For production database (SQLite is default)

## Project Structure

```
theforge/
├── ai-agent-tester/       # Go backend
│   ├── cmd/              # Main entry points
│   ├── internal/         # Internal packages
│   │   ├── api/         # HTTP handlers
│   │   ├── store/       # Database layer
│   │   └── agent/       # Agent logic
│   ├── pkg/             # Public packages
│   ├── sdk/             # SDK packages
│   │   ├── node/       # Node.js SDK
│   │   └── python/     # Python SDK
│   └── testcases/       # Test scenarios
├── frontend/            # React frontend
│   └── app/            # Main application
├── .github/            # GitHub workflows and templates
├── docs/               # Documentation (if exists)
└── README.md          # Main documentation
```

## Backend Setup

### 1. Clone the Repository

```bash
git clone https://github.com/performai/theforge.git
cd theforge/ai-agent-tester
```

### 2. Install Dependencies

```bash
go mod download
```

### 3. Set Environment Variables

Create a `.env` file in the `ai-agent-tester` directory:

```bash
# Required
OPENROUTER_API_KEY=your_openrouter_key_here

# Optional
PORT=8080
DATABASE_URL=sqlite://forge.db
LOG_LEVEL=debug
```

### 4. Run the Backend

```bash
# Development mode with hot reload
go run cmd/main.go -port 8080

# Or build and run
go build -o theforge ./cmd/main.go
./theforge -port 8080
```

### 5. Verify Backend is Running

```bash
curl http://localhost:8080/api/v1/health
```

Expected response: `{"status": "ok"}`

## Frontend Setup

### 1. Navigate to Frontend Directory

```bash
cd ../frontend/app
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

Create a `.env` file:

```bash
VITE_API_URL=http://localhost:8080
```

### 4. Run Development Server

```bash
npm run dev
```

The frontend will be available at `http://localhost:5173`

### 5. Build for Production

```bash
npm run build
```

Built files will be in `dist/`

## SDK Development

### Node.js SDK

```bash
cd ai-agent-tester/sdk/node

# Install dependencies
npm install

# Run tests
npm test

# Build
npm run build

# Link for local testing
npm link

# In your test project
npm link @forgeagent/sdk
```

### Python SDK

```bash
cd ai-agent-tester/sdk/python

# Create virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# Install in development mode
pip install -e .

# Run tests
pytest

# Build
python -m build
```

## Database Setup

### SQLite (Default)

No setup required. The database file `forge.db` is created automatically.

### PostgreSQL (Production)

1. **Install PostgreSQL**

```bash
# macOS
brew install postgresql

# Ubuntu
sudo apt-get install postgresql
```

2. **Create Database**

```bash
createdb theforge
```

3. **Update Connection String**

```bash
export DATABASE_URL=postgresql://user:password@localhost:5432/theforge
```

4. **Run Migrations**

```bash
cd ai-agent-tester
go run cmd/main.go migrate
```

## Running Tests

### Backend Tests

```bash
cd ai-agent-tester

# Run all tests
go test ./...

# Run with coverage
go test -cover ./...

# Run specific package
go test ./internal/api/...

# Run with verbose output
go test -v ./...
```

### Frontend Tests

```bash
cd frontend/app

# Run tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

### SDK Tests

**Node.js:**
```bash
cd ai-agent-tester/sdk/node
npm test
```

**Python:**
```bash
cd ai-agent-tester/sdk/python
pytest
```

## Debugging

### Backend (Go)

**Using VS Code:**

Create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Launch Backend",
      "type": "go",
      "request": "launch",
      "mode": "debug",
      "program": "${workspaceFolder}/ai-agent-tester/cmd/main.go",
      "env": {
        "PORT": "8080"
      },
      "args": ["-port", "8080"]
    }
  ]
}
```

**Using Delve:**

```bash
go install github.com/go-delve/delve/cmd/dlv@latest
dlv debug ./cmd/main.go
```

### Frontend (React)

**Using VS Code:**

Create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "chrome",
      "request": "launch",
      "name": "Launch Chrome",
      "url": "http://localhost:5173",
      "webRoot": "${workspaceFolder}/frontend/app/src"
    }
  ]
}
```

**Browser DevTools:**

- Open Chrome DevTools (F12)
- Go to Sources tab
- Set breakpoints in your code

## Building for Production

### Backend

```bash
cd ai-agent-tester

# Build for current platform
go build -o theforge ./cmd/main.go

# Build for multiple platforms
GOOS=linux GOARCH=amd64 go build -o theforge-linux ./cmd/main.go
GOOS=darwin GOARCH=amd64 go build -o theforge-macos ./cmd/main.go
GOOS=windows GOARCH=amd64 go build -o theforge.exe ./cmd/main.go
```

### Frontend

```bash
cd frontend/app

# Build
npm run build

# Preview production build
npm run preview
```

### SDKs

**Node.js:**
```bash
cd ai-agent-tester/sdk/node
npm run build
```

**Python:**
```bash
cd ai-agent-tester/sdk/python
python -m build
```

## Docker Development (Optional)

### Build and Run with Docker

```bash
# Build image
docker build -t theforge -f ai-agent-tester/Dockerfile .

# Run container
docker run -p 8080:8080 -e OPENROUTER_API_KEY=your_key theforge
```

### Docker Compose

Create `docker-compose.yml`:

```yaml
version: '3.8'

services:
  backend:
    build: ./ai-agent-tester
    ports:
      - "8080:8080"
    environment:
      - OPENROUTER_API_KEY=${OPENROUTER_API_KEY}
      - DATABASE_URL=postgresql://postgres:password@db:5432/theforge
    depends_on:
      - db
      
  db:
    image: postgres:15
    environment:
      - POSTGRES_PASSWORD=password
      - POSTGRES_DB=theforge
    volumes:
      - postgres_data:/var/lib/postgresql/data
      
  frontend:
    build: ./frontend/app
    ports:
      - "5173:5173"
    depends_on:
      - backend

volumes:
  postgres_data:
```

Run with:

```bash
docker-compose up -d
```

## Common Issues

### Port Already in Use

```bash
# Find process using port 8080
lsof -i :8080

# Kill the process
kill -9 <PID>
```

### Go Module Issues

```bash
# Clear module cache
go clean -modcache

# Re-download dependencies
go mod download
```

### Node Modules Issues

```bash
# Remove node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

### Python Virtual Environment Issues

```bash
# Recreate virtual environment
rm -rf venv
python -m venv venv
source venv/bin/activate
pip install -e .
```

## Makefile Commands

If you have `make` installed:

```bash
# Run all tests
make test

# Run backend
make run-backend

# Run frontend
make run-frontend

# Build everything
make build

# Lint code
make lint

# Format code
make fmt
```

## Next Steps

- Read the [Contributing Guide](CONTRIBUTING.md)
- Check out the [Architecture Documentation](ai-agent-tester/README.md)
- Join our [GitHub Discussions](https://github.com/performai/theforge/discussions)

## Getting Help

- **Documentation**: [The Forge Docs](https://theforge.dev/docs)
- **Issues**: [GitHub Issues](https://github.com/performai/theforge/issues)
- **Discussions**: [GitHub Discussions](https://github.com/performai/theforge/discussions)

---

Happy coding! 🚀
