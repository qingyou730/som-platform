package services

import (
	"encoding/json"
	"time"

	"som-platform/models"

	"gorm.io/gorm"
)

type AlertmanagerWebhook struct {
	Version   string  `json:"version"`
	GroupKey  string  `json:"groupKey"`
	Status    string  `json:"status"`
	Receiver  string  `json:"receiver"`
	Alerts    []Alert `json:"alerts"`
}

type Alert struct {
	Status      string            `json:"status"`
	Labels      map[string]string `json:"labels"`
	Annotations map[string]string `json:"annotations"`
	StartsAt    time.Time         `json:"startsAt"`
	EndsAt      time.Time         `json:"endsAt"`
}

type AlertService struct {
	db *gorm.DB
}

func NewAlertService(db *gorm.DB) *AlertService {
	return &AlertService{db: db}
}

func (s *AlertService) ProcessWebhook(webhook *AlertmanagerWebhook) error {
	for _, alert := range webhook.Alerts {
		fingerprint := s.generateFingerprint(alert.Labels)

		if alert.Status == "resolved" {
			s.db.Model(&models.Alert{}).
				Where("fingerprint = ? AND status IN ?", fingerprint, []string{"firing", "acknowledged"}).
				Updates(map[string]interface{}{
					"status":      "resolved",
					"resolved_at": time.Now(),
				})
		} else {
			var existingAlert models.Alert
			err := s.db.Where("fingerprint = ?", fingerprint).First(&existingAlert).Error

			if err == gorm.ErrRecordNotFound {
				newAlert := models.Alert{
					Name:        alert.Labels["alertname"],
					Status:      "firing",
					Severity:    alert.Labels["severity"],
					Labels:      s.mapToStringArray(alert.Labels),
					Annotations: s.mapToStringArray(alert.Annotations),
					StartsAt:    alert.StartsAt,
					Fingerprint: fingerprint,
				}
				s.db.Create(&newAlert)
			} else if existingAlert.Status == "acknowledged" {
				s.db.Model(&existingAlert).Updates(map[string]interface{}{
					"status":    "firing",
					"starts_at": alert.StartsAt,
				})
			}
		}
	}
	return nil
}

func (s *AlertService) generateFingerprint(labels map[string]string) string {
	return labels["alertname"] + "-" + labels["instance"]
}

func (s *AlertService) mapToStringArray(m map[string]string) models.StringArray {
	if m == nil {
		return models.StringArray{}
	}
	bytes, _ := json.Marshal(m)
	var result models.StringArray
	json.Unmarshal(bytes, &result)
	return result
}

func (s *AlertService) UpdateAlertStatus(alertID uint, status string, userID uint) error {
	updates := map[string]interface{}{"status": status}

	switch status {
	case "acknowledged":
		updates["acknowledged_by"] = userID
		updates["acknowledged_at"] = time.Now()
	case "resolved":
		updates["resolved_at"] = time.Now()
	}

	return s.db.Model(&models.Alert{}).Where("id = ?", alertID).Updates(updates).Error
}

func (s *AlertService) ListAlerts(filter map[string]interface{}) ([]models.Alert, error) {
	var alerts []models.Alert
	query := s.db

	if status, ok := filter["status"]; ok {
		query = query.Where("status = ?", status)
	}
	if severity, ok := filter["severity"]; ok {
		query = query.Where("severity = ?", severity)
	}

	query.Order("starts_at DESC").Find(&alerts)
	return alerts, nil
}

func (s *AlertService) GetAlert(id uint) (*models.Alert, error) {
	var alert models.Alert
	if err := s.db.First(&alert, id).Error; err != nil {
		return nil, err
	}
	return &alert, nil
}

func (s *AlertService) AcknowledgeAlert(alertID uint, userID uint) error {
	return s.UpdateAlertStatus(alertID, "acknowledged", userID)
}

func (s *AlertService) ResolveAlert(alertID uint) error {
	return s.UpdateAlertStatus(alertID, "resolved", 0)
}
