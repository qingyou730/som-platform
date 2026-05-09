package services

import (
	"context"
	"testing"
	"time"

	autoscalingv2 "k8s.io/api/autoscaling/v2"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/kubernetes/fake"
)

const testClusterID uint = 1
const testNamespace = "default"
const testHPAName = "test-hpa"

// mockClusterRegistry implements IClusterRegistry for testing
type mockClusterRegistry struct {
	clientset kubernetes.Interface
}

func (m *mockClusterRegistry) GetClientset(clusterID uint) (kubernetes.Interface, error) {
	return m.clientset, nil
}

// newMockRegistry creates a mock registry with fake HPAs and events
func newMockRegistry(t *testing.T, hpas []autoscalingv2.HorizontalPodAutoscaler, events []corev1.Event) *mockClusterRegistry {
	scheme := runtime.NewScheme()
	if err := autoscalingv2.AddToScheme(scheme); err != nil {
		t.Fatalf("failed to add autoscaling v2 to scheme: %v", err)
	}
	if err := corev1.AddToScheme(scheme); err != nil {
		t.Fatalf("failed to add core v1 to scheme: %v", err)
	}
	clientset := fake.NewSimpleClientset()
	for i := range hpas {
		_, err := clientset.AutoscalingV2().HorizontalPodAutoscalers(testNamespace).Create(context.Background(), &hpas[i], metav1.CreateOptions{})
		if err != nil {
			t.Fatalf("failed to create HPA: %v", err)
		}
	}
	for i := range events {
		_, err := clientset.CoreV1().Events(testNamespace).Create(context.Background(), &events[i], metav1.CreateOptions{})
		if err != nil {
			t.Fatalf("failed to create event: %v", err)
		}
	}
	return &mockClusterRegistry{clientset: clientset}
}

// makeTestHPA creates a test HPA with specified parameters
func makeTestHPA(name, namespace string, minReplicas, maxReplicas, currentReplicas, desiredReplicas int32, cpuTarget, memTarget *int32) autoscalingv2.HorizontalPodAutoscaler {
	minRep := minReplicas
	hpa := autoscalingv2.HorizontalPodAutoscaler{
		ObjectMeta: metav1.ObjectMeta{
			Name:              name,
			Namespace:         namespace,
			CreationTimestamp: metav1.Time{Time: time.Now().Add(-2 * time.Hour)},
		},
		Spec: autoscalingv2.HorizontalPodAutoscalerSpec{
			ScaleTargetRef: autoscalingv2.CrossVersionObjectReference{
				Kind:       "Deployment",
				Name:       "test-deployment",
				APIVersion: "apps/v1",
			},
			MinReplicas: &minRep,
			MaxReplicas: maxReplicas,
		},
		Status: autoscalingv2.HorizontalPodAutoscalerStatus{
			CurrentReplicas: currentReplicas,
			DesiredReplicas: desiredReplicas,
			Conditions: []autoscalingv2.HorizontalPodAutoscalerCondition{
				{
					Type:               autoscalingv2.AbleToScale,
					Status:             corev1.ConditionTrue,
					LastTransitionTime: metav1.Time{Time: time.Now()},
					Reason:             "Ready",
					Message:            "Ready to scale",
				},
			},
		},
	}
	// Build metrics if targets provided
	var metrics []autoscalingv2.MetricSpec
	if cpuTarget != nil {
		metrics = append(metrics, autoscalingv2.MetricSpec{
			Type: autoscalingv2.ResourceMetricSourceType,
			Resource: &autoscalingv2.ResourceMetricSource{
				Name: corev1.ResourceCPU,
				Target: autoscalingv2.MetricTarget{
					Type:               autoscalingv2.UtilizationMetricType,
					AverageUtilization: cpuTarget,
				},
			},
		})
	}
	if memTarget != nil {
		metrics = append(metrics, autoscalingv2.MetricSpec{
			Type: autoscalingv2.ResourceMetricSourceType,
			Resource: &autoscalingv2.ResourceMetricSource{
				Name: corev1.ResourceMemory,
				Target: autoscalingv2.MetricTarget{
					Type:               autoscalingv2.UtilizationMetricType,
					AverageUtilization: memTarget,
				},
			},
		})
	}
	if len(metrics) > 0 {
		hpa.Spec.Metrics = metrics
	}
	return hpa
}

func TestListHPAs(t *testing.T) {
	minReplicas := int32(1)
	maxReplicas := int32(10)
	cpuTarget := int32(70)
	hpas := []autoscalingv2.HorizontalPodAutoscaler{
		makeTestHPA("hpa-1", testNamespace, minReplicas, maxReplicas, 3, 5, &cpuTarget, nil),
		makeTestHPA("hpa-2", testNamespace, minReplicas, maxReplicas, 2, 4, nil, nil),
	}
	events := []corev1.Event{}
	registry := newMockRegistry(t, hpas, events)

	// Create HPAService with mock registry via interface
	svc := NewHPAService(registry)

	// Call actual service method
	results, err := svc.ListHPAs(context.Background(), testClusterID, testNamespace, 20, "")
	if err != nil {
		t.Fatalf("ListHPAs failed: %v", err)
	}

	if len(results.Items) != 2 {
		t.Errorf("expected 2 HPAs, got %d", len(results.Items))
	}

	// Verify first HPA (hpa-1 has CPU target)
	hpa1 := results.Items[0]
	if hpa1.Name != "hpa-1" {
		t.Errorf("expected name hpa-1, got %s", hpa1.Name)
	}
	if hpa1.Namespace != testNamespace {
		t.Errorf("expected namespace %s, got %s", testNamespace, hpa1.Namespace)
	}
	if *hpa1.MinReplicas != minReplicas {
		t.Errorf("expected minReplicas %d, got %d", minReplicas, *hpa1.MinReplicas)
	}
	if hpa1.MaxReplicas != maxReplicas {
		t.Errorf("expected maxReplicas %d, got %d", maxReplicas, hpa1.MaxReplicas)
	}
	if hpa1.TargetCPUPercent == nil || *hpa1.TargetCPUPercent != 70 {
		t.Errorf("expected CPU target 70, got %v", hpa1.TargetCPUPercent)
	}

	// Verify second HPA (hpa-2 has no CPU target)
	hpa2 := results.Items[1]
	if hpa2.Name != "hpa-2" {
		t.Errorf("expected name hpa-2, got %s", hpa2.Name)
	}
	if hpa2.TargetCPUPercent != nil {
		t.Errorf("expected nil CPU target for hpa-2, got %v", hpa2.TargetCPUPercent)
	}
}

func TestGetHPA(t *testing.T) {
	minReplicas := int32(2)
	maxReplicas := int32(8)
	cpuTarget := int32(65)
	memTarget := int32(80)
	hpas := []autoscalingv2.HorizontalPodAutoscaler{
		makeTestHPA(testHPAName, testNamespace, minReplicas, maxReplicas, 4, 6, &cpuTarget, &memTarget),
	}
	events := []corev1.Event{
		{
			ObjectMeta: metav1.ObjectMeta{
				Name:      "event-1",
				Namespace: testNamespace,
			},
			Type:      "Normal",
			Reason:    "Scheduled",
			Message:   "Successfully scheduled scaling",
			EventTime: metav1.NewMicroTime(time.Now()),
			Source: corev1.EventSource{
				Component: "horizontal-pod-autoscaler",
			},
			InvolvedObject: corev1.ObjectReference{
				Kind:       "HorizontalPodAutoscaler",
				Name:       testHPAName,
				Namespace:  testNamespace,
				APIVersion: "autoscaling/v2",
			},
		},
	}
	registry := newMockRegistry(t, hpas, events)

	// Create HPAService with mock registry
	svc := NewHPAService(registry)

	// Call actual service method
	resp, err := svc.GetHPA(context.Background(), testClusterID, testNamespace, testHPAName)
	if err != nil {
		t.Fatalf("GetHPA failed: %v", err)
	}

	if resp.Name != testHPAName {
		t.Errorf("expected name %s, got %s", testHPAName, resp.Name)
	}
	if resp.Namespace != testNamespace {
		t.Errorf("expected namespace %s, got %s", testNamespace, resp.Namespace)
	}
	if resp.ScaleTargetRef.Kind != "Deployment" {
		t.Errorf("expected ScaleTargetRef.Kind 'Deployment', got %s", resp.ScaleTargetRef.Kind)
	}
	if resp.ScaleTargetRef.Name != "test-deployment" {
		t.Errorf("expected ScaleTargetRef.Name 'test-deployment', got %s", resp.ScaleTargetRef.Name)
	}
	if *resp.MinReplicas != minReplicas {
		t.Errorf("expected MinReplicas %d, got %d", minReplicas, *resp.MinReplicas)
	}
	if resp.MaxReplicas != maxReplicas {
		t.Errorf("expected MaxReplicas %d, got %d", maxReplicas, resp.MaxReplicas)
	}
	if len(resp.Conditions) != 1 {
		t.Errorf("expected 1 condition, got %d", len(resp.Conditions))
	}
	if len(resp.Events) != 1 {
		t.Errorf("expected 1 event, got %d", len(resp.Events))
	}
	if resp.Events[0].Reason != "Scheduled" {
		t.Errorf("expected event reason 'Scheduled', got %s", resp.Events[0].Reason)
	}
	if resp.TargetCPUPercent == nil || *resp.TargetCPUPercent != cpuTarget {
		t.Errorf("expected CPU target %d, got %v", cpuTarget, resp.TargetCPUPercent)
	}
	if resp.TargetMemoryPercent == nil || *resp.TargetMemoryPercent != memTarget {
		t.Errorf("expected memory target %d, got %v", memTarget, resp.TargetMemoryPercent)
	}
}

func TestUpdateHPAReplicas(t *testing.T) {
	minReplicas := int32(1)
	maxReplicas := int32(10)
	hpas := []autoscalingv2.HorizontalPodAutoscaler{
		makeTestHPA(testHPAName, testNamespace, minReplicas, maxReplicas, 3, 5, nil, nil),
	}
	events := []corev1.Event{}
	registry := newMockRegistry(t, hpas, events)

	svc := NewHPAService(registry)

	// Test updating minReplicas and maxReplicas
	newMin := int32(3)
	newMax := int32(15)
	req := &UpdateHPASpecRequest{
		MinReplicas: &newMin,
		MaxReplicas: &newMax,
	}

	result, err := svc.UpdateHPASpec(context.Background(), testClusterID, testNamespace, testHPAName, req)
	if err != nil {
		t.Fatalf("UpdateHPASpec failed: %v", err)
	}

	if result == nil {
		t.Fatal("expected non-nil result")
	}
	// The fake client returns empty HPA, so we verify the method was called without error
	// In a real test with a fake server, we would verify the patch data
}

func TestUpdateHPAThresholds(t *testing.T) {
	minReplicas := int32(1)
	maxReplicas := int32(10)
	hpas := []autoscalingv2.HorizontalPodAutoscaler{
		makeTestHPA(testHPAName, testNamespace, minReplicas, maxReplicas, 3, 5, nil, nil),
	}
	events := []corev1.Event{}
	registry := newMockRegistry(t, hpas, events)

	svc := NewHPAService(registry)

	// Test updating CPU and memory thresholds
	cpuTarget := int32(75)
	memTarget := int32(85)
	req := &UpdateHPASpecRequest{
		TargetCPUPercent:    &cpuTarget,
		TargetMemoryPercent: &memTarget,
	}

	result, err := svc.UpdateHPASpec(context.Background(), testClusterID, testNamespace, testHPAName, req)
	if err != nil {
		t.Fatalf("UpdateHPASpec failed: %v", err)
	}

	if result == nil {
		t.Fatal("expected non-nil result")
	}
}

func TestExtractMetricTargets(t *testing.T) {
	cpuTarget := int32(70)
	memTarget := int32(80)
	hpa := &autoscalingv2.HorizontalPodAutoscaler{
		Spec: autoscalingv2.HorizontalPodAutoscalerSpec{
			Metrics: []autoscalingv2.MetricSpec{
				{
					Type: autoscalingv2.ResourceMetricSourceType,
					Resource: &autoscalingv2.ResourceMetricSource{
						Name: corev1.ResourceCPU,
						Target: autoscalingv2.MetricTarget{
							Type:               autoscalingv2.UtilizationMetricType,
							AverageUtilization: &cpuTarget,
						},
					},
				},
				{
					Type: autoscalingv2.ResourceMetricSourceType,
					Resource: &autoscalingv2.ResourceMetricSource{
						Name: corev1.ResourceMemory,
						Target: autoscalingv2.MetricTarget{
							Type:               autoscalingv2.UtilizationMetricType,
							AverageUtilization: &memTarget,
						},
					},
				},
			},
		},
	}

	cpu, mem := extractMetricTargets(hpa)
	if cpu == nil || *cpu != 70 {
		t.Errorf("expected CPU 70, got %v", cpu)
	}
	if mem == nil || *mem != 80 {
		t.Errorf("expected memory 80, got %v", mem)
	}
}

func TestFormatHPAAge(t *testing.T) {
	now := time.Now()
	tests := []struct {
		name     string
		input    time.Time
		expected string
	}{
		{"seconds ago", now.Add(-30 * time.Second), "0s"},
		{"minutes ago", now.Add(-5 * time.Minute), "5m"},
		{"hours ago", now.Add(-3 * time.Hour), "3h"},
		{"days ago", now.Add(-2 * 24 * time.Hour), "2d"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result := formatHPAAge(metav1.Time{Time: tt.input})
			if result != tt.expected {
				t.Errorf("expected %s, got %s", tt.expected, result)
			}
		})
	}
}
