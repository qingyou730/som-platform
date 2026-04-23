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
