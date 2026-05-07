package services

import (
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// HPAResponse represents an HPA summary for list views (HPA-01)
type HPAResponse struct {
	Name                string  `json:"name"`
	Namespace           string  `json:"namespace"`
	MinReplicas         *int32  `json:"minReplicas"`
	MaxReplicas         int32   `json:"maxReplicas"`
	CurrentReplicas     int32   `json:"currentReplicas"`
	DesiredReplicas     int32   `json:"desiredReplicas"`
	TargetCPUPercent    *int32  `json:"targetCPUPercent,omitempty"`    // HPA-01
	TargetMemoryPercent *int32  `json:"targetMemoryPercent,omitempty"` // HPA-01
	Age                 string  `json:"age"`
}

// HPAListResponse represents HPA list response (HPA-01)
type HPAListResponse struct {
	Items     []HPAResponse `json:"items"`
	Continue  string        `json:"continue,omitempty"`
	Remaining *int64        `json:"remainingItemCount,omitempty"`
}

// ScaleTargetRef represents the target resource that HPA scales (HPA-02)
type ScaleTargetRef struct {
	Kind       string `json:"kind"`
	Name       string `json:"name"`
	APIVersion string `json:"apiVersion"`
}

// HPACondition represents a scaling condition (HPA-02)
type HPACondition struct {
	Type               string      `json:"type"`
	Status             string      `json:"status"`
	LastTransitionTime metav1.Time `json:"lastTransitionTime"`
	Reason             string      `json:"reason"`
	Message            string      `json:"message"`
}

// HPAEvent represents an event related to the HPA (HPA-02)
type HPAEvent struct {
	Type      string      `json:"type"`
	Reason    string      `json:"reason"`
	Message   string      `json:"message"`
	Timestamp metav1.Time `json:"timestamp"`
	From      string      `json:"from"`
}

// HPADetailResponse represents full HPA details with conditions and events (HPA-02)
type HPADetailResponse struct {
	Name                string            `json:"name"`
	Namespace           string            `json:"namespace"`
	ScaleTargetRef      ScaleTargetRef    `json:"scaleTargetRef"`
	MinReplicas         *int32            `json:"minReplicas"`
	MaxReplicas         int32             `json:"maxReplicas"`
	CurrentReplicas     int32             `json:"currentReplicas"`
	DesiredReplicas     int32             `json:"desiredReplicas"`
	Conditions          []HPACondition    `json:"conditions"`
	Events              []HPAEvent        `json:"events"`
	TargetCPUPercent    *int32            `json:"targetCPUPercent,omitempty"`
	TargetMemoryPercent *int32            `json:"targetMemoryPercent,omitempty"`
	Age                 string            `json:"age"`
}

// UpdateHPASpecRequest represents request to update HPA spec (HPA-03, HPA-04)
type UpdateHPASpecRequest struct {
	MinReplicas         *int32 `json:"minReplicas,omitempty"`
	MaxReplicas         *int32 `json:"maxReplicas,omitempty"`
	TargetCPUPercent    *int32 `json:"targetCPUPercent,omitempty"`
	TargetMemoryPercent *int32 `json:"targetMemoryPercent,omitempty"`
}
