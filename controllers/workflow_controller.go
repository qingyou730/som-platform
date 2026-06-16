package controllers

import (
	"encoding/json"
	"fmt"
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
	Name             *string                `json:"name"`
	Description      *string                `json:"description"`
	Status           *models.WorkflowStatus `json:"status"`
	RequiresApproval *bool                  `json:"requiresApproval"`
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
	if req.RequiresApproval != nil {
		if *req.RequiresApproval {
			updates["requires_approval"] = true
		} else {
			updates["requires_approval"] = false
		}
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
	Nodes json.RawMessage `json:"nodes"`
	Edges json.RawMessage `json:"edges"`
}

// canvasNode represents a node from the frontend with string ID
type canvasNode struct {
	ID         interface{} `json:"id"`
	WorkflowID uint        `json:"workflowId"`
	NodeType   string      `json:"nodeType"`
	Data       string      `json:"data"`
	PositionX  float64     `json:"positionX"`
	PositionY  float64     `json:"positionY"`
	OrderIndex int         `json:"orderIndex"`
}

// canvasEdge represents an edge from the frontend with string IDs
type canvasEdge struct {
	ID           interface{} `json:"id"`
	WorkflowID   uint        `json:"workflowId"`
	SourceNode   string      `json:"sourceNodeId"`
	TargetNode   string      `json:"targetNodeId"`
	EdgeType     string      `json:"edgeType"`
	Animated     bool        `json:"animated"`
	SourceHandle string      `json:"sourceHandle"`
	TargetHandle string      `json:"targetHandle"`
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

	// Parse nodes
	var canvasNodes []canvasNode
	if err := json.Unmarshal(req.Nodes, &canvasNodes); err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid nodes data", errors.LayerHandler, requestIDStr))
		return
	}

	// Convert to models.WorkflowNode + collect frontend node IDs for edge resolution
	nodes := make([]models.WorkflowNode, len(canvasNodes))
	oldNodeIDs := make([]string, len(canvasNodes))
	for i, cn := range canvasNodes {
		nodes[i] = models.WorkflowNode{
			WorkflowID: uint(id),
			NodeType:   cn.NodeType,
			Data:       cn.Data,
			PositionX:  cn.PositionX,
			PositionY:  cn.PositionY,
			OrderIndex: cn.OrderIndex,
		}
		oldNodeIDs[i] = fmt.Sprintf("%v", cn.ID)
	}
	nodeIDSet := make(map[string]struct{}, len(oldNodeIDs))
	nodeTypeByID := make(map[string]string, len(oldNodeIDs))
	for i, nodeID := range oldNodeIDs {
		if nodeID != "" {
			nodeIDSet[nodeID] = struct{}{}
			nodeTypeByID[nodeID] = canvasNodes[i].NodeType
		}
	}

	// Parse edges
	var canvasEdges []canvasEdge
	if err := json.Unmarshal(req.Edges, &canvasEdges); err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid edges data", errors.LayerHandler, requestIDStr))
		return
	}

	// Convert to models.WorkflowEdge + collect frontend source/target IDs for resolution
	edges := make([]models.WorkflowEdge, len(canvasEdges))
	edgeSourceIDs := make([]string, len(canvasEdges))
	edgeTargetIDs := make([]string, len(canvasEdges))
	for i, ce := range canvasEdges {
		edges[i] = models.WorkflowEdge{
			WorkflowID:   uint(id),
			EdgeType:     ce.EdgeType,
			Animated:     ce.Animated,
			SourceHandle: ce.SourceHandle,
			TargetHandle: ce.TargetHandle,
		}
		edgeSourceIDs[i] = ce.SourceNode
		edgeTargetIDs[i] = ce.TargetNode
		if _, ok := nodeIDSet[ce.SourceNode]; !ok {
			response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "edge source node does not exist", errors.LayerHandler, requestIDStr))
			return
		}
		if _, ok := nodeIDSet[ce.TargetNode]; !ok {
			response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "edge target node does not exist", errors.LayerHandler, requestIDStr))
			return
		}
		if nodeTypeByID[ce.SourceNode] == "condition" && ce.SourceHandle != "true" && ce.SourceHandle != "false" {
			response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "condition edge sourceHandle must be true or false", errors.LayerHandler, requestIDStr))
			return
		}
	}

	if err := ctrl.svc.SaveNodesEdges(uint(id), nodes, oldNodeIDs, edges, edgeSourceIDs, edgeTargetIDs); err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	workflow, _ := ctrl.svc.GetByID(uint(id))
	response.Success(c, workflow)
}

// GetCanvas returns the canvas data (nodes and edges) for a workflow
func (ctrl *WorkflowController) GetCanvas(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerHandler, requestIDStr))
		return
	}

	// Use GetByID which already preloads Nodes and Edges
	workflow, err := ctrl.svc.GetByID(uint(id))
	if err != nil {
		response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", "workflow not found", errors.LayerHandler, requestIDStr))
		return
	}

	// Convert to canvas format
	canvasNodes := make([]canvasNode, len(workflow.Nodes))
	for i, n := range workflow.Nodes {
		canvasNodes[i] = canvasNode{
			ID:         fmt.Sprintf("%d", n.ID),
			NodeType:   n.NodeType,
			Data:       n.Data,
			PositionX:  n.PositionX,
			PositionY:  n.PositionY,
			OrderIndex: n.OrderIndex,
		}
	}

	canvasEdges := make([]canvasEdge, len(workflow.Edges))
	for i, e := range workflow.Edges {
		canvasEdges[i] = canvasEdge{
			SourceNode:   fmt.Sprintf("%d", e.SourceNodeID),
			TargetNode:   fmt.Sprintf("%d", e.TargetNodeID),
			EdgeType:     e.EdgeType,
			Animated:     e.Animated,
			SourceHandle: e.SourceHandle,
			TargetHandle: e.TargetHandle,
		}
	}

	response.Success(c, gin.H{
		"nodes": canvasNodes,
		"edges": canvasEdges,
	})
}
