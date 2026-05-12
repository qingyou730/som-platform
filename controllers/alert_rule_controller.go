package controllers

import (
	"encoding/json"
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

// AlertRuleController handles HTTP requests for AlertRule operations
type AlertRuleController struct {
	svc *services.AlertRuleService
}

// NewAlertRuleController creates a new AlertRuleController
func NewAlertRuleController(svc *services.AlertRuleService) *AlertRuleController {
	return &AlertRuleController{svc: svc}
}

// List handles GET /alert-rules?clusterId=1
func (c *AlertRuleController) List(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	clusterIDStr := ctx.Query("clusterId")
	if clusterIDStr == "" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_MISSING_PARAM", "clusterId is required", errors.LayerHandler, requestIDStr))
		return
	}

	clusterID, err := strconv.ParseUint(clusterIDStr, 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid clusterId", errors.LayerHandler, requestIDStr))
		return
	}

	rules, err := c.svc.List(uint(clusterID))
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_ALERT_RULES", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, rules)
}

// Get handles GET /alert-rules/:id
func (c *AlertRuleController) Get(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	idStr := ctx.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid id", errors.LayerHandler, requestIDStr))
		return
	}

	rule, err := c.svc.GetByID(uint(id))
	if err != nil {
		if err.Error() == "alert rule not found" {
			response.Error(ctx, http.StatusNotFound, errors.New("ERR_NOT_FOUND", err.Error(), errors.LayerHandler, requestIDStr))
			return
		}
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_GET_ALERT_RULE", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, rule)
}

// CreateRequest represents the request body for creating an alert rule
type CreateAlertRuleRequest struct {
	Name        string            `json:"name" binding:"required"`
	Expr        string            `json:"expr" binding:"required"`
	ForDuration *string           `json:"forDuration"`
	Severity    string            `json:"severity" binding:"required"`
	Labels      map[string]string `json:"labels"`
	Annotations map[string]string `json:"annotations"`
	Description string            `json:"description"`
	Enabled     bool              `json:"enabled"`
	ClusterID   uint              `json:"clusterId" binding:"required"`
	Env         string            `json:"env" binding:"required"`
}

// Create handles POST /alert-rules
func (c *AlertRuleController) Create(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	var req CreateAlertRuleRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_BODY", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	// Extract userId from JWT
	userID := ctx.MustGet("userId").(uint)

	// Build labels and annotations arrays
	labels := make(models.StringArray, 0)
	if req.Labels != nil {
		labelsBytes, _ := json.Marshal(req.Labels)
		json.Unmarshal(labelsBytes, &labels)
	}

	annotations := make(models.StringArray, 0)
	if req.Annotations != nil {
		annotationsBytes, _ := json.Marshal(req.Annotations)
		json.Unmarshal(annotationsBytes, &annotations)
	}

	rule := &models.AlertRule{
		Name:        req.Name,
		Expr:        req.Expr,
		ForDuration: req.ForDuration,
		Severity:    req.Severity,
		Labels:      labels,
		Annotations: annotations,
		Description: req.Description,
		Enabled:     req.Enabled,
		ClusterID:   req.ClusterID,
		CreatedBy:   userID,
	}

	if err := c.svc.Create(rule, req.Env); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_CREATE_ALERT_RULE", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, rule)
}

// UpdateRequest represents the request body for updating an alert rule
type UpdateAlertRuleRequest struct {
	Name        *string           `json:"name"`
	Expr        *string           `json:"expr"`
	ForDuration *string           `json:"forDuration"`
	Severity    *string           `json:"severity"`
	Labels      map[string]string `json:"labels"`
	Annotations map[string]string `json:"annotations"`
	Description *string           `json:"description"`
	Enabled     *bool             `json:"enabled"`
	Env         string            `json:"env" binding:"required"`
}

// Update handles PUT /alert-rules/:id
func (c *AlertRuleController) Update(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	idStr := ctx.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid id", errors.LayerHandler, requestIDStr))
		return
	}

	var req UpdateAlertRuleRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_BODY", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	// Build updates map
	updates := make(map[string]interface{})

	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Expr != nil {
		updates["expr"] = *req.Expr
	}
	if req.ForDuration != nil {
		updates["for_duration"] = *req.ForDuration
	}
	if req.Severity != nil {
		updates["severity"] = *req.Severity
	}
	if req.Labels != nil {
		labelsBytes, _ := json.Marshal(req.Labels)
		var labels models.StringArray
		json.Unmarshal(labelsBytes, &labels)
		updates["labels"] = labels
	}
	if req.Annotations != nil {
		annotationsBytes, _ := json.Marshal(req.Annotations)
		var annotations models.StringArray
		json.Unmarshal(annotationsBytes, &annotations)
		updates["annotations"] = annotations
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Enabled != nil {
		updates["enabled"] = *req.Enabled
	}

	if err := c.svc.Update(uint(id), updates, req.Env); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_UPDATE_ALERT_RULE", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	// Fetch updated rule
	rule, err := c.svc.GetByID(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_GET_ALERT_RULE", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, rule)
}

// Delete handles DELETE /alert-rules/:id
func (c *AlertRuleController) Delete(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	idStr := ctx.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid id", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.svc.Delete(uint(id)); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_DELETE_ALERT_RULE", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, gin.H{"message": "alert rule deleted"})
}

// ValidatePromQL handles GET /alert-rules/validate?query=&env=
func (c *AlertRuleController) ValidatePromQL(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	query := ctx.Query("query")
	if query == "" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_MISSING_PARAM", "query is required", errors.LayerHandler, requestIDStr))
		return
	}

	env := ctx.Query("env")
	if env == "" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_MISSING_PARAM", "env is required", errors.LayerHandler, requestIDStr))
		return
	}

	valid, errMsg, err := c.svc.ValidatePromQL(query, env)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_VALIDATE_EXPR", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, gin.H{
		"valid": valid,
		"error": errMsg,
	})
}
