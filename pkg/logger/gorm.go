package logger

import (
	"context"
	"fmt"
	"time"

	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
	"gorm.io/gorm/utils"
	"go.uber.org/zap"
)

// GormZapLogger is a GORM logger adapter that outputs structured logs via Zap.
type GormZapLogger struct {
	logger      *zap.Logger
	slowThreshold time.Duration
	ignoreNotFound bool
}

// NewGormZapLogger creates a GORM logger that uses Zap structured logging.
func NewGormZapLogger(zapLogger *zap.Logger) *GormZapLogger {
	return &GormZapLogger{
		logger:        zapLogger,
		slowThreshold: 200 * time.Millisecond,
		ignoreNotFound: true,
	}
}

// NewGormZapLoggerWithConfig creates a GormZapLogger with custom config.
func NewGormZapLoggerWithConfig(zapLogger *zap.Logger, slowThreshold time.Duration, ignoreNotFound bool) *GormZapLogger {
	if slowThreshold == 0 {
		slowThreshold = 200 * time.Millisecond
	}
	return &GormZapLogger{
		logger:        zapLogger,
		slowThreshold: slowThreshold,
		ignoreNotFound: ignoreNotFound,
	}
}

// LogMode implements gorm/gormlogger.Interface.
func (l *GormZapLogger) LogMode(level gormlogger.LogLevel) gormlogger.Interface {
	return l
}

// Info implements gorm/gormlogger.Interface.
func (l *GormZapLogger) Info(ctx context.Context, msg string, data ...interface{}) {
	l.logger.Info(fmt.Sprintf("gorm: %s", msg), zap.Any("data", data))
}

// Warn implements gorm/gormlogger.Interface.
func (l *GormZapLogger) Warn(ctx context.Context, msg string, data ...interface{}) {
	l.logger.Warn(fmt.Sprintf("gorm: %s", msg), zap.Any("data", data))
}

// Error implements gorm/gormlogger.Interface.
func (l *GormZapLogger) Error(ctx context.Context, msg string, data ...interface{}) {
	l.logger.Error(fmt.Sprintf("gorm: %s", msg), zap.Any("data", data))
}

// Trace implements gorm/gormlogger.Interface.
func (l *GormZapLogger) Trace(ctx context.Context, begin time.Time, fc func() (string, int64), err error) {
	elapsed := time.Since(begin)
	sql, rows := fc()

	fields := []zap.Field{
		zap.String("sql", sql),
		zap.Int64("rows", rows),
		zap.Duration("elapsed", elapsed),
		zap.String("location", utils.FileWithLineNum()),
	}

	if err != nil && err != gorm.ErrRecordNotFound {
		fields = append(fields, zap.Error(err))
		l.logger.Error("gorm: query error", fields...)
		return
	}

	if l.ignoreNotFound && err == gorm.ErrRecordNotFound {
		return
	}

	if l.slowThreshold > 0 && elapsed > l.slowThreshold {
		l.logger.Warn("gorm: slow query", fields...)
		return
	}

	l.logger.Debug("gorm: query", fields...)
}
