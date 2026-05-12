package services

import (
	"encoding/base64"
	"errors"
	"sync"

	"som-platform/models"
	"som-platform/pkg/crypto"
	"som-platform/pkg/kube"

	"gorm.io/gorm"
	"k8s.io/client-go/kubernetes"
)

// IClusterRegistry defines the interface for cluster registry operations.
// Implemented by *ClusterRegistry - allows mocking in tests.
type IClusterRegistry interface {
	GetClientset(clusterID uint) (kubernetes.Interface, error)
}

// ClusterRegistry provides thread-safe management of per-cluster Clientsets
type ClusterRegistry struct {
	mu     sync.RWMutex
	clients map[uint]*kubernetes.Clientset
	db     *gorm.DB
	aesKey string
}

// NewClusterRegistry creates a new ClusterRegistry
func NewClusterRegistry(db *gorm.DB, aesKey string) *ClusterRegistry {
	return &ClusterRegistry{
		clients: make(map[uint]*kubernetes.Clientset),
		db:      db,
		aesKey:  aesKey,
	}
}

// GetClientset returns a Clientset for the given cluster ID.
// It caches clients after first creation.
func (r *ClusterRegistry) GetClientset(clusterID uint) (kubernetes.Interface, error) {
	// Check cache first (read lock)
	r.mu.RLock()
	client, exists := r.clients[clusterID]
	r.mu.RUnlock()

	if exists {
		return client, nil
	}

	// Not in cache, load from DB and build clientset
	var cluster models.K8sCluster
	if err := r.db.First(&cluster, clusterID).Error; err != nil {
		return nil, err
	}

	// Build clientset from cluster (decrypts kubeconfig internally)
	client, err := BuildClientsetFromCluster(&cluster, r.aesKey)
	if err != nil {
		return nil, err
	}

	// Cache the result
	r.mu.Lock()
	r.clients[clusterID] = client
	r.mu.Unlock()

	return client, nil
}

// RemoveClientset removes a clientset from the cache
func (r *ClusterRegistry) RemoveClientset(clusterID uint) {
	r.mu.Lock()
	delete(r.clients, clusterID)
	r.mu.Unlock()
}

// getAESKey returns the AES key used for cluster credential encryption
func (r *ClusterRegistry) getAESKey() string {
	return r.aesKey
}

// HealthResult represents the health check result
type HealthResult struct {
	Status  string
	Error   string
	Version string
}

// TestConnection tests the connection to a cluster by calling the API server
func (r *ClusterRegistry) TestConnection(clusterID uint) (*HealthResult, error) {
	client, err := r.GetClientset(clusterID)
	if err != nil {
		return &HealthResult{Status: "offline", Error: err.Error()}, nil
	}

	version, err := client.Discovery().ServerVersion()
	if err != nil {
		return &HealthResult{Status: "offline", Error: err.Error()}, nil
	}

	return &HealthResult{
		Status:  "online",
		Error:   "",
		Version: version.String(),
	}, nil
}

// BuildClientsetFromCluster builds a Clientset from a K8sCluster model
func BuildClientsetFromCluster(cluster *models.K8sCluster, aesKey string) (*kubernetes.Clientset, error) {
	// Decode base64 encoded kubeconfig
	encrypted, err := base64.StdEncoding.DecodeString(cluster.Kubeconfig)
	if err != nil {
		return nil, errors.New("failed to decode kubeconfig: " + err.Error())
	}

	// Decrypt kubeconfig
	decrypted, err := crypto.Decrypt(encrypted, aesKey)
	if err != nil {
		return nil, errors.New("failed to decrypt kubeconfig")
	}

	// Build REST config
	restConfig, err := kube.BuildRESTConfig(decrypted)
	if err != nil {
		return nil, errors.New("failed to build REST config")
	}

	// Create clientset
	return kubernetes.NewForConfig(restConfig)
}
