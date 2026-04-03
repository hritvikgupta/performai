name: 📚 Documentation Improvement
description: Suggest improvements or report issues with documentation
title: "[DOCS]: <title>"
labels: ["documentation", "triage"]
assignees: []
body:
  - type: markdown
    attributes:
      value: |
        Thanks for helping improve our documentation!

  - type: dropdown
    id: type
    attributes:
      label: Type of Issue
      description: What type of documentation issue is this?
      multiple: false
      options:
        - Typo / Error
        - Missing information
        - Unclear explanation
        - Outdated content
        - Broken link
        - Missing examples
        - Other

  - type: textarea
    id: description
    attributes:
      label: Description
      description: Describe what needs to be improved.
    validations:
      required: true

  - type: input
    id: page
    attributes:
      label: Affected Page/Section
      description: Link to or name of the affected documentation page
      placeholder: "e.g., README.md, docs/guard.md, etc."

  - type: textarea
    id: current
    attributes:
      label: Current Content (if applicable)
      description: Quote the current content if it's incorrect or unclear.
      render: markdown

  - type: textarea
    id: suggested
    attributes:
      label: Suggested Improvement
      description: Provide your suggested changes or additions.
      render: markdown

  - type: textarea
    id: additional
    attributes:
      label: Additional context
      description: Any other context or references that would be helpful.
