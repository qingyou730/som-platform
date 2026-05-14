package controllers

import (
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

// WorkflowController handles HTTP requests for workflow operations
type WorkflowController struct {
	svc *services.WorkflowService
}

// NewWorkflowController creates a new WorkflowController
func NewWorkflowController(svc *services.WorkflowService) *WorkflowController {
	return &WorkflowController{svc: svc}
}

// List returns all workflows
func (ctrl *WorkflowController) List(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	workflows, err := ctrl.svc.List()
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_LIST_WORKFLOWS", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(c, gin.H{
		"list":  workflows,
		"total": len(workflows),
	})
}

// Get returns a workflow with nodes and edges
func (ctrl *WorkflowController) Get(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerHandler, requestIDStr))
		return
	}

	workflow, err := ctrl.svc.GetByID(uint(id))
	if err != nil {
		if err.Error() == "workflow not found" {
			response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", err.Error(), errors.LayerHandler, requestIDStr))
		} else {
			response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(c, workflow)
}

// CreateRequest represents the create workflow request body
type CreateRequest struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
}

// Create creates a new workflow
func (ctrl *WorkflowController) Create(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	var req CreateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "name is required", errors.LayerHandler, requestIDStr))
		return
	}

	workflow := &models.Workflow{
		Name:        req.Name,
		Description: req.Description,
		Status:      models.WorkflowStatusDraft,
	}

	if err := ctrl.svc.Create(workflow); err != nil {
		if err.Error() == "workflow name already exists" {
			response.Error(c, http.StatusConflict, errors.New("ERR_CONFLICT", err.Error(), errors.LayerHandler, requestIDStr))
		} else {
			response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(c, workflow)
}

// UpdateRequest represents the update workflow request body
type UpdateRequest struct {
	Name        *string               `json:"name"`
	Description *string               `json:"description"`
	Status      *models.WorkflowStatus `json:"status"`
}

// Update updates workflow metadata
func (ctrl *WorkflowController) Update(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerHandler, requestIDStr))
		return
	}

	var req UpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid request body", errors.LayerHandler, requestIDStr))
		return
	}

	updates := make(map[string]interface{})
	if req.Name != nil {
		// Check name uniqueness if name is being changed
		available, err := ctrl.svc.CheckNameAvailability(*req.Name)
		if err != nil {
			response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
			return
		}
		if !available {
			response.Error(c, http.StatusConflict, errors.New("ERR_CONFLICT", "workflow name already exists", errors.LayerHandler, requestIDStr))
			return
		}
		updates["name"] = *req.Name
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Status != nil {
		updates["status"] = *req.Status
	}

	if err := ctrl.svc.Update(uint(id), updates); err != nil {
		if err.Error() == "workflow not found" {
			response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", err.Error(), errors.LayerHandler, requestIDStr))
		} else {
			response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		}
		return
	}

	workflow, _ := ctrl.svc.GetByID(uint(id))
	response.Success(c, workflow)
}

// Delete deletes a workflow
func (ctrl *WorkflowController) Delete(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerHandler, requestIDStr))
		return
	}

	if err := ctrl.svc.Delete(uint(id)); err != nil {
		if err.Error() == "workflow not found" {
			response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", err.Error(), errors.LayerHandler, requestIDStr))
		} else {
			response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(c, nil)
}

// CheckName checks if a workflow name is available
func (ctrl *WorkflowController) CheckName(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	name := c.Param("name")
	if name == "" {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "name is required", errors.LayerHandler, requestIDStr))
		return
	}

	available, err := ctrl.svc.CheckNameAvailability(name)
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, gin.H{"available": available})
}

// SaveCanvasRequest represents the save canvas request body
type SaveCanvasRequest struct {
	Nodes []models.WorkflowNode `json:"nodes"`
	Edges []models.WorkflowEdge `json:"edges"`
}

// SaveCanvas saves nodes and edges for a workflow
func (ctrl *WorkflowController) SaveCanvas(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerHandler, requestIDStr))
		return
	}

	var req SaveCanvasRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid request body", errors.LayerHandler, requestIDStr))
		return
	}

	if err := ctrl.svc.SaveNodesEdges(uint(id), req.Nodes, req.Edges); err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	workflow, _ := ctrl.svc.GetByID(uint(id))
	response.Success(c, workflow)
}
