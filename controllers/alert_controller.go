package controllers

import (
	"net/http"
	"strconv"

	"som-platform/pkg/errors"
	"som-platform/services"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type AlertController struct {
	alertService *services.AlertService
}

func NewAlertController(db *gorm.DB) *AlertController {
	return &AlertController{
		alertService: services.NewAlertService(db),
	}
}

func (c *AlertController) ReceiveWebhook(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var webhook services.AlertmanagerWebhook
	if err := ctx.ShouldBindJSON(&webhook); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_WEBHOOK", "Invalid webhook payload", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.alertService.ProcessWebhook(&webhook); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_PROCESS_WEBHOOK", "Failed to process webhook", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, nil)
}

func (c *AlertController) ListAlerts(ctx *gin.Context) {
	filter := map[string]interface{}{}

	if status := ctx.Query("status"); status != "" {
		filter["status"] = status
	}
	if severity := ctx.Query("severity"); severity != "" {
		filter["severity"] = severity
	}

	alerts, err := c.alertService.ListAlerts(filter)
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_ALERTS", "Failed to list alerts", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, alerts)
}

func (c *AlertController) GetAlert(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_ALERT_ID", "Invalid alert ID", errors.LayerHandler, requestIDStr))
		return
	}

	alert, err := c.alertService.GetAlert(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, errors.New("ERR_ALERT_NOT_FOUND", "Alert not found", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, alert)
}

func (c *AlertController) UpdateAlertStatus(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_ALERT_ID", "Invalid alert ID", errors.LayerHandler, requestIDStr))
		return
	}

	var req struct {
		Status  string `json:"status" binding:"required"`
		Comment string `json:"comment"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	userID, _ := ctx.Get("userId")
	if err := c.alertService.UpdateAlertStatus(uint(id), req.Status, userID.(uint)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_UPDATE_ALERT", "Failed to update alert", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, nil)
}
