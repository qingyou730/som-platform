package controllers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"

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

// List handles GET /alert-rules?env=production
func (c *AlertRuleController) List(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	env := ctx.Query("env")
	if env == "" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_MISSING_PARAM", "env is required", errors.LayerHandler, requestIDStr))
		return
	}

	rules, err := c.svc.List(env)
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

	// Build labels and annotations as JSON strings
	labelsJSON := "{}"
	if req.Labels != nil && len(req.Labels) > 0 {
		bytes, _ := json.Marshal(req.Labels)
		labelsJSON = string(bytes)
	}

	annotationsJSON := "{}"
	if req.Annotations != nil && len(req.Annotations) > 0 {
		bytes, _ := json.Marshal(req.Annotations)
		annotationsJSON = string(bytes)
	}

	rule := &models.AlertRule{
		Name:        req.Name,
		Expr:        req.Expr,
		ForDuration: req.ForDuration,
		Severity:    req.Severity,
		Labels:      labelsJSON,
		Annotations: annotationsJSON,
		Description: req.Description,
		Enabled:     req.Enabled,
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
	Labels      interface{}       `json:"labels"` // Accept string "k=v" or map[string]string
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
		labels, err := parseLabels(req.Labels)
		if err != nil {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_LABELS", err.Error(), errors.LayerHandler, requestIDStr))
			return
		}
		// Convert map to JSON string for GORM
		if labels != nil {
			labelsBytes, _ := json.Marshal(labels)
			updates["labels"] = string(labelsBytes)
		}
	}
	if req.Annotations != nil {
		annotationsBytes, _ := json.Marshal(req.Annotations)
		updates["annotations"] = string(annotationsBytes)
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

// parseLabels parses labels from various formats:
// - string "key=value" -> map[string]string{"key": "value"}
// - string "key1=value1,key2=value2" -> map[string]string{"key1": "value1", "key2": "value2"}
// - map[string]string -> returns as-is
// - nil -> returns nil
func parseLabels(v interface{}) (map[string]string, error) {
	if v == nil {
		return nil, nil
	}

	// If already a map, return it directly
	if m, ok := v.(map[string]string); ok {
		return m, nil
	}

	// If it's a map[string]interface{}, convert it
	if m, ok := v.(map[string]interface{}); ok {
		result := make(map[string]string)
		for k, val := range m {
			if s, ok := val.(string); ok {
				result[k] = s
			}
		}
		return result, nil
	}

	// If it's a string, parse "key=value" format
	if s, ok := v.(string); ok {
		if s == "" {
			return nil, nil
		}
		result := make(map[string]string)
		// Support both "key=value" and "key1=value1,key2=value2"
		pairs := strings.Split(s, ",")
		for _, pair := range pairs {
			pair = strings.TrimSpace(pair)
			if pair == "" {
				continue
			}
			kv := strings.SplitN(pair, "=", 2)
			if len(kv) == 2 {
				result[strings.TrimSpace(kv[0])] = strings.TrimSpace(kv[1])
			}
		}
		return result, nil
	}

	return nil, fmt.Errorf("unsupported labels format: %T", v)
}
