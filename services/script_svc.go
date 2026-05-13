package services

import (
	"errors"

	"som-platform/models"

	"gorm.io/gorm"
)

type ScriptService struct {
	db *gorm.DB
}

func NewScriptService(db *gorm.DB) *ScriptService {
	return &ScriptService{db: db}
}

// CreateScript creates a new script with validation
func (s *ScriptService) CreateScript(name, description, interpreter, content string) (*models.Script, error) {
	// Validate interpreter whitelist
	if !models.ValidateInterpreter(interpreter) {
		return nil, errors.New("invalid interpreter: must be one of bash, sh, python3")
	}

	// Validate and set size
	size := int64(len(content))
	if size > models.MaxScriptSize {
		return nil, errors.New("script size exceeds 64KB limit")
	}

	if size == 0 {
		return nil, errors.New("script content cannot be empty")
	}

	script := &models.Script{
		Name:        name,
		Description: description,
		Interpreter: interpreter,
		Content:     content,
		Size:        size,
	}

	if err := s.db.Create(script).Error; err != nil {
		return nil, err
	}
	return script, nil
}

// GetScript retrieves a script by ID (includes Content)
func (s *ScriptService) GetScript(id uint) (*models.Script, error) {
	var script models.Script
	if err := s.db.First(&script, id).Error; err != nil {
		return nil, err
	}
	return &script, nil
}

// ListScripts returns all scripts (paginated)
func (s *ScriptService) ListScripts(page, pageSize int, interpreter string, name string) ([]models.Script, int64, error) {
	var scripts []models.Script
	var total int64

	query := s.db.Model(&models.Script{})
	if interpreter != "" {
		query = query.Where("interpreter = ?", interpreter)
	}
	if name != "" {
		query = query.Where("name LIKE ?", "%"+name+"%")
	}

	query.Count(&total)

	offset := (page - 1) * pageSize
	if err := query.Offset(offset).Limit(pageSize).Find(&scripts).Error; err != nil {
		return nil, 0, err
	}
	return scripts, total, nil
}

// UpdateScript updates script fields (with validation)
func (s *ScriptService) UpdateScript(id uint, updates map[string]interface{}) error {
	// If interpreter is being changed, validate it
	if interp, ok := updates["interpreter"].(string); ok {
		if !models.ValidateInterpreter(interp) {
			return errors.New("invalid interpreter: must be one of bash, sh, python3")
		}
	}

	// If content is being changed, validate size
	if content, ok := updates["content"].(string); ok {
		size := int64(len(content))
		if size > models.MaxScriptSize {
			return errors.New("script size exceeds 64KB limit")
		}
		updates["size"] = size
	}

	return s.db.Model(&models.Script{}).Where("id = ?", id).Updates(updates).Error
}

// DeleteScript soft-deletes a script
func (s *ScriptService) DeleteScript(id uint) error {
	return s.db.Delete(&models.Script{}, id).Error
}
