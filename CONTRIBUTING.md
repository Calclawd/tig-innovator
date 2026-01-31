# Contributing to TIG Innovator

Thank you for your interest in contributing to TIG Innovator! This document provides guidelines for contributing to the project.

## Code of Conduct

Be respectful, constructive, and helpful. We're all here to make this project better.

## How to Contribute

### Reporting Bugs

If you find a bug, please open an issue with:
- Clear description of the problem
- Steps to reproduce
- Expected vs actual behavior
- Environment details (OS, Node version, etc.)
- Relevant logs or error messages

### Suggesting Enhancements

Feature requests are welcome! Please include:
- Clear description of the feature
- Use case / why it's useful
- Possible implementation approach (optional)

### Pull Requests

1. **Fork the repository**
2. **Create a feature branch**: `git checkout -b feature/your-feature-name`
3. **Make your changes**:
   - Write clear, documented code
   - Follow the existing code style
   - Add tests for new functionality
   - Update documentation as needed
4. **Test your changes**: `npm run test && npm run typecheck`
5. **Commit with clear messages**: `git commit -m "feat: add awesome feature"`
6. **Push to your fork**: `git push origin feature/your-feature-name`
7. **Open a pull request**

## Development Setup

```bash
# Clone the repository
git clone https://github.com/daydreamsai/skills-market
cd skills-market/tig-innovator

# Install dependencies
npm install

# Run in development mode
npm run dev -- list vector_search

# Build
npm run build

# Run tests
npm test

# Type checking
npm run typecheck

# Linting
npm run lint
```

## Project Structure

```
tig-innovator/
├── src/
│   ├── cli.ts              # CLI entry point
│   ├── types.ts            # TypeScript types
│   ├── tig/
│   │   └── api.ts          # TIG API client
│   ├── optimizer/
│   │   └── analyzer.ts     # AI-powered optimizer
│   ├── benchmark/
│   │   └── runner.ts       # Benchmark harness
│   └── utils/
│       ├── config.ts       # Configuration manager
│       ├── logger.ts       # Logging system
│       ├── cache.ts        # Cache manager
│       ├── retry.ts        # Retry logic
│       └── progress.ts     # Progress tracking
├── tests/                  # Test files
├── examples/               # Usage examples
└── skills/                 # Agent instructions
```

## Coding Standards

### TypeScript

- Use TypeScript strict mode
- Provide proper type annotations
- Avoid `any` types when possible
- Use interfaces for data structures
- Document complex functions with JSDoc comments

### Style

- Use 2 spaces for indentation
- Use single quotes for strings
- Use trailing commas in multi-line objects/arrays
- Keep lines under 100 characters when reasonable
- Use descriptive variable names

### Commits

Follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `style:` - Code style changes (formatting, etc.)
- `refactor:` - Code refactoring
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks

Examples:
```
feat: add caching for algorithm listings
fix: handle network timeouts in API client
docs: update README with new commands
```

## Testing

- Write tests for new functionality
- Ensure all tests pass before submitting PR
- Aim for good code coverage (but don't obsess over 100%)
- Test edge cases and error conditions

## Documentation

- Update README.md for new features
- Add JSDoc comments for public APIs
- Include examples in `/examples` directory
- Update SKILL.md for agent instructions

## Performance Considerations

- Use caching appropriately
- Implement retry logic for network calls
- Log at appropriate levels (debug/info/warn/error)
- Track progress for long-running operations
- Handle errors gracefully

## Questions?

- Open an issue for questions
- Join the discussion in existing issues/PRs
- Check the [TIG Foundation docs](https://docs.tig.foundation)

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
