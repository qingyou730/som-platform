package services

import (
	"som-platform/models"

	"gorm.io/gorm"
)

type UserService struct {
	db        *gorm.DB
	casbinSvc *CasbinService
}

func NewUserService(db *gorm.DB, casbinSvc *CasbinService) *UserService {
	return &UserService{db: db, casbinSvc: casbinSvc}
}

func (s *UserService) List(page, pageSize int, status string) ([]models.User, int64, error) {
	var users []models.User
	var total int64
	query := s.db.Model(&models.User{})
	if status != "" {
		query = query.Where("status = ?", status)
	}
	query.Count(&total)
	query.Preload("Role").Offset((page - 1) * pageSize).Limit(pageSize).Find(&users)
	return users, total, nil
}

func (s *UserService) GetByID(id uint) (*models.User, error) {
	var user models.User
	if err := s.db.Preload("Role").First(&user, id).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func (s *UserService) Update(id uint, updates map[string]interface{}) error {
	return s.db.Model(&models.User{}).Where("id = ?", id).Updates(updates).Error
}

func (s *UserService) Delete(id uint) error {
	return s.db.Delete(&models.User{}, id).Error
}

func (s *UserService) AssignRole(userID, roleID uint) error {
	return s.db.Model(&models.User{}).Where("id = ?", userID).Update("role_id", roleID).Error
}

// AssignRoleWithCacheInvalidation updates user role AND invalidates Casbin cache
// D-10: Role change triggers e.InvalidateCache() for immediate effect
// SESSION-02: Casbin策略缓存在角色变更时主动失效
func (s *UserService) AssignRoleWithCacheInvalidation(userID, roleID uint) error {
	err := s.db.Model(&models.User{}).Where("id = ?", userID).Update("role_id", roleID).Error
	if err != nil {
		return err
	}
	// D-10: Invalidate Casbin cache immediately after role update
	if s.casbinSvc != nil {
		s.casbinSvc.InvalidateCache()
	}
	return nil
}
