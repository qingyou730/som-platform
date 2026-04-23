# Phase 6: Frontend & Integration - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-23
**Phase:** 06-frontend-integration
**Areas discussed:** Navigation structure, Real-time log display, Credential input, Execution mode UI

---

## Navigation structure

| Option | Description | Selected |
|--------|-------------|----------|
| Flat sidebar items | Credentials, Hosts, Scripts, Executions as top-level sidebar items alongside Dashboard/Monitoring/Assets | |
| Nested under 运维 parent | All new pages nested under a collapsible 运维 (Operations) parent in sidebar | ✓ |
| Hybrid | Some flat, some nested based on usage frequency | |

**User's choice:** Nested under 运维 parent
**Notes:** Similar to existing "监控" parent pattern with AlertList under it. Groups related operations features together.

---

## Real-time log display

| Option | Description | Selected |
|--------|-------------|----------|
| Terminal emulator | Monospace font, dark background, ANSI color support, auto-scroll, xterm.js or similar | |
| Simple scrolling text | Monospace font, light/dark bg, line-by-line output, no ANSI colors | |
| Structured output cards | JSON-like cards per host with output, status, collapsible sections | ✓ |

**User's choice:** Structured output cards
**Notes:** Cards per host with output, status, collapsible sections. No ANSI colors needed — plain text output. Pattern similar to existing alert cards.

---

## Credential input

| Option | Description | Selected |
|--------|-------------|----------|
| Textarea only | Large textarea with monospace font, paste-only (no file upload), simple and works everywhere | |
| File upload only | Upload .pem/.key file, read content, store encrypted | |
| Both textarea and file upload | User can either paste content OR upload a file, whichever is convenient | ✓ |

**User's choice:** Both textarea and file upload
**Notes:** Private key credential supports both textarea (monospace, paste .pem content) and file upload (.pem/.key files). Both methods produce same encrypted storage.

---

## Execution mode UI

| Option | Description | Selected |
|--------|-------------|----------|
| Radio buttons | Two radio buttons: '串行执行' and '并行执行', simple and clear | ✓ |
| Toggle switch | On/Off toggle with label showing current mode | |
| Dropdown select | Select element with '串行' and '并行' options | |

**User's choice:** Radio buttons (Recommended)
**Notes:** Radio buttons for serial vs parallel. Default to Serial (safer). Clear labeling for non-technical users.

---

## Claude's Discretion

- Page layout details within each new page
- Table column choices for list views
- Form field ordering and grouping
- Loading states and error handling patterns
- Empty state designs

