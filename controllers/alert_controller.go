package controllers

import (
	"net/http"
	"strconv"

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
	var webhook services.AlertmanagerWebhook
	if err := ctx.ShouldBindJSON(&webhook); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid webhook payload")
		return
	}

	if err := c.alertService.ProcessWebhook(&webhook); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to process webhook")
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
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to list alerts")
		return
	}

	response.Success(ctx, alerts)
}

func (c *AlertController) GetAlert(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid alert ID")
		return
	}

	alert, err := c.alertService.GetAlert(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, "Alert not found")
		return
	}

	response.Success(ctx, alert)
}

func (c *AlertController) UpdateAlertStatus(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid alert ID")
		return
	}

	var req struct {
		Status  string `json:"status" binding:"required"`
		Comment string `json:"comment"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	userID, _ := ctx.Get("userId")
	if err := c.alertService.UpdateAlertStatus(uint(id), req.Status, userID.(uint)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to update alert")
		return
	}

	response.Success(ctx, nil)
}
