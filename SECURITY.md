# Security Policy

## Supported Versions

We release patches for security vulnerabilities regularly. The following versions are currently supported with security updates:

| Version | Supported          |
| ------- | ------------------ |
| 1.x.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

We take the security of The Forge seriously. If you believe you have found a security vulnerability, please report it to us as described below.

**Please do NOT report security vulnerabilities through public GitHub issues.**

### How to Report

1. **Email**: Send a detailed report to **security@theforge.dev** (or open a private security advisory on GitHub)
2. **Include**:
   - Description of the vulnerability
   - Steps to reproduce the issue
   - Potential impact
   - Any suggested fixes (if available)
3. **Wait for response**: We will acknowledge receipt within 48 hours and provide a more detailed response within 72 hours

### What to Expect

* **Initial Response**: Within 48 hours, you'll receive an acknowledgment
* **Status Update**: Within 72 hours, we'll provide an initial assessment
* **Resolution Timeline**: We aim to resolve critical issues within 7 days
* **Disclosure**: We'll coordinate with you on public disclosure timing

## Security Best Practices

### For Users

#### API Keys and Tokens

* **Never commit API keys** to version control
* **Rotate keys regularly** - especially if you suspect compromise
* **Use environment variables** or secret management tools
* **Limit key permissions** - use separate keys for dev/staging/production

```bash
# Good
export THEFORGE_API_KEY="af_xxx"
go run cmd/main.go

# Bad - hardcoded key
# const API_KEY = "af_xxx"  # DON'T DO THIS
```

#### Production Deployments

* **Enable HTTPS** - Never run in production without TLS
* **Use strong authentication** - Require JWT for dashboard access
* **Restrict network access** - Use firewalls and VPCs
* **Monitor logs** - Set up alerts for suspicious activity
* **Keep dependencies updated** - Regularly run `go mod tidy` and `npm audit`

#### Guard System

* **Set appropriate thresholds** - Don't use defaults for high-risk applications
* **Review pending approvals** - Don't let approvals timeout without review
* **Use grounding** - Provide context to reduce false positives
* **Log all decisions** - Maintain audit trails for compliance

### For Contributors

#### Code Security

* **Validate all inputs** - Never trust user input
* **Use parameterized queries** - Prevent SQL injection
* **Escape outputs** - Prevent XSS in frontend
* **Implement rate limiting** - Prevent abuse
* **Handle errors safely** - Don't leak sensitive information

**Example (Go):**
```go
// Good - parameterized query
err := db.QueryRow(
    "SELECT * FROM users WHERE id = $1",
    userID,
).Scan(&user)

// Bad - SQL injection risk
// query := fmt.Sprintf("SELECT * FROM users WHERE id = %s", userID)
```

**Example (JavaScript):**
```javascript
// Good - escaped output
res.send(`<div>${escapeHtml(userInput)}</div>`);

// Bad - XSS risk
// res.send(`<div>${userInput}</div>`);
```

#### Dependency Management

* **Pin versions** - Use exact versions in package files
* **Review updates** - Check changelogs before updating
* **Remove unused deps** - Reduce attack surface
* **Monitor for vulnerabilities** - Use tools like `npm audit`, `govulncheck`

```bash
# Check for Go vulnerabilities
govulncheck ./...

# Check for Node.js vulnerabilities
npm audit

# Check for Python vulnerabilities
pip-audit
```

## Security Features

### Built-in Protections

The Forge includes several security features out of the box:

* **JWT Authentication** - Secure token-based auth for dashboard
* **API Key Authentication** - Key-based auth for SDK/API calls
* **CORS Protection** - Configurable cross-origin request policies
* **Input Validation** - Request validation on all endpoints
* **Audit Logging** - Track all authentication events

### Configuration Options

```go
// Secure production configuration
configure({
  // Require HTTPS
  enforceHTTPS: true,
  
  // Enable rate limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
  },
  
  // Secure CORS
  cors: {
    origin: "https://yourdomain.com",
    credentials: true
  },
  
  // Enable audit logging
  auditLog: true
})
```

## Incident Response

### Our Process

1. **Detection** - Vulnerability reported or discovered
2. **Triage** - Assess severity and impact
3. **Fix Development** - Develop and test patch
4. **Release** - Publish security update
5. **Disclosure** - Public advisory published
6. **Review** - Post-incident review and improvements

### Severity Levels

We use the following severity levels:

| Level | Response Time | Description |
|-------|--------------|-------------|
| **Critical** | 24-48 hours | Remote code execution, data breach |
| **High** | 72 hours | Authentication bypass, privilege escalation |
| **Medium** | 7 days | XSS, CSRF, information disclosure |
| **Low** | 30 days | Minor issues, best practice violations |

## Security Updates

### Notification Channels

Stay informed about security updates:

* **GitHub Security Advisories** - Watch the repository
* **Release Notes** - Check for security fixes
* **Twitter** - [@performai](https://twitter.com/performai) (example)
* **Mailing List** - Subscribe for security announcements (TBD)

### Automatic Updates

Enable automatic security updates where possible:

```bash
# Node.js - Enable Dependabot
# Add .github/dependabot.yml

# Python - Use pip-review
pip-review --auto --exclude=theforge

# Go - Use dependabot or renovate
go get -u ./...
```

## Acknowledgments

We would like to thank the following for their contributions to our security:

* All security researchers who responsibly disclose vulnerabilities
* The open-source community for security tools and guidance
* Contributors who help identify and fix security issues

## Contact

For security-related questions or concerns:

* **Email**: security@theforge.dev
* **GitHub**: Open a private security advisory
* **Emergency**: For critical issues, email with subject "[URGENT] Security Issue"

---

**Last Updated**: January 2024
