---
wave: 1
depends_on: []
requirements: [CRED-01, CRED-02]
files_modified: [pkg/crypto/aes.go, pkg/crypto/aes_test.go]
autonomous: true
---

# Wave 1: AES-256-GCM Encryption Package

## Overview

Build the foundational encryption package using Go standard library `crypto/aes` + `crypto/cipher`. This package provides AES-256-GCM encryption/decryption for SSH credentials (passwords and private keys).

## Decisions from Research

- **D-01:** AES-256-GCM with 12-byte random nonce prepended to ciphertext
- **D-02:** Key sourced from config (environment variable via Viper), not hardcoded
- **D-03:** Hex encoding for key representation (easy to verify length visually)

---

## Task 1: Create AES-256-GCM Encryption Package

### Action

Create `pkg/crypto/aes.go` with the following implementation:

```go
package crypto

import (
    "crypto/aes"
    "crypto/cipher"
    "crypto/rand"
    "encoding/hex"
    "errors"
    "io"
)

// Encrypt encrypts plaintext using AES-256-GCM.
// Returns nonce prepended ciphertext (nonce || ciphertext || tag).
// Key must be 32 bytes (256 bits).
func Encrypt(plaintext []byte, keyHex string) ([]byte, error) {
    key, err := hex.DecodeString(keyHex)
    if err != nil {
        return nil, errors.New("invalid key format: must be hex encoded")
    }
    if len(key) != 32 {
        return nil, errors.New("invalid key length: must be 32 bytes (256 bits)")
    }

    block, err := aes.NewCipher(key)
    if err != nil {
        return nil, err
    }

    gcm, err := cipher.NewGCM(block)
    if err != nil {
        return nil, err
    }

    nonce := make([]byte, gcm.NonceSize())
    if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
        return nil, err
    }

    // nonce prepended to ciphertext for easy parsing by recipient
    return gcm.Seal(nonce, nonce, plaintext, nil), nil
}

// Decrypt decrypts ciphertext using AES-256-GCM.
// Expects nonce prepended ciphertext (nonce || ciphertext || tag).
// Key must be 32 bytes (256 bits).
func Decrypt(ciphertext []byte, keyHex string) ([]byte, error) {
    key, err := hex.DecodeString(keyHex)
    if err != nil {
        return nil, errors.New("invalid key format: must be hex encoded")
    }
    if len(key) != 32 {
        return nil, errors.New("invalid key length: must be 32 bytes (256 bits)")
    }

    block, err := aes.NewCipher(key)
    if err != nil {
        return nil, err
    }

    gcm, err := cipher.NewGCM(block)
    if err != nil {
        return nil, err
    }

    nonceSize := gcm.NonceSize()
    if len(ciphertext) < nonceSize {
        return nil, errors.New("ciphertext too short")
    }

    nonce, ciphertext := ciphertext[:nonceSize], ciphertext[nonceSize:]
    return gcm.Open(nil, nonce, ciphertext, nil)
}
```

### read_first

- `03-RESEARCH.md` — Encryption implementation details (Section 1)
- `03-CONTEXT.md` — D-01, D-02, D-03 decisions

### acceptance_criteria

- [ ] `grep -n "func Encrypt" pkg/crypto/aes.go` returns the Encrypt function signature
- [ ] `grep -n "func Decrypt" pkg/crypto/aes.go` returns the Decrypt function signature
- [ ] `grep -n "gcm.NonceSize()" pkg/crypto/aes.go` confirms nonce size usage
- [ ] `grep -n "gcm.Seal" pkg/crypto/aes.go` confirms GCM sealing
- [ ] `grep -n "gcm.Open" pkg/crypto/aes.go` confirms GCM opening
- [ ] `grep -n "hex.DecodeString" pkg/crypto/aes.go` confirms hex key parsing
- [ ] `grep -n "rand.Reader" pkg/crypto/aes.go` confirms random nonce generation

---

## Task 2: Create AES-256-GCM Unit Tests

### Action

Create `pkg/crypto/aes_test.go`:

```go
package crypto

import (
    "bytes"
    "testing"
)

func TestEncryptDecrypt(t *testing.T) {
    // 32-byte key (256-bit) in hex = 64 hex characters
    key := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

    plaintext := []byte("hello world")

    ciphertext, err := Encrypt(plaintext, key)
    if err != nil {
        t.Fatalf("Encrypt failed: %v", err)
    }

    if bytes.Equal(plaintext, ciphertext) {
        t.Fatal("ciphertext should differ from plaintext")
    }

    decrypted, err := Decrypt(ciphertext, key)
    if err != nil {
        t.Fatalf("Decrypt failed: %v", err)
    }

    if !bytes.Equal(plaintext, decrypted) {
        t.Fatalf("decrypted != plaintext: %s != %s", decrypted, plaintext)
    }
}

func TestDecryptWithWrongKey(t *testing.T) {
    key1 := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    key2 := "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"

    plaintext := []byte("secret data")

    ciphertext, err := Encrypt(plaintext, key1)
    if err != nil {
        t.Fatalf("Encrypt failed: %v", err)
    }

    _, err = Decrypt(ciphertext, key2)
    if err == nil {
        t.Fatal("Decrypt should fail with wrong key")
    }
}

func TestDecryptWithInvalidKey(t *testing.T) {
    key := "not-a-valid-hex-key"
    ciphertext := []byte("some ciphertext")

    _, err := Decrypt(ciphertext, key)
    if err == nil {
        t.Fatal("Decrypt should fail with invalid key format")
    }
}

func TestDecryptWithShortCiphertext(t *testing.T) {
    key := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    ciphertext := []byte("short")

    _, err := Decrypt(ciphertext, key)
    if err == nil {
        t.Fatal("Decrypt should fail with short ciphertext")
    }
}

func TestEncryptKeyLengthValidation(t *testing.T) {
    // 31 bytes = invalid
    shortKey := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde"

    _, err := Encrypt([]byte("test"), shortKey)
    if err == nil {
        t.Fatal("Encrypt should fail with invalid key length")
    }
}
```

### read_first

- `pkg/crypto/aes.go` (file being tested)

### acceptance_criteria

- [ ] `grep -n "func TestEncryptDecrypt" pkg/crypto/aes_test.go` confirms test exists
- [ ] `grep -n "func TestDecryptWithWrongKey" pkg/crypto/aes_test.go` confirms test exists
- [ ] `go test ./pkg/crypto/...` passes with zero failures

---

## Wave 1 Deliverables

| File | Status |
|------|--------|
| `pkg/crypto/aes.go` | Created with Encrypt/Decrypt functions |
| `pkg/crypto/aes_test.go` | Created with unit tests |

---

## Notes

- No external dependencies beyond Go standard library
- Key format: hex-encoded 32 bytes (64 hex characters)
- Nonce: 12 bytes, randomly generated, prepended to ciphertext
- GCM tag: 16 bytes, appended by GCM automatically

---

*Wave 1 plan created: 2026-04-22*
