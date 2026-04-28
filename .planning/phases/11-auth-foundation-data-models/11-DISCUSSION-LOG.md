# Phase 11: Auth Foundation & Data Models - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-28
**Phase:** 11-auth-foundation-data-models
**Areas discussed:** Registration & Status

---

## Registration & Status

| Option | Description | Selected |
|--------|-------------|----------|
| 必须填写拒绝原因 | 规范化，用户收到通知时知道被拒原因 | ✓ |
| 可选填拒绝原因 | 管理员操作更快速，适合紧急场景 | |

**User's choice:** 必须填写原因
**Notes:** 用户需要知道被拒原因，提升体验

---

| Option | Description | Selected |
|--------|-------------|----------|
| 可以重新注册 | 用户修改信息后可重新申请，新申请覆盖旧的rejected记录 | ✓ |
| 需要管理员手动改回pending | 更可控，防止用户反复提交骚扰 | |

**User's choice:** 可以重新注册
**Notes:** 新申请覆盖旧的 rejected 记录，操作便捷

---

| Option | Description | Selected |
|--------|-------------|----------|
| 在User表增加字段 | 简单直接，rejected_at + reject_reason字段 | |
| 单独的审批记录表 | 更规范，可追溯历史审批记录（Approve/Reject历史） | ✓ |

**User's choice:** 单独的审批记录表
**Notes:** 可追溯审批历史，支持审计需求

---

## Deferred Ideas

No scope creep occurred — all discussion stayed within Phase 11 domain.
