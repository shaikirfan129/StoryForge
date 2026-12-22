# StoryForge Code Style

These rules apply to every StoryForge module, test, script and documentation change.

## Make code easy to read

- Use descriptive names for variables, functions, classes and files.
- Keep functions focused on one clear responsibility.
- Prefer straightforward control flow over clever shortcuts.
- Use consistent indentation and formatting within each file.
- Split long expressions into named steps when that improves understanding.
- Remove unused imports, unreachable code and duplicate active implementations.

## Explain decisions, not obvious syntax

- Add comments when they explain why a decision exists, a compatibility rule, or a non-obvious constraint.
- Do not add comments that merely repeat what the next line already says.
- Keep public module interfaces small and document important inputs, outputs and side effects.

## Preserve the working application

- Extend the existing architecture instead of replacing working features without a migration plan.
- Keep storage keys and existing user data compatible unless a deliberate migration is implemented.
- Build and test a replacement before moving its predecessor into an `old/` or legacy folder.
- Keep legacy code inactive; do not leave two competing implementations running.
- Update imports, service-worker precache paths and documentation when files move.

## Verify changes

- Add focused automated tests for new behavior and important failure cases.
- Run the full test suite and syntax checks before opening a pull request.
- Test data migrations and backup/restore paths without using the only copy of real user data.
- Report browser/device checks separately from automated tests; never describe an untested path as verified.
