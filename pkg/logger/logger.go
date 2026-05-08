package logger

import (
	"context"

	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

var logger *zap.Logger

// requestIDKey is a context key for request ID storage.
// Using an empty struct type ensures no collisions with other context values.
type requestIDKey struct{}

// ContextLogger provides context-aware logging with request ID injection.
type ContextLogger struct {
	logger     *zap.Logger
	requestID  string
	callerSkip int
}

// WithRequestID extracts the request ID from context and returns a context-aware logger.
// This function looks for a value stored under requestIDKey{} in the context.
func WithRequestID(ctx context.Context) *ContextLogger {
	var requestID string
	if ctx != nil {
		if val := ctx.Value(requestIDKey{}); val != nil {
			if s, ok := val.(string); ok {
				requestID = s
			}
		}
	}
	return &ContextLogger{
		logger:     logger,
		requestID:  requestID,
		callerSkip: 2,
	}
}

// Info logs an info level message with request ID field injected.
func (l *ContextLogger) Info(msg string, fields ...zap.Field) {
	if l.requestID != "" {
		fields = append(fields, zap.String("request_id", l.requestID))
	}
	l.logger.Info(msg, fields...)
}

// Error logs an error level message with request ID field injected.
func (l *ContextLogger) Error(msg string, fields ...zap.Field) {
	if l.requestID != "" {
		fields = append(fields, zap.String("request_id", l.requestID))
	}
	l.logger.Error(msg, fields...)
}

// Warn logs a warning level message with request ID field injected.
func (l *ContextLogger) Warn(msg string, fields ...zap.Field) {
	if l.requestID != "" {
		fields = append(fields, zap.String("request_id", l.requestID))
	}
	l.logger.Warn(msg, fields...)
}

// Debug logs a debug level message with request ID field injected.
func (l *ContextLogger) Debug(msg string, fields ...zap.Field) {
	if l.requestID != "" {
		fields = append(fields, zap.String("request_id", l.requestID))
	}
	l.logger.Debug(msg, fields...)
}

func Init(level string) {
	var zapLevel zapcore.Level
	switch level {
	case "debug":
		zapLevel = zapcore.DebugLevel
	case "info":
		zapLevel = zapcore.InfoLevel
	case "warn":
		zapLevel = zapcore.WarnLevel
	case "error":
		zapLevel = zapcore.ErrorLevel
	default:
		zapLevel = zapcore.InfoLevel
	}

	cfg := zap.NewProductionConfig()
	cfg.Level = zap.NewAtomicLevelAt(zapLevel)
	// Enable caller info with skip of 2 to account for L() wrapper and Info/Error call
	cfg.EncoderConfig.FunctionKey = "caller"
	var err error
	logger, err = cfg.Build(zap.AddCaller(), zap.AddCallerSkip(2))
	if err != nil {
		panic("failed to initialize logger: " + err.Error())
	}
}

func L() *zap.Logger {
	return logger
}
