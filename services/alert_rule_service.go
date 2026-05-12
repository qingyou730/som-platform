package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"som-platform/models"
	"som-platform/pkg/kube"
	"som-platform/pkg/logger"

	"go.uber.org/zap"
	"gorm.io/gorm"
	v1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// AlertRuleService handles business logic for AlertRule CRUD operations
type AlertRuleService struct {
	db       *gorm.DB
	registry *ClusterRegistry
}

// NewAlertRuleService creates a new AlertRuleService
func NewAlertRuleService(db *gorm.DB, registry *ClusterRegistry) *AlertRuleService {
	return &AlertRuleService{
		db:       db,
		registry: registry,
	}
}

// List returns all alert rules for a given environment
func (s *AlertRuleService) List(env string) ([]models.AlertRule, error) {
	var rules []models.AlertRule
	err := s.db.Where("env = ?", env).Order("created_at DESC").Find(&rules).Error
	return rules, err
}

// GetByID returns a single alert rule by ID
func (s *AlertRuleService) GetByID(id uint) (*models.AlertRule, error) {
	var rule models.AlertRule
	if err := s.db.First(&rule, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("alert rule not found")
		}
		return nil, err
	}
	return &rule, nil
}

// Create creates a new alert rule
// It validates the PromQL expression before saving, then syncs to ConfigMap and triggers reload
func (s *AlertRuleService) Create(rule *models.AlertRule, env string) error {
	// Validate PromQL expression first
	valid, errMsg, err := s.ValidatePromQL(rule.Expr, env)
	if err != nil {
		return fmt.Errorf("promql validation failed: %w", err)
	}
	if !valid {
		return fmt.Errorf("invalid promql expression: %s", errMsg)
	}

	// Set the env field
	rule.Env = env

	// Create the rule
	if err := s.db.Create(rule).Error; err != nil {
		return err
	}

	// Sync to ConfigMap
	if err := s.SyncToConfigMap(env); err != nil {
		logger.L().Error("failed to sync alert rules to ConfigMap",
			zap.String("env", env),
			zap.Error(err),
		)
		// Don't fail the create operation, just log
	}

	// Trigger Prometheus reload
	if err := s.TriggerPrometheusReload(env); err != nil {
		logger.L().Error("failed to trigger Prometheus reload",
			zap.String("env", env),
			zap.Error(err),
		)
		// Don't fail the create operation, just log
	}

	return nil
}

// Update updates an existing alert rule
// It validates the PromQL expression before updating, then syncs to ConfigMap and triggers reload
func (s *AlertRuleService) Update(id uint, updates map[string]interface{}, env string) error {
	// If Expr is being updated, validate it first
	if expr, ok := updates["expr"].(string); ok && expr != "" {
		valid, errMsg, err := s.ValidatePromQL(expr, env)
		if err != nil {
			return fmt.Errorf("promql validation failed: %w", err)
		}
		if !valid {
			return fmt.Errorf("invalid promql expression: %s", errMsg)
		}
	}

	// Get the rule to find Env
	rule, err := s.GetByID(id)
	if err != nil {
		return err
	}

	// Update the rule
	if err := s.db.Model(&models.AlertRule{}).Where("id = ?", id).Updates(updates).Error; err != nil {
		return err
	}

	// Sync to ConfigMap
	if err := s.SyncToConfigMap(rule.Env); err != nil {
		logger.L().Error("failed to sync alert rules to ConfigMap",
			zap.String("env", rule.Env),
			zap.Error(err),
		)
	}

	// Trigger Prometheus reload
	if err := s.TriggerPrometheusReload(rule.Env); err != nil {
		logger.L().Error("failed to trigger Prometheus reload",
			zap.String("env", rule.Env),
			zap.Error(err),
		)
	}

	return nil
}

// Delete soft-deletes an alert rule and triggers sync and reload
func (s *AlertRuleService) Delete(id uint) error {
	// Get the rule to find Env
	rule, err := s.GetByID(id)
	if err != nil {
		return err
	}

	// Soft delete the rule
	if err := s.db.Delete(&models.AlertRule{}, id).Error; err != nil {
		return err
	}

	// Sync to ConfigMap
	if err := s.SyncToConfigMap(rule.Env); err != nil {
		logger.L().Error("failed to sync alert rules to ConfigMap after delete",
			zap.String("env", rule.Env),
			zap.Error(err),
		)
	}

	// Trigger Prometheus reload
	if err := s.TriggerPrometheusReload(rule.Env); err != nil {
		logger.L().Error("failed to trigger Prometheus reload after delete",
			zap.String("env", rule.Env),
			zap.Error(err),
		)
	}

	return nil
}

// ValidatePromQL validates a PromQL expression using Prometheus /api/v1/query API
// Uses limit=0 to prevent returning data, only validating syntax
func (s *AlertRuleService) ValidatePromQL(query string, env string) (bool, string, error) {
	// Get Prometheus config for the environment
	promSvc := NewPrometheusConfigService(s.db)
	cfg, err := promSvc.GetByEnv(env)
	if err != nil {
		return false, "", fmt.Errorf("failed to get prometheus config: %w", err)
	}

	// Build the validation URL with limit=0 to only validate syntax
	queryEncoded := url.QueryEscape(query)
	urlStr := fmt.Sprintf("%s/api/v1/query?query=%s&limit=0", cfg.URL, queryEncoded)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, "GET", urlStr, nil)
	if err != nil {
		return false, "", err
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return false, "", err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return false, "", err
	}

	// Parse the response
	var result struct {
		Status string `json:"status"`
		Error  string `json:"error,omitempty"`
		Type   string `json:"type,omitempty"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		return false, "", fmt.Errorf("failed to parse prometheus response: %w", err)
	}

	if result.Status == "success" {
		return true, "", nil
	}
	return false, result.Error, nil
}

// SyncToConfigMap syncs all enabled alert rules to the K8s ConfigMap
func (s *AlertRuleService) SyncToConfigMap(env string) error {
	// Look up PrometheusConfig to get clusterID
	promSvc := NewPrometheusConfigService(s.db)
	cfg, err := promSvc.GetByEnv(env)
	if err != nil {
		return fmt.Errorf("failed to get prometheus config for env %s: %w", env, err)
	}

	// Get all enabled rules for this env
	var rules []models.AlertRule
	err = s.db.Where("env = ? AND enabled = ?", env, true).Find(&rules).Error
	if err != nil {
		return fmt.Errorf("failed to fetch alert rules: %w", err)
	}

	// Generate YAML
	yamlContent, err := kube.GenerateRuleYAML(rules)
	if err != nil {
		return fmt.Errorf("failed to generate rule YAML: %w", err)
	}

	// Get K8s client using clusterID from PrometheusConfig
	clientset, err := s.registry.GetClientset(cfg.ClusterID)
	if err != nil {
		return fmt.Errorf("failed to get kubernetes clientset: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	const namespace = "monitoring"
	const configMapName = "prometheus-alert-rules"
	const rulesKey = "rules.yaml"

	// Try to get existing ConfigMap
	cmClient := clientset.CoreV1().ConfigMaps(namespace)
	cm, err := cmClient.Get(ctx, configMapName, metav1.GetOptions{})

	if err != nil {
		// ConfigMap doesn't exist, create it
		cm = &v1.ConfigMap{
			ObjectMeta: metav1.ObjectMeta{
				Name:      configMapName,
				Namespace: namespace,
				Labels: map[string]string{
					"managed-by": "som-platform",
					"app":        "prometheus",
				},
			},
			Data: map[string]string{
				rulesKey: string(yamlContent),
			},
		}
		_, err = cmClient.Create(ctx, cm, metav1.CreateOptions{})
		if err != nil {
			return fmt.Errorf("failed to create ConfigMap: %w", err)
		}
		logger.L().Info("created prometheus-alert-rules ConfigMap",
			zap.Uint("cluster_id", cfg.ClusterID),
			zap.String("env", env),
			zap.String("namespace", namespace),
		)
		return nil
	}

	// Update existing ConfigMap
	if cm.Data == nil {
		cm.Data = make(map[string]string)
	}
	cm.Data[rulesKey] = string(yamlContent)

	_, err = cmClient.Update(ctx, cm, metav1.UpdateOptions{})
	if err != nil {
		return fmt.Errorf("failed to update ConfigMap: %w", err)
	}

	logger.L().Info("updated prometheus-alert-rules ConfigMap",
		zap.Uint("cluster_id", cfg.ClusterID),
		zap.String("env", env),
		zap.String("namespace", namespace),
		zap.Int("rule_count", len(rules)),
	)
	return nil
}

// TriggerPrometheusReload triggers Prometheus reload using kubectl rollout restart
// Executes kubectl rollout restart deployment/prometheus -n monitoring in the cluster
func (s *AlertRuleService) TriggerPrometheusReload(env string) error {
	// Look up PrometheusConfig to get clusterID
	promSvc := NewPrometheusConfigService(s.db)
	cfg, err := promSvc.GetByEnv(env)
	if err != nil {
		return fmt.Errorf("failed to get prometheus config for env %s: %w", env, err)
	}

	clientset, err := s.registry.GetClientset(cfg.ClusterID)
	if err != nil {
		return fmt.Errorf("failed to get kubernetes clientset: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	// Use kubectl rollout restart equivalent via deployment patch
	// kubectl rollout restart works by patching the deployment with a new annotation
	// We use the rollout restart by patching with restart trigger annotation
	const namespace = "monitoring"
	const deploymentName = "prometheus"

	// Get the deployment to get current revision
	deploy, err := clientset.AppsV1().Deployments(namespace).Get(ctx, deploymentName, metav1.GetOptions{})
	if err != nil {
		logger.L().Warn("prometheus deployment not found",
			zap.Uint("cluster_id", cfg.ClusterID),
			zap.String("env", env),
			zap.String("namespace", namespace),
			zap.String("deployment", deploymentName),
		)
		return nil // Not an error if prometheus is not deployed
	}

	// Generate a unique annotation value to trigger a rollout
	restartedAt := time.Now().UTC().Format(time.RFC3339Nano)
	annotations := deploy.Spec.Template.Annotations
	if annotations == nil {
		annotations = make(map[string]string)
	}
	annotations["kubectl.kubernetes.io/restartedAt"] = restartedAt
	deploy.Spec.Template.Annotations = annotations

	// Update the deployment which triggers a rollout
	_, err = clientset.AppsV1().Deployments(namespace).Update(ctx, deploy, metav1.UpdateOptions{})
	if err != nil {
		return fmt.Errorf("failed to restart prometheus deployment: %w", err)
	}

	logger.L().Info("triggered Prometheus reload via rollout restart",
		zap.Uint("cluster_id", cfg.ClusterID),
		zap.String("env", env),
		zap.String("namespace", namespace),
		zap.String("deployment", deploymentName),
		zap.String("restarted_at", restartedAt),
	)
	return nil
}

