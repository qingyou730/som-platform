package services

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"net/url"
	"sort"
	"strings"
	"time"

	"som-platform/config"
	"som-platform/models"
	"som-platform/pkg/argocd"
	"som-platform/pkg/crypto"
	"som-platform/pkg/gitlab"

	"gopkg.in/yaml.v3"
	"gorm.io/gorm"
)

const imageTagDirectivePrefix = "# som-set-image-tag:"

type DeliveryService struct {
	db     *gorm.DB
	gitlab config.GitLabConfig
	argocd config.ArgoCDConfig
	aesKey string
}

func NewDeliveryService(db *gorm.DB, gitlabCfg config.GitLabConfig, argocdCfg config.ArgoCDConfig, aesKey string) *DeliveryService {
	return &DeliveryService{db: db, gitlab: gitlabCfg, argocd: argocdCfg, aesKey: aesKey}
}

func (s *DeliveryService) ListGitProviders() ([]models.DeliveryGitProvider, error) {
	var providers []models.DeliveryGitProvider
	err := s.db.Order("is_default DESC, created_at DESC").Find(&providers).Error
	for i := range providers {
		providers[i].TokenSet = strings.TrimSpace(providers[i].Token) != ""
	}
	return providers, err
}

func (s *DeliveryService) CreateGitProvider(provider *models.DeliveryGitProvider, token string) error {
	if strings.TrimSpace(token) != "" {
		encrypted, err := s.encryptSecret(token)
		if err != nil {
			return err
		}
		provider.Token = encrypted
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := purgeDeletedGitProviderByName(tx, provider.Name); err != nil {
			return err
		}
		if provider.IsDefault {
			if err := tx.Model(&models.DeliveryGitProvider{}).Where("1 = 1").Update("is_default", false).Error; err != nil {
				return err
			}
		}
		if err := tx.Create(provider).Error; err != nil {
			return err
		}
		if provider.IsDefault {
			return syncDefaultGitProviderSetting(tx, &provider.ID)
		}
		return nil
	})
}

func (s *DeliveryService) UpdateGitProvider(id uint, updates map[string]interface{}, token string) error {
	if strings.TrimSpace(token) != "" {
		encrypted, err := s.encryptSecret(token)
		if err != nil {
			return err
		}
		updates["token"] = encrypted
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if isDefault, ok := updates["is_default"].(bool); ok && isDefault {
			if err := tx.Model(&models.DeliveryGitProvider{}).Where("id <> ?", id).Update("is_default", false).Error; err != nil {
				return err
			}
			if err := syncDefaultGitProviderSetting(tx, &id); err != nil {
				return err
			}
		} else if ok {
			if err := clearDefaultGitProviderSettingIfMatch(tx, id); err != nil {
				return err
			}
		}
		return tx.Model(&models.DeliveryGitProvider{}).Where("id = ?", id).Updates(updates).Error
	})
}

func (s *DeliveryService) DeleteGitProvider(id uint) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := clearDefaultGitProviderSettingIfMatch(tx, id); err != nil {
			return err
		}
		return tx.Unscoped().Delete(&models.DeliveryGitProvider{}, id).Error
	})
}

func (s *DeliveryService) ListArgoCDInstances() ([]models.DeliveryArgoCDInstance, error) {
	var instances []models.DeliveryArgoCDInstance
	err := s.db.Order("is_default DESC, created_at DESC").Find(&instances).Error
	for i := range instances {
		instances[i].TokenSet = strings.TrimSpace(instances[i].Token) != ""
	}
	return instances, err
}

func (s *DeliveryService) CreateArgoCDInstance(instance *models.DeliveryArgoCDInstance, token string) error {
	if strings.TrimSpace(token) != "" {
		encrypted, err := s.encryptSecret(token)
		if err != nil {
			return err
		}
		instance.Token = encrypted
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := purgeDeletedArgoCDInstanceByName(tx, instance.Name); err != nil {
			return err
		}
		if instance.IsDefault {
			if err := tx.Model(&models.DeliveryArgoCDInstance{}).Where("1 = 1").Update("is_default", false).Error; err != nil {
				return err
			}
		}
		if err := tx.Create(instance).Error; err != nil {
			return err
		}
		if instance.IsDefault {
			return syncDefaultArgoCDInstanceSetting(tx, &instance.ID)
		}
		return nil
	})
}

func (s *DeliveryService) UpdateArgoCDInstance(id uint, updates map[string]interface{}, token string) error {
	if strings.TrimSpace(token) != "" {
		encrypted, err := s.encryptSecret(token)
		if err != nil {
			return err
		}
		updates["token"] = encrypted
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if isDefault, ok := updates["is_default"].(bool); ok && isDefault {
			if err := tx.Model(&models.DeliveryArgoCDInstance{}).Where("id <> ?", id).Update("is_default", false).Error; err != nil {
				return err
			}
			if err := syncDefaultArgoCDInstanceSetting(tx, &id); err != nil {
				return err
			}
		} else if ok {
			if err := clearDefaultArgoCDInstanceSettingIfMatch(tx, id); err != nil {
				return err
			}
		}
		return tx.Model(&models.DeliveryArgoCDInstance{}).Where("id = ?", id).Updates(updates).Error
	})
}

func (s *DeliveryService) DeleteArgoCDInstance(id uint) error {
	var count int64
	if err := s.db.Model(&models.DeliveryEnvironment{}).Where("argocd_instance_id = ?", id).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return errors.New("argocd instance is referenced by environments")
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := clearDefaultArgoCDInstanceSettingIfMatch(tx, id); err != nil {
			return err
		}
		return tx.Unscoped().Delete(&models.DeliveryArgoCDInstance{}, id).Error
	})
}

func purgeDeletedGitProviderByName(tx *gorm.DB, name string) error {
	return tx.Unscoped().
		Where("name = ? AND deleted_at IS NOT NULL", name).
		Delete(&models.DeliveryGitProvider{}).Error
}

func purgeDeletedArgoCDInstanceByName(tx *gorm.DB, name string) error {
	return tx.Unscoped().
		Where("name = ? AND deleted_at IS NOT NULL", name).
		Delete(&models.DeliveryArgoCDInstance{}).Error
}

func purgeDeletedProjectByCode(tx *gorm.DB, code string) error {
	return tx.Unscoped().
		Where("code = ? AND deleted_at IS NOT NULL", code).
		Delete(&models.DeliveryProject{}).Error
}

func purgeDeletedEnvironmentByProjectAndName(tx *gorm.DB, projectID uint, name string) error {
	return tx.Unscoped().
		Where("project_id = ? AND name = ? AND deleted_at IS NOT NULL", projectID, name).
		Delete(&models.DeliveryEnvironment{}).Error
}

func purgeDeletedClusterByProjectAndName(tx *gorm.DB, projectID uint, name string) error {
	return tx.Unscoped().
		Where("project_id = ? AND name = ? AND deleted_at IS NOT NULL", projectID, name).
		Delete(&models.DeliveryCluster{}).Error
}

func purgeDeletedTemplateByCode(tx *gorm.DB, code string) error {
	return tx.Unscoped().
		Where("code = ? AND deleted_at IS NOT NULL", code).
		Delete(&models.DeliveryTemplate{}).Error
}

func ensurePlatformSetting(tx *gorm.DB) error {
	var setting models.DeliveryPlatformSetting
	err := tx.First(&setting, 1).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		setting = models.DeliveryPlatformSetting{ID: 1, UATRequiredApprovals: 1, ProdRequiredApprovals: 2, AllowUATSelfApprove: true}
		return tx.Create(&setting).Error
	}
	return err
}

func syncDefaultGitProviderSetting(tx *gorm.DB, id *uint) error {
	if err := ensurePlatformSetting(tx); err != nil {
		return err
	}
	return tx.Model(&models.DeliveryPlatformSetting{}).Where("id = ?", 1).Update("default_git_provider_id", id).Error
}

func clearDefaultGitProviderSettingIfMatch(tx *gorm.DB, id uint) error {
	if err := ensurePlatformSetting(tx); err != nil {
		return err
	}
	return tx.Model(&models.DeliveryPlatformSetting{}).
		Where("id = ? AND default_git_provider_id = ?", 1, id).
		Update("default_git_provider_id", nil).Error
}

func syncDefaultArgoCDInstanceSetting(tx *gorm.DB, id *uint) error {
	if err := ensurePlatformSetting(tx); err != nil {
		return err
	}
	return tx.Model(&models.DeliveryPlatformSetting{}).Where("id = ?", 1).Update("default_argo_cd_instance_id", id).Error
}

func clearDefaultArgoCDInstanceSettingIfMatch(tx *gorm.DB, id uint) error {
	if err := ensurePlatformSetting(tx); err != nil {
		return err
	}
	return tx.Model(&models.DeliveryPlatformSetting{}).
		Where("id = ? AND default_argo_cd_instance_id = ?", 1, id).
		Update("default_argo_cd_instance_id", nil).Error
}

func (s *DeliveryService) CheckArgoCDInstance(ctx context.Context, id uint) (*models.DeliveryArgoCDInstance, error) {
	cfg, instance, err := s.resolveArgoCDConfigByID(id)
	if err != nil {
		return nil, err
	}
	client := argocd.NewClientWithOptions(cfg.BaseURL, cfg.Token, cfg.InsecureSkipTLSVerify)
	now := time.Now()
	updates := map[string]interface{}{
		"last_checked_at": now,
	}

	version, err := client.GetVersion(ctx)
	if err == nil {
		message := "argocd api reachable"
		if version.Version != "" {
			message += ", version " + version.Version
		}
		if appErr := client.CheckApplicationsAccess(ctx); appErr != nil {
			switch {
			case strings.Contains(appErr.Error(), "status=401"):
				updates["last_check_status"] = "error"
				updates["last_check_message"] = message + ", token unauthorized: " + appErr.Error()
			case strings.Contains(appErr.Error(), "status=403"):
				updates["last_check_status"] = "warning"
				updates["last_check_message"] = message + ", token lacks applications list permission: " + appErr.Error()
			default:
				updates["last_check_status"] = "warning"
				updates["last_check_message"] = message + ", application permission probe failed: " + appErr.Error()
			}
		} else {
			updates["last_check_status"] = "ready"
			updates["last_check_message"] = message + ", application permission ok"
		}
	} else {
		updates["last_check_status"] = "error"
		updates["last_check_message"] = err.Error()
	}
	if err := s.db.Model(&models.DeliveryArgoCDInstance{}).Where("id = ?", id).Updates(updates).Error; err != nil {
		return nil, err
	}
	if err := s.db.First(instance, id).Error; err != nil {
		return nil, err
	}
	instance.TokenSet = strings.TrimSpace(instance.Token) != ""
	return instance, nil
}

func (s *DeliveryService) GetPlatformSetting() (*models.DeliveryPlatformSetting, error) {
	var setting models.DeliveryPlatformSetting
	err := s.db.Preload("DefaultGitProvider").Preload("DefaultArgoCDInstance").First(&setting, 1).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		setting = models.DeliveryPlatformSetting{ID: 1, UATRequiredApprovals: 1, ProdRequiredApprovals: 2, AllowUATSelfApprove: true}
		if err := s.db.Create(&setting).Error; err != nil {
			return nil, err
		}
		return &setting, nil
	}
	if err != nil {
		return nil, err
	}
	if setting.DefaultGitProvider != nil {
		setting.DefaultGitProvider.TokenSet = strings.TrimSpace(setting.DefaultGitProvider.Token) != ""
	}
	if setting.DefaultArgoCDInstance != nil {
		setting.DefaultArgoCDInstance.TokenSet = strings.TrimSpace(setting.DefaultArgoCDInstance.Token) != ""
	}
	return &setting, nil
}

func (s *DeliveryService) UpdatePlatformSetting(updates map[string]interface{}) error {
	if _, err := s.GetPlatformSetting(); err != nil {
		return err
	}
	return s.db.Model(&models.DeliveryPlatformSetting{}).Where("id = ?", 1).Updates(updates).Error
}

func (s *DeliveryService) encryptSecret(value string) (string, error) {
	if strings.TrimSpace(value) == "" {
		return "", nil
	}
	if strings.TrimSpace(s.aesKey) == "" {
		return "", errors.New("AES key is empty - check config.yaml security.aesKey")
	}
	encrypted, err := crypto.Encrypt([]byte(value), s.aesKey)
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(encrypted), nil
}

func (s *DeliveryService) decryptSecret(value string) (string, error) {
	if strings.TrimSpace(value) == "" {
		return "", nil
	}
	if strings.TrimSpace(s.aesKey) == "" {
		return "", errors.New("AES key is empty - check config.yaml security.aesKey")
	}
	raw, err := base64.StdEncoding.DecodeString(value)
	if err != nil {
		return "", err
	}
	decrypted, err := crypto.Decrypt(raw, s.aesKey)
	if err != nil {
		return "", err
	}
	return string(decrypted), nil
}

func (s *DeliveryService) resolveGitLabConfig() (config.GitLabConfig, error) {
	var provider models.DeliveryGitProvider
	if setting, err := s.GetPlatformSetting(); err == nil && setting.DefaultGitProviderID != nil && *setting.DefaultGitProviderID > 0 {
		err := s.db.Where("enabled = ?", true).First(&provider, *setting.DefaultGitProviderID).Error
		if err == nil {
			token, err := s.decryptSecret(provider.Token)
			if err != nil {
				return config.GitLabConfig{}, err
			}
			return config.GitLabConfig{BaseURL: provider.BaseURL, Token: token}, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return config.GitLabConfig{}, err
		}
	}
	err := s.db.Where("enabled = ? AND is_default = ?", true, true).First(&provider).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = s.db.Where("enabled = ?", true).Order("created_at ASC").First(&provider).Error
	}
	if err == nil {
		token, err := s.decryptSecret(provider.Token)
		if err != nil {
			return config.GitLabConfig{}, err
		}
		return config.GitLabConfig{BaseURL: provider.BaseURL, Token: token}, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return config.GitLabConfig{}, err
	}
	return s.gitlab, nil
}

func (s *DeliveryService) gitLabClient() (*gitlab.Client, error) {
	cfg, err := s.resolveGitLabConfig()
	if err != nil {
		return nil, err
	}
	return gitlab.NewClient(cfg.BaseURL, cfg.Token), nil
}

func (s *DeliveryService) resolveArgoCDConfigByID(id uint) (config.ArgoCDConfig, *models.DeliveryArgoCDInstance, error) {
	var instance models.DeliveryArgoCDInstance
	if err := s.db.First(&instance, id).Error; err != nil {
		return config.ArgoCDConfig{}, nil, err
	}
	token, err := s.decryptSecret(instance.Token)
	if err != nil {
		return config.ArgoCDConfig{}, nil, err
	}
	return config.ArgoCDConfig{BaseURL: instance.BaseURL, Token: token, InsecureSkipTLSVerify: instance.InsecureSkipTLS}, &instance, nil
}

func (s *DeliveryService) resolveArgoCDConfigForEnvironment(env *models.DeliveryEnvironment) (config.ArgoCDConfig, error) {
	if env != nil && env.ArgoCDInstanceID != nil && *env.ArgoCDInstanceID > 0 {
		cfg, _, err := s.resolveArgoCDConfigByID(*env.ArgoCDInstanceID)
		return cfg, err
	}
	var instance models.DeliveryArgoCDInstance
	if setting, err := s.GetPlatformSetting(); err == nil && setting.DefaultArgoCDInstanceID != nil && *setting.DefaultArgoCDInstanceID > 0 {
		err := s.db.Where("enabled = ?", true).First(&instance, *setting.DefaultArgoCDInstanceID).Error
		if err == nil {
			token, err := s.decryptSecret(instance.Token)
			if err != nil {
				return config.ArgoCDConfig{}, err
			}
			return config.ArgoCDConfig{BaseURL: instance.BaseURL, Token: token, InsecureSkipTLSVerify: instance.InsecureSkipTLS}, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return config.ArgoCDConfig{}, err
		}
	}
	err := s.db.Where("enabled = ? AND is_default = ?", true, true).First(&instance).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = s.db.Where("enabled = ?", true).Order("created_at ASC").First(&instance).Error
	}
	if err == nil {
		token, err := s.decryptSecret(instance.Token)
		if err != nil {
			return config.ArgoCDConfig{}, err
		}
		return config.ArgoCDConfig{BaseURL: instance.BaseURL, Token: token, InsecureSkipTLSVerify: instance.InsecureSkipTLS}, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return config.ArgoCDConfig{}, err
	}
	return s.argocd, nil
}

func (s *DeliveryService) argoCDClientForEnvironment(env *models.DeliveryEnvironment) (*argocd.Client, config.ArgoCDConfig, error) {
	cfg, err := s.resolveArgoCDConfigForEnvironment(env)
	if err != nil {
		return nil, config.ArgoCDConfig{}, err
	}
	return argocd.NewClientWithOptions(cfg.BaseURL, cfg.Token, cfg.InsecureSkipTLSVerify), cfg, nil
}

func (s *DeliveryService) argoCDClientForCluster(cluster *models.DeliveryCluster) (*argocd.Client, config.ArgoCDConfig, error) {
	if cluster != nil && cluster.ArgoCDInstanceID != nil && *cluster.ArgoCDInstanceID > 0 {
		cfg, _, err := s.resolveArgoCDConfigByID(*cluster.ArgoCDInstanceID)
		if err != nil {
			return nil, config.ArgoCDConfig{}, err
		}
		return argocd.NewClientWithOptions(cfg.BaseURL, cfg.Token, cfg.InsecureSkipTLSVerify), cfg, nil
	}
	client, cfg, err := s.argoCDClientForEnvironment(nil)
	return client, cfg, err
}

func (s *DeliveryService) ListProjects() ([]models.DeliveryProject, error) {
	var projects []models.DeliveryProject
	err := s.db.Order("created_at DESC").Find(&projects).Error
	return projects, err
}

func (s *DeliveryService) GetProject(id uint) (*models.DeliveryProject, error) {
	var project models.DeliveryProject
	if err := s.db.First(&project, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("delivery project not found")
		}
		return nil, err
	}
	return &project, nil
}

func (s *DeliveryService) CreateProject(project *models.DeliveryProject) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := purgeDeletedProjectByCode(tx, project.Code); err != nil {
			return err
		}
		return tx.Create(project).Error
	})
}

func (s *DeliveryService) UpdateProject(id uint, updates map[string]interface{}) error {
	return s.db.Model(&models.DeliveryProject{}).Where("id = ?", id).Updates(updates).Error
}

type ProjectValidationResult struct {
	ProjectID    uint     `json:"projectId"`
	Valid        bool     `json:"valid"`
	Initialized  bool     `json:"initialized"`
	Branch       string   `json:"branch"`
	CanPush      bool     `json:"canPush"`
	Protected    bool     `json:"protected"`
	CommitID     string   `json:"commitId"`
	MissingFiles []string `json:"missingFiles"`
	Message      string   `json:"message"`
}

func (s *DeliveryService) ValidateProject(ctx context.Context, projectID uint) (*ProjectValidationResult, error) {
	project, err := s.GetProject(projectID)
	if err != nil {
		return nil, err
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(project.GitRepoURL)
	if err != nil {
		return nil, err
	}
	branchName := firstNonEmpty(project.DefaultBranch, "main")
	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	branch, err := client.GetBranch(ctx, projectPath, branchName)
	if err != nil {
		return &ProjectValidationResult{
			ProjectID: project.ID,
			Valid:     false,
			Branch:    branchName,
			Message:   fmt.Sprintf("GitLab 仓库或分支校验失败：%v", err),
		}, nil
	}
	requiredFiles := []string{
		"argocd/projects/.gitkeep",
		"argocd/applications/.gitkeep",
		"clusters/.gitkeep",
		"apps/.gitkeep",
	}
	missing := []string{}
	for _, file := range requiredFiles {
		if _, err := client.GetRepositoryFileRaw(ctx, projectPath, file, branchName); err != nil {
			missing = append(missing, file)
		}
	}
	initialized := len(missing) == 0
	if initialized && project.BootstrapStatus != models.DeliveryProjectBootstrapMerged {
		now := time.Now()
		_ = s.db.Model(&models.DeliveryProject{}).Where("id = ?", project.ID).Updates(map[string]interface{}{
			"bootstrap_status": models.DeliveryProjectBootstrapMerged,
			"bootstrap_commit": branch.Commit.ID,
			"bootstrapped_at":  &now,
		}).Error
	}
	message := "项目仓库校验通过"
	if !initialized {
		message = fmt.Sprintf("仓库可访问，但缺少 %d 个初始化占位文件，可执行初始化预览后创建。", len(missing))
	}
	return &ProjectValidationResult{
		ProjectID:    project.ID,
		Valid:        true,
		Initialized:  initialized,
		Branch:       branch.Name,
		CanPush:      branch.CanPush,
		Protected:    branch.Protected,
		CommitID:     branch.Commit.ID,
		MissingFiles: missing,
		Message:      message,
	}, nil
}

func (s *DeliveryService) PreviewProjectBootstrap(projectID uint) (*DeliveryPreview, error) {
	project, err := s.GetProject(projectID)
	if err != nil {
		return nil, err
	}
	files := []DeliveryPreviewFile{
		{Path: "argocd/projects/.gitkeep", Action: "create", Language: "text", After: "# keep\n", Diff: "初始化 Argo CD Project 目录。"},
		{Path: "argocd/applications/.gitkeep", Action: "create", Language: "text", After: "# keep\n", Diff: "初始化 Root Application 目录。"},
		{Path: "clusters/.gitkeep", Action: "create", Language: "text", After: "# keep\n", Diff: "初始化环境目录入口。"},
		{Path: "apps/.gitkeep", Action: "create", Language: "text", After: "# keep\n", Diff: "初始化服务 values 目录入口。"},
	}
	return &DeliveryPreview{
		Title:   fmt.Sprintf("项目 %s GitOps 仓库初始化预览", project.Name),
		Summary: "展示项目 GitOps 仓库建议具备的基础目录结构。当前版本提供预览和校验，实际写入可通过后续初始化 MR 流程接入。",
		Files:   files,
		References: []DeliveryPreviewItem{
			{Type: "git-repository", Name: project.GitRepoURL, Description: "业务项目 GitOps 仓库。"},
			{Type: "branch", Name: project.DefaultBranch, Description: "初始化文件建议写入项目默认分支。"},
		},
		Warnings: []string{"该预览不会直接写入仓库，仅用于确认项目 GitOps 目录规范。"},
		Metadata: map[string]interface{}{
			"projectCode":   project.Code,
			"defaultBranch": project.DefaultBranch,
		},
	}, nil
}

func (s *DeliveryService) BootstrapProject(ctx context.Context, projectID uint) (*BootstrapEnvironmentResult, error) {
	project, err := s.GetProject(projectID)
	if err != nil {
		return nil, err
	}
	if project.Status != models.DeliveryProjectStatusActive {
		return nil, fmt.Errorf("项目当前状态为 %s，不能初始化", project.Status)
	}
	if project.BootstrapStatus != "" && project.BootstrapStatus != models.DeliveryProjectBootstrapPending {
		return nil, fmt.Errorf("项目初始化已经开始，当前初始化状态：%s", project.BootstrapStatus)
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(project.GitRepoURL)
	if err != nil {
		return nil, err
	}
	targetBranch := firstNonEmpty(project.DefaultBranch, "main")
	sourceBranch := fmt.Sprintf("som-bootstrap-%s-%d", project.Code, time.Now().Unix())
	changes := []models.DeliveryReleaseChange{
		{FilePath: "argocd/projects/.gitkeep", AfterYAML: "# keep\n", Diff: "初始化 Argo CD Project 目录。"},
		{FilePath: "argocd/applications/.gitkeep", AfterYAML: "# keep\n", Diff: "初始化 Root Application 目录。"},
		{FilePath: "clusters/.gitkeep", AfterYAML: "# keep\n", Diff: "初始化环境目录入口。"},
		{FilePath: "apps/.gitkeep", AfterYAML: "# keep\n", Diff: "初始化服务 values 目录入口。"},
	}
	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	validation, err := s.ValidateProject(ctx, projectID)
	if err != nil {
		return nil, err
	}
	if !validation.Valid {
		return nil, errors.New(validation.Message)
	}
	if validation.Initialized {
		return nil, fmt.Errorf("项目 GitOps 仓库已经初始化，不能重复创建初始化 MR")
	}
	actions, err := s.buildGitLabCommitActions(ctx, client, projectPath, targetBranch, changes)
	if err != nil {
		return nil, err
	}
	commit, err := client.CreateCommit(ctx, projectPath, gitlab.CreateCommitRequest{
		Branch:        sourceBranch,
		StartBranch:   targetBranch,
		CommitMessage: fmt.Sprintf("chore: bootstrap gitops project %s", project.Code),
		Actions:       actions,
	})
	if err != nil {
		return nil, err
	}
	mr, err := client.CreateMergeRequest(ctx, projectPath, gitlab.CreateMergeRequestRequest{
		SourceBranch:       sourceBranch,
		TargetBranch:       targetBranch,
		Title:              fmt.Sprintf("Bootstrap GitOps project %s", project.Name),
		Description:        "由 SOM-Platform GitOps发布模块创建项目基础目录结构。",
		RemoveSourceBranch: true,
	})
	if err != nil {
		return nil, err
	}
	files := make([]string, 0, len(changes))
	for _, change := range changes {
		files = append(files, change.FilePath)
	}
	now := time.Now()
	if err := s.db.Model(&models.DeliveryProject{}).Where("id = ?", project.ID).Updates(map[string]interface{}{
		"bootstrap_status":        models.DeliveryProjectBootstrapMRCreated,
		"bootstrap_mr_url":        mr.WebURL,
		"bootstrap_mr_iid":        fmt.Sprintf("%d", mr.IID),
		"bootstrap_source_branch": sourceBranch,
		"bootstrap_target_branch": targetBranch,
		"bootstrap_commit":        commit.ID,
		"bootstrapped_at":         &now,
	}).Error; err != nil {
		return nil, err
	}
	return &BootstrapEnvironmentResult{
		MRURL:        mr.WebURL,
		MRIID:        fmt.Sprintf("%d", mr.IID),
		SourceBranch: sourceBranch,
		TargetBranch: targetBranch,
		Files:        files,
	}, nil
}

type ProjectAssociationCounts struct {
	Environments int64 `json:"environments"`
	Clusters     int64 `json:"clusters"`
	Apps         int64 `json:"apps"`
	Releases     int64 `json:"releases"`
	Approvals    int64 `json:"approvals"`
	Operations   int64 `json:"operations"`
}

func (c ProjectAssociationCounts) Total() int64 {
	return c.Environments + c.Clusters + c.Apps + c.Releases + c.Approvals + c.Operations
}

func (s *DeliveryService) GetProjectAssociationCounts(projectID uint) (ProjectAssociationCounts, error) {
	var counts ProjectAssociationCounts
	if err := s.db.Model(&models.DeliveryEnvironment{}).Where("project_id = ?", projectID).Count(&counts.Environments).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryCluster{}).Where("project_id = ?", projectID).Count(&counts.Clusters).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryApp{}).Where("project_id = ?", projectID).Count(&counts.Apps).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryRelease{}).
		Joins("JOIN delivery_apps ON delivery_apps.id = delivery_releases.app_id").
		Where("delivery_apps.project_id = ?", projectID).
		Count(&counts.Releases).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryApproval{}).
		Joins("JOIN delivery_releases ON delivery_releases.id = delivery_approvals.release_id").
		Joins("JOIN delivery_apps ON delivery_apps.id = delivery_releases.app_id").
		Where("delivery_apps.project_id = ?", projectID).
		Count(&counts.Approvals).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryOperation{}).
		Joins("JOIN delivery_apps ON delivery_apps.id = delivery_operations.app_id").
		Where("delivery_apps.project_id = ?", projectID).
		Count(&counts.Operations).Error; err != nil {
		return counts, err
	}
	return counts, nil
}

func (s *DeliveryService) DeleteProject(id uint) error {
	if _, err := s.GetProject(id); err != nil {
		return err
	}
	counts, err := s.GetProjectAssociationCounts(id)
	if err != nil {
		return err
	}
	if counts.Total() > 0 {
		return fmt.Errorf("项目存在关联数据，无法删除：环境 %d、集群 %d、服务实例 %d、发布单 %d、审批 %d、操作记录 %d",
			counts.Environments, counts.Clusters, counts.Apps, counts.Releases, counts.Approvals, counts.Operations)
	}
	return s.db.Unscoped().Delete(&models.DeliveryProject{}, id).Error
}

func (s *DeliveryService) ensureProjectActive(projectID uint) error {
	project, err := s.GetProject(projectID)
	if err != nil {
		return err
	}
	if project.Status != models.DeliveryProjectStatusActive {
		return fmt.Errorf("项目当前状态为 %s，不能继续创建交付资源", project.Status)
	}
	return nil
}

func (s *DeliveryService) ListEnvironments(projectID uint) ([]models.DeliveryEnvironment, error) {
	var envs []models.DeliveryEnvironment
	query := s.db.Preload("Project").Preload("ApprovalPolicy").Preload("ArgoCDInstance").Order("created_at DESC")
	if projectID > 0 {
		query = query.Where("project_id = ?", projectID)
	}
	err := query.Find(&envs).Error
	return envs, err
}

func (s *DeliveryService) GetEnvironment(id uint) (*models.DeliveryEnvironment, error) {
	var env models.DeliveryEnvironment
	if err := s.db.Preload("Project").Preload("ApprovalPolicy").Preload("ArgoCDInstance").First(&env, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("delivery environment not found")
		}
		return nil, err
	}
	return &env, nil
}

func (s *DeliveryService) CreateEnvironment(env *models.DeliveryEnvironment) error {
	if err := s.ensureProjectActive(env.ProjectID); err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := purgeDeletedEnvironmentByProjectAndName(tx, env.ProjectID, env.Name); err != nil {
			return err
		}
		return tx.Create(env).Error
	})
}

type EnvironmentAssociationCounts struct {
	Apps       int64 `json:"apps"`
	Releases   int64 `json:"releases"`
	Approvals  int64 `json:"approvals"`
	Operations int64 `json:"operations"`
}

func (c EnvironmentAssociationCounts) Total() int64 {
	return c.Apps + c.Releases + c.Approvals + c.Operations
}

func (s *DeliveryService) GetEnvironmentAssociationCounts(environmentID uint) (EnvironmentAssociationCounts, error) {
	var counts EnvironmentAssociationCounts
	if err := s.db.Model(&models.DeliveryApp{}).Where("environment_id = ?", environmentID).Count(&counts.Apps).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryRelease{}).Where("environment_id = ?", environmentID).Count(&counts.Releases).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryApproval{}).
		Joins("JOIN delivery_releases ON delivery_releases.id = delivery_approvals.release_id").
		Where("delivery_releases.environment_id = ?", environmentID).
		Count(&counts.Approvals).Error; err != nil {
		return counts, err
	}
	if err := s.db.Model(&models.DeliveryOperation{}).
		Joins("JOIN delivery_apps ON delivery_apps.id = delivery_operations.app_id").
		Where("delivery_apps.environment_id = ?", environmentID).
		Count(&counts.Operations).Error; err != nil {
		return counts, err
	}
	return counts, nil
}

func (s *DeliveryService) DeleteEnvironment(id uint) error {
	env, err := s.GetEnvironment(id)
	if err != nil {
		return err
	}
	if environmentBootstrapStatus(env) != models.DeliveryEnvironmentBootstrapPending {
		return fmt.Errorf("环境已初始化或正在初始化，无法直接删除：当前初始化状态 %s", environmentBootstrapStatus(env))
	}
	counts, err := s.GetEnvironmentAssociationCounts(id)
	if err != nil {
		return err
	}
	if counts.Total() > 0 {
		return fmt.Errorf("环境存在关联数据，无法删除：服务实例 %d、发布单 %d、审批 %d、操作记录 %d",
			counts.Apps, counts.Releases, counts.Approvals, counts.Operations)
	}
	return s.db.Unscoped().Delete(&models.DeliveryEnvironment{}, id).Error
}

type BootstrapEnvironmentOptions struct {
	SourceBranch string
	TargetBranch string
	Title        string
}

type DecommissionEnvironmentOptions struct {
	SourceBranch string
	TargetBranch string
	Title        string
	Description  string
}

type BootstrapEnvironmentResult struct {
	MRURL        string   `json:"mrUrl"`
	MRIID        string   `json:"mrIid"`
	SourceBranch string   `json:"sourceBranch"`
	TargetBranch string   `json:"targetBranch"`
	Files        []string `json:"files"`
}

type DecommissionEnvironmentResult struct {
	MRURL        string   `json:"mrUrl"`
	MRIID        string   `json:"mrIid"`
	SourceBranch string   `json:"sourceBranch"`
	TargetBranch string   `json:"targetBranch"`
	Files        []string `json:"files"`
}

type DeliveryPreview struct {
	Title      string                 `json:"title"`
	Summary    string                 `json:"summary"`
	Files      []DeliveryPreviewFile  `json:"files"`
	References []DeliveryPreviewItem  `json:"references"`
	Impacts    []DeliveryPreviewItem  `json:"impacts"`
	Warnings   []string               `json:"warnings"`
	Metadata   map[string]interface{} `json:"metadata"`
}

type DeliveryPreviewFile struct {
	Path     string `json:"path"`
	Action   string `json:"action"`
	Language string `json:"language"`
	Before   string `json:"before"`
	After    string `json:"after"`
	Diff     string `json:"diff"`
}

type DeliveryPreviewItem struct {
	Type        string `json:"type"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

func (s *DeliveryService) PreviewProject(projectID uint) (*DeliveryPreview, error) {
	project, err := s.GetProject(projectID)
	if err != nil {
		return nil, err
	}
	envs, err := s.ListEnvironments(projectID)
	if err != nil {
		return nil, err
	}
	apps, err := s.ListApps(projectID, 0)
	if err != nil {
		return nil, err
	}
	impacts := []DeliveryPreviewItem{
		{Type: "git-repository", Name: project.GitRepoURL, Description: "项目 GitOps 仓库，环境初始化、服务接入和发布单会向该仓库提交文件变更。"},
		{Type: "branch", Name: project.DefaultBranch, Description: "项目默认分支，未显式指定目标分支时作为默认目标。"},
	}
	for _, env := range envs {
		impacts = append(impacts, DeliveryPreviewItem{Type: "environment", Name: env.Name, Description: fmt.Sprintf("环境分支 %s，Argo CD Project %s。", env.GitBranch, env.ArgoCDProject)})
	}
	for _, app := range apps {
		impacts = append(impacts, DeliveryPreviewItem{Type: "service", Name: app.ServiceName, Description: fmt.Sprintf("服务 values 文件 %s，Application 文件 %s。", app.ValuesPath, app.ApplicationPath)})
	}
	return &DeliveryPreview{
		Title:   fmt.Sprintf("项目 %s 影响范围", project.Name),
		Summary: fmt.Sprintf("项目 %s 当前关联 %d 个环境、%d 个服务实例。", project.Name, len(envs), len(apps)),
		Impacts: impacts,
		Metadata: map[string]interface{}{
			"projectCode":   project.Code,
			"defaultBranch": project.DefaultBranch,
			"ownerTeam":     project.OwnerTeam,
		},
	}, nil
}

func (s *DeliveryService) PreviewEnvironmentBootstrap(environmentID uint) (*DeliveryPreview, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	changes, err := s.buildEnvironmentBootstrapChanges(env)
	if err != nil {
		return nil, err
	}
	files := previewFilesFromChanges(changes, "create")
	return &DeliveryPreview{
		Title:   fmt.Sprintf("初始化环境 %s", env.Name),
		Summary: fmt.Sprintf("将生成 %d 个 GitOps 初始化文件，并通过 MR 合入 %s 分支。", len(files), env.GitBranch),
		Files:   files,
		Impacts: []DeliveryPreviewItem{
			{Type: "argocd-project", Name: env.ArgoCDProject, Description: "Argo CD AppProject，用于限制该环境可使用的仓库和目标集群。"},
			{Type: "root-application", Name: env.ArgoCDProject, Description: fmt.Sprintf("Root Application 管理 clusters/%s 下的子 Application。", env.Name)},
			{Type: "cluster", Name: env.ArgoCDClusterName, Description: fmt.Sprintf("业务资源目标集群，默认命名空间 %s。", env.Namespace)},
		},
		Metadata: map[string]interface{}{
			"repository": env.Project.GitRepoURL,
			"branch":     env.GitBranch,
			"namespace":  env.Namespace,
		},
	}, nil
}

func (s *DeliveryService) PreviewEnvironmentDecommission(environmentID uint) (*DeliveryPreview, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	changes, apps, err := s.buildEnvironmentDecommissionChanges(env)
	if err != nil {
		return nil, err
	}
	files := previewFilesFromChanges(changes, "delete")
	warnings := []string{
		"该预览只展示 GitOps 文件删除计划；创建 MR 后不会立即删除数据库环境记录。",
		"MR 合并后还需要刷新状态并触发 Argo CD sync/prune，才能真正删除集群资源。",
	}
	if len(apps) > 0 {
		warnings = append(warnings, fmt.Sprintf("该环境下有 %d 个服务实例，下线会影响这些服务。", len(apps)))
	}
	impacts := []DeliveryPreviewItem{
		{Type: "environment", Name: env.Name, Description: fmt.Sprintf("环境将进入 %s 状态。", models.DeliveryEnvironmentLifecycleDecommissioning)},
		{Type: "root-application", Name: env.ArgoCDProject, Description: "Root Application 文件会从 GitOps 仓库删除。"},
		{Type: "argocd-project", Name: env.ArgoCDProject, Description: "AppProject 文件会从 GitOps 仓库删除。"},
	}
	for _, app := range apps {
		impacts = append(impacts, DeliveryPreviewItem{Type: "service", Name: app.ServiceName, Description: fmt.Sprintf("删除 %s 和 %s。", app.ValuesPath, app.ApplicationPath)})
	}
	return &DeliveryPreview{
		Title:    fmt.Sprintf("下线环境 %s", env.Name),
		Summary:  fmt.Sprintf("将删除 %d 个 GitOps 文件，并通过 MR 合入 %s 分支。", len(files), env.GitBranch),
		Files:    files,
		Impacts:  impacts,
		Warnings: warnings,
		Metadata: map[string]interface{}{
			"repository": env.Project.GitRepoURL,
			"branch":     env.GitBranch,
			"namespace":  env.Namespace,
		},
	}, nil
}

func (s *DeliveryService) BootstrapEnvironment(ctx context.Context, environmentID uint, options BootstrapEnvironmentOptions) (*BootstrapEnvironmentResult, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	if environmentBootstrapStatus(env) != models.DeliveryEnvironmentBootstrapPending {
		return nil, fmt.Errorf("环境初始化已经开始，当前初始化状态：%s", environmentBootstrapStatus(env))
	}
	if environmentLifecycleStatus(env) != models.DeliveryEnvironmentLifecycleActive {
		return nil, fmt.Errorf("环境当前不是 active 状态，当前生命周期状态：%s", environmentLifecycleStatus(env))
	}
	if env.Project == nil {
		return nil, errors.New("delivery project not loaded")
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(env.Project.GitRepoURL)
	if err != nil {
		return nil, err
	}

	targetBranch := firstNonEmpty(options.TargetBranch, env.GitBranch, env.Project.DefaultBranch)
	if targetBranch == "" {
		return nil, errors.New("target branch is required")
	}
	sourceBranch := firstNonEmpty(options.SourceBranch, fmt.Sprintf("bootstrap/%s/%d", env.Name, time.Now().Unix()))

	changes, err := s.buildEnvironmentBootstrapChanges(env)
	if err != nil {
		return nil, err
	}

	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	actions, err := s.buildGitLabCommitActions(ctx, client, projectPath, targetBranch, changes)
	if err != nil {
		return nil, err
	}

	title := firstNonEmpty(options.Title, fmt.Sprintf("bootstrap %s environment", env.Name))
	commit, err := client.CreateCommit(ctx, projectPath, gitlab.CreateCommitRequest{
		Branch:        sourceBranch,
		StartBranch:   targetBranch,
		CommitMessage: fmt.Sprintf("delivery: %s", title),
		Actions:       actions,
	})
	if err != nil {
		return nil, err
	}
	mr, err := client.CreateMergeRequest(ctx, projectPath, gitlab.CreateMergeRequestRequest{
		SourceBranch:       sourceBranch,
		TargetBranch:       targetBranch,
		Title:              title,
		Description:        buildBootstrapMergeRequestDescription(env, changes, commit.ID),
		RemoveSourceBranch: true,
	})
	if err != nil {
		return nil, err
	}

	now := time.Now()
	if err := s.db.Model(&models.DeliveryEnvironment{}).Where("id = ?", env.ID).Updates(map[string]interface{}{
		"bootstrap_status":        models.DeliveryEnvironmentBootstrapMRCreated,
		"bootstrap_mr_url":        mr.WebURL,
		"bootstrap_mr_iid":        fmt.Sprintf("%d", mr.IID),
		"bootstrap_source_branch": sourceBranch,
		"bootstrap_target_branch": targetBranch,
		"bootstrap_commit":        commit.ID,
		"bootstrapped_at":         &now,
	}).Error; err != nil {
		return nil, err
	}

	files := make([]string, 0, len(changes))
	for _, change := range changes {
		files = append(files, change.FilePath)
	}
	return &BootstrapEnvironmentResult{
		MRURL:        mr.WebURL,
		MRIID:        fmt.Sprintf("%d", mr.IID),
		SourceBranch: sourceBranch,
		TargetBranch: targetBranch,
		Files:        files,
	}, nil
}

func (s *DeliveryService) RefreshEnvironmentBootstrapMergeRequest(ctx context.Context, environmentID uint) (*models.DeliveryEnvironment, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	if env.Project == nil {
		return nil, errors.New("delivery project not loaded")
	}
	if strings.TrimSpace(env.BootstrapMRIID) == "" {
		return nil, errors.New("environment has no bootstrap merge request")
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(env.Project.GitRepoURL)
	if err != nil {
		return nil, err
	}

	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	mr, err := client.GetMergeRequest(ctx, projectPath, env.BootstrapMRIID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}
	if mr.WebURL != "" {
		updates["bootstrap_mr_url"] = mr.WebURL
	}
	if mr.State == "merged" {
		now := time.Now()
		updates["bootstrap_status"] = models.DeliveryEnvironmentBootstrapMerged
		updates["bootstrapped_at"] = &now
	}
	if mr.State == "closed" {
		updates["bootstrap_status"] = models.DeliveryEnvironmentBootstrapFailed
	}
	if len(updates) > 0 {
		if err := s.db.Model(&models.DeliveryEnvironment{}).Where("id = ?", environmentID).Updates(updates).Error; err != nil {
			return nil, err
		}
	}
	return s.GetEnvironment(environmentID)
}

func (s *DeliveryService) SyncEnvironmentBootstrap(ctx context.Context, environmentID uint) (*models.DeliveryEnvironment, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	if environmentBootstrapStatus(env) != models.DeliveryEnvironmentBootstrapMerged {
		return nil, fmt.Errorf("environment bootstrap MR is not merged, current bootstrap status: %s", environmentBootstrapStatus(env))
	}
	argoCtx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	client, _, err := s.argoCDClientForEnvironment(env)
	if err != nil {
		return nil, err
	}
	if err := s.ensureEnvironmentArgoCDObjects(argoCtx, client, env); err != nil {
		return nil, err
	}
	if _, err := client.SyncApplication(argoCtx, env.ArgoCDProject, env.ArgoCDProject, argocd.SyncApplicationRequest{
		Prune:  false,
		DryRun: false,
	}); err != nil {
		return nil, err
	}
	now := time.Now()
	if err := s.db.Model(&models.DeliveryEnvironment{}).Where("id = ?", environmentID).Updates(map[string]interface{}{
		"bootstrap_status": models.DeliveryEnvironmentBootstrapSynced,
		"bootstrapped_at":  &now,
	}).Error; err != nil {
		return nil, err
	}
	return s.GetEnvironment(environmentID)
}

func (s *DeliveryService) ensureEnvironmentArgoCDObjects(ctx context.Context, client *argocd.Client, env *models.DeliveryEnvironment) error {
	if env == nil || env.Project == nil {
		return errors.New("delivery environment project is not loaded")
	}
	templates, err := s.ListTemplates()
	if err != nil {
		return err
	}
	if err := client.UpsertProject(ctx, buildAppProjectObject(env, templates)); err != nil {
		return fmt.Errorf("ensure argocd project %s failed: %w", env.ArgoCDProject, err)
	}
	if _, err := client.UpsertApplication(ctx, buildRootApplicationObject(env)); err != nil {
		return fmt.Errorf("ensure root application %s failed: %w", env.ArgoCDProject, err)
	}
	return nil
}

func (s *DeliveryService) DecommissionEnvironment(ctx context.Context, environmentID uint, options DecommissionEnvironmentOptions) (*DecommissionEnvironmentResult, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	if env.Project == nil {
		return nil, errors.New("delivery project not loaded")
	}
	if environmentBootstrapStatus(env) == models.DeliveryEnvironmentBootstrapPending {
		return nil, errors.New("环境还没有初始化，如需移除请直接删除环境")
	}
	if environmentLifecycleStatus(env) != models.DeliveryEnvironmentLifecycleActive {
		return nil, fmt.Errorf("环境当前不是 active 状态，当前生命周期状态：%s", environmentLifecycleStatus(env))
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(env.Project.GitRepoURL)
	if err != nil {
		return nil, err
	}
	targetBranch := firstNonEmpty(options.TargetBranch, env.GitBranch, env.Project.DefaultBranch)
	if targetBranch == "" {
		return nil, errors.New("target branch is required")
	}
	sourceBranch := firstNonEmpty(options.SourceBranch, fmt.Sprintf("decommission/%s/%d", env.Name, time.Now().Unix()))
	changes, _, err := s.buildEnvironmentDecommissionChanges(env)
	if err != nil {
		return nil, err
	}
	if len(changes) == 0 {
		return nil, errors.New("environment has no gitops files to decommission")
	}

	actions := make([]gitlab.CommitAction, 0, len(changes))
	for _, change := range changes {
		actions = append(actions, gitlab.CommitAction{Action: "delete", FilePath: change.FilePath})
	}

	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	title := firstNonEmpty(options.Title, fmt.Sprintf("decommission %s environment", env.Name))
	commit, err := client.CreateCommit(ctx, projectPath, gitlab.CreateCommitRequest{
		Branch:        sourceBranch,
		StartBranch:   targetBranch,
		CommitMessage: fmt.Sprintf("delivery: %s", title),
		Actions:       actions,
	})
	if err != nil {
		return nil, err
	}
	description := options.Description
	if description == "" {
		description = buildDecommissionMergeRequestDescription(env, changes, commit.ID)
	}
	mr, err := client.CreateMergeRequest(ctx, projectPath, gitlab.CreateMergeRequestRequest{
		SourceBranch:       sourceBranch,
		TargetBranch:       targetBranch,
		Title:              title,
		Description:        description,
		RemoveSourceBranch: true,
	})
	if err != nil {
		return nil, err
	}

	now := time.Now()
	if err := s.db.Model(&models.DeliveryEnvironment{}).Where("id = ?", env.ID).Updates(map[string]interface{}{
		"lifecycle_status":           models.DeliveryEnvironmentLifecycleDecommissioning,
		"decommission_mr_url":        mr.WebURL,
		"decommission_mr_iid":        fmt.Sprintf("%d", mr.IID),
		"decommission_source_branch": sourceBranch,
		"decommission_target_branch": targetBranch,
		"decommission_commit":        commit.ID,
		"decommissioned_at":          &now,
	}).Error; err != nil {
		return nil, err
	}

	files := make([]string, 0, len(changes))
	for _, change := range changes {
		files = append(files, change.FilePath)
	}
	return &DecommissionEnvironmentResult{
		MRURL:        mr.WebURL,
		MRIID:        fmt.Sprintf("%d", mr.IID),
		SourceBranch: sourceBranch,
		TargetBranch: targetBranch,
		Files:        files,
	}, nil
}

func (s *DeliveryService) RefreshEnvironmentDecommissionMergeRequest(ctx context.Context, environmentID uint) (*models.DeliveryEnvironment, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	if env.Project == nil {
		return nil, errors.New("delivery project not loaded")
	}
	if strings.TrimSpace(env.DecommissionMRIID) == "" {
		return nil, errors.New("environment has no decommission merge request")
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(env.Project.GitRepoURL)
	if err != nil {
		return nil, err
	}

	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	mr, err := client.GetMergeRequest(ctx, projectPath, env.DecommissionMRIID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}
	if mr.WebURL != "" {
		updates["decommission_mr_url"] = mr.WebURL
	}
	if mr.State == "merged" {
		updates["lifecycle_status"] = models.DeliveryEnvironmentLifecycleDecommissionMRMerged
	}
	if mr.State == "closed" {
		updates["lifecycle_status"] = models.DeliveryEnvironmentLifecycleActive
	}
	if len(updates) > 0 {
		if err := s.db.Model(&models.DeliveryEnvironment{}).Where("id = ?", environmentID).Updates(updates).Error; err != nil {
			return nil, err
		}
	}
	return s.GetEnvironment(environmentID)
}

func (s *DeliveryService) SyncEnvironmentDecommission(ctx context.Context, environmentID uint) (*models.DeliveryEnvironment, error) {
	env, err := s.GetEnvironment(environmentID)
	if err != nil {
		return nil, err
	}
	if environmentLifecycleStatus(env) != models.DeliveryEnvironmentLifecycleDecommissionMRMerged {
		return nil, fmt.Errorf("environment decommission MR is not merged, current lifecycle status: %s", environmentLifecycleStatus(env))
	}
	argoCtx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	client, _, err := s.argoCDClientForEnvironment(env)
	if err != nil {
		return nil, err
	}
	if _, err := client.SyncApplication(argoCtx, env.ArgoCDProject, env.ArgoCDProject, argocd.SyncApplicationRequest{
		Prune:  true,
		DryRun: false,
	}); err != nil {
		return nil, err
	}
	now := time.Now()
	if err := s.db.Model(&models.DeliveryEnvironment{}).Where("id = ?", environmentID).Updates(map[string]interface{}{
		"lifecycle_status":       models.DeliveryEnvironmentLifecycleArchived,
		"decommission_synced_at": &now,
	}).Error; err != nil {
		return nil, err
	}
	return s.GetEnvironment(environmentID)
}

func environmentBootstrapStatus(env *models.DeliveryEnvironment) models.DeliveryEnvironmentBootstrapStatus {
	if env.BootstrapStatus == "" {
		return models.DeliveryEnvironmentBootstrapPending
	}
	return env.BootstrapStatus
}

func environmentLifecycleStatus(env *models.DeliveryEnvironment) models.DeliveryEnvironmentLifecycleStatus {
	if env.LifecycleStatus == "" {
		return models.DeliveryEnvironmentLifecycleActive
	}
	return env.LifecycleStatus
}

func (s *DeliveryService) buildEnvironmentBootstrapChanges(env *models.DeliveryEnvironment) ([]models.DeliveryReleaseChange, error) {
	projectFile := fmt.Sprintf("argocd/projects/%s-project.yaml", env.ArgoCDProject)
	rootFile := fmt.Sprintf("argocd/applications/root-%s.yaml", env.Name)
	kustomizationFile := fmt.Sprintf("clusters/%s/kustomization.yaml", env.Name)
	templates, err := s.ListTemplates()
	if err != nil {
		return nil, err
	}
	return []models.DeliveryReleaseChange{
		{FilePath: projectFile, AfterYAML: buildAppProjectYAML(env, templates), Diff: "创建 Argo CD AppProject。"},
		{FilePath: rootFile, AfterYAML: buildRootApplicationYAML(env), Diff: "创建环境 Root Application。"},
		{FilePath: kustomizationFile, AfterYAML: "resources: []\n", Diff: "创建环境子 Application 入口。"},
	}, nil
}

func (s *DeliveryService) buildEnvironmentDecommissionChanges(env *models.DeliveryEnvironment) ([]models.DeliveryReleaseChange, []models.DeliveryApp, error) {
	apps, err := s.ListApps(env.ProjectID, env.ID)
	if err != nil {
		return nil, nil, err
	}
	seen := map[string]bool{}
	add := func(changes *[]models.DeliveryReleaseChange, path, diff string) {
		path = strings.TrimSpace(path)
		if path == "" || seen[path] {
			return
		}
		seen[path] = true
		*changes = append(*changes, models.DeliveryReleaseChange{FilePath: path, Diff: diff})
	}

	var changes []models.DeliveryReleaseChange
	for _, app := range apps {
		add(&changes, app.ApplicationPath, fmt.Sprintf("删除服务 %s 的 Argo CD Application。", app.ServiceName))
		add(&changes, app.ValuesPath, fmt.Sprintf("删除服务 %s 在环境 %s 的 values 文件。", app.ServiceName, env.Name))
	}
	add(&changes, fmt.Sprintf("clusters/%s/kustomization.yaml", env.Name), "删除环境 kustomization 入口。")
	add(&changes, fmt.Sprintf("argocd/applications/root-%s.yaml", env.Name), "删除环境 Root Application。")
	add(&changes, fmt.Sprintf("argocd/projects/%s-project.yaml", env.ArgoCDProject), "删除环境 AppProject。")
	return changes, apps, nil
}

func (s *DeliveryService) ListClusters(projectID uint) ([]models.DeliveryCluster, error) {
	var clusters []models.DeliveryCluster
	query := s.db.Preload("Project").Preload("ArgoCDInstance").Order("created_at DESC")
	if projectID > 0 {
		query = query.Where("project_id = ?", projectID)
	}
	err := query.Find(&clusters).Error
	return clusters, err
}

func (s *DeliveryService) ListArgoCDClusters(ctx context.Context, argocdInstanceID uint) ([]argocd.ClusterResponse, error) {
	var cluster *models.DeliveryCluster
	if argocdInstanceID > 0 {
		cluster = &models.DeliveryCluster{ArgoCDInstanceID: &argocdInstanceID}
	}
	client, _, err := s.argoCDClientForCluster(cluster)
	if err != nil {
		return nil, err
	}
	return client.ListClusters(ctx)
}

func (s *DeliveryService) GetCluster(id uint) (*models.DeliveryCluster, error) {
	var cluster models.DeliveryCluster
	if err := s.db.Preload("Project").Preload("ArgoCDInstance").First(&cluster, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("delivery cluster not found")
		}
		return nil, err
	}
	return &cluster, nil
}

func (s *DeliveryService) PreviewClusterOnboarding(clusterID uint) (*DeliveryPreview, error) {
	cluster, err := s.GetCluster(clusterID)
	if err != nil {
		return nil, err
	}
	if cluster.AccessMode != "" && cluster.AccessMode != models.DeliveryClusterAccessModeRegister {
		return nil, errors.New("该集群不是新集群注册模式，不需要生成接入 YAML")
	}
	namespace := firstNonEmpty(cluster.Namespace, "default")
	serviceAccountName := "argocd-delivery-manager"
	manifest := s.GenerateClusterOnboardingYAML(namespace, serviceAccountName, "namespace")
	return &DeliveryPreview{
		Title:   fmt.Sprintf("集群 %s 接入预览", cluster.Name),
		Summary: "将生成业务集群侧接入 YAML。用户在业务集群执行后，再回填 token、server、ca 信息注册到 Argo CD。",
		Files: []DeliveryPreviewFile{
			{Path: fmt.Sprintf("cluster-onboarding/%s.yaml", cluster.Name), Action: "apply", Language: "yaml", After: manifest, Diff: "在业务集群创建 ServiceAccount、ClusterRole 和 ClusterRoleBinding。"},
		},
		Impacts: []DeliveryPreviewItem{
			{Type: "service-account", Name: serviceAccountName, Description: fmt.Sprintf("创建在 %s 命名空间，用于 Argo CD 访问业务集群。", namespace)},
			{Type: "argocd-cluster", Name: cluster.ArgoCDClusterName, Description: "回填凭证后，平台会调用 Argo CD 注册该集群。"},
		},
		Warnings: []string{"该 YAML 需要在业务集群执行，不是在 Argo CD 集群执行。"},
		Metadata: map[string]interface{}{
			"namespace":          namespace,
			"serviceAccountName": serviceAccountName,
			"tokenCommand":       "kubectl -n " + namespace + " create token " + serviceAccountName,
			"serverCommand":      "kubectl config view --raw --minify -o jsonpath='{.clusters[0].cluster.server}'",
			"caCommand":          "kubectl config view --raw --minify -o jsonpath='{.clusters[0].cluster.certificate-authority-data}'",
		},
	}, nil
}

func (s *DeliveryService) CreateCluster(cluster *models.DeliveryCluster) error {
	if err := s.ensureProjectActive(cluster.ProjectID); err != nil {
		return err
	}
	if cluster.AccessMode == "" {
		cluster.AccessMode = models.DeliveryClusterAccessModeRegister
	}
	if cluster.AccessMode == models.DeliveryClusterAccessModeInCluster {
		cluster.ArgoCDClusterName = firstNonEmpty(cluster.ArgoCDClusterName, "in-cluster")
		cluster.APIServer = firstNonEmpty(cluster.APIServer, "https://kubernetes.default.svc")
		cluster.Status = models.DeliveryClusterStatusReady
		cluster.CredentialRef = "argocd:in-cluster"
		cluster.LastCheckMessage = "using argocd in-cluster default cluster"
	}
	if cluster.ArgoCDClusterName == "" {
		cluster.ArgoCDClusterName = cluster.Name
	}
	if cluster.AccessMode == models.DeliveryClusterAccessModeExisting {
		if strings.TrimSpace(cluster.ArgoCDClusterName) == "" || strings.TrimSpace(cluster.APIServer) == "" {
			return errors.New("绑定已有 Argo CD 集群时必须从 Argo CD 已注册集群列表中选择")
		}
		cluster.Name = firstNonEmpty(strings.TrimSpace(cluster.Name), cluster.ArgoCDClusterName)
		cluster.Status = models.DeliveryClusterStatusReady
		cluster.CredentialRef = "argocd:" + cluster.ArgoCDClusterName
		cluster.LastCheckMessage = "bound to existing argocd cluster"
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := purgeDeletedClusterByProjectAndName(tx, cluster.ProjectID, cluster.Name); err != nil {
			return err
		}
		return tx.Create(cluster).Error
	})
}

type ClusterAssociationCounts struct {
	Environments int64 `json:"environments"`
}

func (c ClusterAssociationCounts) Total() int64 {
	return c.Environments
}

func (s *DeliveryService) GetClusterAssociationCounts(clusterID uint) (ClusterAssociationCounts, error) {
	cluster, err := s.GetCluster(clusterID)
	if err != nil {
		return ClusterAssociationCounts{}, err
	}
	var counts ClusterAssociationCounts
	query := s.db.Model(&models.DeliveryEnvironment{}).
		Where("project_id = ? AND argo_cd_cluster_name = ?", cluster.ProjectID, cluster.ArgoCDClusterName)
	if cluster.ArgoCDInstanceID != nil {
		query = query.Where("argocd_instance_id = ?", *cluster.ArgoCDInstanceID)
	} else {
		query = query.Where("argocd_instance_id IS NULL")
	}
	if err := query.Count(&counts.Environments).Error; err != nil {
		return counts, err
	}
	return counts, nil
}

type RegisterClusterOptions struct {
	APIServer        string
	Token            string
	CAData           string
	Insecure         bool
	ClusterResources bool
}

func (s *DeliveryService) RegisterClusterToArgoCD(ctx context.Context, clusterID uint, options RegisterClusterOptions) (*models.DeliveryCluster, error) {
	cluster, err := s.GetCluster(clusterID)
	if err != nil {
		return nil, err
	}
	if cluster.AccessMode != "" && cluster.AccessMode != models.DeliveryClusterAccessModeRegister {
		return nil, errors.New("该集群不是新集群注册模式，不允许重复注册到 Argo CD")
	}
	apiServer := firstNonEmpty(options.APIServer, cluster.APIServer)
	if apiServer == "" {
		return nil, errors.New("api server is required")
	}
	if options.Token == "" {
		return nil, errors.New("cluster token is required")
	}
	clusterName := firstNonEmpty(cluster.ArgoCDClusterName, cluster.Name)
	namespace := firstNonEmpty(cluster.Namespace, "default")

	client, _, err := s.argoCDClientForCluster(cluster)
	if err != nil {
		return nil, err
	}
	_, err = client.RegisterCluster(ctx, argocd.RegisterClusterRequest{
		Server:           apiServer,
		Name:             clusterName,
		Namespaces:       []string{namespace},
		ClusterResources: options.ClusterResources,
		Config: argocd.ClusterConfig{
			BearerToken: options.Token,
			TLSClientConfig: argocd.TLSClientConfig{
				Insecure: options.Insecure,
				CAData:   options.CAData,
			},
		},
	})

	now := time.Now()
	updates := map[string]interface{}{
		"api_server":      apiServer,
		"last_checked_at": &now,
	}
	if err != nil {
		updates["status"] = models.DeliveryClusterStatusError
		updates["last_check_message"] = err.Error()
		_ = s.db.Model(&models.DeliveryCluster{}).Where("id = ?", cluster.ID).Updates(updates).Error
		return nil, err
	}
	updates["status"] = models.DeliveryClusterStatusReady
	updates["credential_ref"] = "argocd:" + clusterName
	updates["last_check_message"] = "registered to argocd"
	if err := s.db.Model(&models.DeliveryCluster{}).Where("id = ?", cluster.ID).Updates(updates).Error; err != nil {
		return nil, err
	}
	return s.CheckClusterConnection(ctx, cluster.ID)
}

func (s *DeliveryService) CheckClusterConnection(ctx context.Context, clusterID uint) (*models.DeliveryCluster, error) {
	cluster, err := s.GetCluster(clusterID)
	if err != nil {
		return nil, err
	}
	apiServer := cluster.APIServer
	if apiServer == "" {
		return nil, errors.New("api server is required")
	}

	client, _, err := s.argoCDClientForCluster(cluster)
	if err != nil {
		return nil, err
	}
	argocdCluster, err := findArgoCDCluster(ctx, client, apiServer, cluster.ArgoCDClusterName)
	now := time.Now()
	updates := map[string]interface{}{
		"last_checked_at": &now,
	}
	if err != nil {
		updates["status"] = models.DeliveryClusterStatusError
		updates["last_check_message"] = err.Error()
		_ = s.db.Model(&models.DeliveryCluster{}).Where("id = ?", cluster.ID).Updates(updates).Error
		return nil, err
	}

	connectionStatus := strings.TrimSpace(argocdCluster.ConnectionState.Status)
	connectionMessage := strings.TrimSpace(argocdCluster.ConnectionState.Message)
	if connectionStatus != "" && !strings.EqualFold(connectionStatus, "Successful") {
		if connectionMessage == "" {
			connectionMessage = "argocd cluster connection status: " + connectionStatus
		}
		updates["status"] = models.DeliveryClusterStatusError
		updates["last_check_message"] = connectionMessage
		_ = s.db.Model(&models.DeliveryCluster{}).Where("id = ?", cluster.ID).Updates(updates).Error
		return nil, errors.New(connectionMessage)
	}

	message := "argocd cluster connection successful"
	if argocdCluster.ServerVersion != "" {
		message += ", kubernetes " + argocdCluster.ServerVersion
	}
	updates["status"] = models.DeliveryClusterStatusReady
	updates["credential_ref"] = "argocd:" + firstNonEmpty(argocdCluster.Name, cluster.ArgoCDClusterName, cluster.Name)
	updates["last_check_message"] = message
	if err := s.db.Model(&models.DeliveryCluster{}).Where("id = ?", cluster.ID).Updates(updates).Error; err != nil {
		return nil, err
	}
	return s.GetCluster(cluster.ID)
}

func findArgoCDCluster(ctx context.Context, client *argocd.Client, apiServer string, clusterName string) (*argocd.ClusterResponse, error) {
	clusters, listErr := client.ListClusters(ctx)
	if listErr == nil {
		for i := range clusters {
			if clusters[i].Server == apiServer || (clusterName != "" && clusters[i].Name == clusterName) {
				return &clusters[i], nil
			}
		}
		return nil, fmt.Errorf("argocd cluster not found in registered cluster list: name=%s server=%s", clusterName, apiServer)
	}
	cluster, getErr := client.GetCluster(ctx, apiServer)
	if getErr != nil {
		return nil, fmt.Errorf("list argocd clusters failed: %v; get cluster failed: %w", listErr, getErr)
	}
	return cluster, nil
}

func (s *DeliveryService) UnregisterClusterFromArgoCD(ctx context.Context, clusterID uint) (*models.DeliveryCluster, error) {
	cluster, err := s.GetCluster(clusterID)
	if err != nil {
		return nil, err
	}
	if cluster.AccessMode != "" && cluster.AccessMode != models.DeliveryClusterAccessModeRegister {
		return nil, errors.New("该集群不是平台注册的新集群，不允许从 Argo CD 解绑")
	}
	if cluster.APIServer == "" {
		return nil, errors.New("api server is required")
	}
	client, _, err := s.argoCDClientForCluster(cluster)
	if err != nil {
		return nil, err
	}
	if err := client.DeleteCluster(ctx, cluster.APIServer); err != nil {
		now := time.Now()
		_ = s.db.Model(&models.DeliveryCluster{}).Where("id = ?", cluster.ID).Updates(map[string]interface{}{
			"status":             models.DeliveryClusterStatusError,
			"last_checked_at":    &now,
			"last_check_message": err.Error(),
		}).Error
		return nil, err
	}
	now := time.Now()
	if err := s.db.Model(&models.DeliveryCluster{}).Where("id = ?", cluster.ID).Updates(map[string]interface{}{
		"status":             models.DeliveryClusterStatusPending,
		"credential_ref":     "",
		"last_checked_at":    &now,
		"last_check_message": "unregistered from argocd",
	}).Error; err != nil {
		return nil, err
	}
	return s.GetCluster(cluster.ID)
}

func (s *DeliveryService) DeleteCluster(id uint) error {
	cluster, err := s.GetCluster(id)
	if err != nil {
		return err
	}
	counts, err := s.GetClusterAssociationCounts(id)
	if err != nil {
		return err
	}
	if counts.Total() > 0 && !isUnregisteredPendingCluster(cluster) {
		return fmt.Errorf("集群已被环境引用，无法删除：环境 %d。请先修改或删除关联环境", counts.Environments)
	}
	return s.db.Unscoped().Delete(&models.DeliveryCluster{}, id).Error
}

func isUnregisteredPendingCluster(cluster *models.DeliveryCluster) bool {
	return cluster.Status == models.DeliveryClusterStatusPending &&
		strings.TrimSpace(cluster.APIServer) == "" &&
		strings.TrimSpace(cluster.CredentialRef) == ""
}

func (s *DeliveryService) GenerateClusterOnboardingYAML(namespace, serviceAccountName, permissionMode string) string {
	if namespace == "" {
		namespace = "default"
	}
	if serviceAccountName == "" {
		serviceAccountName = "argocd-delivery-manager"
	}
	if permissionMode == "cluster" {
		return fmt.Sprintf(`apiVersion: v1
kind: ServiceAccount
metadata:
  name: %[2]s
  namespace: %[1]s
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: %[2]s
rules:
  - apiGroups:
      - argoproj.io
    resources:
      - rollouts
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
  - apiGroups:
      - ""
    resources:
      - services
      - configmaps
      - secrets
      - persistentvolumeclaims
      - serviceaccounts
      - persistentvolumes
      - namespaces
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
  - apiGroups:
      - ""
    resources:
      - pods
      - pods/log
      - events
    verbs:
      - get
      - list
      - watch
  - apiGroups:
      - networking.k8s.io
    resources:
      - ingresses
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
  - apiGroups:
      - autoscaling
    resources:
      - horizontalpodautoscalers
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
  - apiGroups:
      - keda.sh
    resources:
      - scaledobjects
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: %[2]s
subjects:
  - kind: ServiceAccount
    name: %[2]s
    namespace: %[1]s
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: %[2]s
`, namespace, serviceAccountName)
	}
	return fmt.Sprintf(`apiVersion: v1
kind: ServiceAccount
metadata:
  name: %[2]s
  namespace: %[1]s
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: %[2]s
  namespace: %[1]s
rules:
  - apiGroups:
      - argoproj.io
    resources:
      - rollouts
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
  - apiGroups:
      - ""
    resources:
      - services
      - configmaps
      - secrets
      - persistentvolumeclaims
      - serviceaccounts
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
  - apiGroups:
      - ""
    resources:
      - pods
      - pods/log
      - events
    verbs:
      - get
      - list
      - watch
  - apiGroups:
      - autoscaling
    resources:
      - horizontalpodautoscalers
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
  - apiGroups:
      - keda.sh
    resources:
      - scaledobjects
    verbs:
      - get
      - list
      - watch
      - create
      - update
      - patch
      - delete
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: %[2]s
  namespace: %[1]s
subjects:
  - kind: ServiceAccount
    name: %[2]s
    namespace: %[1]s
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: %[2]s
`, namespace, serviceAccountName)
}

func (s *DeliveryService) ListTemplates() ([]models.DeliveryTemplate, error) {
	var templates []models.DeliveryTemplate
	if err := s.db.Order("enabled DESC, created_at DESC").Find(&templates).Error; err != nil {
		return nil, err
	}
	for i := range templates {
		if err := s.applyDefaultTemplateVersion(&templates[i]); err != nil {
			return nil, err
		}
	}
	return templates, nil
}

func (s *DeliveryService) GetTemplate(id uint) (*models.DeliveryTemplate, error) {
	var template models.DeliveryTemplate
	if err := s.db.First(&template, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("delivery template not found")
		}
		return nil, err
	}
	if err := s.applyDefaultTemplateVersion(&template); err != nil {
		return nil, err
	}
	return &template, nil
}

func (s *DeliveryService) CreateTemplate(template *models.DeliveryTemplate) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := purgeDeletedTemplateByCode(tx, template.Code); err != nil {
			return err
		}
		if err := tx.Create(template).Error; err != nil {
			return err
		}
		version := models.DeliveryTemplateVersion{
			TemplateID:   template.ID,
			ChartVersion: template.ChartVersion,
			ValuesSchema: template.ValuesSchema,
			Description:  template.Description,
			Enabled:      template.Enabled,
			IsDefault:    true,
		}
		return tx.Create(&version).Error
	})
}

func (s *DeliveryService) UpdateTemplate(id uint, updates map[string]interface{}) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.DeliveryTemplate{}).Where("id = ?", id).Updates(updates).Error; err != nil {
			return err
		}
		chartVersion, ok := stringMapValue(updates, "chart_version")
		if !ok || strings.TrimSpace(chartVersion) == "" {
			return nil
		}
		valuesSchema, _ := stringMapValue(updates, "values_schema")
		description, _ := stringMapValue(updates, "description")
		enabled := boolMapValue(updates, "enabled", true)
		return ensureDefaultTemplateVersionTx(tx, id, chartVersion, valuesSchema, description, enabled)
	})
}

func (s *DeliveryService) ListTemplateVersions(templateID uint) ([]models.DeliveryTemplateVersion, error) {
	var versions []models.DeliveryTemplateVersion
	err := s.db.Where("template_id = ?", templateID).Order("is_default DESC, created_at DESC").Find(&versions).Error
	return versions, err
}

func (s *DeliveryService) CreateTemplateVersion(version *models.DeliveryTemplateVersion) error {
	if _, err := s.GetTemplate(version.TemplateID); err != nil {
		return err
	}
	var active models.DeliveryTemplateVersion
	err := s.db.
		Where("template_id = ? AND chart_version = ?", version.TemplateID, version.ChartVersion).
		First(&active).Error
	if err == nil {
		return fmt.Errorf("模板版本 %s 已存在", version.ChartVersion)
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	hasDefault, err := s.hasActiveDefaultTemplateVersion(version.TemplateID)
	if err != nil {
		return err
	}
	if !hasDefault && version.Enabled && !version.Deprecated {
		version.IsDefault = true
	}
	var deleted models.DeliveryTemplateVersion
	err = s.db.Unscoped().
		Where("template_id = ? AND chart_version = ? AND deleted_at IS NOT NULL", version.TemplateID, version.ChartVersion).
		First(&deleted).Error
	if err == nil {
		return s.db.Transaction(func(tx *gorm.DB) error {
			if version.IsDefault {
				if err := tx.Model(&models.DeliveryTemplateVersion{}).Where("template_id = ?", version.TemplateID).Update("is_default", false).Error; err != nil {
					return err
				}
			}
			if err := tx.Unscoped().Model(&deleted).Updates(map[string]interface{}{
				"values_schema": version.ValuesSchema,
				"description":   version.Description,
				"enabled":       version.Enabled,
				"deprecated":    version.Deprecated,
				"is_default":    version.IsDefault,
				"deleted_at":    nil,
			}).Error; err != nil {
				return err
			}
			if version.IsDefault {
				return tx.Model(&models.DeliveryTemplate{}).Where("id = ?", version.TemplateID).Updates(map[string]interface{}{
					"chart_version": version.ChartVersion,
					"values_schema": version.ValuesSchema,
				}).Error
			}
			return nil
		})
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if version.IsDefault {
			if err := tx.Model(&models.DeliveryTemplateVersion{}).Where("template_id = ?", version.TemplateID).Update("is_default", false).Error; err != nil {
				return err
			}
		}
		if err := tx.Create(version).Error; err != nil {
			return err
		}
		if version.IsDefault {
			return tx.Model(&models.DeliveryTemplate{}).Where("id = ?", version.TemplateID).Updates(map[string]interface{}{
				"chart_version": version.ChartVersion,
				"values_schema": version.ValuesSchema,
			}).Error
		}
		return nil
	})
}

func (s *DeliveryService) SetDefaultTemplateVersion(templateID, versionID uint) (*models.DeliveryTemplateVersion, error) {
	var version models.DeliveryTemplateVersion
	if err := s.db.First(&version, "id = ? AND template_id = ?", versionID, templateID).Error; err != nil {
		return nil, err
	}
	if !version.Enabled || version.Deprecated {
		return nil, errors.New("disabled or deprecated template version cannot be set as default")
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.DeliveryTemplateVersion{}).Where("template_id = ?", templateID).Update("is_default", false).Error; err != nil {
			return err
		}
		if err := tx.Model(&models.DeliveryTemplateVersion{}).Where("id = ?", versionID).Update("is_default", true).Error; err != nil {
			return err
		}
		return tx.Model(&models.DeliveryTemplate{}).Where("id = ?", templateID).Updates(map[string]interface{}{
			"chart_version": version.ChartVersion,
			"values_schema": version.ValuesSchema,
		}).Error
	}); err != nil {
		return nil, err
	}
	if err := s.db.First(&version, versionID).Error; err != nil {
		return nil, err
	}
	return &version, nil
}

func (s *DeliveryService) resolveDefaultTemplateChartVersion(template models.DeliveryTemplate) (string, error) {
	var version models.DeliveryTemplateVersion
	err := s.db.
		Where("template_id = ? AND is_default = ? AND enabled = ? AND deprecated = ?", template.ID, true, true, false).
		Order("updated_at DESC").
		First(&version).Error
	if err == nil {
		return version.ChartVersion, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return "", err
	}
	if strings.TrimSpace(template.ChartVersion) == "" {
		return "", errors.New("template default chart version is not configured")
	}
	return template.ChartVersion, nil
}

func (s *DeliveryService) applyDefaultTemplateVersion(template *models.DeliveryTemplate) error {
	var version models.DeliveryTemplateVersion
	err := s.db.
		Where("template_id = ? AND is_default = ? AND enabled = ? AND deprecated = ?", template.ID, true, true, false).
		Order("updated_at DESC").
		First(&version).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	template.ChartVersion = version.ChartVersion
	template.ValuesSchema = version.ValuesSchema
	return nil
}

func (s *DeliveryService) hasActiveDefaultTemplateVersion(templateID uint) (bool, error) {
	var count int64
	err := s.db.Model(&models.DeliveryTemplateVersion{}).
		Where("template_id = ? AND is_default = ? AND enabled = ? AND deprecated = ?", templateID, true, true, false).
		Count(&count).Error
	return count > 0, err
}

func ensureDefaultTemplateVersionTx(tx *gorm.DB, templateID uint, chartVersion, valuesSchema, description string, enabled bool) error {
	var version models.DeliveryTemplateVersion
	err := tx.Unscoped().
		Where("template_id = ? AND chart_version = ?", templateID, chartVersion).
		First(&version).Error
	if err == nil {
		if err := tx.Model(&models.DeliveryTemplateVersion{}).Where("template_id = ?", templateID).Update("is_default", false).Error; err != nil {
			return err
		}
		return tx.Unscoped().Model(&version).Updates(map[string]interface{}{
			"values_schema": valuesSchema,
			"description":   description,
			"enabled":       enabled,
			"deprecated":    false,
			"is_default":    true,
			"deleted_at":    nil,
		}).Error
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	if err := tx.Model(&models.DeliveryTemplateVersion{}).Where("template_id = ?", templateID).Update("is_default", false).Error; err != nil {
		return err
	}
	return tx.Create(&models.DeliveryTemplateVersion{
		TemplateID:   templateID,
		ChartVersion: chartVersion,
		ValuesSchema: valuesSchema,
		Description:  description,
		Enabled:      enabled,
		IsDefault:    true,
		Deprecated:   false,
	}).Error
}

func stringMapValue(values map[string]interface{}, key string) (string, bool) {
	value, ok := values[key]
	if !ok {
		return "", false
	}
	text, ok := value.(string)
	return text, ok
}

func boolMapValue(values map[string]interface{}, key string, fallback bool) bool {
	value, ok := values[key]
	if !ok {
		return fallback
	}
	booleanValue, ok := value.(bool)
	if !ok {
		return fallback
	}
	return booleanValue
}

func (s *DeliveryService) DeleteTemplateVersion(templateID, versionID uint) error {
	var version models.DeliveryTemplateVersion
	if err := s.db.First(&version, "id = ? AND template_id = ?", versionID, templateID).Error; err != nil {
		return err
	}
	if version.IsDefault {
		return errors.New("默认模板版本不能删除")
	}
	var apps int64
	if err := s.db.Model(&models.DeliveryApp{}).
		Where("template_id = ? AND chart_version = ?", templateID, version.ChartVersion).
		Count(&apps).Error; err != nil {
		return err
	}
	if apps > 0 {
		return fmt.Errorf("模板版本存在关联服务实例，无法删除：服务实例 %d", apps)
	}
	return s.db.Unscoped().Delete(&models.DeliveryTemplateVersion{}, versionID).Error
}

type TemplateAssociationCounts struct {
	Apps int64 `json:"apps"`
}

func (c TemplateAssociationCounts) Total() int64 {
	return c.Apps
}

func (s *DeliveryService) GetTemplateAssociationCounts(templateID uint) (TemplateAssociationCounts, error) {
	var counts TemplateAssociationCounts
	if err := s.db.Model(&models.DeliveryApp{}).Where("template_id = ?", templateID).Count(&counts.Apps).Error; err != nil {
		return counts, err
	}
	return counts, nil
}

func (s *DeliveryService) DeleteTemplate(id uint) error {
	if _, err := s.GetTemplate(id); err != nil {
		return err
	}
	counts, err := s.GetTemplateAssociationCounts(id)
	if err != nil {
		return err
	}
	if counts.Total() > 0 {
		return fmt.Errorf("模板存在关联服务实例，无法删除：服务实例 %d", counts.Apps)
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Unscoped().Where("template_id = ?", id).Delete(&models.DeliveryTemplateVersion{}).Error; err != nil {
			return err
		}
		return tx.Unscoped().Delete(&models.DeliveryTemplate{}, id).Error
	})
}

type TemplateValidationResult struct {
	TemplateID uint     `json:"templateId"`
	Valid      bool     `json:"valid"`
	Files      []string `json:"files"`
	Message    string   `json:"message"`
}

func (s *DeliveryService) ValidateTemplate(ctx context.Context, templateID uint) (*TemplateValidationResult, error) {
	template, err := s.GetTemplate(templateID)
	if err != nil {
		return nil, err
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(template.ChartRepoURL)
	if err != nil {
		return nil, err
	}
	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	ref := firstNonEmpty(template.ChartVersion, "main")
	checks := []string{
		strings.Trim(template.ChartPath, "/") + "/Chart.yaml",
		strings.Trim(template.ChartPath, "/") + "/values.yaml",
	}
	files := []string{}
	for _, path := range checks {
		if _, err := client.GetRepositoryFileRaw(ctx, projectPath, path, ref); err != nil {
			return &TemplateValidationResult{
				TemplateID: template.ID,
				Valid:      false,
				Files:      files,
				Message:    fmt.Sprintf("读取 %s 失败：%v", path, err),
			}, nil
		}
		files = append(files, path)
	}
	return &TemplateValidationResult{
		TemplateID: template.ID,
		Valid:      true,
		Files:      files,
		Message:    fmt.Sprintf("模板校验通过，已在 %s 找到 Chart.yaml 和 values.yaml。", ref),
	}, nil
}

func (s *DeliveryService) PreviewTemplate(templateID uint) (*DeliveryPreview, error) {
	template, err := s.GetTemplate(templateID)
	if err != nil {
		return nil, err
	}
	appYAML := fmt.Sprintf(`apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: <service>-<environment>
  namespace: argocd
spec:
  project: <argocd-project>
  sources:
    - repoURL: %s
      targetRevision: %s
      path: %s
      helm:
        releaseName: <service>-<environment>
        valueFiles:
          - "$values/apps/<service>/values-<environment>.yaml"
    - repoURL: <business-gitops-repo>
      targetRevision: <environment-branch>
      ref: values
  destination:
    name: <argocd-cluster-name>
    namespace: <namespace>
`, template.ChartRepoURL, template.ChartVersion, template.ChartPath)
	return &DeliveryPreview{
		Title:   fmt.Sprintf("模板 %s 预览", template.Name),
		Summary: "展示服务接入时会引用的 Helm Chart 信息和子 Application 结构。",
		Files: []DeliveryPreviewFile{
			{Path: "clusters/<env>/<service>-application.yaml", Action: "render", Language: "yaml", After: appYAML, Diff: "服务接入时会按环境和服务名替换占位符。"},
		},
		References: []DeliveryPreviewItem{
			{Type: "helm-chart", Name: template.ChartPath, Description: fmt.Sprintf("模板仓库 %s，版本 %s。", template.ChartRepoURL, template.ChartVersion)},
			{Type: "values-schema", Name: template.Code, Description: fmt.Sprintf("Schema 长度 %d 字符，用于服务接入动态参数。", len(template.ValuesSchema))},
		},
		Metadata: map[string]interface{}{
			"enabled":      template.Enabled,
			"chartRepoUrl": template.ChartRepoURL,
			"chartPath":    template.ChartPath,
			"chartVersion": template.ChartVersion,
		},
	}, nil
}

func (s *DeliveryService) ListApps(projectID, environmentID uint) ([]models.DeliveryApp, error) {
	var apps []models.DeliveryApp
	query := s.db.Preload("Project").Preload("Environment").Preload("Template").Order("created_at DESC")
	if projectID > 0 {
		query = query.Where("project_id = ?", projectID)
	}
	if environmentID > 0 {
		query = query.Where("environment_id = ?", environmentID)
	}
	err := query.Find(&apps).Error
	return apps, err
}

func (s *DeliveryService) GetApp(id uint) (*models.DeliveryApp, error) {
	var app models.DeliveryApp
	if err := s.db.Preload("Project").Preload("Environment").Preload("Template").First(&app, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("delivery app not found")
		}
		return nil, err
	}
	return &app, nil
}

func (s *DeliveryService) PreviewAppTemplateUpgrade(appID uint, chartVersion string) (*DeliveryPreview, error) {
	app, afterYAML, err := s.buildAppTemplateUpgradeYAML(appID, chartVersion)
	if err != nil {
		return nil, err
	}
	return &DeliveryPreview{
		Title:   fmt.Sprintf("服务 %s 模板版本升级", app.ServiceName),
		Summary: fmt.Sprintf("将服务实例从 Chart 版本 %s 升级到 %s。", app.ChartVersion, chartVersion),
		Files: []DeliveryPreviewFile{
			{Path: app.ApplicationPath, Action: "update", Language: "yaml", After: afterYAML, Diff: "更新 Argo CD Application 中 Helm Chart targetRevision。"},
		},
		References: []DeliveryPreviewItem{
			{Type: "service", Name: app.ServiceName, Description: fmt.Sprintf("当前版本 %s，目标版本 %s。", app.ChartVersion, chartVersion)},
		},
		Metadata: map[string]interface{}{
			"fromVersion": app.ChartVersion,
			"toVersion":   chartVersion,
		},
	}, nil
}

func (s *DeliveryService) PreviewAppDecommission(appID uint) (*DeliveryPreview, error) {
	app, changes, err := s.buildAppDecommissionChanges(appID)
	if err != nil {
		return nil, err
	}
	return &DeliveryPreview{
		Title:   fmt.Sprintf("服务 %s 下线预览", app.ServiceName),
		Summary: "将删除服务子 Application、values 文件，并从环境 kustomization 中移除该服务。",
		Files:   previewFilesFromChanges(changes, "delete"),
		Impacts: []DeliveryPreviewItem{
			{Type: "service", Name: app.ServiceName, Description: "服务实例将进入下线流程。"},
			{Type: "argocd-application", Name: app.ArgoCDAppName, Description: "Sync/Prune 后业务资源会被删除。"},
		},
		Warnings: []string{"下线变更合并并 Sync/Prune 后，服务实例会被归档。"},
	}, nil
}

func (s *DeliveryService) CreateAppDecommissionRelease(appID uint, createdBy uint) (*models.DeliveryRelease, error) {
	app, changes, err := s.buildAppDecommissionChanges(appID)
	if err != nil {
		return nil, err
	}
	if app.Environment == nil {
		return nil, errors.New("delivery app environment is not loaded")
	}
	if err := s.ensureProjectActive(app.ProjectID); err != nil {
		return nil, err
	}
	release := &models.DeliveryRelease{
		AppID:           app.ID,
		EnvironmentID:   app.EnvironmentID,
		Title:           fmt.Sprintf("%s 服务下线", app.ServiceName),
		Description:     "删除服务 GitOps 文件并通过 Argo CD prune 下线业务资源。",
		TargetBranch:    app.Environment.GitBranch,
		TargetAppStatus: string(models.DeliveryAppStatusArchived),
		Status:          models.DeliveryReleaseStatusDraft,
		CreatedBy:       createdBy,
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(release).Error; err != nil {
			return err
		}
		for i := range changes {
			changes[i].ReleaseID = release.ID
		}
		if err := tx.Create(&changes).Error; err != nil {
			return err
		}
		return tx.Model(&models.DeliveryApp{}).Where("id = ?", app.ID).Update("status", models.DeliveryAppStatusDecommissioning).Error
	}); err != nil {
		return nil, err
	}
	return release, nil
}

func (s *DeliveryService) buildAppDecommissionChanges(appID uint) (*models.DeliveryApp, []models.DeliveryReleaseChange, error) {
	app, err := s.GetApp(appID)
	if err != nil {
		return nil, nil, err
	}
	if app.Environment == nil {
		return nil, nil, errors.New("delivery app environment is not loaded")
	}
	if app.Status != models.DeliveryAppStatusActive {
		return nil, nil, fmt.Errorf("service app must be active before decommission, current status: %s", app.Status)
	}
	resource := strings.TrimPrefix(app.ApplicationPath, fmt.Sprintf("clusters/%s/", app.Environment.Name))
	if resource == "" || resource == app.ApplicationPath {
		resource = fmt.Sprintf("%s-application.yaml", app.ServiceName)
	}
	kustomizationPath := fmt.Sprintf("clusters/%s/kustomization.yaml", app.Environment.Name)
	changes := []models.DeliveryReleaseChange{
		{FilePath: app.ApplicationPath, Diff: fmt.Sprintf("删除服务 %s 的 Argo CD Application。", app.ServiceName)},
		{FilePath: app.ValuesPath, Diff: fmt.Sprintf("删除服务 %s 的 values 文件。", app.ServiceName)},
		{FilePath: kustomizationPath, AfterYAML: removeKustomizationDirective(resource), Diff: fmt.Sprintf("从环境 kustomization 移除服务 %s。", app.ServiceName)},
	}
	return app, changes, nil
}

func (s *DeliveryService) PreviewAppImageRelease(appID uint, imageTag string) (*DeliveryPreview, error) {
	app, changes, err := s.buildAppImageReleaseChanges(appID, imageTag)
	if err != nil {
		return nil, err
	}
	return &DeliveryPreview{
		Title:   fmt.Sprintf("服务 %s 镜像发布预览", app.ServiceName),
		Summary: fmt.Sprintf("将更新服务 values 文件中的 image.tag 为 %s，并创建标准发布单。", strings.TrimSpace(imageTag)),
		Files:   previewFilesFromChanges(changes, "update"),
		Impacts: []DeliveryPreviewItem{
			{Type: "service", Name: app.ServiceName, Description: "服务实例将通过发布单更新镜像版本。"},
			{Type: "values", Name: app.ValuesPath, Description: "业务 GitOps 仓库中的服务 values 文件。"},
		},
		Warnings: []string{"创建发布单后仍需按审批、MR、Sync 流程推进，不会直接变更运行中服务。"},
		Metadata: map[string]interface{}{
			"imageTag": imageTag,
		},
	}, nil
}

func (s *DeliveryService) CreateAppImageRelease(appID uint, imageTag string, createdBy uint) (*models.DeliveryRelease, error) {
	app, changes, err := s.buildAppImageReleaseChanges(appID, imageTag)
	if err != nil {
		return nil, err
	}
	if app.Environment == nil {
		return nil, errors.New("delivery app environment is not loaded")
	}
	if err := s.ensureProjectActive(app.ProjectID); err != nil {
		return nil, err
	}
	imageTag = strings.TrimSpace(imageTag)
	release := &models.DeliveryRelease{
		AppID:         app.ID,
		EnvironmentID: app.EnvironmentID,
		Title:         fmt.Sprintf("%s 发布镜像 %s", app.ServiceName, imageTag),
		Description:   "更新服务 values 中的 image.tag，并按 GitOps 发布流程执行。",
		ImageTag:      imageTag,
		TargetBranch:  app.Environment.GitBranch,
		Status:        models.DeliveryReleaseStatusDraft,
		CreatedBy:     createdBy,
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(release).Error; err != nil {
			return err
		}
		for i := range changes {
			changes[i].ReleaseID = release.ID
		}
		return tx.Create(&changes).Error
	}); err != nil {
		return nil, err
	}
	return release, nil
}

func (s *DeliveryService) buildAppImageReleaseChanges(appID uint, imageTag string) (*models.DeliveryApp, []models.DeliveryReleaseChange, error) {
	app, err := s.GetApp(appID)
	if err != nil {
		return nil, nil, err
	}
	if app.Environment == nil {
		return nil, nil, errors.New("delivery app environment is not loaded")
	}
	if app.Status != models.DeliveryAppStatusActive {
		return nil, nil, fmt.Errorf("service app must be active before creating release, current status: %s", app.Status)
	}
	imageTag = strings.TrimSpace(imageTag)
	if imageTag == "" {
		return nil, nil, errors.New("image tag is required")
	}
	changes := []models.DeliveryReleaseChange{
		{
			FilePath:  app.ValuesPath,
			AfterYAML: imageTagDirective(imageTag),
			Diff:      fmt.Sprintf("更新服务 %s 的 image.tag 为 %s。", app.ServiceName, imageTag),
		},
	}
	return app, changes, nil
}

func (s *DeliveryService) CreateAppTemplateUpgradeRelease(appID uint, chartVersion string, createdBy uint) (*models.DeliveryRelease, error) {
	app, afterYAML, err := s.buildAppTemplateUpgradeYAML(appID, chartVersion)
	if err != nil {
		return nil, err
	}
	if app.Environment == nil {
		return nil, errors.New("delivery app environment is not loaded")
	}
	if err := s.ensureProjectActive(app.ProjectID); err != nil {
		return nil, err
	}
	release := &models.DeliveryRelease{
		AppID:              app.ID,
		EnvironmentID:      app.EnvironmentID,
		Title:              fmt.Sprintf("%s 模板版本升级到 %s", app.ServiceName, chartVersion),
		Description:        fmt.Sprintf("将 Chart 版本从 %s 升级到 %s。", app.ChartVersion, chartVersion),
		TargetChartVersion: chartVersion,
		TargetBranch:       app.Environment.GitBranch,
		Status:             models.DeliveryReleaseStatusDraft,
		CreatedBy:          createdBy,
	}
	changes := []models.DeliveryReleaseChange{
		{
			FilePath:  app.ApplicationPath,
			AfterYAML: afterYAML,
			Diff:      fmt.Sprintf("更新服务 %s 的模板版本：%s -> %s。", app.ServiceName, app.ChartVersion, chartVersion),
		},
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(release).Error; err != nil {
			return err
		}
		for i := range changes {
			changes[i].ReleaseID = release.ID
		}
		return tx.Create(&changes).Error
	}); err != nil {
		return nil, err
	}
	return release, nil
}

func (s *DeliveryService) buildAppTemplateUpgradeYAML(appID uint, chartVersion string) (*models.DeliveryApp, string, error) {
	app, err := s.GetApp(appID)
	if err != nil {
		return nil, "", err
	}
	if app.Environment == nil || app.Template == nil {
		return nil, "", errors.New("delivery app environment or template is not loaded")
	}
	if app.Status != models.DeliveryAppStatusActive {
		return nil, "", fmt.Errorf("service app must be active before template upgrade, current status: %s", app.Status)
	}
	chartVersion = strings.TrimSpace(chartVersion)
	if chartVersion == "" {
		return nil, "", errors.New("target chart version is required")
	}
	if chartVersion == app.ChartVersion {
		return nil, "", errors.New("target chart version is the same as current version")
	}
	var version models.DeliveryTemplateVersion
	if err := s.db.First(&version, "template_id = ? AND chart_version = ? AND enabled = ? AND deprecated = ?", app.TemplateID, chartVersion, true, false).Error; err != nil {
		return nil, "", errors.New("target template version is not available")
	}
	options := OnboardServiceOptions{
		ProjectID:     app.ProjectID,
		EnvironmentID: app.EnvironmentID,
		ServiceName:   app.ServiceName,
		TemplateID:    app.TemplateID,
		ChartVersion:  chartVersion,
		ArgoCDAppName: app.ArgoCDAppName,
	}
	return app, buildArgoCDApplicationYAML(options, app.Environment, *app.Template, app.ValuesPath), nil
}

func (s *DeliveryService) applyReleaseTargets(release *models.DeliveryRelease, includeAppStatus bool) error {
	if release == nil || release.AppID == 0 {
		return nil
	}
	updates := map[string]interface{}{}
	if strings.TrimSpace(release.TargetChartVersion) != "" {
		updates["chart_version"] = release.TargetChartVersion
	}
	if includeAppStatus && strings.TrimSpace(release.TargetAppStatus) != "" {
		updates["status"] = release.TargetAppStatus
	}
	if len(updates) == 0 {
		return nil
	}
	return s.db.Model(&models.DeliveryApp{}).Where("id = ?", release.AppID).Updates(updates).Error
}

type OnboardServiceOptions struct {
	ProjectID                uint
	EnvironmentID            uint
	ServiceName              string
	TemplateID               uint
	ChartVersion             string
	ArgoCDAppName            string
	ImageRepository          string
	ImageTag                 string
	ImagePullPolicy          string
	ImagePullSecrets         []string
	Command                  []string
	Args                     []string
	Stdin                    bool
	TTY                      bool
	Privileged               bool
	PostStartCommand         []string
	PreStopCommand           []string
	PartOf                   string
	Replicas                 int
	RolloutStrategyType      string
	CanaryMaxUnavailable     string
	CanaryMaxSurge           string
	CanaryStepsYAML          string
	BlueGreenAutoPromotion   bool
	BlueGreenAutoSeconds     int
	BlueGreenScaleDownDelay  int
	BlueGreenPreviewReplicas int
	RolloutMinReadySeconds   int
	ContainerPort            int
	ServicePort              int
	ContainerEnvYAML         string
	ContainerPortsYAML       string
	ServicePortsYAML         string
	ReadinessEnabled         bool
	ReadinessPath            string
	ReadinessPort            string
	ReadinessScheme          string
	ReadinessType            string
	ReadinessCommand         []string
	ReadinessHTTPHeaders     []ProbeHTTPHeader
	ReadinessInitialDelay    int
	ReadinessPeriod          int
	ReadinessTimeout         int
	ReadinessSuccess         int
	ReadinessFailure         int
	LivenessEnabled          bool
	LivenessPath             string
	LivenessPort             string
	LivenessScheme           string
	LivenessType             string
	LivenessCommand          []string
	LivenessHTTPHeaders      []ProbeHTTPHeader
	LivenessInitialDelay     int
	LivenessPeriod           int
	LivenessTimeout          int
	LivenessSuccess          int
	LivenessFailure          int
	StartupEnabled           bool
	StartupPath              string
	StartupPort              string
	StartupScheme            string
	StartupType              string
	StartupCommand           []string
	StartupHTTPHeaders       []ProbeHTTPHeader
	StartupInitialDelay      int
	StartupPeriod            int
	StartupTimeout           int
	StartupSuccess           int
	StartupFailure           int
	CPURequest               string
	MemoryRequest            string
	EphemeralStorageRequest  string
	CPULimit                 string
	MemoryLimit              string
	EphemeralStorageLimit    string
	VolumeMountsYAML         string
	VolumesYAML              string
	PodYAML                  string
	ConfigMapData            map[string]string
	SecretData               map[string]string
	PersistenceEnabled       bool
	PVCName                  string
	PVCSize                  string
	StorageClassName         string
	ExtraValuesYAML          string
	AutoscalingEnabled       bool
	AutoscalingMinReplicas   int
	AutoscalingMaxReplicas   int
	AutoscalingCPU           int
	ScheduledScalingEnabled  bool
	ScheduledScalingTimezone string
	ScheduledScalingStart    string
	ScheduledScalingEnd      string
	ScheduledScalingReplicas int
}

type ProbeHTTPHeader struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

type OnboardServiceResult struct {
	App     *models.DeliveryApp     `json:"app"`
	Release *models.DeliveryRelease `json:"release"`
}

func (s *DeliveryService) PreviewServiceOnboard(options OnboardServiceOptions) (*DeliveryPreview, error) {
	env, template, changes, appName, err := s.buildOnboardServiceChanges(&options)
	if err != nil {
		return nil, err
	}
	files := previewFilesFromChanges(changes, "create")
	return &DeliveryPreview{
		Title:   fmt.Sprintf("接入服务 %s", options.ServiceName),
		Summary: fmt.Sprintf("将生成 %d 个文件，创建 Argo CD Application %s。", len(files), appName),
		Files:   files,
		References: []DeliveryPreviewItem{
			{Type: "helm-chart", Name: template.ChartPath, Description: fmt.Sprintf("模板仓库 %s，版本 %s。", template.ChartRepoURL, options.ChartVersion)},
			{Type: "values-repository", Name: env.Project.GitRepoURL, Description: fmt.Sprintf("业务 GitOps 仓库，values 从 %s 读取。", changes[0].FilePath)},
		},
		Impacts: []DeliveryPreviewItem{
			{Type: "argocd-application", Name: appName, Description: fmt.Sprintf("部署到集群 %s 的 %s 命名空间。", env.ArgoCDClusterName, env.Namespace)},
			{Type: "environment", Name: env.Name, Description: fmt.Sprintf("更新 clusters/%s/kustomization.yaml 引入服务 Application。", env.Name)},
		},
		Metadata: map[string]interface{}{
			"environment": env.Name,
			"namespace":   env.Namespace,
			"image":       fmt.Sprintf("%s:%s", options.ImageRepository, options.ImageTag),
		},
	}, nil
}

func (s *DeliveryService) OnboardService(options OnboardServiceOptions, createdBy uint) (*OnboardServiceResult, error) {
	env, _, changes, _, err := s.buildOnboardServiceChanges(&options)
	if err != nil {
		return nil, err
	}
	valuesPath := fmt.Sprintf("apps/%s/values-%s.yaml", options.ServiceName, env.Name)
	applicationPath := fmt.Sprintf("clusters/%s/%s-application.yaml", env.Name, options.ServiceName)

	app := &models.DeliveryApp{
		ProjectID:       options.ProjectID,
		EnvironmentID:   options.EnvironmentID,
		ServiceName:     options.ServiceName,
		TemplateID:      options.TemplateID,
		ChartVersion:    options.ChartVersion,
		ValuesPath:      valuesPath,
		ApplicationPath: applicationPath,
		ArgoCDAppName:   options.ArgoCDAppName,
		Status:          models.DeliveryAppStatusDraft,
		CreatedBy:       createdBy,
	}

	release := &models.DeliveryRelease{
		AppID:         0,
		EnvironmentID: options.EnvironmentID,
		Title:         fmt.Sprintf("%s 首次接入 %s", options.ServiceName, env.Name),
		Description:   "由应用交付服务接入向导自动生成 GitOps 文件。",
		ImageTag:      options.ImageTag,
		TargetBranch:  env.GitBranch,
		Status:        models.DeliveryReleaseStatusDraft,
		CreatedBy:     createdBy,
	}

	if err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(app).Error; err != nil {
			return err
		}
		release.AppID = app.ID
		if err := tx.Create(release).Error; err != nil {
			return err
		}
		for i := range changes {
			changes[i].ReleaseID = release.ID
		}
		return tx.Create(&changes).Error
	}); err != nil {
		return nil, err
	}
	return &OnboardServiceResult{App: app, Release: release}, nil
}

func (s *DeliveryService) buildOnboardServiceChanges(options *OnboardServiceOptions) (*models.DeliveryEnvironment, models.DeliveryTemplate, []models.DeliveryReleaseChange, string, error) {
	env, err := s.GetEnvironment(options.EnvironmentID)
	if err != nil {
		return nil, models.DeliveryTemplate{}, nil, "", err
	}
	if environmentLifecycleStatus(env) != models.DeliveryEnvironmentLifecycleActive {
		return nil, models.DeliveryTemplate{}, nil, "", fmt.Errorf("环境当前不是 active 状态，当前生命周期状态：%s", environmentLifecycleStatus(env))
	}
	var template models.DeliveryTemplate
	if err := s.db.First(&template, options.TemplateID).Error; err != nil {
		return nil, models.DeliveryTemplate{}, nil, "", err
	}
	if options.ProjectID == 0 {
		options.ProjectID = env.ProjectID
	}
	if err := s.ensureProjectActive(options.ProjectID); err != nil {
		return nil, models.DeliveryTemplate{}, nil, "", err
	}
	if strings.TrimSpace(options.ChartVersion) == "" {
		chartVersion, err := s.resolveDefaultTemplateChartVersion(template)
		if err != nil {
			return nil, models.DeliveryTemplate{}, nil, "", err
		}
		options.ChartVersion = chartVersion
	}
	if options.ArgoCDAppName == "" {
		options.ArgoCDAppName = fmt.Sprintf("%s-%s", options.ServiceName, env.Name)
	}
	valuesPath := fmt.Sprintf("apps/%s/values-%s.yaml", options.ServiceName, env.Name)
	applicationPath := fmt.Sprintf("clusters/%s/%s-application.yaml", env.Name, options.ServiceName)
	kustomizationPath := fmt.Sprintf("clusters/%s/kustomization.yaml", env.Name)
	diff := fmt.Sprintf("创建服务 %s 的 values、Argo CD Application 和环境 kustomization。", options.ServiceName)
	changes := []models.DeliveryReleaseChange{
		{FilePath: valuesPath, AfterYAML: buildRolloutServiceValuesYAML(*options, env), Diff: diff},
		{FilePath: applicationPath, AfterYAML: buildArgoCDApplicationYAML(*options, env, template, valuesPath), Diff: diff},
		{FilePath: kustomizationPath, AfterYAML: fmt.Sprintf("resources:\n  - %s-application.yaml\n", options.ServiceName), Diff: diff},
	}
	return env, template, changes, options.ArgoCDAppName, nil
}

func (s *DeliveryService) GetApplicationStatus(ctx context.Context, appID uint) (*argocd.ApplicationResponse, error) {
	app, err := s.GetApp(appID)
	if err != nil {
		return nil, err
	}
	if app.Environment == nil {
		return nil, errors.New("delivery app environment is not loaded")
	}
	if app.Status == models.DeliveryAppStatusDisabled || app.Status == models.DeliveryAppStatusArchived {
		return nil, fmt.Errorf("service app status %s cannot query Argo CD runtime status", app.Status)
	}
	client, argocdCfg, err := s.argoCDClientForEnvironment(app.Environment)
	if err != nil {
		return nil, err
	}
	status, err := client.GetApplication(ctx, app.ArgoCDAppName, app.Environment.ArgoCDProject)
	if err != nil {
		return nil, err
	}
	status.ConsoleURL = s.argoCDApplicationConsoleURL(argocdCfg.BaseURL, app.Environment.ArgoCDProject, app.ArgoCDAppName)
	status.RolloutURL = s.argoCDRolloutConsoleURL(argocdCfg.BaseURL, app.Environment.ArgoCDProject, app.ArgoCDAppName, app.Environment.Namespace, app.ServiceName+"-rollout")
	return status, nil
}

func (s *DeliveryService) argoCDApplicationConsoleURL(baseURL, project, appName string) string {
	base := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if base == "" || strings.TrimSpace(appName) == "" {
		return ""
	}
	if strings.TrimSpace(project) == "" {
		return base + "/applications/" + url.PathEscape(appName)
	}
	return base + "/applications/" + url.PathEscape(project) + "/" + url.PathEscape(appName)
}

func (s *DeliveryService) argoCDRolloutConsoleURL(baseURL, project, appName, namespace, rolloutName string) string {
	appURL := s.argoCDApplicationConsoleURL(baseURL, project, appName)
	if appURL == "" || strings.TrimSpace(namespace) == "" || strings.TrimSpace(rolloutName) == "" {
		return appURL
	}
	resource := fmt.Sprintf("argoproj.io/Rollout/%s/%s", namespace, rolloutName)
	return appURL + "?resource=" + url.QueryEscape(resource)
}

func (s *DeliveryService) ListReleases(appID, environmentID uint, status string) ([]models.DeliveryRelease, error) {
	var releases []models.DeliveryRelease
	query := s.db.Preload("App").Preload("Environment").Order("created_at DESC")
	if appID > 0 {
		query = query.Where("app_id = ?", appID)
	}
	if environmentID > 0 {
		query = query.Where("environment_id = ?", environmentID)
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	err := query.Find(&releases).Error
	return releases, err
}

func (s *DeliveryService) GetRelease(id uint) (*models.DeliveryRelease, error) {
	var release models.DeliveryRelease
	if err := s.db.Preload("App").Preload("Environment").First(&release, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("delivery release not found")
		}
		return nil, err
	}
	return &release, nil
}

func (s *DeliveryService) CreateRelease(release *models.DeliveryRelease, changes []models.DeliveryReleaseChange) error {
	if release.AppID > 0 {
		app, err := s.GetApp(release.AppID)
		if err != nil {
			return err
		}
		if err := s.ensureProjectActive(app.ProjectID); err != nil {
			return err
		}
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(release).Error; err != nil {
			return err
		}
		for i := range changes {
			changes[i].ReleaseID = release.ID
		}
		if len(changes) > 0 {
			if err := tx.Create(&changes).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *DeliveryService) DeleteRelease(id uint) error {
	release, err := s.GetRelease(id)
	if err != nil {
		return err
	}
	if release.Status != models.DeliveryReleaseStatusDraft && release.Status != models.DeliveryReleaseStatusRejected {
		return fmt.Errorf("只能删除草稿或已驳回的发布单，当前状态：%s", release.Status)
	}
	if strings.TrimSpace(release.MRURL) != "" || strings.TrimSpace(release.MRIID) != "" {
		return errors.New("发布单已创建 MR，不能直接删除")
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("release_id = ?", release.ID).Delete(&models.DeliveryReleaseChange{}).Error; err != nil {
			return err
		}
		if err := tx.Where("release_id = ?", release.ID).Delete(&models.DeliveryApproval{}).Error; err != nil {
			return err
		}
		if err := tx.Where("release_id = ?", release.ID).Delete(&models.DeliveryRuntimeApproval{}).Error; err != nil {
			return err
		}
		if err := tx.Where("release_id = ?", release.ID).Delete(&models.DeliveryOperation{}).Error; err != nil {
			return err
		}
		if err := tx.Delete(&models.DeliveryRelease{}, release.ID).Error; err != nil {
			return err
		}
		var remaining int64
		if err := tx.Model(&models.DeliveryRelease{}).Where("app_id = ?", release.AppID).Count(&remaining).Error; err != nil {
			return err
		}
		if remaining == 0 {
			var app models.DeliveryApp
			if err := tx.First(&app, release.AppID).Error; err == nil && app.Status == models.DeliveryAppStatusDraft {
				if err := tx.Delete(&models.DeliveryApp{}, app.ID).Error; err != nil {
					return err
				}
			} else if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
		}
		return nil
	})
}

func (s *DeliveryService) ListReleaseChanges(releaseID uint) ([]models.DeliveryReleaseChange, error) {
	var changes []models.DeliveryReleaseChange
	err := s.db.Where("release_id = ?", releaseID).Order("created_at ASC").Find(&changes).Error
	return changes, err
}

func (s *DeliveryService) PreviewRelease(releaseID uint) (*DeliveryPreview, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	changes, err := s.ListReleaseChanges(releaseID)
	if err != nil {
		return nil, err
	}
	appName := fmt.Sprintf("%d", release.AppID)
	if release.App != nil {
		appName = release.App.ServiceName
	}
	envName := fmt.Sprintf("%d", release.EnvironmentID)
	if release.Environment != nil {
		envName = release.Environment.Name
	}
	warnings := []string{}
	if len(changes) == 0 {
		warnings = append(warnings, "当前发布单没有文件变更，无法创建有效 MR。")
	}
	return &DeliveryPreview{
		Title:    fmt.Sprintf("发布单 %s 变更预览", release.Title),
		Summary:  fmt.Sprintf("将向 %s 分支提交 %d 个文件变更。", release.TargetBranch, len(changes)),
		Files:    previewFilesFromChanges(changes, "update"),
		Warnings: warnings,
		Impacts: []DeliveryPreviewItem{
			{Type: "service", Name: appName, Description: "发布单关联的服务实例。"},
			{Type: "environment", Name: envName, Description: "发布单目标环境。"},
			{Type: "branch", Name: release.TargetBranch, Description: "MR 合入目标分支。"},
		},
		Metadata: map[string]interface{}{
			"status":       release.Status,
			"imageTag":     release.ImageTag,
			"sourceBranch": release.SourceBranch,
			"targetBranch": release.TargetBranch,
			"mrUrl":        release.MRURL,
		},
	}, nil
}

func (s *DeliveryService) GetReleaseOnboardForm(releaseID uint) (map[string]interface{}, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if release.Status != models.DeliveryReleaseStatusDraft && release.Status != models.DeliveryReleaseStatusRejected {
		return nil, fmt.Errorf("只能基于草稿或已驳回的发布单重新编辑，当前状态：%s", release.Status)
	}
	if strings.TrimSpace(release.MRURL) != "" || strings.TrimSpace(release.MRIID) != "" {
		return nil, errors.New("发布单已创建 MR，不能重新编辑接入表单")
	}
	if release.App == nil {
		return nil, errors.New("release app is not loaded")
	}
	changes, err := s.ListReleaseChanges(releaseID)
	if err != nil {
		return nil, err
	}
	valuesYAML := ""
	for _, change := range changes {
		if strings.HasSuffix(change.FilePath, ".yaml") && strings.Contains(change.FilePath, "/values-") {
			valuesYAML = change.AfterYAML
			break
		}
	}
	if strings.TrimSpace(valuesYAML) == "" {
		return nil, errors.New("发布单没有可回填的 values 文件")
	}
	values := map[string]interface{}{}
	if err := yaml.Unmarshal([]byte(valuesYAML), &values); err != nil {
		return nil, fmt.Errorf("解析 values 失败：%w", err)
	}
	return onboardFormFromValues(release, values), nil
}

type CreateReleaseMergeRequestOptions struct {
	SourceBranch string
	TargetBranch string
	Title        string
	Description  string
}

func onboardFormFromValues(release *models.DeliveryRelease, values map[string]interface{}) map[string]interface{} {
	app := release.App
	form := map[string]interface{}{
		"projectId":                      app.ProjectID,
		"environmentId":                  app.EnvironmentID,
		"templateId":                     app.TemplateID,
		"chartVersion":                   app.ChartVersion,
		"serviceName":                    app.ServiceName,
		"argocdAppName":                  app.ArgoCDAppName,
		"imagePullPolicy":                "Always",
		"replicas":                       1,
		"stdin":                          false,
		"tty":                            false,
		"privileged":                     false,
		"readinessEnabled":               true,
		"livenessEnabled":                true,
		"startupEnabled":                 false,
		"rolloutStrategyType":            "canary",
		"canaryMaxUnavailableValue":      0,
		"canaryMaxUnavailableUnit":       "",
		"canaryMaxSurgeValue":            25,
		"canaryMaxSurgeUnit":             "%",
		"blueGreenAutoPromotion":         false,
		"blueGreenScaleDownDelaySeconds": 30,
		"rolloutMinReadySeconds":         0,
		"configMapEnabled":               false,
		"secretEnabled":                  false,
		"persistenceEnabled":             false,
		"autoscalingEnabled":             false,
		"scheduledScalingEnabled":        false,
		"dnsPolicy":                      "ClusterFirst",
		"restartPolicy":                  "Always",
		"terminationGracePeriodSeconds":  30,
	}
	if service := asMap(values["service"]); service != nil {
		form["partOf"] = stringValue(service["partOf"])
	}
	if image := asMap(values["image"]); image != nil {
		form["imageRepository"] = stringValue(image["repository"])
		form["imageTag"] = stringValue(image["tag"])
		form["imagePullPolicy"] = firstNonEmpty(stringValue(image["pullPolicy"]), "Always")
		form["imagePullSecretsText"] = strings.Join(stringList(image["pullSecrets"]), "\n")
	}
	if rollout := asMap(values["rollout"]); rollout != nil {
		form["replicas"] = intValue(rollout["replicas"])
		form["rolloutMinReadySeconds"] = nonNegative(intValue(rollout["minReadySeconds"]))
		if strategy := asMap(rollout["strategy"]); strategy != nil {
			strategyType := firstNonEmpty(stringValue(strategy["type"]), "canary")
			form["rolloutStrategyType"] = strategyType
			if canary := asMap(strategy["canary"]); canary != nil {
				form["canaryMaxSurgeValue"], form["canaryMaxSurgeUnit"] = splitAmount(firstNonEmpty(stringValue(canary["maxSurge"]), "25%"))
				form["canaryMaxUnavailableValue"], form["canaryMaxUnavailableUnit"] = splitAmount(firstNonEmpty(stringValue(canary["maxUnavailable"]), "0"))
				form["canarySteps"] = canaryStepsFromValues(canary["steps"])
			}
			if blueGreen := asMap(strategy["blueGreen"]); blueGreen != nil {
				form["blueGreenAutoPromotion"] = boolValue(blueGreen["autoPromotionEnabled"])
				form["blueGreenAutoPromotionSeconds"] = intValue(blueGreen["autoPromotionSeconds"])
				form["blueGreenScaleDownDelaySeconds"] = firstPositive(intValue(blueGreen["scaleDownDelaySeconds"]), 30)
				if previewReplicas := intValue(blueGreen["previewReplicaCount"]); previewReplicas > 0 {
					form["blueGreenPreviewReplicaCount"] = previewReplicas
				}
			}
		}
	}
	if container := asMap(values["container"]); container != nil {
		form["stdin"] = boolValue(container["stdin"])
		form["tty"] = boolValue(container["tty"])
		form["containerPorts"] = portsFromValues(container["ports"], "container")
		form["envVars"] = envRowsFromValues(container["env"])
		form["commandText"] = strings.Join(stringList(container["command"]), "\n")
		form["argsText"] = strings.Join(stringList(container["args"]), "\n")
		if securityContext := asMap(container["securityContext"]); securityContext != nil {
			form["privileged"] = boolValue(securityContext["privileged"])
		}
		if lifecycle := asMap(container["lifecycle"]); lifecycle != nil {
			if postStart := asMap(lifecycle["postStart"]); postStart != nil {
				if execBlock := asMap(postStart["exec"]); execBlock != nil {
					form["postStartCommandText"] = strings.Join(stringList(execBlock["command"]), "\n")
				}
			}
			if preStop := asMap(lifecycle["preStop"]); preStop != nil {
				if execBlock := asMap(preStop["exec"]); execBlock != nil {
					form["preStopCommandText"] = strings.Join(stringList(execBlock["command"]), "\n")
				}
			}
		}
	}
	if servicePort := asMap(values["servicePort"]); servicePort != nil {
		form["servicePorts"] = portsFromValues(servicePort["ports"], "service")
	}
	if probes := asMap(values["probes"]); probes != nil {
		fillProbeForm(form, "readiness", asMap(probes["readiness"]))
		fillProbeForm(form, "liveness", asMap(probes["liveness"]))
		fillProbeForm(form, "startup", asMap(probes["startup"]))
	}
	if resources := asMap(values["resources"]); resources != nil {
		if requests := asMap(resources["requests"]); requests != nil {
			form["cpuRequest"] = stringValue(requests["cpu"])
			form["memoryRequest"] = stringValue(requests["memory"])
			form["ephemeralStorageRequest"] = stringValue(requests["ephemeral-storage"])
		}
		if limits := asMap(resources["limits"]); limits != nil {
			form["cpuLimit"] = stringValue(limits["cpu"])
			form["memoryLimit"] = stringValue(limits["memory"])
			form["ephemeralStorageLimit"] = stringValue(limits["ephemeral-storage"])
		}
	}
	fillVolumeForm(form, values["volumeMounts"], values["volumes"])
	fillConfigDataForm(form, "configMap", "configmap", "configMapRows", "data", values)
	fillConfigDataForm(form, "secret", "secret", "secretRows", "stringData", values)
	if autoscaling := asMap(values["autoscaling"]); autoscaling != nil && boolValue(autoscaling["enabled"]) {
		form["autoscalingEnabled"] = true
		form["autoscalingMinReplicas"] = intValue(autoscaling["minReplicas"])
		form["autoscalingMaxReplicas"] = intValue(autoscaling["maxReplicas"])
		form["autoscalingCpu"] = autoscalingCPU(autoscaling["metrics"])
	}
	if scheduled := asMap(values["scheduledScaling"]); scheduled != nil && boolValue(scheduled["enabled"]) {
		form["scheduledScalingEnabled"] = true
		form["scheduledScalingTimezone"] = stringValue(scheduled["timezone"])
		form["scheduledScalingStart"] = stringValue(scheduled["start"])
		form["scheduledScalingEnd"] = stringValue(scheduled["end"])
		form["scheduledScalingReplicas"] = intValue(scheduled["desiredReplicas"])
	}
	if persistence := asMap(values["persistence"]); persistence != nil && boolValue(persistence["enabled"]) {
		if claims := asList(persistence["claims"]); len(claims) > 0 {
			if claim := asMap(claims[0]); claim != nil {
				form["persistenceEnabled"] = true
				form["pvcName"] = stringValue(claim["name"])
				form["pvcSize"] = stringValue(claim["size"])
				form["storageClassName"] = stringValue(claim["storageClassName"])
			}
		}
	}
	if pod := asMap(values["pod"]); pod != nil {
		form["podLabels"] = kvRowsFromMap(asMap(pod["labels"]))
		form["podAnnotations"] = kvRowsFromMap(asMap(pod["annotations"]))
		if dnsPolicy := stringValue(pod["dnsPolicy"]); dnsPolicy != "" {
			form["dnsPolicy"] = dnsPolicy
		}
		if restartPolicy := stringValue(pod["restartPolicy"]); restartPolicy != "" {
			form["restartPolicy"] = restartPolicy
		}
		if grace := intValue(pod["terminationGracePeriodSeconds"]); grace > 0 {
			form["terminationGracePeriodSeconds"] = grace
		}
	}
	return form
}

func asMap(value interface{}) map[string]interface{} {
	if value == nil {
		return nil
	}
	if result, ok := value.(map[string]interface{}); ok {
		return result
	}
	return nil
}

func asList(value interface{}) []interface{} {
	if value == nil {
		return nil
	}
	if result, ok := value.([]interface{}); ok {
		return result
	}
	return nil
}

func stringValue(value interface{}) string {
	switch typed := value.(type) {
	case nil:
		return ""
	case string:
		return typed
	case int:
		return fmt.Sprintf("%d", typed)
	case int64:
		return fmt.Sprintf("%d", typed)
	case float64:
		if typed == float64(int64(typed)) {
			return fmt.Sprintf("%d", int64(typed))
		}
		return fmt.Sprintf("%v", typed)
	case bool:
		if typed {
			return "true"
		}
		return "false"
	default:
		return fmt.Sprintf("%v", typed)
	}
}

func intValue(value interface{}) int {
	switch typed := value.(type) {
	case int:
		return typed
	case int64:
		return int(typed)
	case float64:
		return int(typed)
	case string:
		var result int
		if _, err := fmt.Sscanf(typed, "%d", &result); err == nil {
			return result
		}
	}
	return 0
}

func boolValue(value interface{}) bool {
	switch typed := value.(type) {
	case bool:
		return typed
	case string:
		return typed == "true"
	default:
		return false
	}
}

func stringList(value interface{}) []string {
	items := asList(value)
	result := make([]string, 0, len(items))
	for _, item := range items {
		text := strings.TrimSpace(stringValue(item))
		if text != "" {
			result = append(result, text)
		}
	}
	return result
}

func splitAmount(value string) (int, string) {
	value = strings.TrimSpace(value)
	if value == "" {
		return 0, ""
	}
	unit := ""
	if strings.HasSuffix(value, "%") {
		unit = "%"
		value = strings.TrimSuffix(value, "%")
	}
	var number int
	if _, err := fmt.Sscanf(value, "%d", &number); err != nil {
		return 0, unit
	}
	return number, unit
}

func canaryStepsFromValues(value interface{}) []map[string]interface{} {
	items := asList(value)
	result := make([]map[string]interface{}, 0, len(items))
	for index := 0; index < len(items); index++ {
		item := asMap(items[index])
		if item == nil {
			continue
		}
		if weight := intValue(item["setWeight"]); weight >= 0 {
			row := map[string]interface{}{"weight": weight, "pauseType": "none"}
			if index+1 < len(items) {
				if pause := asMap(asMap(items[index+1])["pause"]); pause != nil {
					if duration := stringValue(pause["duration"]); duration != "" {
						row["pauseType"] = "duration"
						row["duration"] = duration
					} else {
						row["pauseType"] = "manual"
					}
					index++
				}
			}
			result = append(result, row)
		}
	}
	return result
}

func portsFromValues(value interface{}, mode string) []map[string]interface{} {
	items := asList(value)
	result := make([]map[string]interface{}, 0, len(items))
	for _, item := range items {
		port := asMap(item)
		if port == nil {
			continue
		}
		row := map[string]interface{}{
			"name":     stringValue(port["name"]),
			"protocol": firstNonEmpty(stringValue(port["protocol"]), "TCP"),
		}
		if mode == "container" {
			row["containerPort"] = intValue(port["containerPort"])
		} else {
			row["port"] = intValue(port["port"])
			row["targetPort"] = stringValue(port["targetPort"])
		}
		result = append(result, row)
	}
	return result
}

func envRowsFromValues(value interface{}) []map[string]interface{} {
	items := asList(value)
	result := make([]map[string]interface{}, 0, len(items))
	for _, item := range items {
		env := asMap(item)
		if env == nil {
			continue
		}
		row := map[string]interface{}{"name": stringValue(env["name"]), "type": "literal", "value": stringValue(env["value"])}
		if valueFrom := asMap(env["valueFrom"]); valueFrom != nil {
			if fieldRef := asMap(valueFrom["fieldRef"]); fieldRef != nil {
				row["type"] = "fieldRef"
				row["value"] = stringValue(fieldRef["fieldPath"])
			}
			if cm := asMap(valueFrom["configMapKeyRef"]); cm != nil {
				row["type"] = "configMapKeyRef"
				row["value"] = fmt.Sprintf("%s:%s", stringValue(cm["name"]), stringValue(cm["key"]))
			}
			if secret := asMap(valueFrom["secretKeyRef"]); secret != nil {
				row["type"] = "secretKeyRef"
				row["value"] = fmt.Sprintf("%s:%s", stringValue(secret["name"]), stringValue(secret["key"]))
			}
		}
		result = append(result, row)
	}
	return result
}

func fillProbeForm(form map[string]interface{}, prefix string, probe map[string]interface{}) {
	if probe == nil {
		form[prefix+"Enabled"] = false
		return
	}
	form[prefix+"Enabled"] = boolValue(probe["enabled"])
	form[prefix+"Type"] = firstNonEmpty(stringValue(probe["type"]), "http")
	form[prefix+"Path"] = stringValue(probe["path"])
	form[prefix+"Port"] = stringValue(probe["port"])
	form[prefix+"Scheme"] = firstNonEmpty(stringValue(probe["scheme"]), "HTTP")
	form[prefix+"InitialDelaySeconds"] = intValue(probe["initialDelaySeconds"])
	form[prefix+"PeriodSeconds"] = intValue(probe["periodSeconds"])
	form[prefix+"TimeoutSeconds"] = intValue(probe["timeoutSeconds"])
	form[prefix+"SuccessThreshold"] = intValue(probe["successThreshold"])
	form[prefix+"FailureThreshold"] = intValue(probe["failureThreshold"])
	form[prefix+"CommandText"] = strings.Join(stringList(probe["command"]), "\n")
	form[prefix+"HttpHeaders"] = httpHeaderRowsFromValues(probe["httpHeaders"])
}

func httpHeaderRowsFromValues(value interface{}) []map[string]interface{} {
	items := asList(value)
	result := make([]map[string]interface{}, 0, len(items))
	for _, item := range items {
		header := asMap(item)
		if header != nil {
			result = append(result, map[string]interface{}{"name": stringValue(header["name"]), "value": stringValue(header["value"])})
		}
	}
	return result
}

func fillVolumeForm(form map[string]interface{}, mountsValue interface{}, volumesValue interface{}) {
	mounts := map[string]map[string]interface{}{}
	for _, item := range asList(mountsValue) {
		mount := asMap(item)
		if mount == nil {
			continue
		}
		name := stringValue(mount["name"])
		if name != "" {
			mounts[name] = mount
		}
	}
	localVolumes := []map[string]interface{}{}
	emptyDirVolumes := []map[string]interface{}{}
	pvcMounts := []map[string]interface{}{}
	for _, item := range asList(volumesValue) {
		volume := asMap(item)
		if volume == nil {
			continue
		}
		name := stringValue(volume["name"])
		mount := mounts[name]
		base := map[string]interface{}{
			"name":      name,
			"mountPath": stringValue(mount["mountPath"]),
			"subPath":   stringValue(mount["subPath"]),
		}
		if hostPath := asMap(volume["hostPath"]); hostPath != nil {
			base["hostPath"] = stringValue(hostPath["path"])
			localVolumes = append(localVolumes, base)
			continue
		}
		if emptyDir := asMap(volume["emptyDir"]); emptyDir != nil {
			base["medium"] = firstNonEmpty(stringValue(emptyDir["medium"]), "default")
			base["sizeLimit"] = stringValue(emptyDir["sizeLimit"])
			emptyDirVolumes = append(emptyDirVolumes, base)
			continue
		}
		if _, ok := volume["emptyDir"]; ok {
			base["medium"] = "default"
			emptyDirVolumes = append(emptyDirVolumes, base)
			continue
		}
		if pvc := asMap(volume["persistentVolumeClaim"]); pvc != nil {
			base["claimName"] = stringValue(pvc["claimName"])
			pvcMounts = append(pvcMounts, base)
		}
	}
	form["localVolumes"] = localVolumes
	form["emptyDirVolumes"] = emptyDirVolumes
	form["pvcMounts"] = pvcMounts
}

func fillConfigDataForm(form map[string]interface{}, enabledKey string, valuesKey string, rowsKey string, field string, values map[string]interface{}) {
	block := asMap(values[valuesKey])
	if block == nil || !boolValue(block["enabled"]) {
		return
	}
	form[enabledKey+"Enabled"] = true
	form[rowsKey] = kvRowsFromMap(asMap(block[field]))
}

func kvRowsFromMap(values map[string]interface{}) []map[string]interface{} {
	if len(values) == 0 {
		return []map[string]interface{}{}
	}
	keys := make([]string, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	rows := make([]map[string]interface{}, 0, len(keys))
	for _, key := range keys {
		rows = append(rows, map[string]interface{}{"key": key, "value": stringValue(values[key])})
	}
	return rows
}

func autoscalingCPU(value interface{}) int {
	for _, item := range asList(value) {
		metric := asMap(item)
		if metric == nil {
			continue
		}
		resource := asMap(metric["resource"])
		if resource == nil || stringValue(resource["name"]) != "cpu" {
			continue
		}
		target := asMap(resource["target"])
		if target == nil {
			continue
		}
		if cpu := intValue(target["averageUtilization"]); cpu > 0 {
			return cpu
		}
	}
	return 80
}

func previewFilesFromChanges(changes []models.DeliveryReleaseChange, defaultAction string) []DeliveryPreviewFile {
	files := make([]DeliveryPreviewFile, 0, len(changes))
	for _, change := range changes {
		action := defaultAction
		if strings.TrimSpace(change.BeforeYAML) == "" && strings.TrimSpace(change.AfterYAML) != "" {
			action = "create"
		}
		if strings.TrimSpace(change.AfterYAML) == "" && strings.Contains(change.Diff, "删除") {
			action = "delete"
		}
		files = append(files, DeliveryPreviewFile{
			Path:     change.FilePath,
			Action:   action,
			Language: "yaml",
			Before:   change.BeforeYAML,
			After:    change.AfterYAML,
			Diff:     change.Diff,
		})
	}
	return files
}

func (s *DeliveryService) CreateMergeRequestForRelease(ctx context.Context, releaseID uint, options CreateReleaseMergeRequestOptions) (*models.DeliveryRelease, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if release.Status != models.DeliveryReleaseStatusApproved {
		return nil, errors.New("only approved release can create merge request")
	}
	if strings.TrimSpace(release.MRIID) != "" || strings.TrimSpace(release.MRURL) != "" {
		return nil, errors.New("release already has merge request")
	}

	var app models.DeliveryApp
	if err := s.db.Preload("Project").Preload("Environment").First(&app, release.AppID).Error; err != nil {
		return nil, err
	}
	if app.Project == nil {
		return nil, errors.New("delivery project not loaded")
	}

	changes, err := s.ListReleaseChanges(releaseID)
	if err != nil {
		return nil, err
	}
	if len(changes) == 0 {
		return nil, errors.New("release has no file changes")
	}

	projectPath, err := gitlab.ProjectPathFromRepoURL(app.Project.GitRepoURL)
	if err != nil {
		return nil, err
	}

	targetBranch := firstNonEmpty(options.TargetBranch, release.TargetBranch)
	if targetBranch == "" {
		return nil, errors.New("target branch is required")
	}
	sourceBranch := firstNonEmpty(options.SourceBranch, release.SourceBranch)
	if sourceBranch == "" {
		sourceBranch = fmt.Sprintf("release/%s/%d", app.ServiceName, release.ID)
	}

	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	actions, err := s.buildGitLabCommitActions(ctx, client, projectPath, targetBranch, changes)
	if err != nil {
		return nil, err
	}
	commit, err := client.CreateCommit(ctx, projectPath, gitlab.CreateCommitRequest{
		Branch:        sourceBranch,
		StartBranch:   targetBranch,
		CommitMessage: fmt.Sprintf("delivery: %s", release.Title),
		Actions:       actions,
	})
	if err != nil {
		return nil, err
	}

	description := options.Description
	if description == "" {
		description = buildMergeRequestDescription(release, app, changes)
	}
	title := firstNonEmpty(options.Title, release.Title)
	mr, err := client.CreateMergeRequest(ctx, projectPath, gitlab.CreateMergeRequestRequest{
		SourceBranch:       sourceBranch,
		TargetBranch:       targetBranch,
		Title:              title,
		Description:        description,
		RemoveSourceBranch: true,
	})
	if err != nil {
		return nil, err
	}

	nowStatus := models.DeliveryReleaseStatusMRCreated
	updates := map[string]interface{}{
		"source_branch": sourceBranch,
		"target_branch": targetBranch,
		"mr_url":        mr.WebURL,
		"mr_iid":        fmt.Sprintf("%d", mr.IID),
		"head_commit":   commit.ID,
		"status":        nowStatus,
	}
	if err := s.db.Model(&models.DeliveryRelease{}).Where("id = ?", releaseID).Updates(updates).Error; err != nil {
		return nil, err
	}
	return s.GetRelease(releaseID)
}

func (s *DeliveryService) buildGitLabCommitActions(ctx context.Context, client *gitlab.Client, projectPath, targetBranch string, changes []models.DeliveryReleaseChange) ([]gitlab.CommitAction, error) {
	actions := make([]gitlab.CommitAction, 0, len(changes))
	for _, change := range changes {
		action := "update"
		if strings.TrimSpace(change.AfterYAML) == "" && strings.Contains(change.Diff, "删除") {
			if _, err := client.GetRepositoryFileRaw(ctx, projectPath, change.FilePath, targetBranch); err != nil {
				if errors.Is(err, gitlab.ErrFileNotFound) {
					continue
				}
				return nil, err
			}
			actions = append(actions, gitlab.CommitAction{Action: "delete", FilePath: change.FilePath})
			continue
		}
		if imageTag := imageTagFromDirective(change.AfterYAML); imageTag != "" {
			existing, err := client.GetRepositoryFileRaw(ctx, projectPath, change.FilePath, targetBranch)
			if err != nil {
				return nil, err
			}
			change.AfterYAML = setImageTagInValuesYAML(existing, imageTag)
		}
		if strings.TrimSpace(change.BeforeYAML) == "" {
			action = "create"
			if existing, err := client.GetRepositoryFileRaw(ctx, projectPath, change.FilePath, targetBranch); err == nil {
				action = "update"
				if strings.HasSuffix(change.FilePath, "kustomization.yaml") {
					resource := firstKustomizationResource(change.AfterYAML)
					removeResource := kustomizationRemoveResource(change.AfterYAML)
					if removeResource != "" {
						change.AfterYAML = removeKustomizationResource(existing, removeResource)
					} else if resource == "" && strings.TrimSpace(change.AfterYAML) == "resources: []" {
						change.AfterYAML = existing
					} else {
						change.AfterYAML = mergeKustomizationResource(existing, resource)
					}
				}
			} else if !errors.Is(err, gitlab.ErrFileNotFound) {
				return nil, err
			}
		}
		actions = append(actions, gitlab.CommitAction{
			Action:   action,
			FilePath: change.FilePath,
			Content:  change.AfterYAML,
		})
	}
	return actions, nil
}

func (s *DeliveryService) RefreshMergeRequestStatus(ctx context.Context, releaseID uint) (*models.DeliveryRelease, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(release.MRIID) == "" {
		return nil, errors.New("release has no merge request")
	}

	var app models.DeliveryApp
	if err := s.db.Preload("Project").First(&app, release.AppID).Error; err != nil {
		return nil, err
	}
	if app.Project == nil {
		return nil, errors.New("delivery project not loaded")
	}
	projectPath, err := gitlab.ProjectPathFromRepoURL(app.Project.GitRepoURL)
	if err != nil {
		return nil, err
	}

	client, err := s.gitLabClient()
	if err != nil {
		return nil, err
	}
	mr, err := client.GetMergeRequest(ctx, projectPath, release.MRIID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}
	if mr.WebURL != "" {
		updates["mr_url"] = mr.WebURL
	}
	if mr.State == "merged" {
		now := time.Now()
		updates["status"] = models.DeliveryReleaseStatusSyncPending
		updates["merged_at"] = now
	}
	if mr.State == "closed" {
		updates["status"] = models.DeliveryReleaseStatusRejected
	}
	if len(updates) > 0 {
		if err := s.db.Model(&models.DeliveryRelease{}).Where("id = ?", releaseID).Updates(updates).Error; err != nil {
			return nil, err
		}
	}
	updated, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if mr.State == "merged" {
		if err := s.applyReleaseTargets(updated, false); err != nil {
			return nil, err
		}
	}
	return updated, nil
}

func (s *DeliveryService) RefreshRuntimeStatus(ctx context.Context, releaseID uint) (*models.DeliveryRelease, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	status, err := s.GetApplicationStatus(ctx, release.AppID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{
		"argocd_revision": status.Status.Sync.Revision,
	}
	now := time.Now()
	if status.Status.Health.Status == "Suspended" && (release.Status == models.DeliveryReleaseStatusSyncing || release.Status == models.DeliveryReleaseStatusRolloutRunning) {
		updates["status"] = models.DeliveryReleaseStatusWaitingPromote
	}
	if status.Status.Sync.Status == "Synced" && status.Status.Health.Status == "Healthy" {
		if release.Status == models.DeliveryReleaseStatusSyncing || release.Status == models.DeliveryReleaseStatusRolloutRunning {
			updates["status"] = models.DeliveryReleaseStatusWaitingPromote
		}
		if release.Status == models.DeliveryReleaseStatusRolloutRunning {
			updates["status"] = models.DeliveryReleaseStatusSucceeded
			updates["finished_at"] = now
		}
	}
	if status.Status.Health.Status == "Degraded" {
		updates["status"] = models.DeliveryReleaseStatusFailed
		updates["finished_at"] = now
	}
	if err := s.db.Model(&models.DeliveryRelease{}).Where("id = ?", releaseID).Updates(updates).Error; err != nil {
		return nil, err
	}
	updated, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if updates["status"] == models.DeliveryReleaseStatusSucceeded {
		if err := s.applyReleaseTargets(updated, true); err != nil {
			return nil, err
		}
	}
	return updated, nil
}

func (s *DeliveryService) ListRuntimeApprovals(releaseID uint) ([]models.DeliveryRuntimeApproval, error) {
	var approvals []models.DeliveryRuntimeApproval
	query := s.db.Preload("Approver").Order("created_at ASC")
	if releaseID > 0 {
		query = query.Where("release_id = ?", releaseID)
	}
	err := query.Find(&approvals).Error
	return approvals, err
}

func (s *DeliveryService) ListApprovals(releaseID uint) ([]models.DeliveryApproval, error) {
	var approvals []models.DeliveryApproval
	query := s.db.Preload("Approver").Order("created_at ASC")
	if releaseID > 0 {
		query = query.Where("release_id = ?", releaseID)
	}
	err := query.Find(&approvals).Error
	return approvals, err
}

func (s *DeliveryService) CreateApproval(approval *models.DeliveryApproval) error {
	return s.db.Create(approval).Error
}

func (s *DeliveryService) SubmitReleaseForApproval(releaseID uint) (*models.DeliveryRelease, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if release.Status != models.DeliveryReleaseStatusDraft && release.Status != models.DeliveryReleaseStatusRejected {
		return nil, errors.New("only draft or rejected release can be submitted")
	}
	if err := s.db.Model(&models.DeliveryRelease{}).
		Where("id = ?", releaseID).
		Update("status", models.DeliveryReleaseStatusPendingApproval).Error; err != nil {
		return nil, err
	}
	return s.GetRelease(releaseID)
}

func (s *DeliveryService) ApproveRelease(releaseID, approverID uint, comment string) (*models.DeliveryRelease, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if release.Status != models.DeliveryReleaseStatusPendingApproval {
		return nil, errors.New("release is not pending approval")
	}
	if release.CreatedBy == approverID {
		allowSelfApprove, err := s.allowSelfApprove(release.EnvironmentID)
		if err != nil {
			return nil, err
		}
		if !allowSelfApprove {
			return nil, errors.New("self approval is not allowed")
		}
	}

	now := time.Now()
	if err := s.upsertApproval(releaseID, approverID, models.DeliveryApprovalDecisionApproved, comment, &now); err != nil {
		return nil, err
	}

	required, err := s.requiredApprovals(release.EnvironmentID)
	if err != nil {
		return nil, err
	}
	var approvedCount int64
	if err := s.db.Model(&models.DeliveryApproval{}).
		Where("release_id = ? AND decision = ?", releaseID, models.DeliveryApprovalDecisionApproved).
		Count(&approvedCount).Error; err != nil {
		return nil, err
	}
	if int(approvedCount) >= required {
		if err := s.db.Model(&models.DeliveryRelease{}).
			Where("id = ?", releaseID).
			Updates(map[string]interface{}{
				"status":      models.DeliveryReleaseStatusApproved,
				"approved_at": now,
			}).Error; err != nil {
			return nil, err
		}
	}
	return s.GetRelease(releaseID)
}

func (s *DeliveryService) RejectRelease(releaseID, approverID uint, comment string) (*models.DeliveryRelease, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if release.Status != models.DeliveryReleaseStatusPendingApproval {
		return nil, errors.New("release is not pending approval")
	}
	now := time.Now()
	if err := s.upsertApproval(releaseID, approverID, models.DeliveryApprovalDecisionRejected, comment, &now); err != nil {
		return nil, err
	}
	if err := s.db.Model(&models.DeliveryRelease{}).
		Where("id = ?", releaseID).
		Update("status", models.DeliveryReleaseStatusRejected).Error; err != nil {
		return nil, err
	}
	return s.GetRelease(releaseID)
}

func (s *DeliveryService) upsertApproval(releaseID, approverID uint, decision models.DeliveryApprovalDecision, comment string, decidedAt *time.Time) error {
	var approval models.DeliveryApproval
	err := s.db.Where("release_id = ? AND approver_id = ?", releaseID, approverID).First(&approval).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return s.db.Create(&models.DeliveryApproval{
			ReleaseID:  releaseID,
			ApproverID: approverID,
			Decision:   decision,
			Comment:    comment,
			DecidedAt:  decidedAt,
		}).Error
	}
	if err != nil {
		return err
	}
	return s.db.Model(&approval).Updates(map[string]interface{}{
		"decision":   decision,
		"comment":    comment,
		"decided_at": decidedAt,
	}).Error
}

func (s *DeliveryService) ApproveRuntimeAction(ctx context.Context, releaseID uint, action models.DeliveryOperationAction, approverID uint, comment string) (*models.DeliveryRelease, *models.DeliveryOperation, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, nil, err
	}
	if release.Status != models.DeliveryReleaseStatusWaitingPromote {
		return nil, nil, errors.New("release is not waiting for rollout promotion approval")
	}
	stage, err := runtimeApprovalStageForAction(action)
	if err != nil {
		return nil, nil, err
	}
	if release.CreatedBy == approverID {
		allowSelfApprove, err := s.allowSelfApprove(release.EnvironmentID)
		if err != nil {
			return nil, nil, err
		}
		if !allowSelfApprove {
			return nil, nil, errors.New("self runtime approval is not allowed")
		}
	}
	now := time.Now()
	if err := s.upsertRuntimeApproval(releaseID, stage, approverID, models.DeliveryApprovalDecisionApproved, comment, &now); err != nil {
		return nil, nil, err
	}
	approved, err := s.runtimeApprovalSatisfied(releaseID, stage, release.EnvironmentID)
	if err != nil {
		return nil, nil, err
	}
	if !approved {
		updated, err := s.GetRelease(releaseID)
		return updated, nil, err
	}
	operation, err := s.RunRolloutAction(ctx, release.AppID, RolloutActionOptions{
		ReleaseID:  &releaseID,
		OperatorID: approverID,
		Action:     action,
	})
	if err != nil {
		return nil, nil, err
	}
	updated, err := s.GetRelease(releaseID)
	return updated, operation, err
}

func (s *DeliveryService) RejectRuntimeAction(releaseID uint, stage models.DeliveryRuntimeApprovalStage, approverID uint, comment string) (*models.DeliveryRelease, error) {
	release, err := s.GetRelease(releaseID)
	if err != nil {
		return nil, err
	}
	if release.Status != models.DeliveryReleaseStatusWaitingPromote {
		return nil, errors.New("release is not waiting for rollout promotion approval")
	}
	now := time.Now()
	if err := s.upsertRuntimeApproval(releaseID, stage, approverID, models.DeliveryApprovalDecisionRejected, comment, &now); err != nil {
		return nil, err
	}
	if err := s.db.Model(&models.DeliveryRelease{}).
		Where("id = ?", releaseID).
		Update("status", models.DeliveryReleaseStatusAborted).Error; err != nil {
		return nil, err
	}
	return s.GetRelease(releaseID)
}

func (s *DeliveryService) upsertRuntimeApproval(releaseID uint, stage models.DeliveryRuntimeApprovalStage, approverID uint, decision models.DeliveryApprovalDecision, comment string, decidedAt *time.Time) error {
	var approval models.DeliveryRuntimeApproval
	err := s.db.Where("release_id = ? AND stage = ? AND approver_id = ?", releaseID, stage, approverID).First(&approval).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return s.db.Create(&models.DeliveryRuntimeApproval{
			ReleaseID:  releaseID,
			Stage:      stage,
			ApproverID: approverID,
			Decision:   decision,
			Comment:    comment,
			DecidedAt:  decidedAt,
		}).Error
	}
	if err != nil {
		return err
	}
	return s.db.Model(&approval).Updates(map[string]interface{}{
		"decision":   decision,
		"comment":    comment,
		"decided_at": decidedAt,
	}).Error
}

func (s *DeliveryService) runtimeApprovalSatisfied(releaseID uint, stage models.DeliveryRuntimeApprovalStage, environmentID uint) (bool, error) {
	required, err := s.requiredApprovals(environmentID)
	if err != nil {
		return false, err
	}
	var approvedCount int64
	if err := s.db.Model(&models.DeliveryRuntimeApproval{}).
		Where("release_id = ? AND stage = ? AND decision = ?", releaseID, stage, models.DeliveryApprovalDecisionApproved).
		Count(&approvedCount).Error; err != nil {
		return false, err
	}
	return int(approvedCount) >= required, nil
}

func (s *DeliveryService) requiredApprovals(environmentID uint) (int, error) {
	var env models.DeliveryEnvironment
	if err := s.db.Preload("ApprovalPolicy").First(&env, environmentID).Error; err != nil {
		return 0, err
	}
	if env.ApprovalPolicy != nil && env.ApprovalPolicy.RequiredApprovals > 0 {
		return env.ApprovalPolicy.RequiredApprovals, nil
	}
	if setting, err := s.GetPlatformSetting(); err == nil {
		if env.Type == models.DeliveryEnvironmentTypeProd && setting.ProdRequiredApprovals > 0 {
			return setting.ProdRequiredApprovals, nil
		}
		if env.Type == models.DeliveryEnvironmentTypeUAT && setting.UATRequiredApprovals > 0 {
			return setting.UATRequiredApprovals, nil
		}
	}
	if env.Type == models.DeliveryEnvironmentTypeProd {
		return 2, nil
	}
	return 1, nil
}

func (s *DeliveryService) allowSelfApprove(environmentID uint) (bool, error) {
	var env models.DeliveryEnvironment
	if err := s.db.Preload("ApprovalPolicy").First(&env, environmentID).Error; err != nil {
		return false, err
	}
	if env.ApprovalPolicy != nil {
		return env.ApprovalPolicy.AllowSelfApprove, nil
	}
	if setting, err := s.GetPlatformSetting(); err == nil {
		if env.Type == models.DeliveryEnvironmentTypeProd {
			return setting.AllowProdSelfApprove, nil
		}
		if env.Type == models.DeliveryEnvironmentTypeUAT {
			return setting.AllowUATSelfApprove, nil
		}
	}
	if env.Type == models.DeliveryEnvironmentTypeUAT {
		return true, nil
	}
	return false, nil
}

func (s *DeliveryService) ListOperations(releaseID, appID uint) ([]models.DeliveryOperation, error) {
	var operations []models.DeliveryOperation
	query := s.db.Preload("Operator").Order("created_at DESC")
	if releaseID > 0 {
		query = query.Where("release_id = ?", releaseID)
	}
	if appID > 0 {
		query = query.Where("app_id = ?", appID)
	}
	err := query.Find(&operations).Error
	return operations, err
}

func (s *DeliveryService) CreateOperation(operation *models.DeliveryOperation) error {
	return s.db.Create(operation).Error
}

type SyncApplicationOptions struct {
	ReleaseID  *uint
	OperatorID uint
	Prune      bool
	DryRun     bool
}

func (s *DeliveryService) SyncApplication(ctx context.Context, appID uint, options SyncApplicationOptions) (*models.DeliveryOperation, error) {
	app, err := s.GetApp(appID)
	if err != nil {
		return nil, err
	}
	if app.Environment == nil {
		return nil, errors.New("delivery app environment is not loaded")
	}
	if options.ReleaseID != nil {
		release, err := s.GetRelease(*options.ReleaseID)
		if err != nil {
			return nil, err
		}
		if release.AppID != appID {
			return nil, errors.New("release does not belong to this app")
		}
		if release.Status != models.DeliveryReleaseStatusSyncPending {
			return nil, errors.New("only sync pending release can trigger sync")
		}
		if app.Status == models.DeliveryAppStatusDisabled || app.Status == models.DeliveryAppStatusArchived {
			return nil, fmt.Errorf("service app status %s cannot trigger release sync", app.Status)
		}
	} else if app.Status != models.DeliveryAppStatusActive {
		return nil, fmt.Errorf("service app must be active before direct sync, current status: %s", app.Status)
	}

	operation := &models.DeliveryOperation{
		ReleaseID:  options.ReleaseID,
		AppID:      appID,
		Action:     models.DeliveryOperationActionSync,
		Status:     models.DeliveryOperationStatusRunning,
		OperatorID: options.OperatorID,
	}
	if err := s.db.Create(operation).Error; err != nil {
		return nil, err
	}

	client, _, err := s.argoCDClientForEnvironment(app.Environment)
	if err != nil {
		return nil, err
	}
	result, err := client.SyncApplication(ctx, app.ArgoCDAppName, app.Environment.ArgoCDProject, argocd.SyncApplicationRequest{
		Prune:  options.Prune,
		DryRun: options.DryRun,
	})
	if err != nil {
		_ = s.db.Model(operation).Updates(map[string]interface{}{
			"status":  models.DeliveryOperationStatusFailed,
			"message": err.Error(),
		}).Error
		return operation, err
	}

	now := time.Now()
	updates := map[string]interface{}{
		"status":          models.DeliveryOperationStatusSucceeded,
		"argocd_revision": result.Status.Sync.Revision,
		"message":         "sync requested",
	}
	if err := s.db.Model(operation).Updates(updates).Error; err != nil {
		return nil, err
	}
	if options.ReleaseID != nil {
		_ = s.db.Model(&models.DeliveryRelease{}).Where("id = ?", *options.ReleaseID).Updates(map[string]interface{}{
			"status":          models.DeliveryReleaseStatusSyncing,
			"synced_at":       now,
			"argocd_revision": result.Status.Sync.Revision,
		}).Error
	}
	return operation, nil
}

type RolloutActionOptions struct {
	ReleaseID  *uint
	OperatorID uint
	Action     models.DeliveryOperationAction
}

func (s *DeliveryService) RunRolloutAction(ctx context.Context, appID uint, options RolloutActionOptions) (*models.DeliveryOperation, error) {
	app, err := s.GetApp(appID)
	if err != nil {
		return nil, err
	}
	if app.Environment == nil {
		return nil, errors.New("delivery app environment is not loaded")
	}
	if options.ReleaseID != nil {
		release, err := s.GetRelease(*options.ReleaseID)
		if err != nil {
			return nil, err
		}
		if release.AppID != appID {
			return nil, errors.New("release does not belong to this app")
		}
		if release.Status != models.DeliveryReleaseStatusWaitingPromote {
			return nil, errors.New("release is not waiting for rollout approval")
		}
		stage, err := runtimeApprovalStageForAction(options.Action)
		if err != nil {
			return nil, err
		}
		approved, err := s.runtimeApprovalSatisfied(release.ID, stage, release.EnvironmentID)
		if err != nil {
			return nil, err
		}
		if !approved {
			return nil, errors.New("runtime approval is not satisfied")
		}
		if app.Status == models.DeliveryAppStatusDisabled || app.Status == models.DeliveryAppStatusArchived {
			return nil, fmt.Errorf("service app status %s cannot run rollout action", app.Status)
		}
	} else if app.Status != models.DeliveryAppStatusActive {
		return nil, fmt.Errorf("service app must be active before direct rollout action, current status: %s", app.Status)
	}

	argocdAction, err := rolloutActionName(options.Action)
	if err != nil {
		return nil, err
	}

	operation := &models.DeliveryOperation{
		ReleaseID:  options.ReleaseID,
		AppID:      appID,
		Action:     options.Action,
		Status:     models.DeliveryOperationStatusRunning,
		OperatorID: options.OperatorID,
	}
	if err := s.db.Create(operation).Error; err != nil {
		return nil, err
	}

	client, _, err := s.argoCDClientForEnvironment(app.Environment)
	if err != nil {
		return nil, err
	}
	err = client.RunResourceAction(ctx, argocd.RunResourceActionRequest{
		Name:         app.ArgoCDAppName,
		Namespace:    app.Environment.Namespace,
		ResourceName: app.ServiceName + "-rollout",
		Version:      "v1alpha1",
		Group:        "argoproj.io",
		Kind:         "Rollout",
		Action:       argocdAction,
		Project:      app.Environment.ArgoCDProject,
	})
	if err != nil {
		_ = s.db.Model(operation).Updates(map[string]interface{}{
			"status":  models.DeliveryOperationStatusFailed,
			"message": err.Error(),
		}).Error
		return operation, err
	}

	if err := s.db.Model(operation).Updates(map[string]interface{}{
		"status":  models.DeliveryOperationStatusSucceeded,
		"message": "rollout action requested",
	}).Error; err != nil {
		return nil, err
	}
	if options.ReleaseID != nil {
		status := models.DeliveryReleaseStatusRolloutRunning
		if options.Action == models.DeliveryOperationActionAbort {
			status = models.DeliveryReleaseStatusAborted
		}
		_ = s.db.Model(&models.DeliveryRelease{}).Where("id = ?", *options.ReleaseID).Update("status", status).Error
	}
	return operation, nil
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func rolloutActionName(action models.DeliveryOperationAction) (string, error) {
	switch action {
	case models.DeliveryOperationActionPromote:
		return "promote", nil
	case models.DeliveryOperationActionPromoteFull:
		return "promote-full", nil
	case models.DeliveryOperationActionAbort:
		return "abort", nil
	case models.DeliveryOperationActionRetry:
		return "retry", nil
	case models.DeliveryOperationActionRestart:
		return "restart", nil
	default:
		return "", fmt.Errorf("unsupported rollout action: %s", action)
	}
}

func runtimeApprovalStageForAction(action models.DeliveryOperationAction) (models.DeliveryRuntimeApprovalStage, error) {
	switch action {
	case models.DeliveryOperationActionPromote:
		return models.DeliveryRuntimeApprovalStagePromote, nil
	case models.DeliveryOperationActionPromoteFull:
		return models.DeliveryRuntimeApprovalStagePromoteFull, nil
	case models.DeliveryOperationActionAbort:
		return models.DeliveryRuntimeApprovalStageAbort, nil
	default:
		return "", fmt.Errorf("unsupported runtime approval action: %s", action)
	}
}

func buildMergeRequestDescription(release *models.DeliveryRelease, app models.DeliveryApp, changes []models.DeliveryReleaseChange) string {
	var builder strings.Builder
	builder.WriteString("由 SOM-Platform 应用交付模块创建。\n\n")
	builder.WriteString(fmt.Sprintf("- Release ID: %d\n", release.ID))
	builder.WriteString(fmt.Sprintf("- Service: %s\n", app.ServiceName))
	builder.WriteString(fmt.Sprintf("- Image Tag: %s\n", release.ImageTag))
	builder.WriteString(fmt.Sprintf("- Created At: %s\n", release.CreatedAt.Format(time.RFC3339)))
	builder.WriteString("\n## Changed Files\n")
	for _, change := range changes {
		builder.WriteString(fmt.Sprintf("- `%s`\n", change.FilePath))
	}
	return builder.String()
}

func buildBootstrapMergeRequestDescription(env *models.DeliveryEnvironment, changes []models.DeliveryReleaseChange, commitID string) string {
	var builder strings.Builder
	builder.WriteString("由 SOM-Platform 应用交付模块创建环境初始化文件。\n\n")
	builder.WriteString(fmt.Sprintf("- Environment: %s\n", env.Name))
	builder.WriteString(fmt.Sprintf("- Argo CD Project: %s\n", env.ArgoCDProject))
	builder.WriteString(fmt.Sprintf("- Cluster: %s\n", env.ArgoCDClusterName))
	builder.WriteString(fmt.Sprintf("- Namespace: %s\n", env.Namespace))
	builder.WriteString(fmt.Sprintf("- Commit: %s\n", commitID))
	builder.WriteString("\n## Changed Files\n")
	for _, change := range changes {
		builder.WriteString(fmt.Sprintf("- `%s`\n", change.FilePath))
	}
	return builder.String()
}

func buildDecommissionMergeRequestDescription(env *models.DeliveryEnvironment, changes []models.DeliveryReleaseChange, commitID string) string {
	var builder strings.Builder
	builder.WriteString("由 SOM-Platform 应用交付模块创建环境下线文件删除变更。\n\n")
	builder.WriteString(fmt.Sprintf("- Environment: %s\n", env.Name))
	builder.WriteString(fmt.Sprintf("- Argo CD Project: %s\n", env.ArgoCDProject))
	builder.WriteString(fmt.Sprintf("- Cluster: %s\n", env.ArgoCDClusterName))
	builder.WriteString(fmt.Sprintf("- Namespace: %s\n", env.Namespace))
	builder.WriteString(fmt.Sprintf("- Commit: %s\n", commitID))
	builder.WriteString("\n## Deleted Files\n")
	for _, change := range changes {
		builder.WriteString(fmt.Sprintf("- `%s`\n", change.FilePath))
	}
	builder.WriteString("\n## Next Steps\n")
	builder.WriteString("- 合并 MR 后刷新环境下线状态。\n")
	builder.WriteString("- 触发 Argo CD Root Application sync/prune，确认子 Application 和业务资源被删除。\n")
	builder.WriteString("- 完成后将环境归档。\n")
	return builder.String()
}

func buildAppProjectYAML(env *models.DeliveryEnvironment, templates []models.DeliveryTemplate) string {
	sourceRepos := []string{}
	if env.Project != nil && env.Project.GitRepoURL != "" {
		sourceRepos = append(sourceRepos, env.Project.GitRepoURL)
	}
	for _, template := range templates {
		if template.Enabled && template.ChartRepoURL != "" {
			sourceRepos = append(sourceRepos, template.ChartRepoURL)
		}
	}
	sourceRepos = uniqueStrings(sourceRepos)
	var sourceRepoYAML strings.Builder
	for _, repo := range sourceRepos {
		sourceRepoYAML.WriteString(fmt.Sprintf("    - %s\n", repo))
	}
	return fmt.Sprintf(`apiVersion: argoproj.io/v1alpha1
kind: AppProject
metadata:
  name: %s
  namespace: argocd
spec:
  description: "%s GitOps project"
  sourceRepos:
%s
  destinations:
    - namespace: %s
      name: %s
    - namespace: argocd
      server: https://kubernetes.default.svc
  namespaceResourceWhitelist:
    - group: ""
      kind: ConfigMap
    - group: ""
      kind: PersistentVolumeClaim
    - group: ""
      kind: Secret
    - group: ""
      kind: Service
    - group: ""
      kind: ServiceAccount
    - group: argoproj.io
      kind: Application
    - group: argoproj.io
      kind: Rollout
    - group: autoscaling
      kind: HorizontalPodAutoscaler
    - group: keda.sh
      kind: ScaledObject
  orphanedResources:
    warn: true
`, env.ArgoCDProject, env.Name, strings.TrimRight(sourceRepoYAML.String(), "\n"), env.Namespace, env.ArgoCDClusterName)
}

func buildAppProjectObject(env *models.DeliveryEnvironment, templates []models.DeliveryTemplate) map[string]interface{} {
	sourceRepos := []string{}
	if env.Project != nil && env.Project.GitRepoURL != "" {
		sourceRepos = append(sourceRepos, env.Project.GitRepoURL)
	}
	for _, template := range templates {
		if template.Enabled && template.ChartRepoURL != "" {
			sourceRepos = append(sourceRepos, template.ChartRepoURL)
		}
	}
	sourceRepos = uniqueStrings(sourceRepos)
	return map[string]interface{}{
		"apiVersion": "argoproj.io/v1alpha1",
		"kind":       "AppProject",
		"metadata": map[string]interface{}{
			"name":      env.ArgoCDProject,
			"namespace": "argocd",
		},
		"spec": map[string]interface{}{
			"description": fmt.Sprintf("%s GitOps project", env.Name),
			"sourceRepos": sourceRepos,
			"destinations": []map[string]interface{}{
				{"namespace": env.Namespace, "name": env.ArgoCDClusterName},
				{"namespace": "argocd", "server": "https://kubernetes.default.svc"},
			},
			"namespaceResourceWhitelist": []map[string]interface{}{
				{"group": "", "kind": "ConfigMap"},
				{"group": "", "kind": "PersistentVolumeClaim"},
				{"group": "", "kind": "Secret"},
				{"group": "", "kind": "Service"},
				{"group": "", "kind": "ServiceAccount"},
				{"group": "argoproj.io", "kind": "Application"},
				{"group": "argoproj.io", "kind": "Rollout"},
				{"group": "autoscaling", "kind": "HorizontalPodAutoscaler"},
				{"group": "keda.sh", "kind": "ScaledObject"},
			},
			"orphanedResources": map[string]interface{}{"warn": true},
		},
	}
}

func buildRootApplicationYAML(env *models.DeliveryEnvironment) string {
	return fmt.Sprintf(`apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: %s
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: %s
  source:
    repoURL: %s
    targetRevision: %s
    path: clusters/%s
  destination:
    server: https://kubernetes.default.svc
    namespace: argocd
  syncPolicy:
    syncOptions:
      - CreateNamespace=true
      - PruneLast=true
      - ApplyOutOfSyncOnly=true
  revisionHistoryLimit: 10
`, env.ArgoCDProject, env.ArgoCDProject, env.Project.GitRepoURL, env.GitBranch, env.Name)
}

func buildRootApplicationObject(env *models.DeliveryEnvironment) map[string]interface{} {
	return map[string]interface{}{
		"apiVersion": "argoproj.io/v1alpha1",
		"kind":       "Application",
		"metadata": map[string]interface{}{
			"name":       env.ArgoCDProject,
			"namespace":  "argocd",
			"finalizers": []string{"resources-finalizer.argocd.argoproj.io"},
		},
		"spec": map[string]interface{}{
			"project": env.ArgoCDProject,
			"source": map[string]interface{}{
				"repoURL":        env.Project.GitRepoURL,
				"targetRevision": env.GitBranch,
				"path":           fmt.Sprintf("clusters/%s", env.Name),
			},
			"destination": map[string]interface{}{
				"server":    "https://kubernetes.default.svc",
				"namespace": "argocd",
			},
			"syncPolicy": map[string]interface{}{
				"syncOptions": []string{"CreateNamespace=true", "PruneLast=true", "ApplyOutOfSyncOnly=true"},
			},
			"revisionHistoryLimit": 10,
		},
	}
}

func buildRolloutServiceValuesYAML(options OnboardServiceOptions, env *models.DeliveryEnvironment) string {
	replicas := options.Replicas
	if replicas <= 0 {
		replicas = 1
	}
	containerPort := options.ContainerPort
	if containerPort <= 0 {
		containerPort = 8080
	}
	servicePort := options.ServicePort
	if servicePort <= 0 {
		servicePort = 80
	}
	imagePullPolicy := firstNonEmpty(options.ImagePullPolicy, "Always")
	readinessPath := firstNonEmpty(options.ReadinessPath, "/ready")
	readinessPort := firstNonEmpty(options.ReadinessPort, "http")
	livenessPath := firstNonEmpty(options.LivenessPath, "/live")
	livenessPort := firstNonEmpty(options.LivenessPort, "http")

	var b strings.Builder
	b.WriteString(fmt.Sprintf("nameOverride: %q\n\n", options.ServiceName))
	b.WriteString("service:\n")
	b.WriteString(fmt.Sprintf("  name: %s\n", options.ServiceName))
	b.WriteString(fmt.Sprintf("  environment: %s\n", env.Name))
	b.WriteString(fmt.Sprintf("  namespace: %s\n", env.Namespace))
	if strings.TrimSpace(options.PartOf) != "" {
		b.WriteString(fmt.Sprintf("  partOf: %s\n", options.PartOf))
	}
	b.WriteString("\n")
	b.WriteString("image:\n")
	b.WriteString(fmt.Sprintf("  repository: %s\n", options.ImageRepository))
	b.WriteString(fmt.Sprintf("  tag: %s\n", options.ImageTag))
	b.WriteString(fmt.Sprintf("  pullPolicy: %s\n", imagePullPolicy))
	if len(options.ImagePullSecrets) > 0 {
		b.WriteString("  pullSecrets:\n")
		for _, secret := range options.ImagePullSecrets {
			if strings.TrimSpace(secret) != "" {
				b.WriteString(fmt.Sprintf("    - %s\n", strings.TrimSpace(secret)))
			}
		}
	}
	b.WriteString("\n")
	b.WriteString("rollout:\n")
	b.WriteString(fmt.Sprintf("  replicas: %d\n", replicas))
	b.WriteString("  revisionHistoryLimit: 10\n")
	b.WriteString("  progressDeadlineSeconds: 600\n")
	b.WriteString(fmt.Sprintf("  minReadySeconds: %d\n", nonNegative(options.RolloutMinReadySeconds)))
	b.WriteString("  strategy:\n")
	writeRolloutStrategyYAML(&b, options)
	b.WriteString("\n")
	b.WriteString("container:\n")
	b.WriteString(fmt.Sprintf("  name: %s\n", options.ServiceName))
	b.WriteString(fmt.Sprintf("  stdin: %t\n", options.Stdin))
	b.WriteString(fmt.Sprintf("  tty: %t\n", options.TTY))
	if options.Privileged {
		b.WriteString("  securityContext:\n")
		b.WriteString("    privileged: true\n")
	}
	writeStringListYAMLBlock(&b, "  command", options.Command, "    ")
	writeStringListYAMLBlock(&b, "  args", options.Args, "    ")
	writeLifecycleYAMLBlock(&b, options.PostStartCommand, options.PreStopCommand)
	writeRawYAMLBlock(&b, "  env", options.ContainerEnvYAML, "    ")
	if strings.TrimSpace(options.ContainerPortsYAML) != "" {
		writeRawYAMLBlock(&b, "  ports", options.ContainerPortsYAML, "    ")
	} else {
		b.WriteString("  ports:\n")
		b.WriteString("    - name: http\n")
		b.WriteString(fmt.Sprintf("      containerPort: %d\n", containerPort))
		b.WriteString("      protocol: TCP\n")
	}
	b.WriteString("\n")
	b.WriteString("servicePort:\n")
	b.WriteString("  type: ClusterIP\n")
	if strings.TrimSpace(options.ServicePortsYAML) != "" {
		writeRawYAMLBlock(&b, "  ports", options.ServicePortsYAML, "    ")
	} else {
		b.WriteString("  ports:\n")
		b.WriteString("    - name: http\n")
		b.WriteString(fmt.Sprintf("      port: %d\n", servicePort))
		b.WriteString("      targetPort: http\n")
		b.WriteString("      protocol: TCP\n")
	}
	b.WriteString("\n")
	b.WriteString("probes:\n")
	writeProbeValuesYAML(&b, "  readiness", probeValuesOptions{
		Enabled:             options.ReadinessEnabled,
		Type:                options.ReadinessType,
		Path:                readinessPath,
		Port:                readinessPort,
		Scheme:              options.ReadinessScheme,
		Command:             options.ReadinessCommand,
		HTTPHeaders:         options.ReadinessHTTPHeaders,
		InitialDelaySeconds: options.ReadinessInitialDelay,
		PeriodSeconds:       options.ReadinessPeriod,
		TimeoutSeconds:      options.ReadinessTimeout,
		SuccessThreshold:    options.ReadinessSuccess,
		FailureThreshold:    options.ReadinessFailure,
	})
	writeProbeValuesYAML(&b, "  liveness", probeValuesOptions{
		Enabled:             options.LivenessEnabled,
		Type:                options.LivenessType,
		Path:                livenessPath,
		Port:                livenessPort,
		Scheme:              options.LivenessScheme,
		Command:             options.LivenessCommand,
		HTTPHeaders:         options.LivenessHTTPHeaders,
		InitialDelaySeconds: options.LivenessInitialDelay,
		PeriodSeconds:       options.LivenessPeriod,
		TimeoutSeconds:      options.LivenessTimeout,
		SuccessThreshold:    options.LivenessSuccess,
		FailureThreshold:    options.LivenessFailure,
	})
	startupPath := firstNonEmpty(options.StartupPath, "/startup")
	startupPort := firstNonEmpty(options.StartupPort, "http")
	writeProbeValuesYAML(&b, "  startup", probeValuesOptions{
		Enabled:             options.StartupEnabled,
		Type:                options.StartupType,
		Path:                startupPath,
		Port:                startupPort,
		Scheme:              options.StartupScheme,
		Command:             options.StartupCommand,
		HTTPHeaders:         options.StartupHTTPHeaders,
		InitialDelaySeconds: options.StartupInitialDelay,
		PeriodSeconds:       options.StartupPeriod,
		TimeoutSeconds:      options.StartupTimeout,
		SuccessThreshold:    options.StartupSuccess,
		FailureThreshold:    options.StartupFailure,
	})
	b.WriteString("\n")
	hasRequests := anyNonEmpty(options.CPURequest, options.MemoryRequest, options.EphemeralStorageRequest)
	hasLimits := anyNonEmpty(options.CPULimit, options.MemoryLimit, options.EphemeralStorageLimit)
	if hasRequests || hasLimits {
		b.WriteString("resources:\n")
		if hasRequests {
			b.WriteString("  requests:\n")
			writeOptionalYAMLValue(&b, "    cpu", options.CPURequest)
			writeOptionalYAMLValue(&b, "    memory", options.MemoryRequest)
			writeOptionalYAMLValue(&b, "    ephemeral-storage", options.EphemeralStorageRequest)
		}
		if hasLimits {
			b.WriteString("  limits:\n")
			writeOptionalYAMLValue(&b, "    cpu", options.CPULimit)
			writeOptionalYAMLValue(&b, "    memory", options.MemoryLimit)
			writeOptionalYAMLValue(&b, "    ephemeral-storage", options.EphemeralStorageLimit)
		}
	}
	if len(options.ConfigMapData) > 0 {
		writeKeyValueBlock(&b, "configmap", "data", options.ConfigMapData)
	}
	if len(options.SecretData) > 0 {
		writeKeyValueBlock(&b, "secret", "stringData", options.SecretData)
	}
	writeRawYAMLBlock(&b, "volumeMounts", options.VolumeMountsYAML, "  ")
	writeRawYAMLBlock(&b, "volumes", options.VolumesYAML, "  ")
	if strings.TrimSpace(options.PodYAML) != "" {
		writeRawYAMLBlock(&b, "pod", options.PodYAML, "  ")
	}
	if options.AutoscalingEnabled {
		writeAutoscalingYAMLBlock(&b, options)
	}
	if options.ScheduledScalingEnabled {
		writeScheduledScalingYAMLBlock(&b, options)
	}
	if options.PersistenceEnabled && options.PVCName != "" && options.PVCSize != "" {
		b.WriteString("persistence:\n")
		b.WriteString("  enabled: true\n")
		b.WriteString("  claims:\n")
		b.WriteString(fmt.Sprintf("    - name: %s\n", options.PVCName))
		b.WriteString("      accessModes:\n")
		b.WriteString("        - ReadWriteOnce\n")
		b.WriteString(fmt.Sprintf("      size: %s\n", options.PVCSize))
		if options.StorageClassName != "" {
			b.WriteString(fmt.Sprintf("      storageClassName: %s\n", options.StorageClassName))
		}
	}
	if strings.TrimSpace(options.ExtraValuesYAML) != "" {
		b.WriteString("\n")
		b.WriteString("# Extra values from template schema\n")
		b.WriteString(strings.TrimSpace(options.ExtraValuesYAML))
		b.WriteString("\n")
	}
	return b.String()
}

func buildArgoCDApplicationYAML(options OnboardServiceOptions, env *models.DeliveryEnvironment, template models.DeliveryTemplate, valuesPath string) string {
	appName := firstNonEmpty(options.ArgoCDAppName, fmt.Sprintf("%s-%s", options.ServiceName, env.Name))
	businessRepoURL := ""
	if env.Project != nil {
		businessRepoURL = env.Project.GitRepoURL
	}
	return fmt.Sprintf(`apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: %s
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: %s
  sources:
    - repoURL: %s
      targetRevision: %s
      path: %s
      helm:
        releaseName: %s
        valueFiles:
          - "$values/%s"
    - repoURL: %s
      targetRevision: %s
      ref: values
  destination:
    name: %s
    namespace: %s
  syncPolicy:
    syncOptions:
      - CreateNamespace=true
      - PruneLast=true
      - ApplyOutOfSyncOnly=true
  revisionHistoryLimit: 10
`, appName, env.ArgoCDProject, template.ChartRepoURL, options.ChartVersion, template.ChartPath, appName, valuesPath, businessRepoURL, env.GitBranch, env.ArgoCDClusterName, env.Namespace)
}

func writeOptionalYAMLValue(b *strings.Builder, key, value string) {
	if strings.TrimSpace(value) == "" {
		return
	}
	b.WriteString(fmt.Sprintf("%s: %s\n", key, value))
}

func anyNonEmpty(values ...string) bool {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return true
		}
	}
	return false
}

func writeKeyValueBlock(b *strings.Builder, name, field string, values map[string]string) {
	b.WriteString(fmt.Sprintf("\n%s:\n", name))
	b.WriteString("  enabled: true\n")
	b.WriteString(fmt.Sprintf("  %s:\n", field))
	keys := make([]string, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		b.WriteString(fmt.Sprintf("    %s: %q\n", key, values[key]))
	}
}

func writeRawYAMLBlock(b *strings.Builder, key, raw, indent string) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return
	}
	b.WriteString(key)
	b.WriteString(":\n")
	for _, line := range strings.Split(raw, "\n") {
		if strings.TrimSpace(line) == "" {
			b.WriteString("\n")
			continue
		}
		b.WriteString(indent)
		b.WriteString(strings.TrimRight(line, " \t"))
		b.WriteString("\n")
	}
}

func writeStringListYAMLBlock(b *strings.Builder, key string, values []string, indent string) {
	items := uniqueStringsPreserveOrder(values)
	if len(items) == 0 {
		return
	}
	b.WriteString(key)
	b.WriteString(":\n")
	for _, item := range items {
		b.WriteString(indent)
		b.WriteString("- ")
		b.WriteString(fmt.Sprintf("%q", item))
		b.WriteString("\n")
	}
}

func writeLifecycleYAMLBlock(b *strings.Builder, postStart []string, preStop []string) {
	postStart = uniqueStringsPreserveOrder(postStart)
	preStop = uniqueStringsPreserveOrder(preStop)
	if len(postStart) == 0 && len(preStop) == 0 {
		return
	}
	b.WriteString("  lifecycle:\n")
	if len(postStart) > 0 {
		b.WriteString("    postStart:\n")
		b.WriteString("      exec:\n")
		b.WriteString("        command:\n")
		for _, item := range postStart {
			b.WriteString(fmt.Sprintf("          - %q\n", item))
		}
	}
	if len(preStop) > 0 {
		b.WriteString("    preStop:\n")
		b.WriteString("      exec:\n")
		b.WriteString("        command:\n")
		for _, item := range preStop {
			b.WriteString(fmt.Sprintf("          - %q\n", item))
		}
	}
}

type probeValuesOptions struct {
	Enabled             bool
	Type                string
	Path                string
	Port                string
	Scheme              string
	Command             []string
	HTTPHeaders         []ProbeHTTPHeader
	InitialDelaySeconds int
	PeriodSeconds       int
	TimeoutSeconds      int
	SuccessThreshold    int
	FailureThreshold    int
}

func writeProbeValuesYAML(b *strings.Builder, key string, options probeValuesOptions) {
	probeType := firstNonEmpty(options.Type, "http")
	b.WriteString(key)
	b.WriteString(":\n")
	b.WriteString(fmt.Sprintf("    enabled: %t\n", options.Enabled))
	b.WriteString(fmt.Sprintf("    type: %s\n", probeType))
	b.WriteString(fmt.Sprintf("    path: %s\n", firstNonEmpty(options.Path, "/")))
	b.WriteString(fmt.Sprintf("    port: %s\n", firstNonEmpty(options.Port, "http")))
	b.WriteString(fmt.Sprintf("    scheme: %s\n", firstNonEmpty(options.Scheme, "HTTP")))
	writeStringListYAMLBlock(b, "    command", options.Command, "      ")
	writeProbeHTTPHeadersYAMLBlock(b, options.HTTPHeaders)
	b.WriteString(fmt.Sprintf("    initialDelaySeconds: %d\n", firstPositive(options.InitialDelaySeconds, 30)))
	b.WriteString(fmt.Sprintf("    periodSeconds: %d\n", firstPositive(options.PeriodSeconds, 10)))
	b.WriteString(fmt.Sprintf("    timeoutSeconds: %d\n", firstPositive(options.TimeoutSeconds, 1)))
	b.WriteString(fmt.Sprintf("    successThreshold: %d\n", firstPositive(options.SuccessThreshold, 1)))
	b.WriteString(fmt.Sprintf("    failureThreshold: %d\n", firstPositive(options.FailureThreshold, 3)))
}

func writeProbeHTTPHeadersYAMLBlock(b *strings.Builder, headers []ProbeHTTPHeader) {
	wroteHeader := false
	for _, header := range headers {
		name := strings.TrimSpace(header.Name)
		value := strings.TrimSpace(header.Value)
		if name == "" || value == "" {
			continue
		}
		if !wroteHeader {
			b.WriteString("    httpHeaders:\n")
			wroteHeader = true
		}
		b.WriteString(fmt.Sprintf("      - name: %s\n", name))
		b.WriteString(fmt.Sprintf("        value: %q\n", value))
	}
	if !wroteHeader {
		b.WriteString("    httpHeaders: []\n")
	}
}

func firstPositive(value, fallback int) int {
	if value > 0 {
		return value
	}
	return fallback
}

func nonNegative(value int) int {
	if value > 0 {
		return value
	}
	return 0
}

func writeRolloutStrategyYAML(b *strings.Builder, options OnboardServiceOptions) {
	strategyType := firstNonEmpty(options.RolloutStrategyType, "canary")
	if strategyType == "blueGreen" {
		b.WriteString("    type: blueGreen\n")
		b.WriteString("    blueGreen:\n")
		b.WriteString(fmt.Sprintf("      autoPromotionEnabled: %t\n", options.BlueGreenAutoPromotion))
		if options.BlueGreenAutoSeconds > 0 {
			b.WriteString(fmt.Sprintf("      autoPromotionSeconds: %d\n", options.BlueGreenAutoSeconds))
		}
		b.WriteString(fmt.Sprintf("      scaleDownDelaySeconds: %d\n", firstPositive(options.BlueGreenScaleDownDelay, 30)))
		if options.BlueGreenPreviewReplicas > 0 {
			b.WriteString(fmt.Sprintf("      previewReplicaCount: %d\n", options.BlueGreenPreviewReplicas))
		}
		return
	}
	b.WriteString("    type: canary\n")
	b.WriteString("    canary:\n")
	b.WriteString(fmt.Sprintf("      maxSurge: %s\n", firstNonEmpty(options.CanaryMaxSurge, "25%")))
	b.WriteString(fmt.Sprintf("      maxUnavailable: %s\n", firstNonEmpty(options.CanaryMaxUnavailable, "0")))
	if strings.TrimSpace(options.CanaryStepsYAML) != "" {
		writeRawYAMLBlock(b, "      steps", options.CanaryStepsYAML, "        ")
		return
	}
	b.WriteString("      steps:\n")
	b.WriteString("        - setWeight: 10\n")
	b.WriteString("        - pause:\n")
	b.WriteString("            duration: 300s\n")
	b.WriteString("        - setWeight: 50\n")
	b.WriteString("        - pause:\n")
	b.WriteString("            duration: 300s\n")
	b.WriteString("        - setWeight: 100\n")
}

func writeAutoscalingYAMLBlock(b *strings.Builder, options OnboardServiceOptions) {
	b.WriteString("autoscaling:\n")
	b.WriteString("  enabled: true\n")
	minReplicas := options.AutoscalingMinReplicas
	if minReplicas <= 0 {
		minReplicas = 1
	}
	maxReplicas := options.AutoscalingMaxReplicas
	if maxReplicas < minReplicas {
		maxReplicas = minReplicas
	}
	cpu := options.AutoscalingCPU
	if cpu <= 0 {
		cpu = 80
	}
	b.WriteString(fmt.Sprintf("  minReplicas: %d\n", minReplicas))
	b.WriteString(fmt.Sprintf("  maxReplicas: %d\n", maxReplicas))
	b.WriteString("  metrics:\n")
	b.WriteString("    - type: Resource\n")
	b.WriteString("      resource:\n")
	b.WriteString("        name: cpu\n")
	b.WriteString("        target:\n")
	b.WriteString("          type: Utilization\n")
	b.WriteString(fmt.Sprintf("          averageUtilization: %d\n", cpu))
}

func writeScheduledScalingYAMLBlock(b *strings.Builder, options OnboardServiceOptions) {
	b.WriteString("scheduledScaling:\n")
	b.WriteString("  enabled: true\n")
	replicas := options.ScheduledScalingReplicas
	if replicas <= 0 {
		replicas = 3
	}
	b.WriteString(fmt.Sprintf("  timezone: %s\n", firstNonEmpty(options.ScheduledScalingTimezone, "Asia/Shanghai")))
	b.WriteString(fmt.Sprintf("  start: %q\n", firstNonEmpty(options.ScheduledScalingStart, "0 9 * * *")))
	b.WriteString(fmt.Sprintf("  end: %q\n", firstNonEmpty(options.ScheduledScalingEnd, "0 18 * * *")))
	b.WriteString(fmt.Sprintf("  desiredReplicas: %d\n", replicas))
	b.WriteString("  minReplicas: 1\n")
	b.WriteString(fmt.Sprintf("  maxReplicas: %d\n", replicas))
}

func uniqueStringsPreserveOrder(values []string) []string {
	seen := map[string]struct{}{}
	result := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	return result
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]struct{}, len(values))
	result := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	sort.Strings(result)
	return result
}

func firstKustomizationResource(content string) string {
	for _, line := range strings.Split(content, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "- ") {
			return strings.TrimSpace(strings.TrimPrefix(trimmed, "- "))
		}
	}
	return ""
}

func mergeKustomizationResource(existing, resource string) string {
	resource = strings.TrimSpace(resource)
	if resource == "" {
		return existing
	}
	if strings.Contains(existing, "- "+resource) {
		return existing
	}
	trimmed := strings.TrimRight(existing, "\n")
	if strings.TrimSpace(trimmed) == "" {
		return fmt.Sprintf("resources:\n  - %s\n", resource)
	}
	if !strings.Contains(existing, "resources:") {
		return fmt.Sprintf("%s\nresources:\n  - %s\n", trimmed, resource)
	}
	return fmt.Sprintf("%s\n  - %s\n", trimmed, resource)
}

func removeKustomizationDirective(resource string) string {
	return fmt.Sprintf("# som-remove-resource: %s\n", strings.TrimSpace(resource))
}

func kustomizationRemoveResource(content string) string {
	for _, line := range strings.Split(content, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "# som-remove-resource:") {
			return strings.TrimSpace(strings.TrimPrefix(line, "# som-remove-resource:"))
		}
	}
	return ""
}

func imageTagDirective(imageTag string) string {
	return fmt.Sprintf("%s %s\n", imageTagDirectivePrefix, strings.TrimSpace(imageTag))
}

func imageTagFromDirective(content string) string {
	trimmed := strings.TrimSpace(content)
	if !strings.HasPrefix(trimmed, imageTagDirectivePrefix) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(trimmed, imageTagDirectivePrefix))
}

func setImageTagInValuesYAML(content, imageTag string) string {
	lines := strings.Split(content, "\n")
	imageLine := -1
	imageIndent := -1
	for i, line := range lines {
		if strings.TrimSpace(line) == "image:" {
			imageLine = i
			imageIndent = leadingSpaces(line)
			break
		}
	}
	tagLine := fmt.Sprintf("  tag: %q", imageTag)
	if imageLine < 0 {
		if strings.TrimSpace(content) != "" && !strings.HasSuffix(content, "\n") {
			lines = append(lines, "")
		}
		lines = append(lines, "image:", tagLine)
		return strings.Join(lines, "\n")
	}
	childIndent := imageIndent + 2
	tagLine = fmt.Sprintf("%stag: %q", strings.Repeat(" ", childIndent), imageTag)
	insertAt := imageLine + 1
	for i := imageLine + 1; i < len(lines); i++ {
		line := lines[i]
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		indent := leadingSpaces(line)
		if indent <= imageIndent {
			break
		}
		insertAt = i + 1
		if strings.HasPrefix(trimmed, "tag:") {
			lines[i] = tagLine
			return strings.Join(lines, "\n")
		}
	}
	lines = append(lines[:insertAt], append([]string{tagLine}, lines[insertAt:]...)...)
	return strings.Join(lines, "\n")
}

func leadingSpaces(value string) int {
	count := 0
	for _, char := range value {
		if char != ' ' {
			break
		}
		count++
	}
	return count
}

func removeKustomizationResource(existing, resource string) string {
	resource = strings.TrimSpace(resource)
	if resource == "" {
		return existing
	}
	lines := strings.Split(existing, "\n")
	filtered := make([]string, 0, len(lines))
	for _, line := range lines {
		if strings.TrimSpace(line) == "- "+resource {
			continue
		}
		filtered = append(filtered, line)
	}
	result := strings.TrimRight(strings.Join(filtered, "\n"), "\n")
	if strings.TrimSpace(result) == "resources:" {
		return "resources: []\n"
	}
	return result + "\n"
}
