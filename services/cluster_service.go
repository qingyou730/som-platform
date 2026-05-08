package services

import (
	"encoding/base64"
	"errors"
	"log"
	"time"

	"som-platform/models"
	"som-platform/pkg/crypto"

	"gorm.io/gorm"
)

// ClusterService handles cluster business logic
type ClusterService struct {
	db       *gorm.DB
	aesKey   string
	registry *ClusterRegistry
	casbinSvc *CasbinService  // for checking admin role
}

// NewClusterService creates a new ClusterService
func NewClusterService(db *gorm.DB, aesKey string, registry *ClusterRegistry, casbinSvc *CasbinService) *ClusterService {
	return &ClusterService{
		db:       db,
		aesKey:   aesKey,
		registry: registry,
		casbinSvc: casbinSvc,
	}
}

// CreateCluster creates a new cluster with encrypted kubeconfig
func (s *ClusterService) CreateCluster(name string, kubeconfigContent string, labels []string, createdBy uint) (*models.K8sCluster, error) {
	// Validate kubeconfig first
	if err := ValidateKubeconfig(kubeconfigContent); err != nil {
		return nil, errors.New("invalid kubeconfig: " + err.Error())
	}

	// DEBUG: Log AES key status
	if s.aesKey == "" {
		return nil, errors.New("AES key is empty - check config.yaml security.aesKey")
	}

	// Encrypt kubeconfig content
	encrypted, err := crypto.Encrypt([]byte(kubeconfigContent), s.aesKey)
	if err != nil {
		return nil, errors.New("failed to encrypt kubeconfig: " + err.Error())
	}

	// Parse kubeconfig to extract server URL from first context
	server := ""
	records, err := ParseKubeconfig(kubeconfigContent)
	if err == nil && len(records) > 0 {
		server = records[0].Server
	}

	cluster := &models.K8sCluster{
		Name:       name,
		Labels:     labels,
		Server:     server,
		Status:     models.ClusterStatusPending,
		Kubeconfig: base64.StdEncoding.EncodeToString(encrypted),
		CreatedBy:  createdBy,
	}

	log.Printf("[DEBUG] CreateCluster: about to insert into DB, name=%s, createdBy=%d", name, createdBy)
	if err := s.db.Create(cluster).Error; err != nil {
		log.Printf("[DEBUG] CreateCluster: DB insert failed: %v", err)
		return nil, err
	}
	log.Printf("[DEBUG] CreateCluster: DB insert succeeded, cluster ID=%d", cluster.ID)

	// Test connectivity immediately after create (per D-08)
	go func() {
		health, err := s.registry.TestConnection(cluster.ID)
		if err == nil {
			status := models.ClusterStatusOffline
			if health.Status == "online" {
				status = models.ClusterStatusOnline
			}
			s.db.Model(cluster).Update("status", status)
		}
	}()

	return cluster, nil
}

// ListClusters returns paginated clusters (excludes DeletedAt)
func (s *ClusterService) ListClusters(page, pageSize int) ([]models.K8sCluster, int64, error) {
	var clusters []models.K8sCluster
	var total int64

	s.db.Model(&models.K8sCluster{}).Count(&total)

	offset := (page - 1) * pageSize
	if err := s.db.Offset(offset).Limit(pageSize).Order("created_at DESC").Find(&clusters).Error; err != nil {
		return nil, 0, err
	}

	return clusters, total, nil
}

// ListClustersWithAuth returns clusters filtered by user permissions
// admin users see all clusters; others see only granted clusters
func (s *ClusterService) ListClustersWithAuth(userID uint, page, pageSize int) ([]models.K8sCluster, int64, error) {
	var clusters []models.K8sCluster
	var total int64

	// Get user's role from database to check admin status
	var user models.User
	if err := s.db.First(&user, userID).Error; err != nil {
		return nil, 0, err
	}

	// Admin sees all clusters (check via Casbin policy)
	isAdmin, _ := s.casbinSvc.Enforce(user.Role.Name, "/api/v1/clusters", "GET")
	if isAdmin {
		s.db.Model(&models.K8sCluster{}).Count(&total)
		offset := (page - 1) * pageSize
		if err := s.db.Offset(offset).Limit(pageSize).Order("created_at DESC").Find(&clusters).Error; err != nil {
			return nil, 0, err
		}
		return clusters, total, nil
	}

	// Non-admin: filter by ClusterUser entries
	s.db.Model(&models.K8sCluster{}).
		Joins("JOIN cluster_users ON cluster_users.cluster_id = k8s_clusters.id").
		Where("cluster_users.user_id = ?", userID).
		Count(&total)

	offset := (page - 1) * pageSize
	if err := s.db.Offset(offset).Limit(pageSize).Order("k8s_clusters.created_at DESC").
		Find(&clusters).Error; err != nil {
		return nil, 0, err
	}
	return clusters, total, nil
}

// GetCluster retrieves a cluster by ID
func (s *ClusterService) GetCluster(id uint) (*models.K8sCluster, error) {
	var cluster models.K8sCluster
	if err := s.db.First(&cluster, id).Error; err != nil {
		return nil, err
	}
	return &cluster, nil
}

// UpdateCluster updates cluster name and labels only
func (s *ClusterService) UpdateCluster(id uint, updates map[string]interface{}) error {
	// Only allow updating name and labels
	allowedFields := map[string]bool{"name": true, "labels": true}
	filteredUpdates := make(map[string]interface{})

	for key, value := range updates {
		if allowedFields[key] {
			filteredUpdates[key] = value
		}
	}

	if len(filteredUpdates) == 0 {
		return nil
	}

	filteredUpdates["updated_at"] = time.Now()
	return s.db.Model(&models.K8sCluster{}).Where("id = ?", id).Updates(filteredUpdates).Error
}

// DeleteCluster soft-deletes a cluster
func (s *ClusterService) DeleteCluster(id uint) error {
	// Remove from registry cache first
	s.registry.RemoveClientset(id)

	// Soft delete
	return s.db.Delete(&models.K8sCluster{}, id).Error
}

// TestConnectivity tests cluster connection and updates status in DB
func (s *ClusterService) TestConnectivity(clusterID uint) (*HealthResult, error) {
	health, err := s.registry.TestConnection(clusterID)
	if err != nil {
		return nil, err
	}

	// Update cluster status in DB based on result
	status := models.ClusterStatusOffline
	if health.Status == "online" {
		status = models.ClusterStatusOnline
	}

	s.db.Model(&models.K8sCluster{}).Where("id = ?", clusterID).Update("status", status)

	return health, nil
}
