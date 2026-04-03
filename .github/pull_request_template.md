name: 📝 Pull Request
description: Create a pull request to contribute to The Forge
title: "<title>"
labels: []
assignees: []
body:
  - type: markdown
    attributes:
      value: |
        Thanks for your contribution! Please fill out this template to help us review your PR.
        
        **Before submitting:**
        - Read our [Contributing Guide](CONTRIBUTING.md)
        - Ensure your code follows our coding guidelines
        - Add tests for new functionality
        - Update documentation as needed

  - type: textarea
    id: description
    attributes:
      label: Description
      description: A clear and concise description of what your PR does.
    validations:
      required: true

  - type: dropdown
    id: type
    attributes:
      label: Type of Change
      description: What type of change is this?
      multiple: true
      options:
        - Bug fix (non-breaking change that fixes an issue)
        - New feature (non-breaking change that adds functionality)
        - Breaking change (fix or feature that would cause existing functionality to change)
        - Documentation update
        - Code refactoring
        - Performance improvement
        - Test addition
        - CI/CD improvement
        - Other

  - type: textarea
    id: motivation
    attributes:
      label: Motivation and Context
      description: Why is this change needed? What problem does it solve?
      placeholder: |
        - Fixes #<issue_number> if applicable
        - Describe the motivation behind this change

  - type: textarea
    id: testing
    attributes:
      label: Testing Done
      description: Describe the testing you performed
      placeholder: |
        - [ ] Added unit tests
        - [ ] Added integration tests
        - [ ] Manually tested
        - [ ] All existing tests pass
        
        Details:
    validations:
      required: true

  - type: checkboxes
    id: checklist
    attributes:
      label: PR Checklist
      description: Please ensure your PR meets these requirements
      options:
        - label: My code follows the project's coding guidelines
          required: true
        - label: I have performed a self-review of my code
          required: true
        - label: I have commented my code, particularly in hard-to-understand areas
          required: false
        - label: I have updated the documentation accordingly
          required: false
        - label: My changes generate no new warnings
          required: true
        - label: I have added tests that prove my fix/feature works
          required: false
        - label: All new and existing tests pass locally
          required: true
        - label: Any dependent changes have been merged and published
          required: false

  - type: textarea
    id: screenshots
    attributes:
      label: Screenshots / Recordings (if applicable)
      description: For UI changes, please include screenshots or screen recordings.
      placeholder: Drag and drop images here

  - type: textarea
    id: additional
    attributes:
      label: Additional Notes
      description: Any other information that would be helpful for reviewers

  - type: input
    id: issues
    attributes:
      label: Related Issues
      description: Link any related issues (e.g., "Fixes #123, Closes #456")
      placeholder: "Fixes #<issue_number>"
