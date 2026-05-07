package services

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	autoscalingv2 "k8s.io/api/autoscaling/v2"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/types"
)

// HPAService provides operations for K8s HPA (Horizontal Pod Autoscaler)
type HPAService struct {
	registry IClusterRegistry
}

// NewHPAService creates a new HPAService
func NewHPAService(registry IClusterRegistry) *HPAService {
	return &HPAService{registry: registry}
}

// ListHPAs returns paginated HPAs in a namespace (HPA-01)
func (s *HPAService) ListHPAs(clusterID uint, namespace string, limit int, continueToken string) (*PaginatedResponse[HPAResponse], error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Validate limit
	if limit <= 0 {
		limit = 20
	}

	opts := &metav1.ListOptions{
		Limit: int64(limit),
	}
	if continueToken != "" {
		opts.Continue = continueToken
	}

	// Use metav1.NamespaceAll ("*") for empty namespace to list across all namespaces
	ns := namespace
	if ns == "" {
		ns = metav1.NamespaceAll
	}

	hpas, err := client.AutoscalingV2().HorizontalPodAutoscalers(ns).List(ctx, *opts)
	if err != nil {
		return nil, err
	}

	items := make([]HPAResponse, 0, len(hpas.Items))
	for _, hpa := range hpas.Items {
		items = append(items, toHPAResponse(&hpa))
	}

	return &PaginatedResponse[HPAResponse]{
		Items:     items,
		Continue:  hpas.ListMeta.Continue,
		Remaining: hpas.ListMeta.RemainingItemCount,
	}, nil
}

// GetHPA returns HPA details with conditions and events (HPA-02)
func (s *HPAService) GetHPA(clusterID uint, namespace, name string) (*HPADetailResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	hpa, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).Get(ctx, name, metav1.GetOptions{})
	if err != nil {
		return nil, err
	}

	// Get events for this HPA
	eventOpts := &metav1.ListOptions{
		FieldSelector: fmt.Sprintf("involvedObject.name=%s,involvedObject.namespace=%s,involvedObject.kind=HorizontalPodAutoscaler", name, namespace),
	}
	events, _ := client.CoreV1().Events(namespace).List(ctx, *eventOpts)

	return toHPADetailResponse(hpa, events.Items), nil
}

// UpdateHPASpec updates HPA spec using strategic merge patch (HPA-03, HPA-04)
// Handles minReplicas/maxReplicas changes and CPU/memory threshold changes
func (s *HPAService) UpdateHPASpec(clusterID uint, namespace, name string, req *UpdateHPASpecRequest) (*HPAResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Build patch data based on request fields
	patchData := map[string]interface{}{
		"spec": map[string]interface{}{},
	}
	spec := patchData["spec"].(map[string]interface{})

	if req.MinReplicas != nil {
		spec["minReplicas"] = *req.MinReplicas
	}
	if req.MaxReplicas != nil {
		spec["maxReplicas"] = *req.MaxReplicas
	}
	if req.TargetCPUPercent != nil || req.TargetMemoryPercent != nil {
		metrics := []map[string]interface{}{}
		if req.TargetCPUPercent != nil {
			metrics = append(metrics, map[string]interface{}{
				"type": "Resource",
				"resource": map[string]interface{}{
					"name": "cpu",
					"target": map[string]interface{}{
						"type":               "Utilization",
						"averageUtilization": *req.TargetCPUPercent,
					},
				},
			})
		}
		if req.TargetMemoryPercent != nil {
			metrics = append(metrics, map[string]interface{}{
				"type": "Resource",
				"resource": map[string]interface{}{
					"name": "memory",
					"target": map[string]interface{}{
						"type":               "Utilization",
						"averageUtilization": *req.TargetMemoryPercent,
					},
				},
			})
		}
		spec["metrics"] = metrics
	}

	patchBytes, err := json.Marshal(patchData)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal patch data: %w", err)
	}

	result, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).Patch(ctx, name, types.StrategicMergePatchType, patchBytes, metav1.PatchOptions{})
	if err != nil {
		return nil, fmt.Errorf("failed to patch HPA: %w", err)
	}

	resp := toHPAResponse(result)
	return &resp, nil
}

// toHPAResponse converts autoscalingv2.HorizontalPodAutoscaler to HPAResponse
func toHPAResponse(hpa *autoscalingv2.HorizontalPodAutoscaler) HPAResponse {
	cpuPercent, memPercent := extractMetricTargets(hpa)
	return HPAResponse{
		Name:                hpa.Name,
		Namespace:           hpa.Namespace,
		MinReplicas:         hpa.Spec.MinReplicas,
		MaxReplicas:         hpa.Spec.MaxReplicas,
		CurrentReplicas:     hpa.Status.CurrentReplicas,
		DesiredReplicas:     hpa.Status.DesiredReplicas,
		TargetCPUPercent:    cpuPercent,
		TargetMemoryPercent: memPercent,
		Age:                 formatHPAAge(hpa.CreationTimestamp),
	}
}

// toHPADetailResponse converts autoscalingv2.HorizontalPodAutoscaler + events to HPADetailResponse
func toHPADetailResponse(hpa *autoscalingv2.HorizontalPodAutoscaler, events []corev1.Event) *HPADetailResponse {
	cpuPercent, memPercent := extractMetricTargets(hpa)

	conditions := make([]HPACondition, 0, len(hpa.Status.Conditions))
	for _, c := range hpa.Status.Conditions {
		conditions = append(conditions, HPACondition{
			Type:               string(c.Type),
			Status:             string(c.Status),
			LastTransitionTime: c.LastTransitionTime,
			Reason:             c.Reason,
			Message:            c.Message,
		})
	}

	hpaEvents := make([]HPAEvent, 0, len(events))
	for _, e := range events {
		hpaEvents = append(hpaEvents, HPAEvent{
			Type:      string(e.Type),
			Reason:    e.Reason,
			Message:   e.Message,
			Timestamp: metav1.Time{Time: e.EventTime.Time},
			From:      e.Source.Component,
		})
	}

	return &HPADetailResponse{
		Name:                hpa.Name,
		Namespace:           hpa.Namespace,
		ScaleTargetRef: ScaleTargetRef{
			Kind:       hpa.Spec.ScaleTargetRef.Kind,
			Name:       hpa.Spec.ScaleTargetRef.Name,
			APIVersion: hpa.Spec.ScaleTargetRef.APIVersion,
		},
		MinReplicas:         hpa.Spec.MinReplicas,
		MaxReplicas:         hpa.Spec.MaxReplicas,
		CurrentReplicas:     hpa.Status.CurrentReplicas,
		DesiredReplicas:     hpa.Status.DesiredReplicas,
		Conditions:          conditions,
		Events:              hpaEvents,
		TargetCPUPercent:    cpuPercent,
		TargetMemoryPercent: memPercent,
		Age:                 formatHPAAge(hpa.CreationTimestamp),
	}
}

// extractMetricTargets extracts CPU and memory utilization percentages from HPA metrics
func extractMetricTargets(hpa *autoscalingv2.HorizontalPodAutoscaler) (cpu *int32, mem *int32) {
	for _, metric := range hpa.Spec.Metrics {
		if metric.Type == autoscalingv2.ResourceMetricSourceType && metric.Resource != nil {
			if metric.Resource.Name == corev1.ResourceCPU && metric.Resource.Target.AverageUtilization != nil {
				cpu = metric.Resource.Target.AverageUtilization
			}
			if metric.Resource.Name == corev1.ResourceMemory && metric.Resource.Target.AverageUtilization != nil {
				mem = metric.Resource.Target.AverageUtilization
			}
		}
	}
	return
}

// formatHPAAge returns a human-readable age string
func formatHPAAge(timestamp metav1.Time) string {
	age := time.Since(timestamp.Time)
	if age < time.Minute {
		return "0s"
	}
	if age < time.Hour {
		return fmt.Sprintf("%dm", int(age.Minutes()))
	}
	if age < 24*time.Hour {
		return fmt.Sprintf("%dh", int(age.Hours()))
	}
	return fmt.Sprintf("%dd", int(age.Hours()/24))
}
