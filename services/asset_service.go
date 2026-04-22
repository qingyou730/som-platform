package services

import (
	"encoding/json"
	"errors"

	"som-platform/models"

	"gorm.io/gorm"
)

type AssetService struct {
	db *gorm.DB
}

func NewAssetService(db *gorm.DB) *AssetService {
	return &AssetService{db: db}
}

// Server CRUD operations

func (s *AssetService) CreateServer(server *models.Server) error {
	return s.db.Create(server).Error
}

func (s *AssetService) GetServer(id uint) (*models.Server, error) {
	var server models.Server
	if err := s.db.Preload("Services").First(&server, id).Error; err != nil {
		return nil, err
	}
	return &server, nil
}

func (s *AssetService) ListServers(filter map[string]interface{}) ([]models.Server, error) {
	var servers []models.Server
	query := s.db

	if status, ok := filter["status"]; ok {
		query = query.Where("status = ?", status)
	}
	if idc, ok := filter["idc"]; ok {
		query = query.Where("idc = ?", idc)
	}

	if err := query.Preload("Services").Find(&servers).Error; err != nil {
		return nil, err
	}
	return servers, nil
}

func (s *AssetService) UpdateServer(id uint, updates map[string]interface{}) error {
	return s.db.Model(&models.Server{}).Where("id = ?", id).Updates(updates).Error
}

func (s *AssetService) DeleteServer(id uint) error {
	return s.db.Delete(&models.Server{}, id).Error
}

// Service CRUD operations

func (s *AssetService) CreateService(service *models.Service) error {
	return s.db.Create(service).Error
}

func (s *AssetService) GetService(id uint) (*models.Service, error) {
	var service models.Service
	if err := s.db.Preload("Server").First(&service, id).Error; err != nil {
		return nil, err
	}
	return &service, nil
}

func (s *AssetService) ListServices(filter map[string]interface{}) ([]models.Service, error) {
	var services []models.Service
	query := s.db

	if serviceType, ok := filter["type"]; ok {
		query = query.Where("type = ?", serviceType)
	}
	if status, ok := filter["status"]; ok {
		query = query.Where("status = ?", status)
	}
	if serverID, ok := filter["server_id"]; ok {
		query = query.Where("server_id = ?", serverID)
	}

	if err := query.Preload("Server").Find(&services).Error; err != nil {
		return nil, err
	}
	return services, nil
}

func (s *AssetService) UpdateService(id uint, updates map[string]interface{}) error {
	return s.db.Model(&models.Service{}).Where("id = ?", id).Updates(updates).Error
}

func (s *AssetService) DeleteService(id uint) error {
	return s.db.Delete(&models.Service{}, id).Error
}

// Tag CRUD operations

func (s *AssetService) CreateTag(tag *models.AssetTag) error {
	return s.db.Create(tag).Error
}

func (s *AssetService) GetTag(id uint) (*models.AssetTag, error) {
	var tag models.AssetTag
	if err := s.db.First(&tag, id).Error; err != nil {
		return nil, err
	}
	return &tag, nil
}

func (s *AssetService) ListTags() ([]models.AssetTag, error) {
	var tags []models.AssetTag
	if err := s.db.Find(&tags).Error; err != nil {
		return nil, err
	}
	return tags, nil
}

func (s *AssetService) DeleteTag(id uint) error {
	return s.db.Delete(&models.AssetTag{}, id).Error
}

// Helper methods

func (s *AssetService) AssignTagToServer(serverID, tagID uint) error {
	var existing models.Server
	if err := s.db.First(&existing, serverID).Error; err != nil {
		return errors.New("server not found")
	}

	var tag models.AssetTag
	if err := s.db.First(&tag, tagID).Error; err != nil {
		return errors.New("tag not found")
	}

	var relation struct {
		ServerID uint `gorm:"primaryKey"`
		TagID    uint `gorm:"primaryKey"`
	}
	relation.ServerID = serverID
	relation.TagID = tagID

	return s.db.Create(&relation).Error
}

func (s *AssetService) RemoveTagFromServer(serverID, tagID uint) error {
	return s.db.Delete(&struct {
		ServerID uint `gorm:"primaryKey"`
		TagID    uint `gorm:"primaryKey"`
	}{ServerID: serverID, TagID: tagID}).Error
}

func (s *AssetService) AssignTagToService(serviceID, tagID uint) error {
	var existing models.Service
	if err := s.db.First(&existing, serviceID).Error; err != nil {
		return errors.New("service not found")
	}

	var tag models.AssetTag
	if err := s.db.First(&tag, tagID).Error; err != nil {
		return errors.New("tag not found")
	}

	var relation struct {
		ServiceID uint `gorm:"primaryKey"`
		TagID     uint `gorm:"primaryKey"`
	}
	relation.ServiceID = serviceID
	relation.TagID = tagID

	return s.db.Create(&relation).Error
}

func (s *AssetService) RemoveTagFromService(serviceID, tagID uint) error {
	return s.db.Delete(&struct {
		ServiceID uint `gorm:"primaryKey"`
		TagID     uint `gorm:"primaryKey"`
	}{ServiceID: serviceID, TagID: tagID}).Error
}

func (s *AssetService) GetServersByTag(tagID uint) ([]models.Server, error) {
	var servers []models.Server
	err := s.db.Raw(`
		SELECT s.* FROM servers s
		INNER JOIN server_tag_relations str ON s.id = str.server_id
		WHERE str.tag_id = ?`, tagID).Scan(&servers).Error
	return servers, err
}

func (s *AssetService) GetServicesByTag(tagID uint) ([]models.Service, error) {
	var services []models.Service
	err := s.db.Raw(`
		SELECT s.* FROM services s
		INNER JOIN service_tag_relations str ON s.id = str.service_id
		WHERE str.tag_id = ?`, tagID).Scan(&services).Error
	return services, err
}

func (s *AssetService) UpdateServerTags(serverID uint, tags []string) error {
	tagsJSON, err := json.Marshal(tags)
	if err != nil {
		return err
	}
	return s.db.Model(&models.Server{}).Where("id = ?", serverID).Update("tags", string(tagsJSON)).Error
}

func (s *AssetService) UpdateServiceTags(serviceID uint, tags []string) error {
	tagsJSON, err := json.Marshal(tags)
	if err != nil {
		return err
	}
	return s.db.Model(&models.Service{}).Where("id = ?", serviceID).Update("tags", string(tagsJSON)).Error
}
