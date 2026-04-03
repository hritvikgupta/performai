name: ✨ Feature Request
description: Suggest an idea for this project
title: "[FEATURE]: <title>"
labels: ["enhancement", "triage"]
assignees: []
body:
  - type: markdown
    attributes:
      value: |
        Thanks for suggesting a feature! We appreciate your input.

  - type: textarea
    id: problem
    attributes:
      label: Is your feature request related to a problem?
      description: A clear and concise description of what the problem is. Ex. I'm always frustrated when [...]
      placeholder: I'm always frustrated when [...]

  - type: textarea
    id: solution
    attributes:
      label: Describe the solution you'd like
      description: A clear and concise description of what you want to happen.
    validations:
      required: true

  - type: textarea
    id: alternatives
    attributes:
      label: Describe alternatives you've considered
      description: A clear and concise description of any alternative solutions or features you've considered.

  - type: dropdown
    id: component
    attributes:
      label: Affected Component
      description: Which part of The Forge does this relate to?
      multiple: true
      options:
        - Node.js SDK
        - Python SDK
        - Guard System
        - Testing Platform
        - Observability/Tracing
        - Frontend/Dashboard
        - Backend API
        - Documentation
        - Other

  - type: textarea
    id: examples
    attributes:
      label: Examples
      description: |
        Provide code examples or pseudocode showing how this feature would be used.
        
        ```javascript
        // Example usage
        ```

  - type: textarea
    id: additional
    attributes:
      label: Additional context
      description: Add any other context, screenshots, or references about the feature request here.

  - type: checkboxes
    id: contribution
    attributes:
      label: Contribution
      description: Would you be interested in contributing this feature?
      options:
        - label: I would be willing to submit a PR for this feature
          required: false
