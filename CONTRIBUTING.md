# Contributing to The Forge

First off, thank you for considering contributing to The Forge! It's people like you that make The Forge such a great tool for the AI agent community.

## Code of Conduct

This project and everyone participating in it is governed by our [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code. Please report unacceptable behavior to the project maintainers.

## How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check the existing issues as you might find out that you don't need to create one. When you are creating a bug report, please include as many details as possible:

* **Use a clear and descriptive title**
* **Describe the exact steps to reproduce the problem**
* **Provide specific examples to demonstrate the steps**
* **Describe the behavior you observed and what behavior you expected**
* **Include screenshots if possible**
* **Include environment details** (OS, Node/Python version, etc.)

**Example:**

```markdown
**Describe the bug**
The guard approval timeout doesn't trigger correctly when using async functions in Python.

**To Reproduce**
```python
@guard(check="hallucination", timeout=10)
async def test_func():
    await asyncio.sleep(15)
```

**Expected behavior**
Should raise GuardTimeoutError after 10 seconds.

**Actual behavior**
Function hangs indefinitely.

**Environment:**
- Python: 3.11
- theforge: 0.1.3
- OS: macOS 14.0
```

### Suggesting Enhancements

Enhancement suggestions are tracked as GitHub issues. When creating an enhancement suggestion, please include:

* **Use a clear and descriptive title**
* **Provide a detailed description of the suggested enhancement**
* **Explain why this enhancement would be useful**
* **List some examples of how this enhancement would be used**
* **Mention if you're willing to implement it**

### Pull Requests

* Fill in the required template
* Follow the coding style guidelines
* Include tests for new functionality
* Update documentation as needed
* Ensure all tests pass

## Development Setup

### Prerequisites

* Go 1.21+
* Node.js 18+ (for frontend and Node.js SDK)
* Python 3.9+ (for Python SDK)
* Git

### Backend Setup

```bash
# Clone the repository
git clone https://github.com/performai/theforge.git
cd theforge/ai-agent-tester

# Install dependencies
go mod download

# Run the backend
go run cmd/main.go -port 8080
```

### Frontend Setup

```bash
cd frontend/app

# Install dependencies
npm install

# Run development server
npm run dev
```

### SDK Development

**Node.js SDK:**
```bash
cd ai-agent-tester/sdk/node

# Install dependencies
npm install

# Run tests
npm test

# Build for release
npm run build
```

**Python SDK:**
```bash
cd ai-agent-tester/sdk/python

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install in development mode
pip install -e .

# Run tests
pytest
```

## Coding Guidelines

### General Principles

* **Keep it simple** - Prefer clarity over cleverness
* **Follow existing patterns** - Match the style of surrounding code
* **Write tests** - New features should include test coverage
* **Document public APIs** - Add JSDoc/Python docstrings
* **Handle errors gracefully** - Don't swallow errors silently

### Go Guidelines

* Follow [Effective Go](https://golang.org/doc/effective_go.html)
* Use `gofmt` for formatting
* Run `go vet` before committing
* Keep functions small and focused
* Use meaningful variable names

**Example:**
```go
// Good
func (s *Server) guardEvaluate(w http.ResponseWriter, r *http.Request) {
    var req types.GuardEvalRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        http.Error(w, "Invalid request", http.StatusBadRequest)
        return
    }
    // ...
}
```

### JavaScript/TypeScript Guidelines

* Use ES6+ features where appropriate
* Prefer `const` over `let`
* Use async/await over callbacks
* Add JSDoc comments for public functions
* Follow existing indentation (2 spaces)

**Example:**
```javascript
/**
 * Evaluate output against guard checks
 * @param {string} input - Original input
 * @param {string} output - Generated output
 * @param {Object} grounding - Context for evaluation
 * @returns {Promise<{score: number, reasoning: string}>}
 */
async function _evaluate(input, output, grounding, checkType) {
  const resp = await _httpPost("/api/v1/guard/evaluate", {
    input,
    output,
    grounding,
    check_type: checkType,
  });
  return { score: resp.score || 0.9, reasoning: resp.reasoning || "" };
}
```

### Python Guidelines

* Follow [PEP 8](https://pep8.org/)
* Use type hints where possible
* Add docstrings (Google style)
* Prefer async/await for I/O operations
* Use f-strings for formatting

**Example:**
```python
from typing import Any, Dict, Optional

def _evaluate(
    input_str: str,
    output_str: str,
    grounding: Dict[str, str],
    check_type: str,
) -> tuple[float, str]:
    """
    Send output to backend for scoring.
    
    Args:
        input_str: Original input string
        output_str: Generated output string
        grounding: Context for evaluation
        check_type: Type of check to run
        
    Returns:
        Tuple of (score, reasoning)
    """
    resp = _http_post("/api/v1/guard/evaluate", {
        "input": input_str,
        "output": output_str,
        "grounding": grounding,
        "check_type": check_type,
    })
    return resp.get("score", 0.9), resp.get("reasoning", "")
```

## Testing

### Backend Tests

```bash
cd ai-agent-tester

# Run all tests
go test ./...

# Run specific package tests
go test ./internal/api/...

# Run with coverage
go test -cover ./...
```

### Frontend Tests

```bash
cd frontend/app

# Run tests
npm test

# Run with coverage
npm run test:coverage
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

## Documentation

* Update README.md for user-facing changes
* Add inline code comments for complex logic
* Update API documentation for endpoint changes
* Include examples for new features

### Documentation Best Practices

* **Be concise** - Get to the point quickly
* **Use examples** - Show, don't just tell
* **Explain why** - Not just what the code does
* **Keep it updated** - Outdated docs are worse than no docs

## Release Process

### Version Numbering

We follow [Semantic Versioning](https://semver.org/):

* **MAJOR** - Breaking changes
* **MINOR** - New features (backward compatible)
* **PATCH** - Bug fixes (backward compatible)

### SDK Release Checklist

Before releasing a new SDK version:

- [ ] Update version in `package.json` / `pyproject.toml`
- [ ] Update CHANGELOG.md
- [ ] Run all tests
- [ ] Update documentation
- [ ] Test installation from tarball
- [ ] Create git tag
- [ ] Publish to npm/PyPI

### Publishing SDKs

```bash
# Dry run (recommended)
make release-sdks-dry-run

# Actual release
make release-sdks
```

## Community

### Communication

* **GitHub Issues** - Bug reports and feature requests
* **GitHub Discussions** - Questions and general discussion
* **Discord/Slack** - Real-time chat (link TBD)

### Recognition

Contributors will be recognized in:

* The CONTRIBUTORS.md file
* Release notes for significant contributions
* The project README for major contributions

## Questions?

Feel free to open an issue with the `[QUESTION]` prefix if you have any questions about contributing!

---

Thank you for contributing to The Forge! 🚀
