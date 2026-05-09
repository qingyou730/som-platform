package services

import (
	"context"
	"fmt"
	"io"
	"strconv"
	"time"

	"som-platform/pkg/errors"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
	appsv1 "k8s.io/api/apps/v1"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/api/resource"
)

// WorkloadService provides read-only operations for K8s workloads
type WorkloadService struct {
	registry *ClusterRegistry
}

// NewWorkloadService creates a new WorkloadService
func NewWorkloadService(registry *ClusterRegistry) *WorkloadService {
	return &WorkloadService{registry: registry}
}

// ==================== Cluster Overview (OVERVIEW-01, OVERVIEW-02, OVERVIEW-03) ====================

// GetClusterOverview returns cluster overview statistics
func (s *WorkloadService) GetClusterOverview(clusterID uint) (*ClusterOverviewResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, fmt.Errorf("failed to get clientset: %w", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// API Server version
	version, err := client.Discovery().ServerVersion()
	if err != nil {
		return nil, fmt.Errorf("failed to get server version: %w", err)
	}

	// Node count - list all nodes without limit to get accurate count
	nodes, err := client.CoreV1().Nodes().List(ctx, metav1.ListOptions{})
	if err != nil {
		return nil, fmt.Errorf("failed to list nodes: %w", err)
	}
	nodeCount := len(nodes.Items)

	// Namespace count - list all namespaces without limit to get accurate count
	namespaces, err := client.CoreV1().Namespaces().List(ctx, metav1.ListOptions{})
	if err != nil {
		return nil, fmt.Errorf("failed to list namespaces: %w", err)
	}
	nsCount := len(namespaces.Items)

	// Pod stats across all namespaces
	allPods, err := client.CoreV1().Pods("").List(ctx, metav1.ListOptions{})
	if err != nil {
		return nil, fmt.Errorf("failed to list pods: %w", err)
	}
	var running, failed, pending int64
	totalPods := len(allPods.Items)
	for _, pod := range allPods.Items {
		switch pod.Status.Phase {
		case corev1.PodRunning:
			running++
		case corev1.PodFailed:
			failed++
		case corev1.PodPending:
			pending++
		}
	}

	return &ClusterOverviewResponse{
		APIServerVersion: version.GitVersion,
		NodeCount:         nodeCount,
		NamespaceCount:     nsCount,
		TotalPods:         totalPods,
		RunningPods:       int(running),
		FailedPods:        int(failed),
		PendingPods:       int(pending),
	}, nil
}

// ListNodes returns a list of nodes with their status and resources
func (s *WorkloadService) ListNodes(clusterID uint) ([]NodeResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	nodes, err := client.CoreV1().Nodes().List(ctx, metav1.ListOptions{})
	if err != nil {
		return nil, err
	}

	result := make([]NodeResponse, 0, len(nodes.Items))
	for _, node := range nodes.Items {
		// Determine roles from labels (support multiple K8s label conventions)
		roles := []string{}

		// Check master role - support multiple K8s label conventions
		isMaster := false
		if _, ok := node.Labels["node-role.kubernetes.io/master"]; ok {
			isMaster = true
		} else if role, ok := node.Labels["node.kubernetes.io/role"]; ok {
			if role == "master" || role == "control-plane" {
				isMaster = true
			}
		} else if role, ok := node.Labels["node-role"]; ok {
			if role == "master" || role == "control-plane" {
				isMaster = true
			}
		}
		if isMaster {
			roles = append(roles, "master")
		}

		// Check worker role - support multiple K8s label conventions
		isWorker := false
		if _, ok := node.Labels["node-role.kubernetes.io/worker"]; ok {
			isWorker = true
		} else if role, ok := node.Labels["node.kubernetes.io/role"]; ok {
			if role == "worker" || role == "compute" {
				isWorker = true
			}
		} else if role, ok := node.Labels["node-role"]; ok {
			if role == "worker" || role == "compute" {
				isWorker = true
			}
		}
		if isWorker {
			roles = append(roles, "worker")
		}

		// Get CPU and memory
		cpu := node.Status.Capacity[corev1.ResourceCPU]
		memory := node.Status.Capacity[corev1.ResourceMemory]

		// Get version and OS from NodeInfo
		version := node.Status.NodeInfo.KubeletVersion
		osImage := node.Status.NodeInfo.OSImage

		result = append(result, NodeResponse{
			Name:    node.Name,
			Status:  getNodeStatus(&node),
			Roles:   roles,
			CPU:     cpu.String(),
			Memory:  formatMemory(memory),
			Age:     node.CreationTimestamp.Time.Format("2006-01-02 15:04"),
			Version: version,
			OSImage: osImage,
		})
	}
	return result, nil
}

// ListNamespaces returns all namespaces
func (s *WorkloadService) ListNamespaces(clusterID uint) ([]NamespaceResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	namespaces, err := client.CoreV1().Namespaces().List(ctx, metav1.ListOptions{})
	if err != nil {
		return nil, err
	}

	result := make([]NamespaceResponse, 0, len(namespaces.Items))
	for _, ns := range namespaces.Items {
		result = append(result, NamespaceResponse{
			Name:   ns.Name,
			Status: string(ns.Status.Phase),
			Age:    formatAge(ns.CreationTimestamp),
		})
	}
	return result, nil
}

// ==================== Pod Operations (WORKLOAD-01, WORKLOAD-02) ====================

// ListPods returns paginated pods in a namespace
func (s *WorkloadService) ListPods(clusterID uint, namespace string, limit int, continueToken, fieldSelector, labelSelector string) (*PodListResponse, error) {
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
	if fieldSelector != "" {
		opts.FieldSelector = fieldSelector
	}
	if labelSelector != "" {
		opts.LabelSelector = labelSelector
	}

	// Use metav1.NamespaceAll ("*") for empty namespace to list across all namespaces
	ns := namespace
	if ns == "" {
		ns = metav1.NamespaceAll
	}

	pods, err := client.CoreV1().Pods(ns).List(ctx, *opts)
	if err != nil {
		return nil, err
	}

	items := make([]PodResponse, 0, len(pods.Items))
	for _, pod := range pods.Items {
		// Calculate total restarts across containers
		var restartCount int32
		for _, cs := range pod.Status.ContainerStatuses {
			restartCount += cs.RestartCount
		}

		// Get CPU/memory requests and limits from containers
		var cpuReq, cpuLimit, memReq, memLimit int64
		var containers []string
		for _, c := range pod.Spec.Containers {
			containers = append(containers, c.Name)
			if q, ok := c.Resources.Requests[corev1.ResourceCPU]; ok {
				cpuReq += q.MilliValue()
			}
			if q, ok := c.Resources.Limits[corev1.ResourceCPU]; ok {
				cpuLimit += q.MilliValue()
			}
			if q, ok := c.Resources.Requests[corev1.ResourceMemory]; ok {
				memReq += q.Value()
			}
			if q, ok := c.Resources.Limits[corev1.ResourceMemory]; ok {
				memLimit += q.Value()
			}
		}

		items = append(items, PodResponse{
			Name:         pod.Name,
			Namespace:    pod.Namespace,
			Status:       string(pod.Status.Phase),
			RestartCount: restartCount,
			Age:          formatAge(pod.CreationTimestamp),
			CPURequest:   strconv.FormatInt(cpuReq, 10) + "m",
			CPULimit:     strconv.FormatInt(cpuLimit, 10) + "m",
			MemoryRequest: strconv.FormatInt(memReq/1024/1024, 10) + "Mi",
			MemoryLimit:   strconv.FormatInt(memLimit/1024/1024, 10) + "Mi",
			NodeName:     pod.Spec.NodeName,
			IP:           pod.Status.PodIP,
			Containers:   containers,
		})
	}

	return &PodListResponse{
		Items:     items,
		Continue:  pods.ListMeta.Continue,
		Remaining: pods.ListMeta.RemainingItemCount,
	}, nil
}

// GetPod returns pod details with events
func (s *WorkloadService) GetPod(clusterID uint, namespace, podName string) (*PodDetailResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pod, err := client.CoreV1().Pods(namespace).Get(ctx, podName, metav1.GetOptions{})
	if err != nil {
		return nil, err
	}

	// Get events for this pod
	eventOpts := &metav1.ListOptions{
		FieldSelector: fmt.Sprintf("involvedObject.name=%s,involvedObject.namespace=%s,involvedObject.kind=Pod",
			podName, namespace),
	}
	events, _ := client.CoreV1().Events(namespace).List(ctx, *eventOpts)

	return &PodDetailResponse{
		Pod:    pod,
		Events: events.Items,
	}, nil
}

// ==================== Deployment Operations (WORKLOAD-03, WORKLOAD-04) ====================

// ListDeployments returns paginated deployments in a namespace
func (s *WorkloadService) ListDeployments(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[DeploymentResponse], error) {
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
	if fieldSelector != "" {
		opts.FieldSelector = fieldSelector
	}
	if labelSelector != "" {
		opts.LabelSelector = labelSelector
	}

	// Use metav1.NamespaceAll ("*") for empty namespace to list across all namespaces
	ns := namespace
	if ns == "" {
		ns = metav1.NamespaceAll
	}

	deploys, err := client.AppsV1().Deployments(ns).List(ctx, *opts)
	if err != nil {
		return nil, err
	}

	items := make([]DeploymentResponse, 0, len(deploys.Items))
	for _, d := range deploys.Items {
		replicas := int32(0)
		if d.Spec.Replicas != nil {
			replicas = *d.Spec.Replicas
		}
		items = append(items, DeploymentResponse{
			Name:              d.Name,
			Namespace:         d.Namespace,
			Replicas:          replicas,
			AvailableReplicas:  d.Status.AvailableReplicas,
			ReadyReplicas:     d.Status.ReadyReplicas,
			Status:            getDeploymentStatus(&d),
			Age:               formatAge(d.CreationTimestamp),
		})
	}

	return &PaginatedResponse[DeploymentResponse]{
		Items:     items,
		Continue:  deploys.ListMeta.Continue,
		Remaining: deploys.ListMeta.RemainingItemCount,
	}, nil
}

// GetDeployment returns deployment details
func (s *WorkloadService) GetDeployment(clusterID uint, namespace, name string) (*DeploymentDetailResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	deploy, err := client.AppsV1().Deployments(namespace).Get(ctx, name, metav1.GetOptions{})
	if err != nil {
		return nil, err
	}

	return &DeploymentDetailResponse{Deployment: deploy}, nil
}

// ==================== Service Operations (WORKLOAD-05) ====================

// ListServices returns paginated services in a namespace
func (s *WorkloadService) ListServices(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[ServiceResponse], error) {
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
	if fieldSelector != "" {
		opts.FieldSelector = fieldSelector
	}
	if labelSelector != "" {
		opts.LabelSelector = labelSelector
	}

	// Use metav1.NamespaceAll ("*") for empty namespace to list across all namespaces
	ns := namespace
	if ns == "" {
		ns = metav1.NamespaceAll
	}

	svcs, err := client.CoreV1().Services(ns).List(ctx, *opts)
	if err != nil {
		return nil, err
	}

	items := make([]ServiceResponse, 0, len(svcs.Items))
	for _, svc := range svcs.Items {
		ports := make([]Port, 0, len(svc.Spec.Ports))
		for _, p := range svc.Spec.Ports {
			ports = append(ports, Port{
				Name:       p.Name,
				Port:       p.Port,
				TargetPort: p.TargetPort.String(),
				Protocol:   string(p.Protocol),
			})
		}

		items = append(items, ServiceResponse{
			Name:      svc.Name,
			Namespace: svc.Namespace,
			Type:      string(svc.Spec.Type),
			ClusterIP: svc.Spec.ClusterIP,
			Ports:     ports,
			Selector:  svc.Spec.Selector,
		})
	}

	return &PaginatedResponse[ServiceResponse]{
		Items:     items,
		Continue:  svcs.ListMeta.Continue,
		Remaining: svcs.ListMeta.RemainingItemCount,
	}, nil
}

// GetService returns service details
func (s *WorkloadService) GetService(clusterID uint, namespace, name string) (*ServiceDetailResponse, error) {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	svc, err := client.CoreV1().Services(namespace).Get(ctx, name, metav1.GetOptions{})
	if err != nil {
		return nil, err
	}

	return &ServiceDetailResponse{Service: svc}, nil
}

// ==================== ConfigMap/Secret Operations (WORKLOAD-06) ====================

// ListConfigMaps returns paginated configmaps in a namespace
func (s *WorkloadService) ListConfigMaps(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[ConfigMapResponse], error) {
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
	if fieldSelector != "" {
		opts.FieldSelector = fieldSelector
	}
	if labelSelector != "" {
		opts.LabelSelector = labelSelector
	}

	// Use metav1.NamespaceAll ("*") for empty namespace to list across all namespaces
	ns := namespace
	if ns == "" {
		ns = metav1.NamespaceAll
	}

	cms, err := client.CoreV1().ConfigMaps(ns).List(ctx, *opts)
	if err != nil {
		return nil, err
	}

	items := make([]ConfigMapResponse, 0, len(cms.Items))
	for _, cm := range cms.Items {
		items = append(items, ConfigMapResponse{
			Name:      cm.Name,
			Namespace: cm.Namespace,
			Age:       formatAge(cm.CreationTimestamp),
			KeysCount: len(cm.Data) + len(cm.BinaryData),
		})
	}

	return &PaginatedResponse[ConfigMapResponse]{
		Items:     items,
		Continue:  cms.ListMeta.Continue,
		Remaining: cms.ListMeta.RemainingItemCount,
	}, nil
}

// ListSecrets returns paginated secrets in a namespace
func (s *WorkloadService) ListSecrets(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[SecretResponse], error) {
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
	if fieldSelector != "" {
		opts.FieldSelector = fieldSelector
	}
	if labelSelector != "" {
		opts.LabelSelector = labelSelector
	}

	// Use metav1.NamespaceAll ("*") for empty namespace to list across all namespaces
	ns := namespace
	if ns == "" {
		ns = metav1.NamespaceAll
	}

	secrets, err := client.CoreV1().Secrets(ns).List(ctx, *opts)
	if err != nil {
		return nil, err
	}

	items := make([]SecretResponse, 0, len(secrets.Items))
	for _, secret := range secrets.Items {
		items = append(items, SecretResponse{
			Name:      secret.Name,
			Namespace: secret.Namespace,
			Type:      string(secret.Type),
			Age:       formatAge(secret.CreationTimestamp),
			KeysCount: len(secret.Data),
		})
	}

	return &PaginatedResponse[SecretResponse]{
		Items:     items,
		Continue:  secrets.ListMeta.Continue,
		Remaining: secrets.ListMeta.RemainingItemCount,
	}, nil
}

// ==================== Log Streaming (LOGS-01, LOGS-02, LOGS-03) ====================

// StreamPodLogs handles SSE log streaming for a pod
func (s *WorkloadService) StreamPodLogs(c *gin.Context, clusterID uint, namespace, podName string) error {
	client, err := s.registry.GetClientset(clusterID)
	if err != nil {
		requestID, _ := c.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(c, 400, errors.New("ERR_INVALID_CLUSTER", "invalid cluster", errors.LayerService, requestIDStr))
		return err
	}

	// Parse query parameters
	container := c.Query("container")
	tailLinesStr := c.DefaultQuery("tailLines", "100")
	sinceSecondsStr := c.Query("sinceSeconds")
	sinceTimeStr := c.Query("sinceTime")

	opts := &corev1.PodLogOptions{
		Container: container,
		Follow:    true, // LOGS-03: continuous stream
		Timestamps: true,
	}

	// Parse tailLines (default 100)
	if tailLines, err := strconv.ParseInt(tailLinesStr, 10, 64); err == nil && tailLines > 0 {
		opts.TailLines = &tailLines
	}

	// Parse sinceSeconds (LOGS-02)
	if sinceSecondsStr != "" {
		if sinceSeconds, err := strconv.ParseInt(sinceSecondsStr, 10, 64); err == nil && sinceSeconds > 0 {
			opts.SinceSeconds = &sinceSeconds
		}
	}

	// Parse sinceTime (LOGS-02)
	if sinceTimeStr != "" {
		if sinceTime, err := time.Parse(time.RFC3339, sinceTimeStr); err == nil {
			opts.SinceTime = &metav1.Time{Time: sinceTime}
		}
	}

	req := client.CoreV1().Pods(namespace).GetLogs(podName, opts)
	logStream, err := req.Stream(context.Background())
	if err != nil {
		requestID, _ := c.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(c, 500, errors.New("ERR_LOG_STREAM", "failed to get log stream: "+err.Error(), errors.LayerService, requestIDStr))
		return err
	}
	defer logStream.Close()

	// Set SSE headers
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("Access-Control-Allow-Origin", "*")

	// Stream logs as SSE events
	c.Stream(func(w io.Writer) bool {
		line := make([]byte, 4096)
		n, err := logStream.Read(line)
		if n > 0 {
			c.Writer.Write([]byte(fmt.Sprintf("event: log\ndata: %s\n\n", string(line[:n]))))
			c.Writer.Flush()
		}
		if err != nil {
			return false
		}
		return true
	})

	return nil
}

// ==================== Helper Functions ====================

// getNodeStatus returns the node status string
func getNodeStatus(node *corev1.Node) string {
	for _, cond := range node.Status.Conditions {
		if cond.Type == corev1.NodeReady {
			if cond.Status == corev1.ConditionTrue {
				return "Ready"
			}
			return "NotReady"
		}
	}
	return "Unknown"
}

// getDeploymentStatus returns deployment status string
func getDeploymentStatus(d *appsv1.Deployment) string {
	cond := d.Status.Conditions
	if len(cond) > 0 {
		for _, c := range cond {
			if c.Type == "Available" && c.Status == corev1.ConditionTrue {
				return "Available"
			}
			if c.Type == "Progressing" && c.Status == corev1.ConditionTrue {
				return "Progressing"
			}
		}
	}
	return "ReplicaFailure"
}

// formatAge returns a human-readable age string
func formatAge(timestamp metav1.Time) string {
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

// formatMemory returns memory in GiB or MiB if smaller
func formatMemory(qty resource.Quantity) string {
	bytes := qty.Value()
	giB := bytes / (1024 * 1024 * 1024)
	miB := bytes / (1024 * 1024)
	if giB > 0 {
		return fmt.Sprintf("%d GiB", giB)
	}
	return fmt.Sprintf("%d MiB", miB)
}
