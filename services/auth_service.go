package services

import (
	"errors"
	"log"
	"time"

	"som-platform/models"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AuthProvider interface {
	Authenticate(email, password string) (*models.User, error)
	Name() string
}

type LocalProvider struct {
	DB *gorm.DB
}

func (p *LocalProvider) Authenticate(email, password string) (*models.User, error) {
	var user models.User
	if err := p.DB.Preload("Role").Where("email = ?", email).First(&user).Error; err != nil {
		return nil, errors.New("user not found")
	}
	if !user.CheckPassword(password) {
		return nil, errors.New("invalid password")
	}
	if !user.IsActive {
		return nil, errors.New("user is disabled")
	}
	return &user, nil
}

func (p *LocalProvider) Name() string { return "local" }

type AuthService struct {
	db       *gorm.DB
	provider AuthProvider
}

func NewAuthService(db *gorm.DB, provider AuthProvider) *AuthService {
	return &AuthService{db: db, provider: provider}
}

func (s *AuthService) GetDB() *gorm.DB {
	return s.db
}

func (s *AuthService) Register(email, username, password string) (*models.User, error) {
	var existing models.User
	if err := s.db.Where("email = ?", email).First(&existing).Error; err == nil {
		return nil, errors.New("email already registered")
	}

	user := &models.User{Email: email, Username: username, IsActive: true, Status: models.UserStatusPending}
	if err := user.SetPassword(password); err != nil {
		return nil, err
	}

	// Assign default role (viewer)
	var defaultRole models.Role
	if err := s.db.Where("name = ?", "viewer").First(&defaultRole).Error; err == nil {
		user.RoleID = defaultRole.ID
	}

	if err := s.db.Create(user).Error; err != nil {
		return nil, err
	}

	return user, nil
}

func (s *AuthService) Login(email, password string) (*models.User, error) {
	return s.provider.Authenticate(email, password)
}

func (s *AuthService) ResetPassword(email string) error {
	var user models.User
	if err := s.db.Where("email = ?", email).First(&user).Error; err != nil {
		return errors.New("user not found")
	}

	token := uuid.New().String()
	expiresAt := time.Now().Add(1 * time.Hour)
	resetRecord := &models.PasswordReset{
		UserID:    user.ID,
		Token:     token,
		ExpiresAt: expiresAt,
	}
	s.db.Create(resetRecord)

	// v1: Log reset link instead of sending email
	log.Printf("[PASSWORD RESET] User: %s, Token: %s, Expires: %s",
		email, token, expiresAt.Format(time.RFC3339))
	return nil
}
