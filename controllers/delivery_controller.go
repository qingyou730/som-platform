package controllers

import (
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

type DeliveryController struct {
	svc *services.DeliveryService
}

func NewDeliveryController(svc *services.DeliveryService) *DeliveryController {
	return &DeliveryController{svc: svc}
}

type DeliveryGitProviderRequest struct {
	Name          string `json:"name" binding:"required,max=100"`
	BaseURL       string `json:"baseUrl" binding:"required,max=500"`
	Token         string `json:"token"`
	DefaultBranch string `json:"defaultBranch"`
	Enabled       *bool  `json:"enabled"`
	IsDefault     bool   `json:"isDefault"`
	Description   string `json:"description"`
}

type DeliveryArgoCDInstanceRequest struct {
	Name                  string `json:"name" binding:"required,max=100"`
	BaseURL               string `json:"baseUrl" binding:"required,max=500"`
	Token                 string `json:"token"`
	Namespace             string `json:"namespace"`
	InsecureSkipTLSVerify bool   `json:"insecureSkipTlsVerify"`
	Enabled               *bool  `json:"enabled"`
	IsDefault             bool   `json:"isDefault"`
	Description           string `json:"description"`
}

type DeliveryPlatformSettingRequest struct {
	DefaultGitProviderID    *uint `json:"defaultGitProviderId"`
	DefaultArgoCDInstanceID *uint `json:"defaultArgoCDInstanceId"`
	UATRequiredApprovals    int   `json:"uatRequiredApprovals"`
	ProdRequiredApprovals   int   `json:"prodRequiredApprovals"`
	AllowUATSelfApprove     bool  `json:"allowUatSelfApprove"`
	AllowProdSelfApprove    bool  `json:"allowProdSelfApprove"`
}

func (ctrl *DeliveryController) ListGitProviders(c *gin.Context) {
	providers, err := ctrl.svc.ListGitProviders()
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_GIT_PROVIDER_LIST", err)
		return
	}
	response.Success(c, providers)
}

func (ctrl *DeliveryController) CreateGitProvider(c *gin.Context) {
	var req DeliveryGitProviderRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	defaultBranch := req.DefaultBranch
	if defaultBranch == "" {
		defaultBranch = "main"
	}
	provider := &models.DeliveryGitProvider{
		Name:          req.Name,
		BaseURL:       req.BaseURL,
		DefaultBranch: defaultBranch,
		Enabled:       enabled,
		IsDefault:     req.IsDefault,
		Description:   req.Description,
	}
	if err := ctrl.svc.CreateGitProvider(provider, req.Token); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_GIT_PROVIDER_CREATE", err)
		return
	}
	response.Success(c, provider)
}

func (ctrl *DeliveryController) UpdateGitProvider(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req DeliveryGitProviderRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	defaultBranch := req.DefaultBranch
	if defaultBranch == "" {
		defaultBranch = "main"
	}
	updates := map[string]interface{}{
		"name":           req.Name,
		"base_url":       req.BaseURL,
		"default_branch": defaultBranch,
		"enabled":        enabled,
		"is_default":     req.IsDefault,
		"description":    req.Description,
	}
	if err := ctrl.svc.UpdateGitProvider(id, updates, req.Token); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_GIT_PROVIDER_UPDATE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

func (ctrl *DeliveryController) DeleteGitProvider(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteGitProvider(id); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_GIT_PROVIDER_DELETE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

func (ctrl *DeliveryController) ListArgoCDInstances(c *gin.Context) {
	instances, err := ctrl.svc.ListArgoCDInstances()
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_ARGOCD_INSTANCE_LIST", err)
		return
	}
	response.Success(c, instances)
}

func (ctrl *DeliveryController) CreateArgoCDInstance(c *gin.Context) {
	var req DeliveryArgoCDInstanceRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	namespace := req.Namespace
	if namespace == "" {
		namespace = "argocd"
	}
	instance := &models.DeliveryArgoCDInstance{
		Name:            req.Name,
		BaseURL:         req.BaseURL,
		Namespace:       namespace,
		InsecureSkipTLS: req.InsecureSkipTLSVerify,
		Enabled:         enabled,
		IsDefault:       req.IsDefault,
		Description:     req.Description,
	}
	if err := ctrl.svc.CreateArgoCDInstance(instance, req.Token); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ARGOCD_INSTANCE_CREATE", err)
		return
	}
	response.Success(c, instance)
}

func (ctrl *DeliveryController) UpdateArgoCDInstance(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req DeliveryArgoCDInstanceRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	namespace := req.Namespace
	if namespace == "" {
		namespace = "argocd"
	}
	updates := map[string]interface{}{
		"name":                     req.Name,
		"base_url":                 req.BaseURL,
		"namespace":                namespace,
		"insecure_skip_tls_verify": req.InsecureSkipTLSVerify,
		"enabled":                  enabled,
		"is_default":               req.IsDefault,
		"description":              req.Description,
	}
	if err := ctrl.svc.UpdateArgoCDInstance(id, updates, req.Token); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ARGOCD_INSTANCE_UPDATE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

func (ctrl *DeliveryController) DeleteArgoCDInstance(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteArgoCDInstance(id); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ARGOCD_INSTANCE_DELETE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

func (ctrl *DeliveryController) CheckArgoCDInstance(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	instance, err := ctrl.svc.CheckArgoCDInstance(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ARGOCD_INSTANCE_CHECK", err)
		return
	}
	response.Success(c, instance)
}

func (ctrl *DeliveryController) GetPlatformSetting(c *gin.Context) {
	setting, err := ctrl.svc.GetPlatformSetting()
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_PLATFORM_SETTING_GET", err)
		return
	}
	response.Success(c, setting)
}

func (ctrl *DeliveryController) UpdatePlatformSetting(c *gin.Context) {
	var req DeliveryPlatformSettingRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	updates := map[string]interface{}{
		"default_git_provider_id":     req.DefaultGitProviderID,
		"default_argo_cd_instance_id": req.DefaultArgoCDInstanceID,
		"uat_required_approvals":      req.UATRequiredApprovals,
		"prod_required_approvals":     req.ProdRequiredApprovals,
		"allow_uat_self_approve":      req.AllowUATSelfApprove,
		"allow_prod_self_approve":     req.AllowProdSelfApprove,
	}
	if err := ctrl.svc.UpdatePlatformSetting(updates); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PLATFORM_SETTING_UPDATE", err)
		return
	}
	response.Success(c, gin.H{"id": 1})
}

type CreateDeliveryProjectRequest struct {
	Name          string `json:"name" binding:"required,max=100"`
	Code          string `json:"code" binding:"required,max=100"`
	GitRepoURL    string `json:"gitRepoUrl" binding:"required,max=500"`
	DefaultBranch string `json:"defaultBranch" binding:"omitempty,max=100"`
	OwnerTeam     string `json:"ownerTeam" binding:"omitempty,max=100"`
	Description   string `json:"description"`
	Status        string `json:"status" binding:"omitempty,oneof=active disabled"`
}

func (ctrl *DeliveryController) ListProjects(c *gin.Context) {
	projects, err := ctrl.svc.ListProjects()
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_PROJECT_LIST", err)
		return
	}
	response.Success(c, projects)
}

func (ctrl *DeliveryController) GetProject(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	project, err := ctrl.svc.GetProject(id)
	if err != nil {
		respondDeliveryError(c, http.StatusNotFound, "ERR_DELIVERY_PROJECT_NOT_FOUND", err)
		return
	}
	response.Success(c, project)
}

func (ctrl *DeliveryController) PreviewProject(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewProject(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PROJECT_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) CreateProject(c *gin.Context) {
	var req CreateDeliveryProjectRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	userID := getCurrentUserID(c)
	defaultBranch := req.DefaultBranch
	if defaultBranch == "" {
		defaultBranch = "main"
	}
	project := &models.DeliveryProject{
		Name:          req.Name,
		Code:          req.Code,
		GitRepoURL:    req.GitRepoURL,
		GitProvider:   "gitlab",
		DefaultBranch: defaultBranch,
		OwnerTeam:     req.OwnerTeam,
		Description:   req.Description,
		Status:        models.DeliveryProjectStatusActive,
		CreatedBy:     userID,
	}
	if err := ctrl.svc.CreateProject(project); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PROJECT_CREATE", err)
		return
	}
	response.Success(c, project)
}

func (ctrl *DeliveryController) UpdateProject(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req CreateDeliveryProjectRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	defaultBranch := req.DefaultBranch
	if defaultBranch == "" {
		defaultBranch = "main"
	}
	status := req.Status
	if status == "" {
		status = string(models.DeliveryProjectStatusActive)
	}
	updates := map[string]interface{}{
		"name":           req.Name,
		"code":           req.Code,
		"git_repo_url":   req.GitRepoURL,
		"default_branch": defaultBranch,
		"owner_team":     req.OwnerTeam,
		"description":    req.Description,
		"status":         status,
	}
	if err := ctrl.svc.UpdateProject(id, updates); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PROJECT_UPDATE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

func (ctrl *DeliveryController) ValidateProject(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	result, err := ctrl.svc.ValidateProject(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PROJECT_VALIDATE", err)
		return
	}
	response.Success(c, result)
}

func (ctrl *DeliveryController) PreviewProjectBootstrap(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewProjectBootstrap(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PROJECT_BOOTSTRAP_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) BootstrapProject(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	result, err := ctrl.svc.BootstrapProject(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PROJECT_BOOTSTRAP", err)
		return
	}
	response.Success(c, result)
}

func (ctrl *DeliveryController) DeleteProject(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteProject(id); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_PROJECT_DELETE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

type CreateDeliveryEnvironmentRequest struct {
	ProjectID         uint   `json:"projectId" binding:"required"`
	Name              string `json:"name" binding:"required,max=50"`
	Type              string `json:"type" binding:"required,oneof=uat prod"`
	GitBranch         string `json:"gitBranch" binding:"required,max=100"`
	ArgoCDInstanceID  *uint  `json:"argocdInstanceId"`
	ArgoCDProject     string `json:"argocdProject" binding:"required,max=100"`
	ArgoCDClusterName string `json:"argocdClusterName" binding:"required,max=100"`
	Namespace         string `json:"namespace" binding:"omitempty,max=100"`
	ApprovalPolicyID  *uint  `json:"approvalPolicyId"`
}

type BootstrapDeliveryEnvironmentRequest struct {
	SourceBranch string `json:"sourceBranch"`
	TargetBranch string `json:"targetBranch"`
	Title        string `json:"title"`
}

type DecommissionDeliveryEnvironmentRequest struct {
	SourceBranch string `json:"sourceBranch"`
	TargetBranch string `json:"targetBranch"`
	Title        string `json:"title"`
	Description  string `json:"description"`
}

func (ctrl *DeliveryController) ListEnvironments(c *gin.Context) {
	envs, err := ctrl.svc.ListEnvironments(parseUintQuery(c, "projectId"))
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_ENV_LIST", err)
		return
	}
	response.Success(c, envs)
}

func (ctrl *DeliveryController) CreateEnvironment(c *gin.Context) {
	var req CreateDeliveryEnvironmentRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	namespace := req.Namespace
	if namespace == "" {
		namespace = "default"
	}
	env := &models.DeliveryEnvironment{
		ProjectID:         req.ProjectID,
		Name:              req.Name,
		Type:              models.DeliveryEnvironmentType(req.Type),
		GitBranch:         req.GitBranch,
		ArgoCDInstanceID:  req.ArgoCDInstanceID,
		ArgoCDProject:     req.ArgoCDProject,
		ArgoCDClusterName: req.ArgoCDClusterName,
		Namespace:         namespace,
		ApprovalPolicyID:  req.ApprovalPolicyID,
		BootstrapStatus:   models.DeliveryEnvironmentBootstrapPending,
		LifecycleStatus:   models.DeliveryEnvironmentLifecycleActive,
	}
	if err := ctrl.svc.CreateEnvironment(env); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_CREATE", err)
		return
	}
	response.Success(c, env)
}

func (ctrl *DeliveryController) DeleteEnvironment(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteEnvironment(id); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_DELETE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

func (ctrl *DeliveryController) BootstrapEnvironment(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req BootstrapDeliveryEnvironmentRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	result, err := ctrl.svc.BootstrapEnvironment(c.Request.Context(), id, services.BootstrapEnvironmentOptions{
		SourceBranch: req.SourceBranch,
		TargetBranch: req.TargetBranch,
		Title:        req.Title,
	})
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_BOOTSTRAP", err)
		return
	}
	response.Success(c, result)
}

func (ctrl *DeliveryController) PreviewEnvironmentBootstrap(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewEnvironmentBootstrap(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_BOOTSTRAP_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) PreviewEnvironmentDecommission(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewEnvironmentDecommission(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_DECOMMISSION_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) DecommissionEnvironment(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req DecommissionDeliveryEnvironmentRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	result, err := ctrl.svc.DecommissionEnvironment(c.Request.Context(), id, services.DecommissionEnvironmentOptions{
		SourceBranch: req.SourceBranch,
		TargetBranch: req.TargetBranch,
		Title:        req.Title,
		Description:  req.Description,
	})
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_DECOMMISSION", err)
		return
	}
	response.Success(c, result)
}

func (ctrl *DeliveryController) RefreshEnvironmentBootstrapMergeRequest(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	env, err := ctrl.svc.RefreshEnvironmentBootstrapMergeRequest(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_BOOTSTRAP_MR_REFRESH", err)
		return
	}
	response.Success(c, env)
}

func (ctrl *DeliveryController) SyncEnvironmentBootstrap(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	env, err := ctrl.svc.SyncEnvironmentBootstrap(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_BOOTSTRAP_SYNC", err)
		return
	}
	response.Success(c, env)
}

func (ctrl *DeliveryController) RefreshEnvironmentDecommissionMergeRequest(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	env, err := ctrl.svc.RefreshEnvironmentDecommissionMergeRequest(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_DECOMMISSION_MR_REFRESH", err)
		return
	}
	response.Success(c, env)
}

func (ctrl *DeliveryController) SyncEnvironmentDecommission(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	env, err := ctrl.svc.SyncEnvironmentDecommission(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ENV_DECOMMISSION_SYNC", err)
		return
	}
	response.Success(c, env)
}

type CreateDeliveryClusterRequest struct {
	ProjectID         uint   `json:"projectId" binding:"required"`
	Name              string `json:"name" binding:"required,max=100"`
	AccessMode        string `json:"accessMode" binding:"omitempty,max=30"`
	ArgoCDInstanceID  *uint  `json:"argocdInstanceId"`
	ArgoCDClusterName string `json:"argocdClusterName" binding:"omitempty,max=100"`
	APIServer         string `json:"apiServer" binding:"omitempty,max=255"`
	Namespace         string `json:"namespace" binding:"omitempty,max=100"`
	CredentialRef     string `json:"credentialRef" binding:"omitempty,max=255"`
}

type GenerateClusterOnboardingYAMLRequest struct {
	Namespace          string `json:"namespace"`
	ServiceAccountName string `json:"serviceAccountName"`
	PermissionMode     string `json:"permissionMode"`
}

type RegisterDeliveryClusterRequest struct {
	APIServer        string `json:"apiServer" binding:"required,max=255"`
	Token            string `json:"token" binding:"required"`
	CAData           string `json:"caData"`
	Insecure         bool   `json:"insecure"`
	ClusterResources bool   `json:"clusterResources"`
}

func (ctrl *DeliveryController) ListClusters(c *gin.Context) {
	clusters, err := ctrl.svc.ListClusters(parseUintQuery(c, "projectId"))
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_CLUSTER_LIST", err)
		return
	}
	response.Success(c, clusters)
}

func (ctrl *DeliveryController) ListArgoCDClusters(c *gin.Context) {
	instanceID := parseUintQuery(c, "argocdInstanceId")
	clusters, err := ctrl.svc.ListArgoCDClusters(c.Request.Context(), instanceID)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ARGOCD_CLUSTER_LIST", err)
		return
	}
	response.Success(c, clusters)
}

func (ctrl *DeliveryController) CreateCluster(c *gin.Context) {
	var req CreateDeliveryClusterRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	namespace := req.Namespace
	if namespace == "" {
		namespace = "default"
	}
	cluster := &models.DeliveryCluster{
		ProjectID:         req.ProjectID,
		ArgoCDInstanceID:  req.ArgoCDInstanceID,
		Name:              req.Name,
		AccessMode:        models.DeliveryClusterAccessMode(req.AccessMode),
		ArgoCDClusterName: req.ArgoCDClusterName,
		APIServer:         req.APIServer,
		Namespace:         namespace,
		CredentialRef:     req.CredentialRef,
		Status:            models.DeliveryClusterStatusPending,
		CreatedBy:         getCurrentUserID(c),
	}
	if err := ctrl.svc.CreateCluster(cluster); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_CLUSTER_CREATE", err)
		return
	}
	response.Success(c, cluster)
}

func (ctrl *DeliveryController) GenerateClusterOnboardingYAML(c *gin.Context) {
	var req GenerateClusterOnboardingYAMLRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	namespace := req.Namespace
	if namespace == "" {
		namespace = "default"
	}
	serviceAccountName := req.ServiceAccountName
	if serviceAccountName == "" {
		serviceAccountName = "argocd-delivery-manager"
	}
	permissionMode := req.PermissionMode
	if permissionMode != "cluster" {
		permissionMode = "namespace"
	}
	response.Success(c, gin.H{
		"manifest":           ctrl.svc.GenerateClusterOnboardingYAML(namespace, serviceAccountName, permissionMode),
		"namespace":          namespace,
		"serviceAccountName": serviceAccountName,
		"permissionMode":     permissionMode,
		"clusterResources":   permissionMode == "cluster",
		"tokenCommand":       "kubectl -n " + namespace + " create token " + serviceAccountName,
		"serverCommand":      "kubectl config view --raw --minify -o jsonpath='{.clusters[0].cluster.server}'",
		"caCommand":          "kubectl config view --raw --minify -o jsonpath='{.clusters[0].cluster.certificate-authority-data}'",
	})
}

func (ctrl *DeliveryController) PreviewClusterOnboarding(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewClusterOnboarding(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_CLUSTER_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) RegisterClusterToArgoCD(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req RegisterDeliveryClusterRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	cluster, err := ctrl.svc.RegisterClusterToArgoCD(c.Request.Context(), id, services.RegisterClusterOptions{
		APIServer:        req.APIServer,
		Token:            req.Token,
		CAData:           req.CAData,
		Insecure:         req.Insecure,
		ClusterResources: req.ClusterResources,
	})
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_CLUSTER_REGISTER", err)
		return
	}
	response.Success(c, cluster)
}

func (ctrl *DeliveryController) CheckClusterConnection(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	cluster, err := ctrl.svc.CheckClusterConnection(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_CLUSTER_CHECK", err)
		return
	}
	response.Success(c, cluster)
}

func (ctrl *DeliveryController) UnregisterClusterFromArgoCD(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	cluster, err := ctrl.svc.UnregisterClusterFromArgoCD(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_CLUSTER_UNREGISTER", err)
		return
	}
	response.Success(c, cluster)
}

func (ctrl *DeliveryController) DeleteCluster(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteCluster(id); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_CLUSTER_DELETE", err)
		return
	}
	response.Success(c, gin.H{"deleted": true})
}

type CreateDeliveryTemplateRequest struct {
	Name         string `json:"name" binding:"required,max=100"`
	Code         string `json:"code" binding:"required,max=100"`
	ChartRepoURL string `json:"chartRepoUrl" binding:"required,max=500"`
	ChartPath    string `json:"chartPath" binding:"required,max=255"`
	ChartVersion string `json:"chartVersion" binding:"required,max=100"`
	ValuesSchema string `json:"valuesSchema"`
	Description  string `json:"description"`
	Enabled      *bool  `json:"enabled"`
}

type CreateDeliveryTemplateVersionRequest struct {
	ChartVersion string `json:"chartVersion" binding:"required,max=100"`
	ValuesSchema string `json:"valuesSchema"`
	Description  string `json:"description"`
	Enabled      *bool  `json:"enabled"`
	Deprecated   bool   `json:"deprecated"`
}

func (ctrl *DeliveryController) ListTemplates(c *gin.Context) {
	templates, err := ctrl.svc.ListTemplates()
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_TEMPLATE_LIST", err)
		return
	}
	response.Success(c, templates)
}

func (ctrl *DeliveryController) CreateTemplate(c *gin.Context) {
	var req CreateDeliveryTemplateRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	template := &models.DeliveryTemplate{
		Name:         req.Name,
		Code:         req.Code,
		ChartRepoURL: req.ChartRepoURL,
		ChartPath:    req.ChartPath,
		ChartVersion: req.ChartVersion,
		ValuesSchema: req.ValuesSchema,
		Description:  req.Description,
		Enabled:      enabled,
	}
	if err := ctrl.svc.CreateTemplate(template); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_CREATE", err)
		return
	}
	response.Success(c, template)
}

func (ctrl *DeliveryController) UpdateTemplate(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req CreateDeliveryTemplateRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	updates := map[string]interface{}{
		"name":           req.Name,
		"code":           req.Code,
		"chart_repo_url": req.ChartRepoURL,
		"chart_path":     req.ChartPath,
		"chart_version":  req.ChartVersion,
		"values_schema":  req.ValuesSchema,
		"description":    req.Description,
		"enabled":        enabled,
	}
	if err := ctrl.svc.UpdateTemplate(id, updates); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_UPDATE", err)
		return
	}
	response.Success(c, gin.H{"id": id})
}

func (ctrl *DeliveryController) PreviewTemplate(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewTemplate(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) ValidateTemplate(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	result, err := ctrl.svc.ValidateTemplate(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_VALIDATE", err)
		return
	}
	response.Success(c, result)
}

func (ctrl *DeliveryController) DeleteTemplate(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteTemplate(id); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_DELETE", err)
		return
	}
	response.Success(c, gin.H{"deleted": true})
}

func (ctrl *DeliveryController) ListTemplateVersions(c *gin.Context) {
	templateID, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	versions, err := ctrl.svc.ListTemplateVersions(templateID)
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_TEMPLATE_VERSION_LIST", err)
		return
	}
	response.Success(c, versions)
}

func (ctrl *DeliveryController) CreateTemplateVersion(c *gin.Context) {
	templateID, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req CreateDeliveryTemplateVersionRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	version := &models.DeliveryTemplateVersion{
		TemplateID:   templateID,
		ChartVersion: req.ChartVersion,
		ValuesSchema: req.ValuesSchema,
		Description:  req.Description,
		Enabled:      enabled,
		Deprecated:   req.Deprecated,
	}
	if err := ctrl.svc.CreateTemplateVersion(version); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_VERSION_CREATE", err)
		return
	}
	response.Success(c, version)
}

func (ctrl *DeliveryController) SetDefaultTemplateVersion(c *gin.Context) {
	templateID, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	versionID, ok := parseUintParam(c, "versionId")
	if !ok {
		return
	}
	version, err := ctrl.svc.SetDefaultTemplateVersion(templateID, versionID)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_VERSION_DEFAULT", err)
		return
	}
	response.Success(c, version)
}

func (ctrl *DeliveryController) DeleteTemplateVersion(c *gin.Context) {
	templateID, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	versionID, ok := parseUintParam(c, "versionId")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteTemplateVersion(templateID, versionID); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_TEMPLATE_VERSION_DELETE", err)
		return
	}
	response.Success(c, gin.H{"deleted": true})
}

type OnboardDeliveryServiceRequest struct {
	ProjectID                uint                       `json:"projectId" binding:"required"`
	EnvironmentID            uint                       `json:"environmentId" binding:"required"`
	ServiceName              string                     `json:"serviceName" binding:"required,max=100"`
	TemplateID               uint                       `json:"templateId" binding:"required"`
	ChartVersion             string                     `json:"chartVersion" binding:"omitempty,max=100"`
	ArgoCDAppName            string                     `json:"argocdAppName" binding:"omitempty,max=150"`
	ImageRepository          string                     `json:"imageRepository" binding:"required,max=500"`
	ImageTag                 string                     `json:"imageTag" binding:"required,max=255"`
	ImagePullPolicy          string                     `json:"imagePullPolicy" binding:"omitempty,max=50"`
	ImagePullSecrets         []string                   `json:"imagePullSecrets"`
	Command                  []string                   `json:"command"`
	Args                     []string                   `json:"args"`
	Stdin                    bool                       `json:"stdin"`
	TTY                      bool                       `json:"tty"`
	Privileged               bool                       `json:"privileged"`
	PostStartCommand         []string                   `json:"postStartCommand"`
	PreStopCommand           []string                   `json:"preStopCommand"`
	PartOf                   string                     `json:"partOf"`
	Replicas                 int                        `json:"replicas"`
	RolloutStrategyType      string                     `json:"rolloutStrategyType"`
	CanaryMaxUnavailable     string                     `json:"canaryMaxUnavailable"`
	CanaryMaxSurge           string                     `json:"canaryMaxSurge"`
	CanaryStepsYAML          string                     `json:"canaryStepsYaml"`
	BlueGreenAutoPromotion   bool                       `json:"blueGreenAutoPromotion"`
	BlueGreenAutoSeconds     int                        `json:"blueGreenAutoPromotionSeconds"`
	BlueGreenScaleDownDelay  int                        `json:"blueGreenScaleDownDelaySeconds"`
	BlueGreenPreviewReplicas int                        `json:"blueGreenPreviewReplicaCount"`
	RolloutMinReadySeconds   int                        `json:"rolloutMinReadySeconds"`
	ContainerPort            int                        `json:"containerPort"`
	ServicePort              int                        `json:"servicePort"`
	ContainerEnvYAML         string                     `json:"containerEnvYaml"`
	ContainerPortsYAML       string                     `json:"containerPortsYaml"`
	ServicePortsYAML         string                     `json:"servicePortsYaml"`
	ReadinessEnabled         bool                       `json:"readinessEnabled"`
	ReadinessPath            string                     `json:"readinessPath"`
	ReadinessPort            string                     `json:"readinessPort"`
	ReadinessScheme          string                     `json:"readinessScheme"`
	ReadinessType            string                     `json:"readinessType"`
	ReadinessCommand         []string                   `json:"readinessCommand"`
	ReadinessHTTPHeaders     []services.ProbeHTTPHeader `json:"readinessHttpHeaders"`
	ReadinessInitialDelay    int                        `json:"readinessInitialDelaySeconds"`
	ReadinessPeriod          int                        `json:"readinessPeriodSeconds"`
	ReadinessTimeout         int                        `json:"readinessTimeoutSeconds"`
	ReadinessSuccess         int                        `json:"readinessSuccessThreshold"`
	ReadinessFailure         int                        `json:"readinessFailureThreshold"`
	LivenessEnabled          bool                       `json:"livenessEnabled"`
	LivenessPath             string                     `json:"livenessPath"`
	LivenessPort             string                     `json:"livenessPort"`
	LivenessScheme           string                     `json:"livenessScheme"`
	LivenessType             string                     `json:"livenessType"`
	LivenessCommand          []string                   `json:"livenessCommand"`
	LivenessHTTPHeaders      []services.ProbeHTTPHeader `json:"livenessHttpHeaders"`
	LivenessInitialDelay     int                        `json:"livenessInitialDelaySeconds"`
	LivenessPeriod           int                        `json:"livenessPeriodSeconds"`
	LivenessTimeout          int                        `json:"livenessTimeoutSeconds"`
	LivenessSuccess          int                        `json:"livenessSuccessThreshold"`
	LivenessFailure          int                        `json:"livenessFailureThreshold"`
	StartupEnabled           bool                       `json:"startupEnabled"`
	StartupPath              string                     `json:"startupPath"`
	StartupPort              string                     `json:"startupPort"`
	StartupScheme            string                     `json:"startupScheme"`
	StartupType              string                     `json:"startupType"`
	StartupCommand           []string                   `json:"startupCommand"`
	StartupHTTPHeaders       []services.ProbeHTTPHeader `json:"startupHttpHeaders"`
	StartupInitialDelay      int                        `json:"startupInitialDelaySeconds"`
	StartupPeriod            int                        `json:"startupPeriodSeconds"`
	StartupTimeout           int                        `json:"startupTimeoutSeconds"`
	StartupSuccess           int                        `json:"startupSuccessThreshold"`
	StartupFailure           int                        `json:"startupFailureThreshold"`
	CPURequest               string                     `json:"cpuRequest"`
	MemoryRequest            string                     `json:"memoryRequest"`
	EphemeralStorageRequest  string                     `json:"ephemeralStorageRequest"`
	CPULimit                 string                     `json:"cpuLimit"`
	MemoryLimit              string                     `json:"memoryLimit"`
	EphemeralStorageLimit    string                     `json:"ephemeralStorageLimit"`
	VolumeMountsYAML         string                     `json:"volumeMountsYaml"`
	VolumesYAML              string                     `json:"volumesYaml"`
	PodYAML                  string                     `json:"podYaml"`
	ConfigMapData            map[string]string          `json:"configMapData"`
	SecretData               map[string]string          `json:"secretData"`
	PersistenceEnabled       bool                       `json:"persistenceEnabled"`
	PVCName                  string                     `json:"pvcName"`
	PVCSize                  string                     `json:"pvcSize"`
	StorageClassName         string                     `json:"storageClassName"`
	ExtraValuesYAML          string                     `json:"extraValuesYaml"`
	AutoscalingEnabled       bool                       `json:"autoscalingEnabled"`
	AutoscalingMinReplicas   int                        `json:"autoscalingMinReplicas"`
	AutoscalingMaxReplicas   int                        `json:"autoscalingMaxReplicas"`
	AutoscalingCPU           int                        `json:"autoscalingCpu"`
	ScheduledScalingEnabled  bool                       `json:"scheduledScalingEnabled"`
	ScheduledScalingTimezone string                     `json:"scheduledScalingTimezone"`
	ScheduledScalingStart    string                     `json:"scheduledScalingStart"`
	ScheduledScalingEnd      string                     `json:"scheduledScalingEnd"`
	ScheduledScalingReplicas int                        `json:"scheduledScalingReplicas"`
}

type TemplateUpgradeRequest struct {
	ChartVersion string `json:"chartVersion" binding:"required,max=100"`
}

func (ctrl *DeliveryController) ListApps(c *gin.Context) {
	apps, err := ctrl.svc.ListApps(parseUintQuery(c, "projectId"), parseUintQuery(c, "environmentId"))
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_APP_LIST", err)
		return
	}
	response.Success(c, apps)
}

func (ctrl *DeliveryController) GetApp(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	app, err := ctrl.svc.GetApp(id)
	if err != nil {
		respondDeliveryError(c, http.StatusNotFound, "ERR_DELIVERY_APP_NOT_FOUND", err)
		return
	}
	response.Success(c, app)
}

func (ctrl *DeliveryController) PreviewAppTemplateUpgrade(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req TemplateUpgradeRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	preview, err := ctrl.svc.PreviewAppTemplateUpgrade(id, req.ChartVersion)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_TEMPLATE_UPGRADE_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) CreateAppTemplateUpgradeRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req TemplateUpgradeRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	release, err := ctrl.svc.CreateAppTemplateUpgradeRelease(id, req.ChartVersion, getCurrentUserID(c))
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_TEMPLATE_UPGRADE", err)
		return
	}
	response.Success(c, release)
}

type AppImageReleaseRequest struct {
	ImageTag string `json:"imageTag" binding:"required,max=255"`
}

func (ctrl *DeliveryController) PreviewAppImageRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req AppImageReleaseRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	preview, err := ctrl.svc.PreviewAppImageRelease(id, req.ImageTag)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_IMAGE_RELEASE_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) CreateAppImageRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req AppImageReleaseRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	release, err := ctrl.svc.CreateAppImageRelease(id, req.ImageTag, getCurrentUserID(c))
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_IMAGE_RELEASE", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) PreviewAppDecommission(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewAppDecommission(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_DECOMMISSION_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) CreateAppDecommissionRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	release, err := ctrl.svc.CreateAppDecommissionRelease(id, getCurrentUserID(c))
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_DECOMMISSION", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) OnboardService(c *gin.Context) {
	var req OnboardDeliveryServiceRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	result, err := ctrl.svc.OnboardService(req.toOptions(), getCurrentUserID(c))
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_SERVICE_ONBOARD", err)
		return
	}
	response.Success(c, result)
}

func (ctrl *DeliveryController) PreviewServiceOnboard(c *gin.Context) {
	var req OnboardDeliveryServiceRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	preview, err := ctrl.svc.PreviewServiceOnboard(req.toOptions())
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_SERVICE_ONBOARD_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (req OnboardDeliveryServiceRequest) toOptions() services.OnboardServiceOptions {
	return services.OnboardServiceOptions{
		ProjectID:                req.ProjectID,
		EnvironmentID:            req.EnvironmentID,
		ServiceName:              req.ServiceName,
		TemplateID:               req.TemplateID,
		ChartVersion:             req.ChartVersion,
		ArgoCDAppName:            req.ArgoCDAppName,
		ImageRepository:          req.ImageRepository,
		ImageTag:                 req.ImageTag,
		ImagePullPolicy:          req.ImagePullPolicy,
		ImagePullSecrets:         req.ImagePullSecrets,
		Command:                  req.Command,
		Args:                     req.Args,
		Stdin:                    req.Stdin,
		TTY:                      req.TTY,
		Privileged:               req.Privileged,
		PostStartCommand:         req.PostStartCommand,
		PreStopCommand:           req.PreStopCommand,
		PartOf:                   req.PartOf,
		Replicas:                 req.Replicas,
		RolloutStrategyType:      req.RolloutStrategyType,
		CanaryMaxUnavailable:     req.CanaryMaxUnavailable,
		CanaryMaxSurge:           req.CanaryMaxSurge,
		CanaryStepsYAML:          req.CanaryStepsYAML,
		BlueGreenAutoPromotion:   req.BlueGreenAutoPromotion,
		BlueGreenAutoSeconds:     req.BlueGreenAutoSeconds,
		BlueGreenScaleDownDelay:  req.BlueGreenScaleDownDelay,
		BlueGreenPreviewReplicas: req.BlueGreenPreviewReplicas,
		RolloutMinReadySeconds:   req.RolloutMinReadySeconds,
		ContainerPort:            req.ContainerPort,
		ServicePort:              req.ServicePort,
		ContainerEnvYAML:         req.ContainerEnvYAML,
		ContainerPortsYAML:       req.ContainerPortsYAML,
		ServicePortsYAML:         req.ServicePortsYAML,
		ReadinessEnabled:         req.ReadinessEnabled,
		ReadinessPath:            req.ReadinessPath,
		ReadinessPort:            req.ReadinessPort,
		ReadinessScheme:          req.ReadinessScheme,
		ReadinessType:            req.ReadinessType,
		ReadinessCommand:         req.ReadinessCommand,
		ReadinessHTTPHeaders:     req.ReadinessHTTPHeaders,
		ReadinessInitialDelay:    req.ReadinessInitialDelay,
		ReadinessPeriod:          req.ReadinessPeriod,
		ReadinessTimeout:         req.ReadinessTimeout,
		ReadinessSuccess:         req.ReadinessSuccess,
		ReadinessFailure:         req.ReadinessFailure,
		LivenessEnabled:          req.LivenessEnabled,
		LivenessPath:             req.LivenessPath,
		LivenessPort:             req.LivenessPort,
		LivenessScheme:           req.LivenessScheme,
		LivenessType:             req.LivenessType,
		LivenessCommand:          req.LivenessCommand,
		LivenessHTTPHeaders:      req.LivenessHTTPHeaders,
		LivenessInitialDelay:     req.LivenessInitialDelay,
		LivenessPeriod:           req.LivenessPeriod,
		LivenessTimeout:          req.LivenessTimeout,
		LivenessSuccess:          req.LivenessSuccess,
		LivenessFailure:          req.LivenessFailure,
		StartupEnabled:           req.StartupEnabled,
		StartupPath:              req.StartupPath,
		StartupPort:              req.StartupPort,
		StartupScheme:            req.StartupScheme,
		StartupType:              req.StartupType,
		StartupCommand:           req.StartupCommand,
		StartupHTTPHeaders:       req.StartupHTTPHeaders,
		StartupInitialDelay:      req.StartupInitialDelay,
		StartupPeriod:            req.StartupPeriod,
		StartupTimeout:           req.StartupTimeout,
		StartupSuccess:           req.StartupSuccess,
		StartupFailure:           req.StartupFailure,
		CPURequest:               req.CPURequest,
		MemoryRequest:            req.MemoryRequest,
		EphemeralStorageRequest:  req.EphemeralStorageRequest,
		CPULimit:                 req.CPULimit,
		MemoryLimit:              req.MemoryLimit,
		EphemeralStorageLimit:    req.EphemeralStorageLimit,
		VolumeMountsYAML:         req.VolumeMountsYAML,
		VolumesYAML:              req.VolumesYAML,
		PodYAML:                  req.PodYAML,
		ConfigMapData:            req.ConfigMapData,
		SecretData:               req.SecretData,
		PersistenceEnabled:       req.PersistenceEnabled,
		PVCName:                  req.PVCName,
		PVCSize:                  req.PVCSize,
		StorageClassName:         req.StorageClassName,
		ExtraValuesYAML:          req.ExtraValuesYAML,
		AutoscalingEnabled:       req.AutoscalingEnabled,
		AutoscalingMinReplicas:   req.AutoscalingMinReplicas,
		AutoscalingMaxReplicas:   req.AutoscalingMaxReplicas,
		AutoscalingCPU:           req.AutoscalingCPU,
		ScheduledScalingEnabled:  req.ScheduledScalingEnabled,
		ScheduledScalingTimezone: req.ScheduledScalingTimezone,
		ScheduledScalingStart:    req.ScheduledScalingStart,
		ScheduledScalingEnd:      req.ScheduledScalingEnd,
		ScheduledScalingReplicas: req.ScheduledScalingReplicas,
	}
}

type SyncDeliveryAppRequest struct {
	ReleaseID *uint `json:"releaseId"`
	Prune     bool  `json:"prune"`
	DryRun    bool  `json:"dryRun"`
}

func (ctrl *DeliveryController) SyncApp(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req SyncDeliveryAppRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	operation, err := ctrl.svc.SyncApplication(c.Request.Context(), id, services.SyncApplicationOptions{
		ReleaseID:  req.ReleaseID,
		OperatorID: getCurrentUserID(c),
		Prune:      req.Prune,
		DryRun:     req.DryRun,
	})
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_SYNC", err)
		return
	}
	response.Success(c, operation)
}

func (ctrl *DeliveryController) GetAppArgoCDStatus(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	status, err := ctrl.svc.GetApplicationStatus(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_APP_ARGOCD_STATUS", err)
		return
	}
	response.Success(c, status)
}

type RunRolloutActionRequest struct {
	ReleaseID *uint `json:"releaseId"`
}

func (ctrl *DeliveryController) RunRolloutAction(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req RunRolloutActionRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	action := models.DeliveryOperationAction(c.Param("action"))
	operation, err := ctrl.svc.RunRolloutAction(c.Request.Context(), id, services.RolloutActionOptions{
		ReleaseID:  req.ReleaseID,
		OperatorID: getCurrentUserID(c),
		Action:     action,
	})
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_ROLLOUT_ACTION", err)
		return
	}
	response.Success(c, operation)
}

type CreateDeliveryReleaseRequest struct {
	AppID         uint                         `json:"appId" binding:"required"`
	EnvironmentID uint                         `json:"environmentId" binding:"required"`
	Title         string                       `json:"title" binding:"required,max=200"`
	Description   string                       `json:"description"`
	ImageTag      string                       `json:"imageTag"`
	SourceBranch  string                       `json:"sourceBranch"`
	TargetBranch  string                       `json:"targetBranch" binding:"required,max=150"`
	BaseCommit    string                       `json:"baseCommit"`
	Changes       []DeliveryReleaseChangeInput `json:"changes"`
}

type DeliveryReleaseChangeInput struct {
	FilePath   string `json:"filePath" binding:"required,max=255"`
	BeforeYAML string `json:"beforeYaml"`
	AfterYAML  string `json:"afterYaml"`
	Diff       string `json:"diff"`
}

func (ctrl *DeliveryController) ListReleases(c *gin.Context) {
	releases, err := ctrl.svc.ListReleases(parseUintQuery(c, "appId"), parseUintQuery(c, "environmentId"), c.Query("status"))
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_RELEASE_LIST", err)
		return
	}
	response.Success(c, releases)
}

func (ctrl *DeliveryController) GetRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	release, err := ctrl.svc.GetRelease(id)
	if err != nil {
		respondDeliveryError(c, http.StatusNotFound, "ERR_DELIVERY_RELEASE_NOT_FOUND", err)
		return
	}
	changes, err := ctrl.svc.ListReleaseChanges(id)
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_RELEASE_CHANGES", err)
		return
	}
	response.Success(c, gin.H{"release": release, "changes": changes})
}

func (ctrl *DeliveryController) PreviewRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	preview, err := ctrl.svc.PreviewRelease(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_PREVIEW", err)
		return
	}
	response.Success(c, preview)
}

func (ctrl *DeliveryController) GetReleaseOnboardForm(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	values, err := ctrl.svc.GetReleaseOnboardForm(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_ONBOARD_FORM", err)
		return
	}
	response.Success(c, values)
}

func (ctrl *DeliveryController) CreateRelease(c *gin.Context) {
	var req CreateDeliveryReleaseRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	release := &models.DeliveryRelease{
		AppID:         req.AppID,
		EnvironmentID: req.EnvironmentID,
		Title:         req.Title,
		Description:   req.Description,
		ImageTag:      req.ImageTag,
		SourceBranch:  req.SourceBranch,
		TargetBranch:  req.TargetBranch,
		BaseCommit:    req.BaseCommit,
		Status:        models.DeliveryReleaseStatusDraft,
		CreatedBy:     getCurrentUserID(c),
	}
	changes := make([]models.DeliveryReleaseChange, 0, len(req.Changes))
	for _, item := range req.Changes {
		changes = append(changes, models.DeliveryReleaseChange{
			FilePath:   item.FilePath,
			BeforeYAML: item.BeforeYAML,
			AfterYAML:  item.AfterYAML,
			Diff:       item.Diff,
		})
	}
	if err := ctrl.svc.CreateRelease(release, changes); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_CREATE", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) DeleteRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	if err := ctrl.svc.DeleteRelease(id); err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_DELETE", err)
		return
	}
	response.Success(c, gin.H{"id": id, "deleted": true})
}

func (ctrl *DeliveryController) SubmitReleaseApproval(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	release, err := ctrl.svc.SubmitReleaseForApproval(id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_SUBMIT", err)
		return
	}
	response.Success(c, release)
}

type DeliveryApprovalDecisionRequest struct {
	Comment string `json:"comment"`
}

func (ctrl *DeliveryController) ApproveRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req DeliveryApprovalDecisionRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	release, err := ctrl.svc.ApproveRelease(id, getCurrentUserID(c), req.Comment)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_APPROVE", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) RejectRelease(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req DeliveryApprovalDecisionRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	release, err := ctrl.svc.RejectRelease(id, getCurrentUserID(c), req.Comment)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_REJECT", err)
		return
	}
	response.Success(c, release)
}

type CreateDeliveryMergeRequestRequest struct {
	SourceBranch string `json:"sourceBranch"`
	TargetBranch string `json:"targetBranch"`
	Title        string `json:"title"`
	Description  string `json:"description"`
}

func (ctrl *DeliveryController) CreateReleaseMergeRequest(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req CreateDeliveryMergeRequestRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	release, err := ctrl.svc.CreateMergeRequestForRelease(c.Request.Context(), id, services.CreateReleaseMergeRequestOptions{
		SourceBranch: req.SourceBranch,
		TargetBranch: req.TargetBranch,
		Title:        req.Title,
		Description:  req.Description,
	})
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_MR_CREATE", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) RefreshReleaseMergeRequestStatus(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	release, err := ctrl.svc.RefreshMergeRequestStatus(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_MR_REFRESH", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) RefreshReleaseRuntimeStatus(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	release, err := ctrl.svc.RefreshRuntimeStatus(c.Request.Context(), id)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RELEASE_RUNTIME_REFRESH", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) ListRuntimeApprovals(c *gin.Context) {
	approvals, err := ctrl.svc.ListRuntimeApprovals(parseUintQuery(c, "releaseId"))
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_RUNTIME_APPROVAL_LIST", err)
		return
	}
	response.Success(c, approvals)
}

type DeliveryRuntimeApprovalRequest struct {
	Comment string `json:"comment"`
}

func (ctrl *DeliveryController) ApproveRuntimeAction(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req DeliveryRuntimeApprovalRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	action := models.DeliveryOperationAction(c.Param("action"))
	release, operation, err := ctrl.svc.ApproveRuntimeAction(c.Request.Context(), id, action, getCurrentUserID(c), req.Comment)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RUNTIME_APPROVAL_APPROVE", err)
		return
	}
	response.Success(c, gin.H{"release": release, "operation": operation})
}

func (ctrl *DeliveryController) RejectRuntimeAction(c *gin.Context) {
	id, ok := parseUintParam(c, "id")
	if !ok {
		return
	}
	var req DeliveryRuntimeApprovalRequest
	if !bindDeliveryJSON(c, &req) {
		return
	}
	stage := models.DeliveryRuntimeApprovalStage(c.Param("stage"))
	release, err := ctrl.svc.RejectRuntimeAction(id, stage, getCurrentUserID(c), req.Comment)
	if err != nil {
		respondDeliveryError(c, http.StatusBadRequest, "ERR_DELIVERY_RUNTIME_APPROVAL_REJECT", err)
		return
	}
	response.Success(c, release)
}

func (ctrl *DeliveryController) ListApprovals(c *gin.Context) {
	approvals, err := ctrl.svc.ListApprovals(parseUintQuery(c, "releaseId"))
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_APPROVAL_LIST", err)
		return
	}
	response.Success(c, approvals)
}

func (ctrl *DeliveryController) ListOperations(c *gin.Context) {
	operations, err := ctrl.svc.ListOperations(parseUintQuery(c, "releaseId"), parseUintQuery(c, "appId"))
	if err != nil {
		respondDeliveryError(c, http.StatusInternalServerError, "ERR_DELIVERY_OPERATION_LIST", err)
		return
	}
	response.Success(c, operations)
}

func parseUintParam(c *gin.Context, key string) (uint, bool) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(c.Param(key), 10, 64)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid "+key, errors.LayerHandler, requestIDStr))
		return 0, false
	}
	return uint(id), true
}

func parseUintQuery(c *gin.Context, key string) uint {
	value := c.Query(key)
	if value == "" {
		return 0
	}
	id, err := strconv.ParseUint(value, 10, 64)
	if err != nil {
		return 0
	}
	return uint(id)
}

func bindDeliveryJSON(c *gin.Context, target interface{}) bool {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	if err := c.ShouldBindJSON(target); err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", err.Error(), errors.LayerHandler, requestIDStr))
		return false
	}
	return true
}

func getCurrentUserID(c *gin.Context) uint {
	if value, exists := c.Get("userId"); exists {
		if id, ok := value.(uint); ok {
			return id
		}
	}
	return 0
}

func respondDeliveryError(c *gin.Context, status int, code string, err error) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	response.Error(c, status, errors.New(code, err.Error(), errors.LayerHandler, requestIDStr))
}
