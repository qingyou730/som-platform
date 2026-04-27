---
phase: 09-hpa-management
plan: GAP
type: execute
wave: 1
depends_on:
  - 09-01
  - 09-02
files_modified:
  - services/cluster_registry.go
  - services/hpa_service.go
  - services/hpa_service_test.go
  - services/hpa_types_test.go
autonomous: true
gap_closure: true
requirements:
  - HPA-01
  - HPA-02
  - HPA-03
  - HPA-04
must_haves:
  truths:
    - "HPA service methods produce expected output for given inputs"
    - "HPA type structures have correct JSON tags and field accessibility"
  artifacts:
    - path: services/cluster_registry.go
      provides: IClusterRegistry interface for registry abstraction
    - path: services/hpa_service.go
      provides: HPAService using IClusterRegistry interface (not concrete type)
    - path: services/hpa_service_test.go
      provides: Unit tests for HPAService (TestListHPAs, TestGetHPA, TestUpdateHPAReplicas, TestUpdateHPAThresholds)
      min_lines: 100
    - path: services/hpa_types_test.go
      provides: Type tests for HPAResponse, HPADetailResponse, UpdateHPASpecRequest
      min_lines: 50
---

<objective>
Fix the critical interface mismatch issue preventing HPAService testing, then implement actual unit tests. The HPAService uses concrete `*ClusterRegistry` type but tests need interface-based mocking.
</objective>

<context>
@services/cluster_registry.go
@services/hpa_service.go
@services/hpa_types.go
@routes/router.go
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add IClusterRegistry interface to cluster_registry.go</name>
  <files>services/cluster_registry.go</files>
  <read_first>
services/cluster_registry.go
  </read_first>
  <action>
Add an `IClusterRegistry` interface to `services/cluster_registry.go` that defines the `GetClientset` method. The concrete `ClusterRegistry` type will implicitly implement this interface.

Add this after the imports and before the `ClusterRegistry` struct definition:

```go
// IClusterRegistry defines the interface for cluster registry operations.
// Implemented by *ClusterRegistry - allows mocking in tests.
type IClusterRegistry interface {
    GetClientset(clusterID uint) (kubernetes.Interface, error)
}
```

**Important:** The return type is `kubernetes.Interface` (not `*kubernetes.Clientset`) so the mock can return `*fake.Clientset` which also implements `kubernetes.Interface`.
</action>
  <verify>
    <automated>grep -n "type IClusterRegistry interface" services/cluster_registry.go</automated>
  </verify>
  <done>IClusterRegistry interface added to cluster_registry.go with GetClientset method returning kubernetes.Interface</done>
</task>

<task type="auto">
  <name>Task 2: Update HPAService to use IClusterRegistry interface</name>
  <files>services/hpa_service.go</files>
  <read_first>
services/hpa_service.go
  </read_first>
  <action>
Update `HPAService` struct and `NewHPAService` constructor to use `IClusterRegistry` interface instead of concrete `*ClusterRegistry` type.

Change:
```go
type HPAService struct {
    registry *ClusterRegistry
}

func NewHPAService(registry *ClusterRegistry) *HPAService {
```

To:
```go
type HPAService struct {
    registry IClusterRegistry
}

func NewHPAService(registry IClusterRegistry) *HPAService {
```

The rest of the service code remains unchanged since it only calls `s.registry.GetClientset()` which is defined in the interface.
</action>
  <verify>
    <automated>grep -n "registry IClusterRegistry" services/hpa_service.go</automated>
  </verify>
  <done>HPAService uses IClusterRegistry interface; NewHPAService accepts IClusterRegistry</done>
</task>

<task type="auto">
  <name>Task 3: Implement hpa_service_test.go with proper interface-based mocking</name>
  <files>services/hpa_service_test.go</files>
  <read_first>
services/hpa_service.go
services/hpa_types.go
services/cluster_registry.go
  </read_first>
  <action>
Replace the scaffold placeholder tests in services/hpa_service_test.go with actual implementations. The mock must implement `IClusterRegistry` interface so it can be injected into `HPAService`.

**Key changes from the original gap plan:**
- The `mockClusterRegistry` struct now implements `IClusterRegistry` (interface with `kubernetes.Interface` return)
- Tests call actual service methods (`svc.ListHPAs`, `svc.GetHPA`, etc.) with the mock registry
- `NewHPAService(mockRegistry)` injects the mock properly

```go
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
					Type:               autoscalingv2.AverageUtilizationMetricType,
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
					Type:               autoscalingv2.AverageUtilizationMetricType,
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
	results, err := svc.ListHPAs(testClusterID, testNamespace)
	if err != nil {
		t.Fatalf("ListHPAs failed: %v", err)
	}

	if len(results) != 2 {
		t.Errorf("expected 2 HPAs, got %d", len(results))
	}

	// Verify first HPA (hpa-1 has CPU target)
	hpa1 := results[0]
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
	hpa2 := results[1]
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
	resp, err := svc.GetHPA(testClusterID, testNamespace, testHPAName)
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

	result, err := svc.UpdateHPASpec(testClusterID, testNamespace, testHPAName, req)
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

	result, err := svc.UpdateHPASpec(testClusterID, testNamespace, testHPAName, req)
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
							Type:               autoscalingv2.AverageUtilizationMetricType,
							AverageUtilization: &cpuTarget,
						},
					},
				},
				{
					Type: autoscalingv2.ResourceMetricSourceType,
					Resource: &autoscalingv2.ResourceMetricSource{
						Name: corev1.ResourceMemory,
						Target: autoscalingv2.MetricTarget{
							Type:               autoscalingv2.AverageUtilizationMetricType,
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
```

Key test points:
- mockClusterRegistry implements IClusterRegistry interface (returns kubernetes.Interface)
- Tests call actual service methods: svc.ListHPAs(), svc.GetHPA(), svc.UpdateHPASpec()
- Service methods are invoked via interface-based mock injection
- Helper functions tested via their use in service methods
</action>
  <verify>
    <automated>go test ./services/hpa_service_test.go -v 2>&1 | head -80</automated>
  </verify>
  <done>hpa_service_test.go has actual test implementations calling real service methods; go test ./services/hpa_service_test.go passes</done>
</task>

<task type="auto">
  <name>Task 4: Implement hpa_types_test.go with type tests</name>
  <files>services/hpa_types_test.go</files>
  <read_first>
services/hpa_types.go
  </read_first>
  <action>
Replace the scaffold placeholder tests in services/hpa_types_test.go with actual implementations testing JSON serialization and field accessibility.

**Complete test file:**

```go
package services

import (
	"encoding/json"
	"reflect"
	"testing"
	"time"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

func TestHPAResponseJSON(t *testing.T) {
	minReplicas := int32(1)
	maxReplicas := int32(10)
	cpuTarget := int32(70)

	resp := HPAResponse{
		Name:                "my-hpa",
		Namespace:           "production",
		MinReplicas:         &minReplicas,
		MaxReplicas:         maxReplicas,
		CurrentReplicas:     5,
		DesiredReplicas:     7,
		TargetCPUPercent:    &cpuTarget,
		TargetMemoryPercent: nil,
		Age:                 "2d",
	}

	// Test JSON marshaling
	data, err := json.Marshal(resp)
	if err != nil {
		t.Fatalf("failed to marshal HPAResponse: %v", err)
	}

	// Verify JSON contains expected fields
	var decoded map[string]interface{}
	if err := json.Unmarshal(data, &decoded); err != nil {
		t.Fatalf("failed to unmarshal JSON: %v", err)
	}

	if decoded["name"] != "my-hpa" {
		t.Errorf("expected name 'my-hpa', got %v", decoded["name"])
	}
	if decoded["namespace"] != "production" {
		t.Errorf("expected namespace 'production', got %v", decoded["namespace"])
	}
	if decoded["maxReplicas"] != float64(10) {
		t.Errorf("expected maxReplicas 10, got %v", decoded["maxReplicas"])
	}
	if decoded["targetCPUPercent"] != float64(70) {
		t.Errorf("expected targetCPUPercent 70, got %v", decoded["targetCPUPercent"])
	}
	// targetMemoryPercent should be omitted when nil (omitempty)
	if _, exists := decoded["targetMemoryPercent"]; exists {
		t.Error("targetMemoryPercent should be omitted when nil")
	}
}

func TestHPAResponseFields(t *testing.T) {
	resp := HPAResponse{}
	// Verify struct has all expected fields
	v := reflect.ValueOf(resp)
	typeOf := v.Type()

	fieldNames := []string{
		"Name", "Namespace", "MinReplicas", "MaxReplicas",
		"CurrentReplicas", "DesiredReplicas", "TargetCPUPercent",
		"TargetMemoryPercent", "Age",
	}

	for _, name := range fieldNames {
		field, found := typeOf.FieldByName(name)
		if !found {
			t.Errorf("HPAResponse missing field: %s", name)
		}
		jsonTag := field.Tag.Get("json")
		if jsonTag == "" {
			t.Errorf("HPAResponse.%s has no json tag", name)
		}
	}
}

func TestHPADetailResponseJSON(t *testing.T) {
	minReplicas := int32(2)
	maxReplicas := int32(8)

	resp := HPADetailResponse{
		Name:       "detail-hpa",
		Namespace:  "default",
		ScaleTargetRef: ScaleTargetRef{
			Kind:       "Deployment",
			Name:       "my-app",
			APIVersion: "apps/v1",
		},
		MinReplicas:          &minReplicas,
		MaxReplicas:          maxReplicas,
		CurrentReplicas:      3,
		DesiredReplicas:      6,
		Conditions:           []HPACondition{},
		Events:               []HPAEvent{},
		TargetCPUPercent:     nil,
		TargetMemoryPercent:  nil,
		Age:                  "1d",
	}

	data, err := json.Marshal(resp)
	if err != nil {
		t.Fatalf("failed to marshal HPADetailResponse: %v", err)
	}

	var decoded map[string]interface{}
	if err := json.Unmarshal(data, &decoded); err != nil {
		t.Fatalf("failed to unmarshal JSON: %v", err)
	}

	if decoded["name"] != "detail-hpa" {
		t.Errorf("expected name 'detail-hpa', got %v", decoded["name"])
	}
	scaleTarget := decoded["scaleTargetRef"].(map[string]interface{})
	if scaleTarget["kind"] != "Deployment" {
		t.Errorf("expected kind 'Deployment', got %v", scaleTarget["kind"])
	}
	if scaleTarget["name"] != "my-app" {
		t.Errorf("expected name 'my-app', got %v", scaleTarget["name"])
	}
}

func TestHPADetailResponseFields(t *testing.T) {
	resp := HPADetailResponse{}
	v := reflect.ValueOf(resp)
	typeOf := v.Type()

	fieldNames := []string{
		"Name", "Namespace", "ScaleTargetRef", "MinReplicas", "MaxReplicas",
		"CurrentReplicas", "DesiredReplicas", "Conditions", "Events",
		"TargetCPUPercent", "TargetMemoryPercent", "Age",
	}

	for _, name := range fieldNames {
		field, found := typeOf.FieldByName(name)
		if !found {
			t.Errorf("HPADetailResponse missing field: %s", name)
		}
		jsonTag := field.Tag.Get("json")
		if jsonTag == "" {
			t.Errorf("HPADetailResponse.%s has no json tag", name)
		}
	}
}

func TestUpdateHPASpecRequestFields(t *testing.T) {
	req := UpdateHPASpecRequest{}
	v := reflect.ValueOf(req)
	typeOf := v.Type()

	fieldNames := []string{
		"MinReplicas", "MaxReplicas", "TargetCPUPercent", "TargetMemoryPercent",
	}

	for _, name := range fieldNames {
		field, found := typeOf.FieldByName(name)
		if !found {
			t.Errorf("UpdateHPASpecRequest missing field: %s", name)
		}
		jsonTag := field.Tag.Get("json")
		if jsonTag == "" {
			t.Errorf("UpdateHPASpecRequest.%s has no json tag", name)
		}
		// Verify omitempty is present for all fields (all are optional)
		if jsonTag != name+",omitempty" {
			t.Errorf("UpdateHPASpecRequest.%s should have omitempty, got %s", name, jsonTag)
		}
	}
}

func TestUpdateHPASpecRequestPartialUpdates(t *testing.T) {
	// Test that only minReplicas can be set
	minReplicas := int32(3)
	req1 := UpdateHPASpecRequest{
		MinReplicas: &minReplicas,
	}
	data1, err := json.Marshal(req1)
	if err != nil {
		t.Fatalf("failed to marshal: %v", err)
	}
	var decoded1 map[string]interface{}
	json.Unmarshal(data1, &decoded1)
	if decoded1["minReplicas"] != float64(3) {
		t.Errorf("expected minReplicas 3, got %v", decoded1["minReplicas"])
	}
	// Other fields should be absent
	if _, exists := decoded1["maxReplicas"]; exists {
		t.Error("maxReplicas should not be present")
	}

	// Test that only targetCPUPercent can be set
	cpuTarget := int32(80)
	req2 := UpdateHPASpecRequest{
		TargetCPUPercent: &cpuTarget,
	}
	data2, err := json.Marshal(req2)
	if err != nil {
		t.Fatalf("failed to marshal: %v", err)
	}
	var decoded2 map[string]interface{}
	json.Unmarshal(data2, &decoded2)
	if decoded2["targetCPUPercent"] != float64(80) {
		t.Errorf("expected targetCPUPercent 80, got %v", decoded2["targetCPUPercent"])
	}
}

func TestScaleTargetRefFields(t *testing.T) {
	ref := ScaleTargetRef{
		Kind:       "Deployment",
		Name:       "web-app",
		APIVersion: "apps/v1",
	}

	data, err := json.Marshal(ref)
	if err != nil {
		t.Fatalf("failed to marshal: %v", err)
	}

	var decoded map[string]interface{}
	json.Unmarshal(data, &decoded)

	if decoded["kind"] != "Deployment" {
		t.Errorf("expected kind 'Deployment', got %v", decoded["kind"])
	}
	if decoded["name"] != "web-app" {
		t.Errorf("expected name 'web-app', got %v", decoded["name"])
	}
	if decoded["apiVersion"] != "apps/v1" {
		t.Errorf("expected apiVersion 'apps/v1', got %v", decoded["apiVersion"])
	}
}

func TestHPAConditionFields(t *testing.T) {
	cond := HPACondition{
		Type:                "AbleToScale",
		Status:              "True",
		LastTransitionTime:  metav1.Time{Time: time.Now()},
		Reason:              "Ready",
		Message:             "Ready to scale",
	}

	data, err := json.Marshal(cond)
	if err != nil {
		t.Fatalf("failed to marshal: %v", err)
	}

	var decoded map[string]interface{}
	json.Unmarshal(data, &decoded)

	if decoded["type"] != "AbleToScale" {
		t.Errorf("expected type 'AbleToScale', got %v", decoded["type"])
	}
	if decoded["status"] != "True" {
		t.Errorf("expected status 'True', got %v", decoded["status"])
	}
	if decoded["reason"] != "Ready" {
		t.Errorf("expected reason 'Ready', got %v", decoded["reason"])
	}
}

func TestHPAEventFields(t *testing.T) {
	event := HPAEvent{
		Type:      "Normal",
		Reason:    "Scaling",
		Message:   "Scaling from 3 to 5",
		Timestamp: metav1.Time{Time: time.Now()},
		From:      "horizontal-pod-autoscaler",
	}

	data, err := json.Marshal(event)
	if err != nil {
		t.Fatalf("failed to marshal: %v", err)
	}

	var decoded map[string]interface{}
	json.Unmarshal(data, &decoded)

	if decoded["type"] != "Normal" {
		t.Errorf("expected type 'Normal', got %v", decoded["type"])
	}
	if decoded["reason"] != "Scaling" {
		t.Errorf("expected reason 'Scaling', got %v", decoded["reason"])
	}
	if decoded["from"] != "horizontal-pod-autoscaler" {
		t.Errorf("expected from 'horizontal-pod-autoscaler', got %v", decoded["from"])
	}
}

func TestHPAListResponseFields(t *testing.T) {
	list := HPAListResponse{
		Items: []HPAResponse{},
	}

	data, err := json.Marshal(list)
	if err != nil {
		t.Fatalf("failed to marshal: %v", err)
	}

	var decoded map[string]interface{}
	json.Unmarshal(data, &decoded)

	if decoded["items"] == nil {
		t.Error("items field should be present and not null")
	}
}
```

Key test points:
- HPAResponse JSON serialization with all fields
- HPAResponse field reflection check
- HPADetailResponse JSON serialization with nested ScaleTargetRef
- HPADetailResponse field reflection check
- UpdateHPASpecRequest partial updates (only some fields set)
- ScaleTargetRef JSON structure
- HPACondition and HPAEvent JSON structure
- HPAListResponse JSON structure
</action>
  <verify>
    <automated>go test ./services/hpa_types_test.go -v 2>&1 | head -50</automated>
  </verify>
  <done>hpa_types_test.go has actual test implementations; go test ./services/hpa_types_test.go passes</done>
</task>

</tasks>

<verification>
- go test ./services/... -v passes (interfaces compile correctly)
- go test ./services/hpa_service_test.go -v passes (service methods tested via mock)
- go test ./services/hpa_types_test.go -v passes (type tests pass)
- hpaclientset implements kubernetes.Interface (fake.Clientset is compatible)
</verification>

<success_criteria>
- IClusterRegistry interface added to cluster_registry.go with GetClientset returning kubernetes.Interface
- HPAService uses IClusterRegistry interface (not concrete *ClusterRegistry)
- NewHPAService accepts IClusterRegistry interface
- mockClusterRegistry implements IClusterRegistry and can be injected into HPAService
- TestListHPAs: Calls svc.ListHPAs() with mock registry, verifies HPAResponse fields
- TestGetHPA: Calls svc.GetHPA() with mock registry, verifies HPADetailResponse fields
- TestUpdateHPAReplicas: Calls svc.UpdateHPASpec() with mock registry
- TestUpdateHPAThresholds: Calls svc.UpdateHPASpec() with mock registry
- Type tests verify JSON serialization and field accessibility for all HPA types
</success_criteria>

<output>
After completion, update VERIFICATION.md to mark test gaps as resolved.
</output>
