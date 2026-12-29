# Work Deck Dev Utils

A standalone, cross-platform, **100% offline, local-first** developer utility suite for VS Code — built by **BrahmaByte** (`Apache-2.0`). Works standalone for any VS Code user and integrates seamlessly as a companion extension launched by **Work Deck** (`BrahmaByte.devdashboardv1`).

![Work Deck Dev Utils](assets/screenshots/demo.gif)

## Privacy & Security Guarantees

- **100% Offline & In-Memory Only:** Zero network requests, zero telemetry, zero remote scripts or fonts.
- **Zero Payload Persistence:** User inputs and outputs are never written to disk, `settings.json`, `globalState`, `vscode.setState()`, or logs. Only UI preferences (theme + last selected tool) are stored.
- **Auto-Clear on Hide/Close:** Every tool has a 1-click **Clear** button, and all sensitive payloads are cleared automatically when the panel hides or closes.
- **Hardened Webview:** Strict nonce-based CSP (`default-src 'none'`), allowlisted message validation, zero `innerHTML`/`eval`/`new Function`, safe YAML JSON-schema with depth & alias-bomb guards, POSIX/PowerShell cURL quoting with CRLF rejection, and input size caps.

## Included Utilities

| Tool | Command / Deep-Link ID | Description |
| --- | --- | --- |
| **Data Converter** | `converter` | JSON ↔ YAML → Markdown Table / CSV with RFC 4180 quoting & Excel formula-injection guard |
| **Visual cURL Builder** | `curl` | Method, two-way Query Params, Headers, Auth (masked), Body, `-L`/`-i` flags → Bash/Zsh & PowerShell (never executes) |
| **String & Text Tools** | `string` | 7 case formats, trim, dedupe, sort A–Z/Z–A, reverse, JSON escape/unescape, text stats |
| **JWT Decoder** | `jwt` | Offline Base64URL header/payload inspector, `iat`/`nbf`/`exp` timestamps, status pill |
| **Base64 & URL Codec** | `codec` | UTF-8 safe Base64 (standard & URL-safe) and URL encode/decode with 1-click Swap |
| **Formatter & Diff** | `diff` | JSON/YAML pretty-print, minify, sort keys, and line diff |
| **Epoch & Timezones** | `epoch` | Unix seconds/ms ↔ ISO-8601 ↔ UTC, Local, and common IANA timezones + Now |
| **Regex Tester** | `regex` | Pattern + flags (`g`, `i`, `m`, `s`, `u`), match list, and capture group table |
| **Cron Explainer** | `cron` | 5-field cron plain-English schedule + next 5 Local & UTC run times |
| **Query Params ↔ JSON** | `query` | Parse URL/query string into editable JSON and rebuild cleanly |
| **UUID v4 & Hasher** | `hash` | Bulk UUID v4 generator + SHA-256 / SHA-384 / SHA-512 via Web Crypto |

## Companion Integration (Work Deck)

External extensions can open the Launcher Hub or deep-link directly to any utility:

```ts
await vscode.commands.executeCommand('devutils.open');
await vscode.commands.executeCommand('devutils.open', { tool: 'curl' });
```

## Development

```bash
npm install
npm run check          # Prettier, ESLint, TypeScript, and unit/security tests
npm run test:visual    # Offline Playwright visual & interaction checks
npm run package        # Build .vsix
npm run verify:vsix    # Verify VSIX size (< 2 MB) and contents
```
