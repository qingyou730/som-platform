package services

import (
	corev1 "k8s.io/api/core/v1"
	appsv1 "k8s.io/api/apps/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// ==================== Cluster Overview ====================

// ClusterOverviewResponse represents cluster overview statistics
type ClusterOverviewResponse struct {
	APIServerVersion string `json:"apiServerVersion"`
	NodeCount       int    `json:"nodeCount"`
	NamespaceCount  int    `json:"namespaceCount"`
	TotalPods       int    `json:"totalPods"`
	RunningPods     int    `json:"runningPods"`
	FailedPods      int    `json:"failedPods"`
	PendingPods     int    `json:"pendingPods"`
}

// ==================== Node ====================

// NodeResponse represents a node in the cluster
type NodeResponse struct {
	Name      string            `json:"name"`
	Status    string            `json:"status"` // Ready, NotReady, Unknown
	Roles     []string          `json:"roles"`  // master, worker, etc.
	CPU       string            `json:"cpu"`    // cores/millicores
	Memory    string            `json:"memory"` // bytes/Gi/Mi
	Age       string            `json:"age"`
	Version   string            `json:"version"`
	OSImage   string            `json:"osImage"`
}

// ==================== Namespace ====================

// NamespaceResponse represents a namespace
type NamespaceResponse struct {
	Name              string `json:"name"`
	Status            string `json:"status"`
	Age               string `json:"age"`
}

// ==================== Pod ====================

// PodResponse represents a pod summary for list views
type PodResponse struct {
	Name              string   `json:"name"`
	Namespace         string   `json:"namespace"`
	Status            string   `json:"status"` // Running, Pending, Succeeded, Failed, Unknown
	RestartCount      int32    `json:"restartCount"`
	Age               string   `json:"age"`
	CPURequest        string   `json:"cpuRequest"`
	CPULimit          string   `json:"cpuLimit"`
	MemoryRequest     string   `json:"memoryRequest"`
	MemoryLimit       string   `json:"memoryLimit"`
	NodeName          string   `json:"nodeName"`
	IP                string   `json:"podIP"`
	Containers        []string `json:"containers"` // container names
}

// PodListResponse represents paginated pod list
type PodListResponse struct {
	Items      []PodResponse `json:"items"`
	Continue   string        `json:"continue,omitempty"`
	Remaining  *int64        `json:"remainingItemCount,omitempty"`
}

// PaginatedResponse represents paginated list response for all K8s resources (BACK-01, BACK-02)
// Items: slice of resource items
// Continue: continuation token for next page, empty string when no more pages
// RemainingItemCount: number of remaining items after current page, nil when unknown
type PaginatedResponse[T any] struct {
	Items      []T    `json:"items"`
	Continue   string `json:"continue,omitempty"`
	Remaining  *int64 `json:"remainingItemCount,omitempty"`
}

// PodDetailResponse represents full pod details with events
type PodDetailResponse struct {
	Pod       *corev1.Pod   `json:"pod"`
	Events    []corev1.Event `json:"events"`
}

// ==================== Deployment ====================

// DeploymentResponse represents a deployment for list views
type DeploymentResponse struct {
	Name              string `json:"name"`
	Namespace         string `json:"namespace"`
	Replicas          int32  `json:"replicas"`
	AvailableReplicas int32  `json:"availableReplicas"`
	ReadyReplicas     int32  `json:"readyReplicas"`
	Status            string `json:"status"` // Available, Progressing, ReplicaFailure
	Age               string `json:"age"`
}

// DeploymentDetailResponse represents full deployment details
type DeploymentDetailResponse struct {
	Deployment    *appsv1.Deployment `json:"deployment"`
}

// ==================== Service ====================

// ServiceResponse represents a service for list views
type ServiceResponse struct {
	Name      string   `json:"name"`
	Namespace string   `json:"namespace"`
	Type      string   `json:"type"` // ClusterIP, NodePort, LoadBalancer
	ClusterIP string   `json:"clusterIP"`
	Ports     []Port   `json:"ports"`
	Selector  map[string]string `json:"selector,omitempty"`
}

// Port represents a service port
type Port struct {
	Name       string `json:"name,omitempty"`
	Port       int32  `json:"port"`
	TargetPort string `json:"targetPort"`
	Protocol   string `json:"protocol"`
}

// ServiceDetailResponse represents full service details
type ServiceDetailResponse struct {
	Service *corev1.Service `json:"service"`
}

// ==================== ConfigMap / Secret ====================

// ConfigMapResponse represents a configmap for list views
type ConfigMapResponse struct {
	Name      string `json:"name"`
	Namespace string `json:"namespace"`
	Age      string `json:"age"`
	KeysCount int    `json:"keysCount"`
}

// SecretResponse represents a secret for list views
type SecretResponse struct {
	Name      string `json:"name"`
	Namespace string `json:"namespace"`
	Type      string `json:"type"`
	Age      string `json:"age"`
	KeysCount int    `json:"keysCount"`
}

// ==================== Log Streaming ====================

// LogStreamOptions represents options for log streaming
type LogStreamOptions struct {
	Container    string
	SinceSeconds *int64
	SinceTime    *metav1.Time
	TailLines    *int64
	Follow       bool
}
