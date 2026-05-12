package kube

import (
	"fmt"
	"som-platform/models"
	"som-platform/pkg/logger"

	"gopkg.in/yaml.v3"
	"go.uber.org/zap"
)

// PrometheusRuleFile represents a Prometheus rules file format
type PrometheusRuleFile struct {
	Groups []RuleGroup `yaml:"groups"`
}

// RuleGroup represents a group of rules in Prometheus format
type RuleGroup struct {
	Name  string `yaml:"name"`
	Rules []Rule `yaml:"rules"`
}

// Rule represents a single alerting or recording rule
type Rule struct {
	Alert      string            `yaml:"alert,omitempty"`
	Expr       string            `yaml:"expr"`
	For        string            `yaml:"for,omitempty"`
	Labels     map[string]string `yaml:"labels,omitempty"`
	Annotations map[string]string `yaml:"annotations,omitempty"`
}

// GenerateRuleYAML generates Prometheus rule YAML from alert rules
// Only includes rules with Enabled=true
func GenerateRuleYAML(rules []models.AlertRule) ([]byte, error) {
	// Filter enabled rules
	var enabledRules []models.AlertRule
	for _, rule := range rules {
		if rule.Enabled {
			enabledRules = append(enabledRules, rule)
		}
	}

	// If no enabled rules, return empty groups
	if len(enabledRules) == 0 {
		emptyFile := PrometheusRuleFile{Groups: []RuleGroup{}}
		return yaml.Marshal(emptyFile)
	}

	// Build rule groups (one group per cluster)
	// In practice, we may have multiple clusters, so we group by a generic name
	group := RuleGroup{
		Name:  "som_platform_alerts",
		Rules: make([]Rule, 0, len(enabledRules)),
	}

	for _, rule := range enabledRules {
		r := Rule{
			Alert: rule.Name,
			Expr:  rule.Expr,
		}

		// Set For duration if present
		if rule.ForDuration != nil && *rule.ForDuration != "" {
			r.For = *rule.ForDuration
		}

		// Set labels
		labels := rule.LabelsMap()
		if len(labels) > 0 {
			r.Labels = labels
		}

		// Set annotations
		annotations := rule.AnnotationsMap()
		if rule.Description != "" {
			annotations["description"] = rule.Description
		}
		if len(annotations) > 0 {
			r.Annotations = annotations
		}

		group.Rules = append(group.Rules, r)
	}

	file := PrometheusRuleFile{
		Groups: []RuleGroup{group},
	}

	return yaml.Marshal(file)
}

// GenerateRuleYAMLForCluster generates Prometheus rule YAML for a specific cluster
// Deprecated: Use GenerateRuleYAML instead. This function is kept for backward compatibility.
func GenerateRuleYAMLForCluster(rules []models.AlertRule, clusterID uint) ([]byte, error) {
	logger.L().Info("generating rule YAML",
		zap.Uint("cluster_id", clusterID),
		zap.Int("total_rules", len(rules)),
	)

	// Filter rules for this cluster (by env field in AlertRule)
	var clusterRules []models.AlertRule
	for _, rule := range rules {
		if rule.Enabled {
			clusterRules = append(clusterRules, rule)
		}
	}

	logger.L().Info("filtered enabled rules",
		zap.Uint("cluster_id", clusterID),
		zap.Int("enabled_rules", len(clusterRules)),
	)

	// If no rules for this cluster, return empty groups
	if len(clusterRules) == 0 {
		emptyFile := PrometheusRuleFile{Groups: []RuleGroup{}}
		return yaml.Marshal(emptyFile)
	}

	groupName := "cluster_" + fmt.Sprintf("%d", clusterID)
	group := RuleGroup{
		Name:  groupName,
		Rules: make([]Rule, 0, len(clusterRules)),
	}

	for _, rule := range clusterRules {
		r := Rule{
			Alert: rule.Name,
			Expr:  rule.Expr,
		}

		if rule.ForDuration != nil && *rule.ForDuration != "" {
			r.For = *rule.ForDuration
		}

		labels := rule.LabelsMap()
		if len(labels) > 0 {
			r.Labels = labels
		}

		annotations := rule.AnnotationsMap()
		if rule.Description != "" {
			annotations["description"] = rule.Description
		}
		if len(annotations) > 0 {
			r.Annotations = annotations
		}

		group.Rules = append(group.Rules, r)
	}

	file := PrometheusRuleFile{
		Groups: []RuleGroup{group},
	}

	return yaml.Marshal(file)
}
