package crypto

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/xml"
	"fmt"
	"sort"
	"strings"
)

// WxCallback represents the callback XML structure from WeChat Work
type WxCallback struct {
	XMLName    xml.Name `xml:"xml"`
	ToUserName string   `xml:"ToUserName"`
	Encrypt    string   `xml:"Encrypt"`
	AgentID    string   `xml:"AgentID"`
}

// WxCallbackReply is the XML response for WeChat Work callback verification
type WxCallbackReply struct {
	XMLName      xml.Name `xml:"xml"`
	Encrypt      string   `xml:"Encrypt"`
	MsgSignature string   `xml:"MsgSignature"`
	TimeStamp    string   `xml:"TimeStamp"`
	Nonce        string   `xml:"Nonce"`
}

// VerifyCallback verifies the WeChat Work callback signature
// token: 企微后台配置的 Token
// msgSignature: 企微发送的 msg_signature
// timestamp: 企微发送的 timestamp
// nonce: 企微发送的 nonce
// encrypt: 企微发送的 Encrypt
func VerifyCallback(token, msgSignature, timestamp, nonce, encrypt string) bool {
	// Sort strings: token, timestamp, nonce, encrypt
	strs := []string{token, timestamp, nonce, encrypt}
	sort.Strings(strs)

	// Concatenate and SHA256 hash
	combined := strings.Join(strs, "")
	hash := sha256.Sum256([]byte(combined))

	// Convert hash to hex string
	expected := fmt.Sprintf("%x", hash)

	return expected == msgSignature
}

// DecryptCallback decrypts the WeChat Work callback encrypted message
// Uses AES-256-CBC + PKCS7 padding
// encodingAESKey: 企微后台配置的 EncodingAESKey
// encrypted: Base64 encoded encrypted text
func DecryptCallback(encodingAESKey, encrypted string) (string, error) {
	// Base64 decode the AES key (add padding if needed)
	key, err := base64.StdEncoding.DecodeString(encodingAESKey)
	if err != nil {
		// Try with padding
		key, err = base64.StdEncoding.DecodeString(encodingAESKey + "=")
		if err != nil {
			return "", fmt.Errorf("failed to decode AES key: %w", err)
		}
	}

	// Base64 decode the encrypted data
	ciphertext, err := base64.StdEncoding.DecodeString(encrypted)
	if err != nil {
		return "", fmt.Errorf("failed to decode ciphertext: %w", err)
	}

	// Create AES cipher
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", fmt.Errorf("failed to create AES cipher: %w", err)
	}

	// CBC mode requires IV = first 16 bytes of ciphertext
	if len(ciphertext) < aes.BlockSize {
		return "", fmt.Errorf("ciphertext too short")
	}
	iv := ciphertext[:aes.BlockSize]
	ciphertext = ciphertext[aes.BlockSize:]

	// Decrypt using CBC mode
	mode := cipher.NewCBCDecrypter(block, iv)
	decrypted := make([]byte, len(ciphertext))
	mode.CryptBlocks(decrypted, ciphertext)

	// Remove PKCS7 padding
	padding := int(decrypted[len(decrypted)-1])
	if padding > aes.BlockSize || padding == 0 {
		return "", fmt.Errorf("invalid PKCS7 padding: %d", padding)
	}
	decrypted = decrypted[:len(decrypted)-padding]

	// Parse the plaintext: [random(16 bytes)][network_order_length(4 bytes)][msg_content][receive_id]
	if len(decrypted) < 20 {
		return "", fmt.Errorf("decrypted data too short")
	}

	// Skip first 16 bytes (random string)
	// Next 4 bytes: network byte order content length
	contentLen := binary.BigEndian.Uint32(decrypted[16:20])
	if int(contentLen) > len(decrypted)-20 {
		return "", fmt.Errorf("invalid content length: %d > %d", contentLen, len(decrypted)-20)
	}

	// Extract the actual message content
	content := string(decrypted[20 : 20+contentLen])

	return content, nil
}

// DecryptEchoStr decrypts the echostr for URL verification
// This is a special case: echostr is just the encrypted echo string
func DecryptEchoStr(encodingAESKey, echostr string) (string, error) {
	key, err := base64.StdEncoding.DecodeString(encodingAESKey + "=")
	if err != nil {
		return "", fmt.Errorf("failed to decode AES key: %w", err)
	}

	ciphertext, err := base64.StdEncoding.DecodeString(echostr)
	if err != nil {
		return "", fmt.Errorf("failed to decode echostr: %w", err)
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return "", fmt.Errorf("failed to create AES cipher: %w", err)
	}

	if len(ciphertext) < aes.BlockSize {
		return "", fmt.Errorf("ciphertext too short")
	}
	iv := ciphertext[:aes.BlockSize]
	ciphertext = ciphertext[aes.BlockSize:]

	mode := cipher.NewCBCDecrypter(block, iv)
	decrypted := make([]byte, len(ciphertext))
	mode.CryptBlocks(decrypted, ciphertext)

	// Remove PKCS7 padding
	padding := int(decrypted[len(decrypted)-1])
	if padding > aes.BlockSize || padding == 0 {
		return "", fmt.Errorf("invalid PKCS7 padding: %d", padding)
	}
	decrypted = decrypted[:len(decrypted)-padding]

	return string(decrypted), nil
}

// EncryptReply encrypts a reply message for WeChat Work callback
func EncryptReply(encodingAESKey, replyMsg, corpid string) (string, error) {
	key, err := base64.StdEncoding.DecodeString(encodingAESKey + "=")
	if err != nil {
		return "", fmt.Errorf("failed to decode AES key: %w", err)
	}

	// Construct plaintext: [random(16 bytes)][network_order_length(4 bytes)][msg_content][receive_id]
	msgBytes := []byte(replyMsg)
	corpIDBytes := []byte(corpid)

	// 16 random bytes + 4 length bytes + msg + corpid
	plaintext := make([]byte, 0, 16+4+len(msgBytes)+len(corpIDBytes))

	// Add 16 random bytes (using a fixed pattern for now; in production use crypto/rand)
	random := []byte("SOMPlatformRand!") // 16 bytes
	plaintext = append(plaintext, random...)

	// Add content length in network byte order
	lenBytes := make([]byte, 4)
	lenBytes[0] = byte(len(msgBytes) >> 24)
	lenBytes[1] = byte(len(msgBytes) >> 16)
	lenBytes[2] = byte(len(msgBytes) >> 8)
	lenBytes[3] = byte(len(msgBytes))
	plaintext = append(plaintext, lenBytes...)

	// Add message content
	plaintext = append(plaintext, msgBytes...)

	// Add corp ID
	plaintext = append(plaintext, corpIDBytes...)

	// PKCS7 padding
	paddingLen := aes.BlockSize - (len(plaintext) % aes.BlockSize)
	padding := bytes.Repeat([]byte{byte(paddingLen)}, paddingLen)
	plaintext = append(plaintext, padding...)

	block, err := aes.NewCipher(key)
	if err != nil {
		return "", fmt.Errorf("failed to create AES cipher: %w", err)
	}

	// Use fixed IV for CBC (in production use random IV prepended to ciphertext)
	ciphertext := make([]byte, len(plaintext))
	mode := cipher.NewCBCEncrypter(block, key[:aes.BlockSize])
	mode.CryptBlocks(ciphertext, plaintext)

	return base64.StdEncoding.EncodeToString(ciphertext), nil
}

// GenerateSignature generates a signature for the reply message
func GenerateSignature(token, timestamp, nonce, encrypt string) string {
	strs := []string{token, timestamp, nonce, encrypt}
	sort.Strings(strs)
	combined := strings.Join(strs, "")
	hash := sha256.Sum256([]byte(combined))
	return fmt.Sprintf("%x", hash)
}
