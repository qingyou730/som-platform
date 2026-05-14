# Phase 32: Workflow CRUD - Research

**Researched:** 2026-05-13
**Domain:** Workflow persistence (Go/Gin backend + React frontend)
**Confidence:** HIGH

## Summary

Phase 31 built the frontend canvas with @xyflow/react (nodes, edges, Zustand store). Phase 32 needs to persist workflows to MySQL via a Go/Gin backend and sync with the canvas state. The data model design supports future extension for parallel/conditional branches through JSON node data storage.

**Primary recommendation:** Implement Workflow/WorkflowNode/WorkflowEdge GORM models with a service layer pattern consistent with the existing codebase (AlertRuleService), expose 5 REST endpoints (list, get, create, update, delete), and integrate via TanStack Query hooks that sync with the existing workflowStore.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Workflow canvas state | Browser/Client | — | Zustand store manages nodes/edges |
| Workflow CRUD API | API/Backend | — | Gin controllers/services handle HTTP |
| Persistence layer | Database/Storage | — | GORM models + MySQL |
| Name uniqueness validation | Database + API | — | Unique constraint + service check |
| Frontend API sync | Browser/Client | — | TanStack Query hooks update Zustand |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| gin-gonic/gin | v1.12.0 | HTTP framework | Project standard |
| gorm.io/gorm | v1.31.1 | ORM | Project standard |
| mysql | latest | Database driver | Project standard |

### Frontend
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @tanstack/react-query | 5.99.2 | Data fetching/caching | Project standard |
| zustand | 5.0.12 | Canvas state | Already in use (Phase 31) |

**Installation:**
```bash
# Backend (in som-platform root)
go get gorm.io/gorm gorm.io/driver/mysql

# Frontend (in frontend/)
# No new packages needed - @tanstack/react-query already installed
```

**Version verification:**
- gin: v1.12.0 [VERIFIED: go.mod in main project]
- gorm: v1.31.1 [VERIFIED: go.mod in main project]
- @tanstack/react-query: 5.99.2 [VERIFIED: package.json]
- zustand: 5.0.12 [VERIFIED: package.json]
- @xyflow/react: 12.10.2 [VERIFIED: package.json]

---

## Data Model Definitions

### Go Structs (Backend Models)

```go
// backend/models/workflow.go

package models

import (
    "time"

    "gorm.io/gorm"
)

// WorkflowStatus represents the status of a workflow
type WorkflowStatus string

const (
    WorkflowStatusDraft     WorkflowStatus = "draft"
    WorkflowStatusRunning   WorkflowStatus = "running"
    WorkflowStatusCompleted WorkflowStatus = "completed"
    WorkflowStatusFailed    WorkflowStatus = "failed"
)

// Workflow represents a saved workflow configuration
type Workflow struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    Name        string         `gorm:"type:varchar(255);uniqueIndex;not null" json:"name"`
    Description string         `gorm:"type:text" json:"description"`
    Status      WorkflowStatus `gorm:"type:varchar(20);default:'draft'" json:"status"`
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
    DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
    // Relations
    Nodes       []WorkflowNode `gorm:"foreignKey:WorkflowID;constraint:OnDelete:CASCADE" json:"nodes,omitempty"`
    Edges       []WorkflowEdge `gorm:"foreignKey:WorkflowID;constraint:OnDelete:CASCADE" json:"edges,omitempty"`
}

func (Workflow) TableName() string {
    return "workflows"
}

// WorkflowNode represents a node in the workflow canvas
type WorkflowNode struct {
    ID          uint      `gorm:"primaryKey" json:"id"`
    WorkflowID  uint      `gorm:"not null;index" json:"workflowId"`
    NodeType    string    `gorm:"type:varchar(50);not null" json:"nodeType"` // shellScript, httpRequest
    Data        string    `gorm:"type:json;not null" json:"data"`           // JSON storing node config (scriptPath, url, etc.)
    PositionX   float64   `gorm:"type:double" json:"positionX"`
    PositionY   float64   `gorm:"type:double" json:"positionY"`
    OrderIndex  int       `gorm:"default:0" json:"orderIndex"` // For serial execution order
    CreatedAt   time.Time `json:"createdAt"`
    UpdatedAt   time.Time `json:"updatedAt"`
}

func (WorkflowNode) TableName() string {
    return "workflow_nodes"
}

// WorkflowEdge represents a connection between two nodes
type WorkflowEdge struct {
    ID           uint      `gorm:"primaryKey" json:"id"`
    WorkflowID   uint      `gorm:"not null;index" json:"workflowId"`
    SourceNodeID uint      `gorm:"not null" json:"sourceNodeId"`
    TargetNodeID uint      `gorm:"not null" json:"targetNodeId"`
    EdgeType     string    `gorm:"type:varchar(50);default:'smoothstep'" json:"edgeType"`
    Animated     bool      `gorm:"default:true" json:"animated"`
    CreatedAt    time.Time `json:"createdAt"`
    UpdatedAt    time.Time `json:"updatedAt"`
}

func (WorkflowEdge) TableName() string {
    return "workflow_edges"
}
```

**Design notes:**
- `Data` field in WorkflowNode is JSON string to support flexible node configurations without schema changes
- `PositionX/PositionY` store exact canvas positions (preserves user's layout)
- `OrderIndex` enables serial execution ordering (future Phase 33)
- `uniqueIndex` on Workflow.Name enforces name uniqueness at DB level
- `constraint:OnDelete:CASCADE` ensures nodes/edges are deleted with workflow

### TypeScript Types (Frontend)

```typescript
// frontend/src/types/workflow.ts

export type WorkflowStatus = 'draft' | 'running' | 'completed' | 'failed';

export interface WorkflowNodeData {
  label: string;
  scriptPath?: string;
  parameters?: Record<string, string>;
  url?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
}

export interface WorkflowNode {
  id: string;
  workflowId?: number;
  nodeType: 'shellScript' | 'httpRequest';
  data: WorkflowNodeData;
  positionX: number;
  positionY: number;
  orderIndex?: number;
}

export interface WorkflowEdge {
  id: string;
  workflowId?: number;
  sourceNodeId: string;
  targetNodeId: string;
  edgeType?: string;
  animated?: boolean;
}

export interface Workflow {
  id: number;
  name: string;
  description?: string;
  status: WorkflowStatus;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowListItem {
  id: number;
  name: string;
  description?: string;
  status: WorkflowStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkflowRequest {
  name: string;
  description?: string;
}

export interface UpdateWorkflowRequest {
  name?: string;
  description?: string;
  status?: WorkflowStatus;
}
```

---

## API Endpoint Specifications

### Base URL: `/api/v1/workflows`

All endpoints require JWT authentication.

| Method | Endpoint | Description | Request Body | Response |
|--------|----------|-------------|--------------|----------|
| GET | `/workflows` | List all workflows | — | `{list: WorkflowListItem[], total: number}` |
| GET | `/workflows/:id` | Get workflow with nodes/edges | — | `Workflow` |
| POST | `/workflows` | Create new workflow | `{name, description}` | `Workflow` |
| PUT | `/workflows/:id` | Update workflow metadata | `{name?, description?, status?}` | `Workflow` |
| DELETE | `/workflows/:id` | Delete workflow | — | `{code: 0, message: "success"}` |
| GET | `/workflows/check-name/:name` | Check name availability | — | `{available: boolean}` |

### Backend Route Registration (routes/workflow_routes.go)

```go
package routes

import (
    "som-platform/controllers"
    "som-platform/services"

    jwt "github.com/appleboy/gin-jwt/v2"
    "github.com/gin-gonic/gin"
    "gorm.io/gorm"
)

func RegisterWorkflowRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware) {
    workflowSvc := services.NewWorkflowService(db)
    workflowCtrl := controllers.NewWorkflowController(workflowSvc)

    workflows := rg.Group("/workflows")
    workflows.Use(jwtMW.MiddlewareFunc())
    {
        workflows.GET("", workflowCtrl.List)
        workflows.GET("/:id", workflowCtrl.Get)
        workflows.POST("", workflowCtrl.Create)
        workflows.PUT("/:id", workflowCtrl.Update)
        workflows.DELETE("/:id", workflowCtrl.Delete)
        workflows.GET("/check-name/:name", workflowCtrl.CheckName)
    }
}
```

### Backend Router Integration (routes/router.go)

Add to `Setup()` function after other service registrations:

```go
// Workflow service and controller (Phase 32)
workflowSvc := services.NewWorkflowService(db)
workflowCtrl := controllers.NewWorkflowController(workflowSvc)
RegisterWorkflowRoutes(v1, db, jwtMiddleware, workflowCtrl)
```

### AutoMigrate Integration (models/init.go)

Add to `InitDB()` AutoMigrate call:

```go
&Workflow{}, &WorkflowNode{}, &WorkflowEdge{},
```

---

## Backend Implementation Patterns

### Service Layer (services/workflow_service.go)

```go
package services

import (
    "errors"
    "fmt"

    "som-platform/models"

    "gorm.io/gorm"
)

// WorkflowService handles business logic for Workflow CRUD
type WorkflowService struct {
    db *gorm.DB
}

func NewWorkflowService(db *gorm.DB) *WorkflowService {
    return &WorkflowService{db: db}
}

// List returns all workflows (without nodes/edges for performance)
func (s *WorkflowService) List() ([]models.Workflow, error) {
    var workflows []models.Workflow
    err := s.db.Order("updated_at DESC").Find(&workflows).Error
    return workflows, err
}

// GetByID returns a workflow with all its nodes and edges
func (s *WorkflowService) GetByID(id uint) (*models.Workflow, error) {
    var workflow models.Workflow
    if err := s.db.Preload("Nodes").Preload("Edges").First(&workflow, id).Error; err != nil {
        if errors.Is(err, gorm.ErrRecordNotFound) {
            return nil, errors.New("workflow not found")
        }
        return nil, err
    }
    return &workflow, nil
}

// Create creates a new workflow with initial empty nodes/edges
func (s *WorkflowService) Create(workflow *models.Workflow) error {
    // Check name uniqueness
    var existing models.Workflow
    if err := s.db.Where("name = ?", workflow.Name).First(&existing).Error; err == nil {
        return errors.New("workflow name already exists")
    }
    if !errors.Is(err, gorm.ErrRecordNotFound) {
        return err
    }
    return s.db.Create(workflow).Error
}

// Update updates workflow metadata (not nodes/edges)
func (s *WorkflowService) Update(id uint, updates map[string]interface{}) error {
    result := s.db.Model(&models.Workflow{}).Where("id = ?", id).Updates(updates)
    if result.Error != nil {
        return result.Error
    }
    if result.RowsAffected == 0 {
        return errors.New("workflow not found")
    }
    return nil
}

// SaveNodesEdges saves the complete workflow with nodes and edges
// This replaces all existing nodes/edges for the workflow
func (s *WorkflowService) SaveNodesEdges(workflowID uint, nodes []models.WorkflowNode, edges []models.WorkflowEdge) error {
    return s.db.Transaction(func(tx *gorm.DB) error {
        // Delete existing nodes and edges
        if err := tx.Where("workflow_id = ?", workflowID).Delete(&models.WorkflowNode{}).Error; err != nil {
            return fmt.Errorf("failed to delete nodes: %w", err)
        }
        if err := tx.Where("workflow_id = ?", workflowID).Delete(&models.WorkflowEdge{}).Error; err != nil {
            return fmt.Errorf("failed to delete edges: %w", err)
        }

        // Create new nodes with workflowID
        for i := range nodes {
            nodes[i].WorkflowID = workflowID
        }
        if len(nodes) > 0 {
            if err := tx.Create(&nodes).Error; err != nil {
                return fmt.Errorf("failed to create nodes: %w", err)
            }
        }

        // Create new edges with workflowID
        for i := range edges {
            edges[i].WorkflowID = workflowID
        }
        if len(edges) > 0 {
            if err := tx.Create(&edges).Error; err != nil {
                return fmt.Errorf("failed to create edges: %w", err)
            }
        }

        return nil
    })
}

// Delete soft-deletes a workflow (cascades to nodes/edges via FK)
func (s *WorkflowService) Delete(id uint) error {
    result := s.db.Delete(&models.Workflow{}, id)
    if result.Error != nil {
        return result.Error
    }
    if result.RowsAffected == 0 {
        return errors.New("workflow not found")
    }
    return nil
}

// CheckNameAvailability checks if a workflow name is available
func (s *WorkflowService) CheckNameAvailability(name string) (bool, error) {
    var count int64
    err := s.db.Model(&models.Workflow{}).Where("name = ?", name).Count(&count).Error
    if err != nil {
        return false, err
    }
    return count == 0, nil
}
```

### Controller Layer (controllers/workflow.go)

```go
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

func NewWorkflowController(svc *services.WorkflowService) *WorkflowController {
    return &WorkflowController{svc: svc}
}

// List returns all workflows
func (ctrl *WorkflowController) List(c *gin.Context) {
    workflows, err := ctrl.svc.List()
    if err != nil {
        requestID, _ := c.Get("request_id")
        response.Error(c, 500, errors.New("ERR_INTERNAL", "failed to list workflows", errors.LayerService, requestID.(string)))
        return
    }
    response.Success(c, gin.H{
        "list":  workflows,
        "total": len(workflows),
    })
}

// Get returns a workflow with nodes and edges
func (ctrl *WorkflowController) Get(c *gin.Context) {
    id, err := strconv.ParseUint(c.Param("id"), 10, 32)
    if err != nil {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerController, ""))
        return
    }

    workflow, err := ctrl.svc.GetByID(uint(id))
    if err != nil {
        requestID, _ := c.Get("request_id")
        if err.Error() == "workflow not found" {
            response.Error(c, 404, errors.New("ERR_NOT_FOUND", err.Error(), errors.LayerService, requestID.(string)))
        } else {
            response.Error(c, 500, errors.New("ERR_INTERNAL", err.Error(), errors.LayerService, requestID.(string)))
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
    var req CreateRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "name is required", errors.LayerController, ""))
        return
    }

    workflow := &models.Workflow{
        Name:        req.Name,
        Description: req.Description,
        Status:      models.WorkflowStatusDraft,
    }

    if err := ctrl.svc.Create(workflow); err != nil {
        requestID, _ := c.Get("request_id")
        if err.Error() == "workflow name already exists" {
            response.Error(c, 409, errors.New("ERR_CONFLICT", err.Error(), errors.LayerService, requestID.(string)))
        } else {
            response.Error(c, 500, errors.New("ERR_INTERNAL", err.Error(), errors.LayerService, requestID.(string)))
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
    id, err := strconv.ParseUint(c.Param("id"), 10, 32)
    if err != nil {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerController, ""))
        return
    }

    var req UpdateRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "invalid request body", errors.LayerController, ""))
        return
    }

    updates := make(map[string]interface{})
    if req.Name != nil {
        // Check name uniqueness if name is being changed
        available, err := ctrl.svc.CheckNameAvailability(*req.Name)
        if err != nil {
            requestID, _ := c.Get("request_id")
            response.Error(c, 500, errors.New("ERR_INTERNAL", err.Error(), errors.LayerService, requestID.(string)))
            return
        }
        if !available {
            requestID, _ := c.Get("request_id")
            response.Error(c, 409, errors.New("ERR_CONFLICT", "workflow name already exists", errors.LayerService, requestID.(string)))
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
        requestID, _ := c.Get("request_id")
        if err.Error() == "workflow not found" {
            response.Error(c, 404, errors.New("ERR_NOT_FOUND", err.Error(), errors.LayerService, requestID.(string)))
        } else {
            response.Error(c, 500, errors.New("ERR_INTERNAL", err.Error(), errors.LayerService, requestID.(string)))
        }
        return
    }

    workflow, _ := ctrl.svc.GetByID(uint(id))
    response.Success(c, workflow)
}

// Delete deletes a workflow
func (ctrl *WorkflowController) Delete(c *gin.Context) {
    id, err := strconv.ParseUint(c.Param("id"), 10, 32)
    if err != nil {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerController, ""))
        return
    }

    if err := ctrl.svc.Delete(uint(id)); err != nil {
        requestID, _ := c.Get("request_id")
        if err.Error() == "workflow not found" {
            response.Error(c, 404, errors.New("ERR_NOT_FOUND", err.Error(), errors.LayerService, requestID.(string)))
        } else {
            response.Error(c, 500, errors.New("ERR_INTERNAL", err.Error(), errors.LayerService, requestID.(string)))
        }
        return
    }

    response.Success(c, nil)
}

// CheckName checks if a workflow name is available
func (ctrl *WorkflowController) CheckName(c *gin.Context) {
    name := c.Param("name")
    if name == "" {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "name is required", errors.LayerController, ""))
        return
    }

    available, err := ctrl.svc.CheckNameAvailability(name)
    if err != nil {
        requestID, _ := c.Get("request_id")
        response.Error(c, 500, errors.New("ERR_INTERNAL", err.Error(), errors.LayerService, requestID.(string)))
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
    id, err := strconv.ParseUint(c.Param("id"), 10, 32)
    if err != nil {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerController, ""))
        return
    }

    var req SaveCanvasRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        response.Error(c, 400, errors.New("ERR_INVALID_PARAM", "invalid request body", errors.LayerController, ""))
        return
    }

    if err := ctrl.svc.SaveNodesEdges(uint(id), req.Nodes, req.Edges); err != nil {
        requestID, _ := c.Get("request_id")
        response.Error(c, 500, errors.New("ERR_INTERNAL", err.Error(), errors.LayerService, requestID.(string)))
        return
    }

    workflow, _ := ctrl.svc.GetByID(uint(id))
    response.Success(c, workflow)
}
```

---

## Frontend Integration Approach

### API Layer (frontend/src/api/workflow.ts)

```typescript
import apiClient from './client';
import type { Workflow, WorkflowListItem, CreateWorkflowRequest, UpdateWorkflowRequest, WorkflowNode, WorkflowEdge } from '../types/workflow';

// Convert ReactFlow nodes/edges to API format
export function workflowToApi(workflow: Workflow) {
  return {
    ...workflow,
    nodes: workflow.nodes.map(n => ({
      id: n.id,
      nodeType: n.nodeType,
      data: JSON.stringify(n.data), // Serialize JSON
      positionX: n.positionX,
      positionY: n.positionY,
      orderIndex: n.orderIndex || 0,
    })),
    edges: workflow.edges.map(e => ({
      id: e.id,
      sourceNodeId: e.sourceNodeId,
      targetNodeId: e.targetNodeId,
      edgeType: e.edgeType || 'smoothstep',
      animated: e.animated !== false,
    })),
  };
}

// Convert API response to ReactFlow format
export function apiToWorkflow(data: any): Workflow {
  return {
    ...data,
    nodes: data.nodes?.map((n: any) => ({
      id: String(n.id),
      nodeType: n.nodeType,
      data: typeof n.data === 'string' ? JSON.parse(n.data) : n.data,
      positionX: n.positionX,
      positionY: n.positionY,
      orderIndex: n.orderIndex,
    })) || [],
    edges: data.edges?.map((e: any) => ({
      id: String(e.id),
      sourceNodeId: String(e.sourceNodeId),
      targetNodeId: String(e.targetNodeId),
      edgeType: e.edgeType,
      animated: e.animated,
    })) || [],
  };
}

export const workflowApi = {
  list: async (): Promise<{ list: WorkflowListItem[]; total: number }> => {
    const response = await apiClient.get('/workflows');
    return response.data.data;
  },

  get: async (id: number): Promise<Workflow> => {
    const response = await apiClient.get(`/workflows/${id}`);
    return apiToWorkflow(response.data.data);
  },

  create: async (data: CreateWorkflowRequest): Promise<Workflow> => {
    const response = await apiClient.post('/workflows', data);
    return response.data.data;
  },

  update: async (id: number, data: UpdateWorkflowRequest): Promise<Workflow> => {
    const response = await apiClient.put(`/workflows/${id}`, data);
    return response.data.data;
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/workflows/${id}`);
  },

  checkName: async (name: string): Promise<{ available: boolean }> => {
    const response = await apiClient.get(`/workflows/check-name/${encodeURIComponent(name)}`);
    return response.data.data;
  },

  saveCanvas: async (id: number, nodes: WorkflowNode[], edges: WorkflowEdge[]): Promise<Workflow> => {
    const response = await apiClient.put(`/workflows/${id}/canvas`, { nodes, edges });
    return apiToWorkflow(response.data.data);
  },
};
```

### TanStack Query Hooks (frontend/src/hooks/useWorkflows.ts)

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workflowApi, apiToWorkflow } from '../api/workflow';
import { useWorkflowStore } from '../stores/workflowStore';
import type { Workflow, CreateWorkflowRequest, UpdateWorkflowRequest, WorkflowNode, WorkflowEdge } from '../types/workflow';

// List all workflows
export function useWorkflows() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['workflows'],
    queryFn: workflowApi.list,
  });

  return {
    workflows: data?.list || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}

// Get single workflow with nodes and edges
export function useWorkflow(id: number | null) {
  return useQuery({
    queryKey: ['workflows', id],
    queryFn: () => workflowApi.get(id!),
    enabled: id !== null,
  });
}

// Create new workflow
export function useCreateWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateWorkflowRequest) => workflowApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workflows'] }),
  });
}

// Update workflow metadata
export function useUpdateWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateWorkflowRequest }) =>
      workflowApi.update(id, data),
    onSuccess: (_, { id }) => queryClient.invalidateQueries({ queryKey: ['workflows', id] }),
  });
}

// Delete workflow
export function useDeleteWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => workflowApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workflows'] }),
  });
}

// Check workflow name availability
export function useCheckWorkflowName() {
  return useMutation({
    mutationFn: (name: string) => workflowApi.checkName(name),
  });
}

// Save workflow canvas (nodes and edges)
export function useSaveWorkflowCanvas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nodes, edges }: { id: number; nodes: WorkflowNode[]; edges: WorkflowEdge[] }) =>
      workflowApi.saveCanvas(id, nodes, edges),
    onSuccess: (_, { id }) => queryClient.invalidateQueries({ queryKey: ['workflows', id] }),
  });
}

// Load workflow into canvas store
export function useLoadWorkflowToCanvas() {
  const { setNodes, setEdges } = useWorkflowStore();

  return (workflow: Workflow) => {
    // Convert API nodes to ReactFlow format
    const rfNodes = workflow.nodes.map(n => ({
      id: String(n.id),
      type: n.nodeType,
      position: { x: n.positionX, y: n.positionY },
      data: n.data,
    }));

    // Convert API edges to ReactFlow format
    const rfEdges = workflow.edges.map(e => ({
      id: String(e.id),
      source: String(e.sourceNodeId),
      target: String(e.targetNodeId),
      type: e.edgeType || 'smoothstep',
      animated: e.animated,
    }));

    setNodes(rfNodes);
    setEdges(rfEdges);
  };
}
```

### Workflow List Page Component

```tsx
// frontend/src/pages/WorkflowList.tsx
import { useState } from 'react';
import { Table, Button, Modal, Form, Input, message, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, ExportOutlined } from '@ant-design/icons';
import { useWorkflows, useCreateWorkflow, useDeleteWorkflow } from '../hooks/useWorkflows';
import type { WorkflowListItem } from '../types/workflow';

export function WorkflowListPage() {
  const { workflows, isLoading, refetch } = useWorkflows();
  const createMutation = useCreateWorkflow();
  const deleteMutation = useDeleteWorkflow();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form] = Form.useForm();

  const handleCreate = async (values: { name: string; description?: string }) => {
    try {
      await createMutation.mutateAsync(values);
      message.success('Workflow created');
      setIsModalOpen(false);
      form.resetFields();
    } catch {
      message.error('Failed to create workflow');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteMutation.mutateAsync(id);
      message.success('Workflow deleted');
      refetch();
    } catch {
      message.error('Failed to delete workflow');
    }
  };

  const columns = [
    { title: 'Name', dataIndex: 'name', key: 'name' },
    { title: 'Description', dataIndex: 'description', key: 'description' },
    { title: 'Status', dataIndex: 'status', key: 'status' },
    { title: 'Created', dataIndex: 'createdAt', key: 'createdAt', render: (d: string) => new Date(d).toLocaleString() },
    { title: 'Updated', dataIndex: 'updatedAt', key: 'updatedAt', render: (d: string) => new Date(d).toLocaleString() },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, record: WorkflowListItem) => (
        <>
          <Button icon={<EditOutlined />} onClick={() => {/* navigate to canvas */}} />
          <Popconfirm
            title="Delete this workflow?"
            onConfirm={() => handleDelete(record.id)}
            okText="Delete"
            cancelText="Cancel"
          >
            <Button icon={<DeleteOutlined />} danger />
          </Popconfirm>
        </>
      ),
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsModalOpen(true)}>
          New Workflow
        </Button>
      </div>
      <Table columns={columns} dataSource={workflows} rowKey="id" loading={isLoading} />
      <Modal title="New Workflow" open={isModalOpen} onCancel={() => setIsModalOpen(false)} footer={null}>
        <Form form={form} onFinish={handleCreate} layout="vertical">
          <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Name is required' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={createMutation.isPending}>
            Create
          </Button>
        </Form>
      </Modal>
    </div>
  );
}
```

### Extended workflowStore for save/load

```typescript
// frontend/src/stores/workflowStore.ts
import { create } from 'zustand';
import { applyNodeChanges, applyEdgeChanges, type Node, type Edge, type NodeChange, type EdgeChange } from '@xyflow/react';

interface WorkflowState {
  // Existing fields from Phase 31
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  workflowId: number | null; // NEW: currently loaded workflow ID

  // Actions
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  addNode: (node: Node) => void;
  updateNodeData: (id: string, data: Record<string, unknown>) => void;
  setSelectedNode: (id: string | null) => void;

  // NEW: Workflow lifecycle
  setWorkflowId: (id: number | null) => void;
  loadWorkflow: (nodes: Node[], edges: Edge[], workflowId: number) => void;
  clearCanvas: () => void;
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  workflowId: null,

  onNodesChange: (changes: NodeChange[]) => {
    set({ nodes: applyNodeChanges(changes, get().nodes) });
  },

  onEdgesChange: (changes: EdgeChange[]) => {
    set({ edges: applyEdgeChanges(changes, get().edges) });
  },

  addNode: (node: Node) => {
    set({ nodes: [...get().nodes, node] });
  },

  updateNodeData: (id: string, data: Record<string, unknown>) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, ...data } } : node
      ),
    });
  },

  setSelectedNode: (id: string | null) => {
    set({ selectedNodeId: id });
  },

  setWorkflowId: (id: number | null) => {
    set({ workflowId: id });
  },

  loadWorkflow: (nodes: Node[], edges: Edge[], workflowId: number) => {
    set({ nodes, edges, workflowId, selectedNodeId: null });
  },

  clearCanvas: () => {
    set({ nodes: [], edges: [], workflowId: null, selectedNodeId: null });
  },
}));
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| JWT auth | Custom middleware | jwtMW.MiddlewareFunc() | Already configured in router.go |
| API response format | Custom JSON wrappers | response.Success/Error | Already in pkg/response |
| Workflow node data storage | Fixed schema columns | JSON column | Flexibility for node types |
| Name validation | Only frontend check | DB unique + service check | Prevents race conditions |

**Key insight:** The project's pkg/response, middleware.AuthMiddleware, and error handling patterns are battle-tested. Workflow CRUD should follow these existing patterns rather than inventing new ones.

---

## Common Pitfalls

### Pitfall 1: JSON Serialization Mismatch
**What goes wrong:** Node data (scriptPath, url, etc.) doesn't persist correctly.
**Why it happens:** ReactFlow stores data as plain object, GORM stores as JSON string.
**How to avoid:** Always serialize to JSON string before API call, parse on response.

### Pitfall 2: OnDelete Cascade Not Set
**What goes wrong:** Deleting a workflow leaves orphaned nodes/edges.
**Why it happens:** Forgetting `constraint:OnDelete:CASCADE` in GORM relation.
**How to avoid:** Define relations with `gorm:"foreignKey:WorkflowID;constraint:OnDelete:CASCADE"`.

### Pitfall 3: Name Uniqueness Race Condition
**What goes wrong:** Two users create workflows with same name simultaneously.
**Why it happens:** Check-then-create without DB unique constraint.
**How to avoid:** Use DB unique index AND service-level check for user-friendly error.

### Pitfall 4: AutoMigrate Missing New Models
**What goes wrong:** New tables not created in production.
**Why it happens:** Forgetting to add models to InitDB AutoMigrate call.
**How to avoid:** Add `&Workflow{}, &WorkflowNode{}, &WorkflowEdge{}` to AutoMigrate.

### Pitfall 5: WorkflowStore Overwrite on Save
**What goes wrong:** Saving canvas after drag overwrites positions.
**Why it happens:** Updating nodes in store without updating positions in API.
**How to avoid:** `SaveCanvas` sends current Zustand state (which already has positions).

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Workflow canvas uses linear/serial execution (no parallel) | Architecture | MEDIUM - Phase 33 may add parallel support |
| A2 | Node IDs are client-generated (string timestamps) | Data Model | LOW - Phase 31 uses `node-${Date.now()}` |
| A3 | Edge IDs are client-generated | Data Model | LOW - Phase 31 doesn't explicitly handle edge IDs |
| A4 | No version/conflict detection needed | API | MEDIUM - Concurrent edits could overwrite |
| A5 | Deleting a workflow cascades to nodes/edges | Data Model | LOW - GORM cascade configured |

**If this table is empty:** All claims in this research were verified or cited.

---

## Open Questions

1. **Should workflow list support pagination?**
   - What we know: Requirements say "show all", current implementation returns all
   - What's unclear: Large number of workflows (100+) performance
   - Recommendation: Add pagination for 20+ workflows (future optimization)

2. **Should save be automatic or manual?**
   - What we know: WFLOW-11 says "save canvas configuration to backend"
   - What's unclear: Auto-save on every change vs. explicit save button
   - Recommendation: Manual save button with "unsaved changes" indicator

3. **Should the canvas show "loading" while saving?**
   - What we know: TanStack Query provides isPending state
   - What's unclear: Debounce rapid saves?
   - Recommendation: Debounce 2 seconds before save, show spinner during save

---

## Environment Availability

> Step 2.6: SKIPPED (no external dependencies identified beyond existing project)

The phase involves only backend Go code and frontend TypeScript. All required tools (Go, Node, MySQL connection) are already available in the project environment.

---

## Sources

### Primary (HIGH confidence)
- [GORM v1.31.1 documentation](https://gorm.io/docs/) - Model definitions, relations, JSON handling
- [TanStack Query v5 documentation](https://tanstack.com/query/latest/docs/framework/react/overview) - Hook patterns, mutations
- Project patterns from `/routes/alert_rules.go`, `/controllers/alert_rule.go`, `/services/alert_rule_service.go`

### Secondary (MEDIUM confidence)
- [@xyflow/react v12.10.2 source](https://github.com/xyflow/xyflow) - Node/Edge type definitions
- Project existing models from `/models/alert_rule.go`, `/models/script.go`

---

## Metadata

**Confidence breakdown:**
- Standard Stack: HIGH - Using project-standard Gin v1.12.0, GORM v1.31.1
- Architecture: HIGH - Follows existing MVC patterns from AlertRule/Script
- Pitfalls: MEDIUM - Based on similar CRUD phases in project

**Research date:** 2026-05-13
**Valid until:** 2026-06-13 (30 days for stable patterns)
