package controllers

import (
	"net/http"

	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

// SettingsController handles HTTP requests for system settings operations
type SettingsController struct {
	settingsSvc *services.SettingsService
}

// NewSettingsController creates a new SettingsController
func NewSettingsController(settingsSvc *services.SettingsService) *SettingsController {
	return &SettingsController{settingsSvc: settingsSvc}
}

// ListSettings returns all system settings
// GET /api/v1/settings
func (ctrl *SettingsController) ListSettings(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	wecomConfig, err := ctrl.settingsSvc.GetWeComConfig()
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, wecomConfig)
}

// GetWeComConfig returns the WeCom configuration
// GET /api/v1/settings/wecom
func (ctrl *SettingsController) GetWeComConfig(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	config, err := ctrl.settingsSvc.GetWeComConfig()
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, config)
}

// UpdateWeComConfig updates the WeCom configuration
// PUT /api/v1/settings/wecom
func (ctrl *SettingsController) UpdateWeComConfig(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	var req struct {
		WebhookURL     string `json:"webhook_url"`
		Token          string `json:"token"`
		EncodingAESKey string `json:"encoding_aes_key"`
		PlatformURL    string `json:"platform_url"`
		Enabled        bool   `json:"enabled"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid request body", errors.LayerHandler, requestIDStr))
		return
	}

	config := services.WeComConfig{
		WebhookURL:     req.WebhookURL,
		Token:          req.Token,
		EncodingAESKey: req.EncodingAESKey,
		PlatformURL:    req.PlatformURL,
		Enabled:        req.Enabled,
	}

	if err := ctrl.settingsSvc.UpdateWeComConfig(config); err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, config)
}
