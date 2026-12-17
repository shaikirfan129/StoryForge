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
