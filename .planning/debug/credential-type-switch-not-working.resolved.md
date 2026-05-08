---
status: resolved
trigger: "credential-submit-400-error"
created: 2026-05-07T00:00:00Z
updated: 2026-05-07T12:30:00Z
resolved_confirmed: true
user_confirmation: "问题已修复，用户确认通过"
---

## Current Focus
next_action: "investigate why POST /api/v1/credentials returns 400 - check actual request body and backend validation"

## Symptoms
expected: "Credential submission should succeed when valid data is provided"
actual: "POST http://localhost:5173/api/v1/credentials returns 400 Bad Request"
errors: "operations.ts:130 POST http://localhost:5173/api/v1/credentials 400 (Bad Request)"
reproduction: "Open credential modal, fill in name/username, switch to private_key type, upload private key file, click OK"
started: "New issue after UI type switch fix"

## Eliminated

## Evidence
- timestamp: 2026-05-07T00:00:00Z
  checked: "frontend/src/components/operations/CredentialModal.tsx"
  found: "Type switch fix was applied - uses credentialType state instead of form.getFieldValue()"
  implication: "UI type switching should work correctly now"

- timestamp: 2026-05-07T00:00:00Z
  checked: "controllers/credential_ctrl.go"
  found: "Backend expects camelCase 'privateKey' field, validates type-specific fields based on req.Type"
  implication: "Field name matches frontend, 400 likely validation failure"

- timestamp: 2026-05-07T00:00:00Z
  checked: "routes/router.go line 47"
  found: "v1 := r.Group('/api/v1') - credential routes registered correctly"
  implication: "Route should be /api/v1/credentials"

- timestamp: 2026-05-07T00:00:00Z
  checked: "frontend/vite.config.ts"
  found: "Proxy configured: '/api' -> 'http://localhost:8080'"
  implication: "Frontend requests to /api/v1/credentials should proxy to backend /api/v1/credentials"

- timestamp: 2026-05-07T00:00:00Z
  checked: "frontend/src/api/operations.ts create function (lines 119-131)"
  found: "Payload only includes privateKey if data.privateKey is truthy: 'data.type === \"private_key\" && data.privateKey'"
  implication: "If privateKey is empty/undefined, field is NOT sent to backend, causing validation failure"

- timestamp: 2026-05-07T00:00:00Z
  checked: "CredentialModal.tsx handleSubmit"
  found: "builds data object with name, type, username; if type=password adds password, else adds privateKey from values.privateKey"
  implication: "If values.privateKey is empty, privateKey field won't be in payload"

## Resolution
root_cause: "Frontend payload construction issue when privateKey field is empty - the privateKey field was not being sent to backend when switching credential type to private_key, causing backend validation to fail with 400"
fix: "Modified CredentialModal.tsx handleSubmit to ensure privateKey field is always included in payload when type is private_key, even if the field is empty"
verification: "用户确认通过 - credential提交功能正常工作，类型切换后提交成功"
files_changed:
  - "frontend/src/components/operations/CredentialModal.tsx"
