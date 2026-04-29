package services

import (
	"errors"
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

// ListPendingUsers returns users with status = pending for admin approval list
func (s *UserService) ListPendingUsers(page, pageSize int) ([]models.User, int64, error) {
	var users []models.User
	var total int64
	query := s.db.Model(&models.User{}).Where("status = ?", models.UserStatusPending)
	query.Count(&total)
	query.Preload("Role").Offset((page - 1) * pageSize).Limit(pageSize).Order("created_at DESC").Find(&users)
	return users, total, nil
}

// ApproveUser approves a pending user registration
// D-13: Creates user_approval_records with action='approve'
func (s *UserService) ApproveUser(userID, adminID uint) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&models.User{}).Where("id = ? AND status = ?", userID, models.UserStatusPending).Update("status", models.UserStatusApproved)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return errors.New("user not found or not pending")
		}
		record := &models.UserApprovalRecord{
			UserID:  userID,
			Action:  "approve",
			AdminID: adminID,
		}
		return tx.Create(record).Error
	})
}

// RejectUser rejects a pending user registration with reason
// D-03: Rejection requires reason field
// D-13: Creates user_approval_records with action='reject'
func (s *UserService) RejectUser(userID, adminID uint, reason string) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&models.User{}).Where("id = ? AND status = ?", userID, models.UserStatusPending).Update("status", models.UserStatusRejected)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return errors.New("user not found or not pending")
		}
		record := &models.UserApprovalRecord{
			UserID:  userID,
			Action:  "reject",
			Reason:  reason,
			AdminID: adminID,
		}
		return tx.Create(record).Error
	})
}

// ListRoles returns all roles with optional isActive filtering
// D-17: GET /roles supports isActive filtering parameter
func (s *UserService) ListRoles(isActive string) ([]models.Role, error) {
	var roles []models.Role
	query := s.db.Model(&models.Role{})
	if isActive == "true" {
		query = query.Where("deleted_at IS NULL")
	}
	query.Find(&roles)
	return roles, nil
}

// GetApprovalHistory returns approval records for a user with admin preloaded
// D-18: Response includes admin preloaded info {id, username}
// D-19: Authorization handled in controller (regular users see own records only)
func (s *UserService) GetApprovalHistory(userID uint) ([]models.UserApprovalRecord, error) {
	var records []models.UserApprovalRecord
	err := s.db.Preload("Admin").Where("user_id = ?", userID).Order("created_at DESC").Find(&records).Error
	return records, err
}
