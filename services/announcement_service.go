package services

import (
	"som-platform/models"
	"time"

	"gorm.io/gorm/clause"
	"gorm.io/gorm"
)

type AnnouncementService struct {
	db *gorm.DB
}

func NewAnnouncementService(db *gorm.DB) *AnnouncementService {
	return &AnnouncementService{db: db}
}

// List returns paginated announcements for admin (sorted by priority DESC, created_at DESC)
func (s *AnnouncementService) List(page, pageSize int) ([]models.Announcement, int64, error) {
	var announcements []models.Announcement
	var total int64
	query := s.db.Model(&models.Announcement{})
	query.Count(&total)
	query.Offset((page-1)*pageSize).Limit(pageSize).
		Order("FIELD(priority,'urgent','high','normal'), created_at DESC").
		Find(&announcements)
	return announcements, total, nil
}

// GetByID returns a single announcement by ID
func (s *AnnouncementService) GetByID(id uint) (*models.Announcement, error) {
	var announcement models.Announcement
	if err := s.db.First(&announcement, id).Error; err != nil {
		return nil, err
	}
	return &announcement, nil
}

// Create creates a new announcement
func (s *AnnouncementService) Create(announcement *models.Announcement) error {
	return s.db.Create(announcement).Error
}

// Update updates an existing announcement
// Clears all read records when announcement is updated (content may have changed)
func (s *AnnouncementService) Update(id uint, updates map[string]interface{}) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		// Clear all read records when announcement is updated (content may have changed)
		if err := tx.Where("announcement_id = ?", id).Delete(&models.UserAnnouncementRead{}).Error; err != nil {
			return err
		}
		return tx.Model(&models.Announcement{}).Where("id = ?", id).Updates(updates).Error
	})
}

// Delete soft-deletes an announcement (sets deleted_at)
func (s *AnnouncementService) Delete(id uint) error {
	return s.db.Delete(&models.Announcement{}, id).Error
}

// GetActiveForUser returns non-expired, unread announcements for a specific user
// Filters: not expired, within time window, user has not read
// Sorted by priority DESC (urgent > high > normal), then created_at DESC
func (s *AnnouncementService) GetActiveForUser(userID uint) ([]models.Announcement, error) {
	var announcements []models.Announcement
	now := time.Now()
	err := s.db.Model(&models.Announcement{}).
		Where("expired_at IS NULL OR expired_at > ?", now).
		Where("start_time IS NULL OR start_time <= ?", now).
		Where("id NOT IN (SELECT announcement_id FROM user_announcement_reads WHERE user_id = ?)", userID).
		Order("FIELD(priority,'urgent','high','normal'), created_at DESC").
		Find(&announcements).Error
	return announcements, err
}

// MarkAsRead records that a user has read/closed an announcement
// Idempotent via INSERT ... ON DUPLICATE KEY UPDATE
// If user clicks multiple times rapidly, no duplicate key error occurs
func (s *AnnouncementService) MarkAsRead(userID, announcementID uint) error {
	read := &models.UserAnnouncementRead{
		UserID:         userID,
		AnnouncementID: announcementID,
		ReadAt:         time.Now(),
	}
	// Use ON DUPLICATE KEY UPDATE to make idempotent (upsert behavior)
	// If (user_id, announcement_id) exists, ReadAt is updated to current time
	return s.db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "user_id"}, {Name: "announcement_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"read_at"}),
	}).Create(read).Error
}
