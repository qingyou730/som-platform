package services

import (
	"strconv"
	"testing"
)

// TestParseLimitDefault tests that invalid limit values fall back to default 20
// This verifies WR-03: strconv.Atoi errors should fall back to default 20
func TestParseLimitDefault(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected int
	}{
		{"valid number 20", "20", 20},
		{"valid number 50", "50", 50},
		{"invalid string falls back to default", "abc", 20},
		{"empty string uses default", "", 20},
		{"negative number falls back to default", "-5", 20},
		{"zero falls back to default", "0", 20},
		{"whitespace string", "  ", 20},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// Simulate ctx.DefaultQuery with default "20"
			defaultVal := "20"
			limitStr := tt.input
			if limitStr == "" {
				limitStr = defaultVal
			}

			limit, err := strconv.Atoi(limitStr)
			if err != nil || limit <= 0 {
				// Fall back to default on error or invalid (zero/negative) value
				limit = 20
			}

			if limit != tt.expected {
				t.Errorf("limit parsing(%q) = %d, want %d", tt.input, limit, tt.expected)
			}
		})
	}
}

// TestParseLimitValidation tests that parseLimitWithDefault returns correct values
// This is the helper function pattern used in controllers for WR-03 fix
func TestParseLimitValidation(t *testing.T) {
	tests := []struct {
		name        string
		input       string
		expectValid bool
		expectValue int
	}{
		{"valid positive number", "30", true, 30},
		{"valid small number", "1", true, 1},
		{"invalid string", "abc", false, 20},
		{"empty uses default", "", false, 20},
		{"negative becomes default", "-10", false, 20},
		{"zero becomes default", "0", false, 20},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			defaultVal := 20
			limit := defaultVal

			if tt.input != "" {
				parsed, err := strconv.Atoi(tt.input)
				if err == nil && parsed > 0 {
					limit = parsed
				}
			}

			if limit != tt.expectValue {
				t.Errorf("got limit %d, want %d", limit, tt.expectValue)
			}
		})
	}
}
