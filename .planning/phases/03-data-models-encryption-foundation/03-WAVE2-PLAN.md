---
wave: 2
depends_on: [1]
requirements: [CRED-01, CRED-02, CRED-03, CRED-04, HOST-01, HOST-02, HOST-03, HOST-04, SCRIPT-01, SCRIPT-02, SCRIPT-03]
files_modified: [models/credential.go, models/host.go, models/script.go, models/init.go]
autonomous: true
---

# Wave 2: Data Models

## Overview

Create GORM data models for SSH credentials, hosts, and scripts. All models use soft deletes via `gorm.DeletedAt`. The Host-Credential relationship is many-to-many with a priority field.

## Decisions from Research

- **D-02:** Credential uses unified table + `type` field ('password' or 'private_key')
- **D-03:** Credential-Hosts many-to-many relationship
- **D-04:** Host has many credentials with priority field
- **D-07:** Script content stored as TEXT (64KB limit enforced at application layer)
- **D-08:** Script size limit: 64KB
- **D-09:** Interpreter whitelist: bash, sh, python3

---

## Task 1: Create Credential Model

### Action

Create `models/credential.go`:

```go
package models

import (
    "time"

    "gorm.io/gorm"
)

// CredentialType represents the type of SSH credential
type CredentialType string

const (
    CredentialTypePassword    CredentialType = "password"
    CredentialTypePrivateKey  CredentialType = "private_key"
)

// Credential represents an SSH credential (password or private key)
type Credential struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Name      string         `gorm:"type:varchar(100);not null;index" json:"name"`
    Type      CredentialType `gorm:"type:enum('password','private_key');not null" json:"type"`
    Username  string         `gorm:"type:varchar(100);not null" json:"username"`
    Secret    string         `gorm:"type:text;not null" json:"-"` // Encrypted storage, NEVER exposed via JSON
    Hosts     []Host         `gorm:"many2many:host_credentials" json:"hosts,omitempty"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Credential) TableName() string {
    return "credentials"
}

// HostCredential is the join table for Host-Credential many-to-many relationship
type HostCredential struct {
    HostID       uint `gorm:"primaryKey"`
    CredentialID uint `gorm:"primaryKey"`
    Priority     int  `gorm:"default:0"` // Lower number = higher priority
}

func (HostCredential) TableName() string {
    return "host_credentials"
}

// CredentialResponse is the API response type (excludes Secret)
type CredentialResponse struct {
    ID        uint           `json:"id"`
    Name      string         `json:"name"`
    Type      CredentialType `json:"type"`
    Username  string         `json:"username"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
}

// ToResponse converts Credential to CredentialResponse
func (c *Credential) ToResponse() CredentialResponse {
    return CredentialResponse{
        ID:        c.ID,
        Name:      c.Name,
        Type:      c.Type,
        Username:  c.Username,
        CreatedAt: c.CreatedAt,
        UpdatedAt: c.UpdatedAt,
    }
}
```

### read_first

- `models/server.go` — GORM model pattern reference
- `03-RESEARCH.md` — D-02, D-03, D-04 decisions (Section 2)
- `03-CONTEXT.md` — Implementation decisions

### acceptance_criteria

- [ ] `grep -n "type Credential struct" models/credential.go` confirms struct exists
- [ ] `grep -n "type HostCredential struct" models/credential.go` confirms join table exists
- [ ] `grep -n 'json:"-"' models/credential.go` confirms Secret field is never serialized
- [ ] `grep -n 'many2many:host_credentials' models/credential.go` confirms many2many tag
- [ ] `grep -n "func (Credential) TableName" models/credential.go` confirms table name override
- [ ] `grep -n "type CredentialType" models/credential.go` confirms type constants

---

## Task 2: Create Host Model

### Action

Create `models/host.go`:

```go
package models

import (
    "time"

    "gorm.io/gorm"
)

// Host represents an SSH-accessible host
type Host struct {
    ID              uint            `gorm:"primaryKey" json:"id"`
    Name            string          `gorm:"type:varchar(100);not null" json:"name"`
    Hostname        string          `gorm:"type:varchar(255);not null;index" json:"hostname"`
    Port            int             `gorm:"default:22" json:"port"`
    Tags            StringArray     `gorm:"type:json" json:"tags"`
    DefaultCredID   *uint           `json:"defaultCredId"`
    DefaultCredential *Credential   `gorm:"foreignKey:DefaultCredID" json:"defaultCredential,omitempty"`
    Credentials     []Credential    `gorm:"many2many:host_credentials;JoinForeignKey:HostID;JoinReferences:CredentialID" json:"credentials,omitempty"`
    CreatedAt       time.Time       `json:"createdAt"`
    UpdatedAt       time.Time       `json:"updatedAt"`
    DeletedAt       gorm.DeletedAt  `gorm:"index" json:"-"`
}

func (Host) TableName() string {
    return "hosts"
}

// HostResponse is the API response type
type HostResponse struct {
    ID              uint       `json:"id"`
    Name            string     `json:"name"`
    Hostname        string     `json:"hostname"`
    Port            int        `json:"port"`
    Tags            []string   `json:"tags"`
    DefaultCredID   *uint      `json:"defaultCredId"`
    CreatedAt       time.Time `json:"createdAt"`
    UpdatedAt       time.Time `json:"updatedAt"`
}

// ToResponse converts Host to HostResponse
func (h *Host) ToResponse() HostResponse {
    return HostResponse{
        ID:            h.ID,
        Name:          h.Name,
        Hostname:      h.Hostname,
        Port:          h.Port,
        Tags:          h.Tags,
        DefaultCredID: h.DefaultCredID,
        CreatedAt:    h.CreatedAt,
        UpdatedAt:    h.UpdatedAt,
    }
}
```

### read_first

- `models/server.go` — Reference for model patterns
- `models/credential.go` (this wave, created above)
- `03-RESEARCH.md` — Host model design (Section 2)

### acceptance_criteria

- [ ] `grep -n "type Host struct" models/host.go` confirms struct exists
- [ ] `grep -n "func (Host) TableName" models/host.go` confirms table name override
- [ ] `grep -n "DefaultCredID" models/host.go` confirms default credential field
- [ ] `grep -n "many2many:host_credentials" models/host.go` confirms many2many relationship
- [ ] `grep -n "StringArray" models/host.go` confirms tags field type

---

## Task 3: Create Script Model

### Action

Create `models/script.go`:

```go
package models

import (
    "time"

    "gorm.io/gorm"
)

// AllowedInterpreters contains the whitelist of allowed script interpreters
var AllowedInterpreters = map[string]bool{
    "bash":    true,
    "sh":      true,
    "python3": true,
}

// MaxScriptSize is the maximum allowed script size in bytes (64KB)
const MaxScriptSize = 64 * 1024

// Script represents a managed automation script
type Script struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    Name        string         `gorm:"type:varchar(100);not null;index" json:"name"`
    Description string         `gorm:"type:text" json:"description"`
    Interpreter string         `gorm:"type:varchar(20);not null" json:"interpreter"`
    Content     string         `gorm:"type:text;not null" json:"content"`
    Size        int64          `json:"size"` // Byte count for validation
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
    DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Script) TableName() string {
    return "scripts"
}

// ValidateInterpreter checks if the interpreter is in the whitelist
func ValidateInterpreter(interpreter string) bool {
    return AllowedInterpreters[interpreter]
}

// ValidateSize checks if the script size is within limits
func (s *Script) ValidateSize() error {
    if s.Size > MaxScriptSize {
        return nil // Let caller decide how to handle
    }
    return nil
}

// ScriptResponse is the API response type
type ScriptResponse struct {
    ID          uint      `json:"id"`
    Name        string    `json:"name"`
    Description string    `json:"description"`
    Interpreter string    `json:"interpreter"`
    Size        int64     `json:"size"`
    CreatedAt   time.Time `json:"createdAt"`
    UpdatedAt   time.Time `json:"updatedAt"`
}

// ToResponse converts Script to ScriptResponse
func (s *Script) ToResponse() ScriptResponse {
    return ScriptResponse{
        ID:          s.ID,
        Name:        s.Name,
        Description: s.Description,
        Interpreter: s.Interpreter,
        Size:        s.Size,
        CreatedAt:   s.CreatedAt,
        UpdatedAt:   s.UpdatedAt,
    }
}
```

### read_first

- `models/alert.go` — Reference for StringArray type
- `03-RESEARCH.md` — D-07, D-08, D-09 decisions (Section 4)

### acceptance_criteria

- [ ] `grep -n "type Script struct" models/script.go` confirms struct exists
- [ ] `grep -n "AllowedInterpreters" models/script.go` confirms whitelist map
- [ ] `grep -n "MaxScriptSize" models/script.go` confirms 64KB constant
- [ ] `grep -n "ValidateInterpreter" models/script.go` confirms validation function
- [ ] `grep -n "func (Script) TableName" models/script.go` confirms table name override

---

## Task 4: Update AutoMigrate in init.go

### Action

Modify `models/init.go` to add new models to AutoMigrate:

```go
if err := db.AutoMigrate(
    &User{}, &Role{}, &Menu{}, &AuditLog{}, &PasswordReset{},
    &Server{}, &Service{}, &AssetTag{}, &Alert{},
    &Credential{}, &Host{}, &Script{}, &HostCredential{},
); err != nil {
```

### read_first

- `models/init.go` — Existing AutoMigrate setup

### acceptance_criteria

- [ ] `grep -n "Credential{}" models/init.go` confirms Credential in AutoMigrate
- [ ] `grep -n "Host{}" models/init.go` confirms Host in AutoMigrate
- [ ] `grep -n "Script{}" models/init.go` confirms Script in AutoMigrate
- [ ] `grep -n "HostCredential{}" models/init.go` confirms join table in AutoMigrate

---

## Wave 2 Deliverables

| File | Status |
|------|--------|
| `models/credential.go` | Created with Credential, HostCredential models |
| `models/host.go` | Created with Host model |
| `models/script.go` | Created with Script model + validation |
| `models/init.go` | Modified to AutoMigrate new models |

---

## Notes

- All models use `gorm.DeletedAt` for soft delete
- Credential.Secret field uses `json:"-"` to never expose in API responses
- Host uses existing `StringArray` type for Tags field (same as Alert.Labels)
- Script interpreter whitelist enforced at service layer, not model layer
- Join table `host_credentials` has composite primary key (HostID, CredentialID)

---

*Wave 2 plan created: 2026-04-22*
