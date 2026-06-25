package models

import (
	"time"

	"gorm.io/gorm"
)

type DeliveryEnvironmentType string

const (
	DeliveryEnvironmentTypeUAT  DeliveryEnvironmentType = "uat"
	DeliveryEnvironmentTypeProd DeliveryEnvironmentType = "prod"
)

type DeliveryEnvironmentBootstrapStatus string

const (
	DeliveryEnvironmentBootstrapPending   DeliveryEnvironmentBootstrapStatus = "pending"
	DeliveryEnvironmentBootstrapMRCreated DeliveryEnvironmentBootstrapStatus = "mr_created"
	DeliveryEnvironmentBootstrapMerged    DeliveryEnvironmentBootstrapStatus = "merged"
	DeliveryEnvironmentBootstrapSynced    DeliveryEnvironmentBootstrapStatus = "synced"
	DeliveryEnvironmentBootstrapFailed    DeliveryEnvironmentBootstrapStatus = "failed"
)

type DeliveryEnvironmentLifecycleStatus string

const (
	DeliveryEnvironmentLifecycleActive               DeliveryEnvironmentLifecycleStatus = "active"
	DeliveryEnvironmentLifecycleDecommissioning      DeliveryEnvironmentLifecycleStatus = "decommissioning"
	DeliveryEnvironmentLifecycleDecommissionMRMerged DeliveryEnvironmentLifecycleStatus = "decommission_mr_merged"
	DeliveryEnvironmentLifecycleArchived             DeliveryEnvironmentLifecycleStatus = "archived"
)

type DeliveryProjectStatus string

const (
	DeliveryProjectStatusActive   DeliveryProjectStatus = "active"
	DeliveryProjectStatusDisabled DeliveryProjectStatus = "disabled"
)

type DeliveryProjectBootstrapStatus string

const (
	DeliveryProjectBootstrapPending   DeliveryProjectBootstrapStatus = "pending"
	DeliveryProjectBootstrapMRCreated DeliveryProjectBootstrapStatus = "mr_created"
	DeliveryProjectBootstrapMerged    DeliveryProjectBootstrapStatus = "merged"
	DeliveryProjectBootstrapFailed    DeliveryProjectBootstrapStatus = "failed"
)

type DeliveryClusterStatus string
type DeliveryClusterAccessMode string

const (
	DeliveryClusterStatusPending DeliveryClusterStatus = "pending"
	DeliveryClusterStatusReady   DeliveryClusterStatus = "ready"
	DeliveryClusterStatusError   DeliveryClusterStatus = "error"

	DeliveryClusterAccessModeRegister  DeliveryClusterAccessMode = "register"
	DeliveryClusterAccessModeExisting  DeliveryClusterAccessMode = "existing"
	DeliveryClusterAccessModeInCluster DeliveryClusterAccessMode = "in_cluster"
)

type DeliveryAppStatus string

const (
	DeliveryAppStatusDraft           DeliveryAppStatus = "draft"
	DeliveryAppStatusActive          DeliveryAppStatus = "active"
	DeliveryAppStatusDisabled        DeliveryAppStatus = "disabled"
	DeliveryAppStatusDecommissioning DeliveryAppStatus = "decommissioning"
	DeliveryAppStatusArchived        DeliveryAppStatus = "archived"
)

type DeliveryReleaseStatus string

const (
	DeliveryReleaseStatusDraft           DeliveryReleaseStatus = "draft"
	DeliveryReleaseStatusPendingApproval DeliveryReleaseStatus = "pending_approval"
	DeliveryReleaseStatusRejected        DeliveryReleaseStatus = "rejected"
	DeliveryReleaseStatusApproved        DeliveryReleaseStatus = "approved"
	DeliveryReleaseStatusMRCreated       DeliveryReleaseStatus = "mr_created"
	DeliveryReleaseStatusConflict        DeliveryReleaseStatus = "conflict"
	DeliveryReleaseStatusMerged          DeliveryReleaseStatus = "merged"
	DeliveryReleaseStatusSyncPending     DeliveryReleaseStatus = "sync_pending"
	DeliveryReleaseStatusSyncing         DeliveryReleaseStatus = "syncing"
	DeliveryReleaseStatusRolloutRunning  DeliveryReleaseStatus = "rollout_running"
	DeliveryReleaseStatusWaitingPromote  DeliveryReleaseStatus = "waiting_promote"
	DeliveryReleaseStatusSucceeded       DeliveryReleaseStatus = "succeeded"
	DeliveryReleaseStatusFailed          DeliveryReleaseStatus = "failed"
	DeliveryReleaseStatusAborted         DeliveryReleaseStatus = "aborted"
	DeliveryReleaseStatusRolledBack      DeliveryReleaseStatus = "rolled_back"
)

type DeliveryApprovalDecision string

const (
	DeliveryApprovalDecisionPending  DeliveryApprovalDecision = "pending"
	DeliveryApprovalDecisionApproved DeliveryApprovalDecision = "approved"
	DeliveryApprovalDecisionRejected DeliveryApprovalDecision = "rejected"
)

type DeliveryRuntimeApprovalStage string

const (
	DeliveryRuntimeApprovalStagePromote     DeliveryRuntimeApprovalStage = "promote"
	DeliveryRuntimeApprovalStagePromoteFull DeliveryRuntimeApprovalStage = "promote_full"
	DeliveryRuntimeApprovalStageAbort       DeliveryRuntimeApprovalStage = "abort"
)

type DeliveryOperationAction string

const (
	DeliveryOperationActionSync        DeliveryOperationAction = "sync"
	DeliveryOperationActionPromote     DeliveryOperationAction = "promote"
	DeliveryOperationActionPromoteFull DeliveryOperationAction = "promote_full"
	DeliveryOperationActionAbort       DeliveryOperationAction = "abort"
	DeliveryOperationActionRetry       DeliveryOperationAction = "retry"
	DeliveryOperationActionRestart     DeliveryOperationAction = "restart"
	DeliveryOperationActionRollback    DeliveryOperationAction = "rollback"
)

type DeliveryOperationStatus string

const (
	DeliveryOperationStatusPending   DeliveryOperationStatus = "pending"
	DeliveryOperationStatusRunning   DeliveryOperationStatus = "running"
	DeliveryOperationStatusSucceeded DeliveryOperationStatus = "succeeded"
	DeliveryOperationStatusFailed    DeliveryOperationStatus = "failed"
)

type DeliveryProject struct {
	ID                    uint                           `gorm:"primaryKey" json:"id"`
	Name                  string                         `gorm:"type:varchar(100);not null" json:"name"`
	Code                  string                         `gorm:"type:varchar(100);not null;uniqueIndex" json:"code"`
	GitRepoURL            string                         `gorm:"type:varchar(500);not null" json:"gitRepoUrl"`
	GitProvider           string                         `gorm:"type:varchar(30);not null;default:'gitlab'" json:"gitProvider"`
	DefaultBranch         string                         `gorm:"type:varchar(100);not null;default:'main'" json:"defaultBranch"`
	OwnerTeam             string                         `gorm:"type:varchar(100)" json:"ownerTeam"`
	Description           string                         `gorm:"type:text" json:"description"`
	Status                DeliveryProjectStatus          `gorm:"type:varchar(20);not null;default:'active'" json:"status"`
	BootstrapStatus       DeliveryProjectBootstrapStatus `gorm:"type:varchar(30);not null;default:'pending';index" json:"bootstrapStatus"`
	BootstrapMRURL        string                         `gorm:"type:varchar(500)" json:"bootstrapMrUrl"`
	BootstrapMRIID        string                         `gorm:"column:bootstrap_mr_iid;type:varchar(50)" json:"bootstrapMrIid"`
	BootstrapSourceBranch string                         `gorm:"type:varchar(150)" json:"bootstrapSourceBranch"`
	BootstrapTargetBranch string                         `gorm:"type:varchar(150)" json:"bootstrapTargetBranch"`
	BootstrapCommit       string                         `gorm:"type:varchar(100)" json:"bootstrapCommit"`
	BootstrappedAt        *time.Time                     `json:"bootstrappedAt,omitempty"`
	CreatedBy             uint                           `gorm:"not null;index" json:"createdBy"`
	Creator               *User                          `gorm:"foreignKey:CreatedBy" json:"creator,omitempty"`
	CreatedAt             time.Time                      `json:"createdAt"`
	UpdatedAt             time.Time                      `json:"updatedAt"`
	DeletedAt             gorm.DeletedAt                 `gorm:"index" json:"-"`
}

func (DeliveryProject) TableName() string { return "delivery_projects" }

type DeliveryGitProvider struct {
	ID            uint           `gorm:"primaryKey" json:"id"`
	Name          string         `gorm:"type:varchar(100);not null;uniqueIndex" json:"name"`
	BaseURL       string         `gorm:"type:varchar(500);not null" json:"baseUrl"`
	Token         string         `gorm:"type:text" json:"-"`
	TokenSet      bool           `gorm:"-" json:"tokenSet"`
	DefaultBranch string         `gorm:"type:varchar(100);not null;default:'main'" json:"defaultBranch"`
	Enabled       bool           `gorm:"not null;default:true" json:"enabled"`
	IsDefault     bool           `gorm:"not null;default:false;index" json:"isDefault"`
	Description   string         `gorm:"type:text" json:"description"`
	CreatedAt     time.Time      `json:"createdAt"`
	UpdatedAt     time.Time      `json:"updatedAt"`
	DeletedAt     gorm.DeletedAt `gorm:"index" json:"-"`
}

func (DeliveryGitProvider) TableName() string { return "delivery_git_providers" }

type DeliveryArgoCDInstance struct {
	ID               uint           `gorm:"primaryKey" json:"id"`
	Name             string         `gorm:"type:varchar(100);not null;uniqueIndex" json:"name"`
	BaseURL          string         `gorm:"type:varchar(500);not null" json:"baseUrl"`
	Token            string         `gorm:"type:text" json:"-"`
	TokenSet         bool           `gorm:"-" json:"tokenSet"`
	Namespace        string         `gorm:"type:varchar(100);not null;default:'argocd'" json:"namespace"`
	InsecureSkipTLS  bool           `gorm:"column:insecure_skip_tls_verify;not null;default:false" json:"insecureSkipTlsVerify"`
	Enabled          bool           `gorm:"not null;default:true" json:"enabled"`
	IsDefault        bool           `gorm:"not null;default:false;index" json:"isDefault"`
	LastCheckStatus  string         `gorm:"type:varchar(30)" json:"lastCheckStatus"`
	LastCheckMessage string         `gorm:"type:text" json:"lastCheckMessage"`
	LastCheckedAt    *time.Time     `json:"lastCheckedAt,omitempty"`
	Description      string         `gorm:"type:text" json:"description"`
	CreatedAt        time.Time      `json:"createdAt"`
	UpdatedAt        time.Time      `json:"updatedAt"`
	DeletedAt        gorm.DeletedAt `gorm:"index" json:"-"`
}

func (DeliveryArgoCDInstance) TableName() string { return "delivery_argocd_instances" }

type DeliveryPlatformSetting struct {
	ID                      uint                    `gorm:"primaryKey" json:"id"`
	DefaultGitProviderID    *uint                   `gorm:"index" json:"defaultGitProviderId,omitempty"`
	DefaultGitProvider      *DeliveryGitProvider    `gorm:"foreignKey:DefaultGitProviderID" json:"defaultGitProvider,omitempty"`
	DefaultArgoCDInstanceID *uint                   `gorm:"index" json:"defaultArgoCDInstanceId,omitempty"`
	DefaultArgoCDInstance   *DeliveryArgoCDInstance `gorm:"foreignKey:DefaultArgoCDInstanceID" json:"defaultArgoCDInstance,omitempty"`
	UATRequiredApprovals    int                     `gorm:"not null;default:1" json:"uatRequiredApprovals"`
	ProdRequiredApprovals   int                     `gorm:"not null;default:2" json:"prodRequiredApprovals"`
	AllowUATSelfApprove     bool                    `gorm:"not null;default:true" json:"allowUatSelfApprove"`
	AllowProdSelfApprove    bool                    `gorm:"not null;default:false" json:"allowProdSelfApprove"`
	CreatedAt               time.Time               `json:"createdAt"`
	UpdatedAt               time.Time               `json:"updatedAt"`
}

func (DeliveryPlatformSetting) TableName() string { return "delivery_platform_settings" }

type DeliveryApprovalPolicy struct {
	ID                uint                    `gorm:"primaryKey" json:"id"`
	Name              string                  `gorm:"type:varchar(100);not null;uniqueIndex:idx_delivery_approval_policy_name_env" json:"name"`
	EnvironmentType   DeliveryEnvironmentType `gorm:"type:varchar(20);not null;index;uniqueIndex:idx_delivery_approval_policy_name_env" json:"environmentType"`
	RequiredApprovals int                     `gorm:"not null;default:1" json:"requiredApprovals"`
	RequiredRoles     string                  `gorm:"type:text" json:"requiredRoles"`
	AllowSelfApprove  bool                    `gorm:"not null;default:false" json:"allowSelfApprove"`
	Enabled           bool                    `gorm:"not null;default:true" json:"enabled"`
	CreatedAt         time.Time               `json:"createdAt"`
	UpdatedAt         time.Time               `json:"updatedAt"`
	DeletedAt         gorm.DeletedAt          `gorm:"index" json:"-"`
}

func (DeliveryApprovalPolicy) TableName() string { return "delivery_approval_policies" }

type DeliveryEnvironment struct {
	ID                       uint                               `gorm:"primaryKey" json:"id"`
	ProjectID                uint                               `gorm:"not null;uniqueIndex:idx_delivery_env_project_name" json:"projectId"`
	Project                  *DeliveryProject                   `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	Name                     string                             `gorm:"type:varchar(50);not null;uniqueIndex:idx_delivery_env_project_name" json:"name"`
	Type                     DeliveryEnvironmentType            `gorm:"type:varchar(20);not null" json:"type"`
	GitBranch                string                             `gorm:"type:varchar(100);not null" json:"gitBranch"`
	ArgoCDInstanceID         *uint                              `gorm:"column:argocd_instance_id;index" json:"argocdInstanceId,omitempty"`
	ArgoCDInstance           *DeliveryArgoCDInstance            `gorm:"foreignKey:ArgoCDInstanceID" json:"argocdInstance,omitempty"`
	ArgoCDProject            string                             `gorm:"type:varchar(100);not null" json:"argocdProject"`
	ArgoCDClusterName        string                             `gorm:"type:varchar(100);not null" json:"argocdClusterName"`
	Namespace                string                             `gorm:"type:varchar(100);not null;default:'default'" json:"namespace"`
	ApprovalPolicyID         *uint                              `gorm:"index" json:"approvalPolicyId,omitempty"`
	ApprovalPolicy           *DeliveryApprovalPolicy            `gorm:"foreignKey:ApprovalPolicyID" json:"approvalPolicy,omitempty"`
	BootstrapStatus          DeliveryEnvironmentBootstrapStatus `gorm:"type:varchar(30);not null;default:'pending';index" json:"bootstrapStatus"`
	BootstrapMRURL           string                             `gorm:"type:varchar(500)" json:"bootstrapMrUrl"`
	BootstrapMRIID           string                             `gorm:"column:bootstrap_mr_iid;type:varchar(50)" json:"bootstrapMrIid"`
	BootstrapSourceBranch    string                             `gorm:"type:varchar(150)" json:"bootstrapSourceBranch"`
	BootstrapTargetBranch    string                             `gorm:"type:varchar(150)" json:"bootstrapTargetBranch"`
	BootstrapCommit          string                             `gorm:"type:varchar(100)" json:"bootstrapCommit"`
	BootstrappedAt           *time.Time                         `json:"bootstrappedAt,omitempty"`
	LifecycleStatus          DeliveryEnvironmentLifecycleStatus `gorm:"type:varchar(30);not null;default:'active';index" json:"lifecycleStatus"`
	DecommissionMRURL        string                             `gorm:"type:varchar(500)" json:"decommissionMrUrl"`
	DecommissionMRIID        string                             `gorm:"column:decommission_mr_iid;type:varchar(50)" json:"decommissionMrIid"`
	DecommissionSourceBranch string                             `gorm:"type:varchar(150)" json:"decommissionSourceBranch"`
	DecommissionTargetBranch string                             `gorm:"type:varchar(150)" json:"decommissionTargetBranch"`
	DecommissionCommit       string                             `gorm:"type:varchar(100)" json:"decommissionCommit"`
	DecommissionedAt         *time.Time                         `json:"decommissionedAt,omitempty"`
	DecommissionSyncedAt     *time.Time                         `json:"decommissionSyncedAt,omitempty"`
	CreatedAt                time.Time                          `json:"createdAt"`
	UpdatedAt                time.Time                          `json:"updatedAt"`
	DeletedAt                gorm.DeletedAt                     `gorm:"index" json:"-"`
}

func (DeliveryEnvironment) TableName() string { return "delivery_environments" }

type DeliveryCluster struct {
	ID                uint                      `gorm:"primaryKey" json:"id"`
	ProjectID         uint                      `gorm:"not null;uniqueIndex:idx_delivery_cluster_project_name" json:"projectId"`
	Project           *DeliveryProject          `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	ArgoCDInstanceID  *uint                     `gorm:"column:argocd_instance_id;index" json:"argocdInstanceId,omitempty"`
	ArgoCDInstance    *DeliveryArgoCDInstance   `gorm:"foreignKey:ArgoCDInstanceID" json:"argocdInstance,omitempty"`
	Name              string                    `gorm:"type:varchar(100);not null;uniqueIndex:idx_delivery_cluster_project_name" json:"name"`
	AccessMode        DeliveryClusterAccessMode `gorm:"type:varchar(30);not null;default:'register';index" json:"accessMode"`
	ArgoCDClusterName string                    `gorm:"type:varchar(100);not null;index" json:"argocdClusterName"`
	APIServer         string                    `gorm:"type:varchar(255)" json:"apiServer"`
	Namespace         string                    `gorm:"type:varchar(100);not null;default:'default'" json:"namespace"`
	CredentialRef     string                    `gorm:"type:varchar(255)" json:"credentialRef"`
	Status            DeliveryClusterStatus     `gorm:"type:varchar(20);not null;default:'pending'" json:"status"`
	LastCheckedAt     *time.Time                `json:"lastCheckedAt,omitempty"`
	LastCheckMessage  string                    `gorm:"type:text" json:"lastCheckMessage"`
	CreatedBy         uint                      `gorm:"not null;index" json:"createdBy"`
	Creator           *User                     `gorm:"foreignKey:CreatedBy" json:"creator,omitempty"`
	CreatedAt         time.Time                 `json:"createdAt"`
	UpdatedAt         time.Time                 `json:"updatedAt"`
	DeletedAt         gorm.DeletedAt            `gorm:"index" json:"-"`
}

func (DeliveryCluster) TableName() string { return "delivery_clusters" }

type DeliveryTemplate struct {
	ID           uint           `gorm:"primaryKey" json:"id"`
	Name         string         `gorm:"type:varchar(100);not null" json:"name"`
	Code         string         `gorm:"type:varchar(100);not null;uniqueIndex" json:"code"`
	ChartRepoURL string         `gorm:"type:varchar(500);not null" json:"chartRepoUrl"`
	ChartPath    string         `gorm:"type:varchar(255);not null" json:"chartPath"`
	ChartVersion string         `gorm:"type:varchar(100);not null" json:"chartVersion"`
	ValuesSchema string         `gorm:"type:longtext" json:"valuesSchema"`
	Description  string         `gorm:"type:text" json:"description"`
	Enabled      bool           `gorm:"not null;default:true" json:"enabled"`
	CreatedAt    time.Time      `json:"createdAt"`
	UpdatedAt    time.Time      `json:"updatedAt"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

func (DeliveryTemplate) TableName() string { return "delivery_templates" }

type DeliveryTemplateVersion struct {
	ID           uint              `gorm:"primaryKey" json:"id"`
	TemplateID   uint              `gorm:"not null;uniqueIndex:idx_delivery_template_version" json:"templateId"`
	Template     *DeliveryTemplate `gorm:"foreignKey:TemplateID" json:"template,omitempty"`
	ChartVersion string            `gorm:"type:varchar(100);not null;uniqueIndex:idx_delivery_template_version" json:"chartVersion"`
	ValuesSchema string            `gorm:"type:longtext" json:"valuesSchema"`
	Description  string            `gorm:"type:text" json:"description"`
	Enabled      bool              `gorm:"not null;default:true" json:"enabled"`
	IsDefault    bool              `gorm:"not null;default:false;index" json:"isDefault"`
	Deprecated   bool              `gorm:"not null;default:false" json:"deprecated"`
	CreatedAt    time.Time         `json:"createdAt"`
	UpdatedAt    time.Time         `json:"updatedAt"`
	DeletedAt    gorm.DeletedAt    `gorm:"uniqueIndex:idx_delivery_template_version;index" json:"-"`
}

func (DeliveryTemplateVersion) TableName() string { return "delivery_template_versions" }

type DeliveryApp struct {
	ID              uint                 `gorm:"primaryKey" json:"id"`
	ProjectID       uint                 `gorm:"not null;index" json:"projectId"`
	Project         *DeliveryProject     `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	EnvironmentID   uint                 `gorm:"not null;uniqueIndex:idx_delivery_app_env_service" json:"environmentId"`
	Environment     *DeliveryEnvironment `gorm:"foreignKey:EnvironmentID" json:"environment,omitempty"`
	ServiceName     string               `gorm:"type:varchar(100);not null;uniqueIndex:idx_delivery_app_env_service" json:"serviceName"`
	TemplateID      uint                 `gorm:"not null;index" json:"templateId"`
	Template        *DeliveryTemplate    `gorm:"foreignKey:TemplateID" json:"template,omitempty"`
	ChartVersion    string               `gorm:"type:varchar(100);not null" json:"chartVersion"`
	ValuesPath      string               `gorm:"type:varchar(255);not null" json:"valuesPath"`
	ApplicationPath string               `gorm:"type:varchar(255);not null" json:"applicationPath"`
	ArgoCDAppName   string               `gorm:"type:varchar(150);not null;index" json:"argocdAppName"`
	Status          DeliveryAppStatus    `gorm:"type:varchar(20);not null;default:'draft'" json:"status"`
	CreatedBy       uint                 `gorm:"not null;index" json:"createdBy"`
	Creator         *User                `gorm:"foreignKey:CreatedBy" json:"creator,omitempty"`
	CreatedAt       time.Time            `json:"createdAt"`
	UpdatedAt       time.Time            `json:"updatedAt"`
	DeletedAt       gorm.DeletedAt       `gorm:"index" json:"-"`
}

func (DeliveryApp) TableName() string { return "delivery_apps" }

type DeliveryRelease struct {
	ID                 uint                  `gorm:"primaryKey" json:"id"`
	AppID              uint                  `gorm:"not null;index" json:"appId"`
	App                *DeliveryApp          `gorm:"foreignKey:AppID" json:"app,omitempty"`
	EnvironmentID      uint                  `gorm:"not null;index" json:"environmentId"`
	Environment        *DeliveryEnvironment  `gorm:"foreignKey:EnvironmentID" json:"environment,omitempty"`
	Title              string                `gorm:"type:varchar(200);not null" json:"title"`
	Description        string                `gorm:"type:text" json:"description"`
	ImageTag           string                `gorm:"type:varchar(255)" json:"imageTag"`
	TargetChartVersion string                `gorm:"type:varchar(100)" json:"targetChartVersion"`
	TargetAppStatus    string                `gorm:"type:varchar(40)" json:"targetAppStatus"`
	SourceBranch       string                `gorm:"type:varchar(150)" json:"sourceBranch"`
	TargetBranch       string                `gorm:"type:varchar(150);not null" json:"targetBranch"`
	MRURL              string                `gorm:"type:varchar(500)" json:"mrUrl"`
	MRIID              string                `gorm:"type:varchar(100)" json:"mrIid"`
	BaseCommit         string                `gorm:"type:varchar(100)" json:"baseCommit"`
	HeadCommit         string                `gorm:"type:varchar(100)" json:"headCommit"`
	ArgoCDRevision     string                `gorm:"type:varchar(100)" json:"argocdRevision"`
	Status             DeliveryReleaseStatus `gorm:"type:varchar(40);not null;default:'draft';index" json:"status"`
	CreatedBy          uint                  `gorm:"not null;index" json:"createdBy"`
	Creator            *User                 `gorm:"foreignKey:CreatedBy" json:"creator,omitempty"`
	ApprovedAt         *time.Time            `json:"approvedAt,omitempty"`
	MergedAt           *time.Time            `json:"mergedAt,omitempty"`
	SyncedAt           *time.Time            `json:"syncedAt,omitempty"`
	FinishedAt         *time.Time            `json:"finishedAt,omitempty"`
	CreatedAt          time.Time             `json:"createdAt"`
	UpdatedAt          time.Time             `json:"updatedAt"`
	DeletedAt          gorm.DeletedAt        `gorm:"index" json:"-"`
}

func (DeliveryRelease) TableName() string { return "delivery_releases" }

type DeliveryReleaseChange struct {
	ID         uint             `gorm:"primaryKey" json:"id"`
	ReleaseID  uint             `gorm:"not null;index" json:"releaseId"`
	Release    *DeliveryRelease `gorm:"foreignKey:ReleaseID" json:"release,omitempty"`
	FilePath   string           `gorm:"type:varchar(255);not null" json:"filePath"`
	BeforeYAML string           `gorm:"type:longtext" json:"beforeYaml"`
	AfterYAML  string           `gorm:"type:longtext" json:"afterYaml"`
	Diff       string           `gorm:"type:longtext" json:"diff"`
	CreatedAt  time.Time        `json:"createdAt"`
	UpdatedAt  time.Time        `json:"updatedAt"`
}

func (DeliveryReleaseChange) TableName() string { return "delivery_release_changes" }

type DeliveryApproval struct {
	ID         uint                     `gorm:"primaryKey" json:"id"`
	ReleaseID  uint                     `gorm:"not null;index;uniqueIndex:idx_delivery_approval_release_approver" json:"releaseId"`
	Release    *DeliveryRelease         `gorm:"foreignKey:ReleaseID" json:"release,omitempty"`
	ApproverID uint                     `gorm:"not null;index;uniqueIndex:idx_delivery_approval_release_approver" json:"approverId"`
	Approver   *User                    `gorm:"foreignKey:ApproverID" json:"approver,omitempty"`
	Decision   DeliveryApprovalDecision `gorm:"type:varchar(20);not null;default:'pending'" json:"decision"`
	Comment    string                   `gorm:"type:text" json:"comment"`
	DecidedAt  *time.Time               `json:"decidedAt,omitempty"`
	CreatedAt  time.Time                `json:"createdAt"`
	UpdatedAt  time.Time                `json:"updatedAt"`
}

func (DeliveryApproval) TableName() string { return "delivery_approvals" }

type DeliveryRuntimeApproval struct {
	ID         uint                         `gorm:"primaryKey" json:"id"`
	ReleaseID  uint                         `gorm:"not null;index;uniqueIndex:idx_delivery_runtime_approval_release_stage_approver" json:"releaseId"`
	Release    *DeliveryRelease             `gorm:"foreignKey:ReleaseID" json:"release,omitempty"`
	Stage      DeliveryRuntimeApprovalStage `gorm:"type:varchar(40);not null;uniqueIndex:idx_delivery_runtime_approval_release_stage_approver" json:"stage"`
	ApproverID uint                         `gorm:"not null;index;uniqueIndex:idx_delivery_runtime_approval_release_stage_approver" json:"approverId"`
	Approver   *User                        `gorm:"foreignKey:ApproverID" json:"approver,omitempty"`
	Decision   DeliveryApprovalDecision     `gorm:"type:varchar(20);not null;default:'pending'" json:"decision"`
	Comment    string                       `gorm:"type:text" json:"comment"`
	DecidedAt  *time.Time                   `json:"decidedAt,omitempty"`
	CreatedAt  time.Time                    `json:"createdAt"`
	UpdatedAt  time.Time                    `json:"updatedAt"`
}

func (DeliveryRuntimeApproval) TableName() string { return "delivery_runtime_approvals" }

type DeliveryOperation struct {
	ID             uint                    `gorm:"primaryKey" json:"id"`
	ReleaseID      *uint                   `gorm:"index" json:"releaseId,omitempty"`
	Release        *DeliveryRelease        `gorm:"foreignKey:ReleaseID" json:"release,omitempty"`
	AppID          uint                    `gorm:"not null;index" json:"appId"`
	App            *DeliveryApp            `gorm:"foreignKey:AppID" json:"app,omitempty"`
	Action         DeliveryOperationAction `gorm:"type:varchar(40);not null" json:"action"`
	Status         DeliveryOperationStatus `gorm:"type:varchar(20);not null;default:'pending'" json:"status"`
	OperatorID     uint                    `gorm:"not null;index" json:"operatorId"`
	Operator       *User                   `gorm:"foreignKey:OperatorID" json:"operator,omitempty"`
	ArgoCDRevision string                  `gorm:"type:varchar(100)" json:"argocdRevision"`
	RequestPayload string                  `gorm:"type:longtext" json:"requestPayload"`
	ResultPayload  string                  `gorm:"type:longtext" json:"resultPayload"`
	Message        string                  `gorm:"type:text" json:"message"`
	CreatedAt      time.Time               `json:"createdAt"`
	UpdatedAt      time.Time               `json:"updatedAt"`
}

func (DeliveryOperation) TableName() string { return "delivery_operations" }
