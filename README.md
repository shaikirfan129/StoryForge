# StoryForge

A mobile-first, installable story-writing PWA with a browser-side Forge / SFIE AI engine. GitHub Pages hosts the static app; OpenRouter supplies model inference. No Cloudflare service or custom backend server is used.

## Features in this edition

- Standalone books and series library
- Create and edit story details
- Chapter-based writing and reading views
- 12-section Story Bible for canon and continuity notes
- Local autosave in browser storage
- Import TXT and HTML stories
- Import and export JSON library backups
- PWA manifest and offline service-worker shell\n- Vihaan assistant routed through modular Forge / SFIE core\n- Task routing for ask, suggest, continue, draft, edit, improve, continuity review and archival summary\n- Bounded Story Bible + manuscript context builder\n- Shared OpenRouter provider adapter with timeout, request-size checks and readable error handling\n- Story Bible extraction through the Archivist task
- Responsive mobile-first interface using the StoryForge monochrome and warm-gold palette

## Deploy with GitHub Pages

1. Open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select **main** and **/(root)**, then save.
4. Open the published HTTPS URL and use Chrome's **Install app** or **Add to Home screen** option.

GitHub Pages is available for public repositories on GitHub Free. Private-repository Pages hosting requires an eligible paid plan. A published Pages site is publicly accessible unless private site access controls are available and enabled.

## Local data and backups

Stories are stored in this browser on this device. They are not automatically synchronized between browsers or devices. Export a JSON backup regularly, especially before clearing browser data or switching phones.

## AI status

The AI writing engine is not connected in this version. No OpenRouter key, API endpoint, or backend secret is included in this repository.
