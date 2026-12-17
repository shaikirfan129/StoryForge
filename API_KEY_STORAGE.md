# StoryForge API key storage

## Target
One settings experience for the PWA and Android APK, with platform-specific storage behind one adapter.

## Current implementation in this branch
- The PWA stores the OpenRouter key in origin-scoped IndexedDB, not localStorage.
- The UI never renders the saved key; it only reports whether one is configured.
- The key can be replaced or deleted from Settings.
- The adapter detects a native Capacitor runtime and delegates to a native bridge.

## Android secure-storage contract
The APK must provide `window.StoryForgeSecureStorage` with these asynchronous methods:
- `get(name): Promise<string | null>`
- `set(name, value): Promise<void>`
- `remove(name): Promise<void>`

The Android implementation must encrypt values with a key generated and held by Android Keystore (AES-GCM recommended), store only ciphertext in app-private storage, and expose only these narrow operations to JavaScript. Do not put the API key in Capacitor Preferences, localStorage, assets, build configuration, or source control.

The bridge is intentionally required rather than silently falling back to browser storage inside an APK. This prevents a native build from claiming secure storage when the native plugin is absent.

## Security notes
- IndexedDB is convenient persistence, not strong secret protection against same-origin script injection, browser-profile compromise, or device compromise. Use HTTPS, a restrictive Content Security Policy, and avoid third-party scripts where possible.
- A client-side API key can be extracted by a sufficiently compromised device or modified app. For shared/public distribution, prefer a server-side proxy with rate limits and per-user credentials.
- Never log the key, include it in analytics, or display it after saving.
- Existing StoryForge backups do not contain this key.

## Integration
The API-key settings UI is in the app header. The storage adapter is loaded from `api-key-storage.js`.
## Remaining integration tasks

These are intentionally tracked as follow-up work; they are not implemented by the current API-key settings change.

- [ ] **Android native secure storage:** Add and register a Capacitor native plugin that implements the `window.StoryForgeSecureStorage` bridge. Use an AES-GCM data-encryption key generated and protected by Android Keystore, and persist only encrypted values in app-private storage. Verify get, set, and remove on a real Android build.
- [ ] **Forge AI / OpenRouter request engine:** Build the AI writing request layer and connect it to the saved-key adapter. Read the key only at request time, send it as the OpenRouter authorization credential over HTTPS, and never log, render, export, or persist it in manuscript data. Add request/error handling and test with a user-supplied key.

Until both tasks are complete, the PWA key settings provide local key persistence only; the Android secure bridge and actual AI generation are not available yet.
