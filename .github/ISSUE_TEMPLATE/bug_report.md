name: 🐛 Bug Report
description: File a bug report
title: "[BUG]: <title>"
labels: ["bug", "triage"]
assignees: []
body:
  - type: markdown
    attributes:
      value: |
        Thanks for taking the time to fill out this bug report!

  - type: textarea
    id: description
    attributes:
      label: Describe the bug
      description: A clear and concise description of what the bug is.
      placeholder: Tell us what you see!
    validations:
      required: true

  - type: textarea
    id: reproduction
    attributes:
      label: To Reproduce
      description: Steps to reproduce the behavior
      placeholder: |
        1. Go to '...'
        2. Click on '....'
        3. Scroll down to '....'
        4. See error
    validations:
      required: true

  - type: textarea
    id: expected
    attributes:
      label: Expected behavior
      description: A clear and concise description of what you expected to happen.
    validations:
      required: true

  - type: textarea
    id: actual
    attributes:
      label: Actual behavior
      description: A clear and concise description of what actually happened.
    validations:
      required: true

  - type: dropdown
    id: sdk
    attributes:
      label: SDK / Platform
      description: Which SDK or platform are you using?
      multiple: true
      options:
        - Node.js SDK (@forgeagent/sdk)
        - Python SDK (theforge)
        - Backend (Go)
        - Frontend (React)
        - Other / All

  - type: input
    id: version
    attributes:
      label: Version
      description: What version of The Forge are you running? (check package.json or pyproject.toml)
      placeholder: "e.g., 1.0.3"
    validations:
      required: true

  - type: textarea
    id: environment
    attributes:
      label: Environment
      description: |
        Please provide:
        - OS: [e.g. macOS 14.0, Ubuntu 22.04]
        - Runtime version: [e.g. Node 18.17, Python 3.11, Go 1.21]
        - Any relevant framework versions: [e.g. Express 4.18, FastAPI 0.104]
      value: |
        - OS:
        - Runtime:
        - Frameworks:
    validations:
      required: true

  - type: textarea
    id: logs
    attributes:
      label: Logs / Screenshots
      description: If applicable, add logs, error messages, or screenshots to help explain your problem.
      render: shell

  - type: textarea
    id: additional
    attributes:
      label: Additional context
      description: Add any other context about the problem here (e.g. related issues, workarounds tried).
