package errors

import "fmt"

// ErrorLayer represents the layer in which an error occurred in the application architecture.
type ErrorLayer string

const (
	LayerHandler    ErrorLayer = "Handler"
	LayerService    ErrorLayer = "Service"
	LayerRepository ErrorLayer = "Repository"
	LayerExternal   ErrorLayer = "External"
)

// DomainError represents a structured domain error with code, message, layer, cause, and request ID.
// It implements the error interface and supports error chain unwrapping via Unwrap().
type DomainError struct {
	Code      string
	Message   string
	Layer     ErrorLayer
	Cause     error
	RequestID string
}

// Error implements the error interface, returning the human-readable message.
func (e *DomainError) Error() string {
	return e.Message
}

// Unwrap returns the underlying cause error, enabling errors.Is() and errors.As() chain checking.
func (e *DomainError) Unwrap() error {
	return e.Cause
}

// String implements fmt.Stringer, providing formatted output for debugging and logging.
func (e *DomainError) String() string {
	return fmt.Sprintf("[%s] %s (code=%s, request_id=%s)", e.Layer, e.Message, e.Code, e.RequestID)
}

// New creates a new DomainError without an underlying cause.
// Use this for errors originating within the application layers.
func New(code, message string, layer ErrorLayer, requestID string) *DomainError {
	return &DomainError{
		Code:      code,
		Message:   message,
		Layer:     layer,
		Cause:     nil,
		RequestID: requestID,
	}
}

// Wrap wraps an underlying cause error with domain error context.
// Use this to normalize external client errors (e.g., K8s, Redis, database) into DomainError.
func Wrap(cause error, code, message string, layer ErrorLayer, requestID string) *DomainError {
	return &DomainError{
		Code:      code,
		Message:   message,
		Layer:     layer,
		Cause:     cause,
		RequestID: requestID,
	}
}
