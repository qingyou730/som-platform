package services

import (
	"som-platform/models"

	"gorm.io/gorm"
)

type UserService struct {
	db *gorm.DB
}

func NewUserService(db *gorm.DB) *UserService {
	return &UserService{db: db}
}

func (s *UserService) List(page, pageSize int) ([]models.User, int64, error) {
	var users []models.User
	var total int64
	s.db.Model(&models.User{}).Count(&total)
	s.db.Preload("Role").Offset((page - 1) * pageSize).Limit(pageSize).Find(&users)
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
