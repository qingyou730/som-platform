package config

import (
	"log"

	"github.com/spf13/viper"
)

type Config struct {
	Server       ServerConfig             `mapstructure:"server"`
	Database     DatabaseConfig           `mapstructure:"database"`
	JWT          JWTConfig                `mapstructure:"jwt"`
	Log          LogConfig                `mapstructure:"log"`
	Prometheus   map[string]PrometheusEnv `mapstructure:"prometheus"`
	SSH          SSHConfig                `mapstructure:"ssh"`
	Security     SecurityConfig           `mapstructure:"security"`
	Redis        RedisConfig              `mapstructure:"redis"`
	RefreshToken RefreshTokenConfig       `mapstructure:"refreshToken"`
	WeCom        WeComConfig              `mapstructure:"wecom"`
	Delivery     DeliveryConfig           `mapstructure:"delivery"`
}

type PrometheusEnv struct {
	URL string `mapstructure:"url"`
}

type ServerConfig struct {
	Port string `mapstructure:"port"`
}

type DatabaseConfig struct {
	Host     string `mapstructure:"host"`
	Port     int    `mapstructure:"port"`
	Username string `mapstructure:"username"`
	Password string `mapstructure:"password"`
	DBName   string `mapstructure:"dbname"`
	Charset  string `mapstructure:"charset"`
}

type JWTConfig struct {
	Secret     string `mapstructure:"secret"`
	Timeout    int    `mapstructure:"timeout"`    // minutes
	MaxRefresh int    `mapstructure:"maxrefresh"` // hours
}

type LogConfig struct {
	Level string `mapstructure:"level"`
}

type SSHConfig struct {
	MaxConcurrency int `mapstructure:"maxConcurrency"` // default: 5
	Timeout        int `mapstructure:"timeout"`        // seconds, default: 30
}

type SecurityConfig struct {
	AESKey string `mapstructure:"aesKey"`
}

type RedisConfig struct {
	Host     string `mapstructure:"host"`
	Port     int    `mapstructure:"port"`
	Password string `mapstructure:"password"`
	DB       int    `mapstructure:"db"`
}

type RefreshTokenConfig struct {
	Enabled    bool   `mapstructure:"enabled"`
	Secure     bool   `mapstructure:"secure"`     // HTTPS only
	SameSite   string `mapstructure:"samesite"`   // Strict/Lax/None
	ExpiryDays int    `mapstructure:"expiryDays"` // 7 days default
}

type WeComConfig struct {
	WebhookURL     string `mapstructure:"webhook_url"`
	Token          string `mapstructure:"token"`
	EncodingAESKey string `mapstructure:"encoding_aes_key"`
	PlatformURL    string `mapstructure:"platform_url"`
}

type DeliveryConfig struct {
	GitLab GitLabConfig `mapstructure:"gitlab"`
	ArgoCD ArgoCDConfig `mapstructure:"argocd"`
}

type GitLabConfig struct {
	BaseURL string `mapstructure:"base_url"`
	Token   string `mapstructure:"token"`
}

type ArgoCDConfig struct {
	BaseURL               string `mapstructure:"base_url"`
	Token                 string `mapstructure:"token"`
	InsecureSkipTLSVerify bool   `mapstructure:"insecure_skip_tls_verify"`
}

func Load() *Config {
	viper.SetConfigName("config")
	viper.SetConfigType("yaml")
	viper.AddConfigPath(".")

	if err := viper.ReadInConfig(); err != nil {
		log.Fatalf("failed to read config: %v", err)
	}

	var cfg Config
	if err := viper.Unmarshal(&cfg); err != nil {
		log.Fatalf("failed to unmarshal config: %v", err)
	}

	return &cfg
}
