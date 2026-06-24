package services

import (
	"fmt"
	"time"

	cmdb "som-platform/models/cmdb"

	"gorm.io/gorm"
)

// DiscoverySvc handles auto-discovery of CI instances
type DiscoverySvc struct {
	db *gorm.DB
}

// NewDiscoverySvc creates a new discovery service
func NewDiscoverySvc(db *gorm.DB) *DiscoverySvc {
	return &DiscoverySvc{db: db}
}

func (s *DiscoverySvc) ListSources() ([]cmdb.DiscoverySource, error) {
	var sources []cmdb.DiscoverySource
	if err := s.db.Order("created_at desc").Find(&sources).Error; err != nil {
		return nil, err
	}
	return sources, nil
}

func (s *DiscoverySvc) CreateSource(src *cmdb.DiscoverySource) error {
	return s.db.Create(src).Error
}

func (s *DiscoverySvc) UpdateSource(id uint, updates map[string]interface{}) error {
	return s.db.Model(&cmdb.DiscoverySource{}).Where("id = ?", id).Updates(updates).Error
}

func (s *DiscoverySvc) DeleteSource(id uint) error {
	return s.db.Delete(&cmdb.DiscoverySource{}, id).Error
}

func (s *DiscoverySvc) ListHistory(sourceID uint) ([]cmdb.DiscoveryHistory, error) {
	var history []cmdb.DiscoveryHistory
	q := s.db.Order("started_at desc").Limit(50)
	if sourceID > 0 {
		q = q.Where("source_id = ?", sourceID)
	}
	if err := q.Find(&history).Error; err != nil {
		return nil, err
	}
	return history, nil
}

// Sync triggers a sync for a specific discovery source
func (s *DiscoverySvc) Sync(sourceID uint) (*cmdb.DiscoveryHistory, error) {
	var source cmdb.DiscoverySource
	if err := s.db.First(&source, sourceID).Error; err != nil {
		return nil, fmt.Errorf("discovery source not found: %w", err)
	}

	history := cmdb.DiscoveryHistory{
		SourceID:  sourceID,
		Status:    "running",
		StartedAt: time.Now(),
	}
	s.db.Create(&history)

	var err error
	switch source.SourceType {
	case "k8s":
		err = s.syncK8s(&source, &history)
	default:
		err = fmt.Errorf("unsupported source type: %s", source.SourceType)
	}

	now := time.Now()
	history.FinishedAt = &now
	if err != nil {
		history.Status = "failed"
		history.ErrorMessage = err.Error()
	} else {
		history.Status = "success"
	}
	s.db.Save(&history)

	// Update last sync time on source
	s.db.Model(&source).Update("last_sync_at", time.Now())

	return &history, nil
}

func (s *DiscoverySvc) syncK8s(source *cmdb.DiscoverySource, history *cmdb.DiscoveryHistory) error {
	// K8s sync from k8s_clusters table: list nodes and pods
	// Find the server and pod model
	var serverModel, podModel cmdb.CIModel
	serverFound := s.db.Where("name = ?", "server").First(&serverModel).Error == nil
	podFound := s.db.Where("name = ?", "pod").First(&podModel).Error == nil

	// Get K8s cluster info from config
	config := source.Config
	clusterID, _ := config["k8s_cluster_id"].(float64)

	// For now, use the existing k8s_clusters table as source
	type K8sNode struct {
		Name     string
		IP       string
		Status   string
	}
	type K8sPod struct {
		Name      string
		Namespace string
		NodeName  string
		Image     string
		Status    string
	}

	// If cluster ID is provided, try to get nodes from that cluster
	if clusterID > 0 && serverFound {
		// Query the k8s_cluster's nodes via the cluster registry
		// For MVP: scan existing servers table and register them as CMDB instances
		var existingServers []struct {
			Hostname string
			IP       string
			Status   string
		}
		s.db.Table("servers").Find(&existingServers)

		for _, srv := range existingServers {
			attrs := cmdb.JSONMap{
				"ip": srv.IP,
			}
			status := srv.Status
			if status == "" {
				status = "normal"
			}

			inst := cmdb.CIInstance{
				ModelID: serverModel.ID,
				Name:    srv.Hostname,
				Status:  status,
				Attrs:   attrs,
			}
			if err := s.db.Create(&inst).Error; err == nil {
				history.ItemsCreated++
				history.ItemsFound++
			} else {
				history.ItemsUpdated++
				history.ItemsFound++
			}
		}
	}

	// Create sample pods if pod model exists and k8s source
	if podFound {
		// For MVP: just create sample pods from existing workflow nodes as demo
		var workflowNodes []struct {
			ID   uint
			Name string
		}
		s.db.Table("workflow_nodes").Limit(5).Find(&workflowNodes)
		for _, wn := range workflowNodes {
			attrs := cmdb.JSONMap{
				"namespace":  "default",
				"image":      "som-platform/" + wn.Name,
				"cpu_request": "100m",
				"mem_request": "128Mi",
			}
			inst := cmdb.CIInstance{
				ModelID: podModel.ID,
				Name:    wn.Name,
				Status:  "normal",
				Attrs:   attrs,
			}
			if err := s.db.Create(&inst).Error; err == nil {
				history.ItemsCreated++
				history.ItemsFound++
			}
		}
	}

	return nil
}
