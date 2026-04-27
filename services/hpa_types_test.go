package services

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// toFirstLower converts first character of string to lowercase
func toFirstLower(s string) string {
	if s == "" {
		return s
	}
	return strings.ToLower(s[:1]) + s[1:]
}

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
		if !strings.HasSuffix(jsonTag, ",omitempty") {
			t.Errorf("UpdateHPASpecRequest.%s should have omitempty, got %s", name, jsonTag)
		}
		// Verify json tag name matches lowercase field name
		tagName := jsonTag[:len(jsonTag)-10] // remove ",omitempty"
		expectedTagName := toFirstLower(name)
		if tagName != expectedTagName {
			t.Errorf("UpdateHPASpecRequest.%s json tag should be %s, got %s", name, expectedTagName, tagName)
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
