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

// NewWorkflowService creates a new WorkflowService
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
	var existing models.Workflow
	err := s.db.Where("name = ?", workflow.Name).First(&existing).Error
	if err == nil {
		return errors.New("workflow name already exists")
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	return s.db.Create(workflow).Error
}

// Update updates workflow metadata (name, description, status)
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
func (s *WorkflowService) SaveNodesEdges(
	workflowID uint,
	nodes []models.WorkflowNode,
	oldNodeIDs []string,
	edges []models.WorkflowEdge,
	edgeSourceIDs []string,
	edgeTargetIDs []string,
) error {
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

		// Build old frontend ID → new DB auto-increment ID mapping
		idMap := make(map[string]uint, len(nodes))
		for i := range nodes {
			if i < len(oldNodeIDs) && oldNodeIDs[i] != "" {
				idMap[oldNodeIDs[i]] = nodes[i].ID
			}
		}

		// Resolve edge source/target node IDs using the mapping, then create
		for i := range edges {
			edges[i].WorkflowID = workflowID
			if srcID, ok := idMap[edgeSourceIDs[i]]; ok {
				edges[i].SourceNodeID = srcID
			}
			if tgtID, ok := idMap[edgeTargetIDs[i]]; ok {
				edges[i].TargetNodeID = tgtID
			}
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
