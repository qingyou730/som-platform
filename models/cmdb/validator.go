package cmdb

import (
	"fmt"
	"math"
	"strconv"
	"strings"

	"gorm.io/gorm"
)

// ValidateAttrs validates dynamic attributes against model definition
// Called on CIInstance Create and Update
func ValidateAttrs(db *gorm.DB, modelID uint, attrs map[string]interface{}, excludeInstanceID *uint) error {
	if attrs == nil {
		attrs = map[string]interface{}{}
	}

	var attrDefs []CIAttribute
	if err := db.Where("model_id = ?", modelID).Order("sort_order asc").Find(&attrDefs).Error; err != nil {
		return fmt.Errorf("failed to load attribute definitions: %w", err)
	}

	for _, attr := range attrDefs {
		val, exists := attrs[attr.Name]

		// IsRequired check
		if attr.IsRequired && (!exists || val == nil || val == "") {
			return fmt.Errorf("[%s] %s: 必填字段", attr.DisplayName, attr.Name)
		}
		if !exists || val == nil {
			// Apply default value if exists
			if attr.DefaultVal != "" {
				attrs[attr.Name] = attr.DefaultVal
			}
			continue
		}

		// FieldType-specific validation
		switch attr.FieldType {
		case "int":
			if err := validateInt(attr.DisplayName, val); err != nil {
				return err
			}
		case "float":
			if err := validateFloat(attr.DisplayName, val); err != nil {
				return err
			}
		case "bool":
			if err := validateBool(attr.DisplayName, val); err != nil {
				return err
			}
		case "enum":
			if err := validateEnum(attr.DisplayName, val, attr.EnumValues); err != nil {
				return err
			}
		case "date":
			if err := validateDate(attr.DisplayName, val); err != nil {
				return err
			}
		case "string", "textarea", "json":
			// Accept any value that has a string representation
			continue
		default:
			return fmt.Errorf("[%s] %s: 不支持的类型 %s", attr.DisplayName, attr.Name, attr.FieldType)
		}

		// IsUnique check
		if attr.IsUnique && excludeInstanceID != nil {
			if err := checkUnique(db, modelID, attr.Name, fmt.Sprintf("%v", val), *excludeInstanceID); err != nil {
				return err
			}
		}
	}

	return nil
}

// SyncAttrIndex synchronizes searchable attributes to the index table
func SyncAttrIndex(db *gorm.DB, instanceID uint, modelID uint, attrs map[string]interface{}) error {
	// Delete existing index entries for this instance
	if err := db.Where("instance_id = ?", instanceID).Delete(&CIInstanceAttrIndex{}).Error; err != nil {
		return err
	}

	// Get searchable attribute definitions
	var searchableAttrs []CIAttribute
	if err := db.Where("model_id = ? AND is_searchable = ?", modelID, true).Find(&searchableAttrs).Error; err != nil {
		return err
	}

	for _, attr := range searchableAttrs {
		val, exists := attrs[attr.Name]
		if !exists || val == nil {
			continue
		}
		strVal := fmt.Sprintf("%v", val)
		if strVal == "" {
			continue
		}

		entry := CIInstanceAttrIndex{
			InstanceID: instanceID,
			AttrName:   attr.Name,
			AttrValue:  strVal,
		}
		if err := db.Create(&entry).Error; err != nil {
			return fmt.Errorf("failed to create attr index: %w", err)
		}
	}

	return nil
}

// --- internal helpers ---

func validateInt(displayName string, val interface{}) error {
	switch v := val.(type) {
	case float64:
		if v != math.Trunc(v) {
			return fmt.Errorf("[%s] 必须是整数", displayName)
		}
		return nil
	case int, int64, int32:
		return nil
	case string:
		_, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			return fmt.Errorf("[%s] 必须是一个整数", displayName)
		}
		return nil
	default:
		return fmt.Errorf("[%s] 必须是一个整数", displayName)
	}
}

func validateFloat(displayName string, val interface{}) error {
	switch v := val.(type) {
	case float64, float32:
		return nil
	case int, int64, int32:
		return nil
	case string:
		_, err := strconv.ParseFloat(v, 64)
		if err != nil {
			return fmt.Errorf("[%s] 必须是一个数值", displayName)
		}
		return nil
	default:
		return fmt.Errorf("[%s] 必须是一个数值", displayName)
	}
}

func validateBool(displayName string, val interface{}) error {
	switch v := val.(type) {
	case bool:
		return nil
	case string:
		switch strings.ToLower(v) {
		case "true", "false", "1", "0", "yes", "no":
			return nil
		}
		return fmt.Errorf("[%s] 必须是 true/false", displayName)
	default:
		return fmt.Errorf("[%s] 必须是 true/false", displayName)
	}
}

func validateEnum(displayName string, val interface{}, enumValues JSONMap) error {
	strVal := fmt.Sprintf("%v", val)

	options, ok := enumValues["options"]
	if !ok {
		return nil // no enum options defined, skip validation
	}

	optList, ok := options.([]interface{})
	if !ok {
		return nil
	}

	for _, opt := range optList {
		if fmt.Sprintf("%v", opt) == strVal {
			return nil
		}
	}

	return fmt.Errorf("[%s] '%s' 不在允许的值范围内: %v", displayName, strVal, optList)
}

func validateDate(displayName string, val interface{}) error {
	// Accept string values in YYYY-MM-DD format
	strVal := fmt.Sprintf("%v", val)
	if len(strVal) == 10 || len(strVal) == 19 {
		return nil
	}
	return fmt.Errorf("[%s] 日期格式不正确 (期望 YYYY-MM-DD)", displayName)
}

func checkUnique(db *gorm.DB, modelID uint, fieldName string, fieldValue string, excludeInstanceID uint) error {
	// Search in existing instances for duplicate value
	var count int64
	query := db.Model(&CIInstance{}).
		Where("model_id = ? AND JSON_EXTRACT(attrs, ?) = ?", modelID, "$."+fieldName, fieldValue)

	if excludeInstanceID > 0 {
		query = query.Where("id <> ?", excludeInstanceID)
	}

	if err := query.Count(&count).Error; err != nil {
		return err
	}

	if count > 0 {
		return fmt.Errorf("[%s] 值 '%s' 已被其他实例使用（唯一性约束）", fieldName, fieldValue)
	}
	return nil
}
