package routes

import (
	"som-platform/config"
	"som-platform/controllers"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterDeliveryRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, db *gorm.DB, gitlabCfg config.GitLabConfig, argocdCfg config.ArgoCDConfig, aesKey string) {
	svc := services.NewDeliveryService(db, gitlabCfg, argocdCfg, aesKey)
	ctrl := controllers.NewDeliveryController(svc)

	delivery := rg.Group("/delivery")
	delivery.Use(jwtMW.MiddlewareFunc())
	{
		delivery.GET("/settings/git-providers", ctrl.ListGitProviders)
		delivery.POST("/settings/git-providers", ctrl.CreateGitProvider)
		delivery.PUT("/settings/git-providers/:id", ctrl.UpdateGitProvider)
		delivery.DELETE("/settings/git-providers/:id", ctrl.DeleteGitProvider)
		delivery.GET("/settings/argocd-instances", ctrl.ListArgoCDInstances)
		delivery.POST("/settings/argocd-instances", ctrl.CreateArgoCDInstance)
		delivery.PUT("/settings/argocd-instances/:id", ctrl.UpdateArgoCDInstance)
		delivery.DELETE("/settings/argocd-instances/:id", ctrl.DeleteArgoCDInstance)
		delivery.POST("/settings/argocd-instances/:id/check", ctrl.CheckArgoCDInstance)
		delivery.GET("/settings/platform", ctrl.GetPlatformSetting)
		delivery.PUT("/settings/platform", ctrl.UpdatePlatformSetting)

		delivery.GET("/projects", ctrl.ListProjects)
		delivery.GET("/projects/:id", ctrl.GetProject)
		delivery.GET("/projects/:id/preview", ctrl.PreviewProject)
		delivery.GET("/projects/:id/preview/bootstrap", ctrl.PreviewProjectBootstrap)
		delivery.POST("/projects/:id/validate", ctrl.ValidateProject)
		delivery.POST("/projects/:id/bootstrap", ctrl.BootstrapProject)
		delivery.POST("/projects", ctrl.CreateProject)
		delivery.PUT("/projects/:id", ctrl.UpdateProject)
		delivery.DELETE("/projects/:id", ctrl.DeleteProject)

		delivery.GET("/environments", ctrl.ListEnvironments)
		delivery.POST("/environments", ctrl.CreateEnvironment)
		delivery.GET("/environments/:id/preview/bootstrap", ctrl.PreviewEnvironmentBootstrap)
		delivery.GET("/environments/:id/preview/decommission", ctrl.PreviewEnvironmentDecommission)
		delivery.POST("/environments/:id/bootstrap", ctrl.BootstrapEnvironment)
		delivery.POST("/environments/:id/bootstrap/refresh-merge-request", ctrl.RefreshEnvironmentBootstrapMergeRequest)
		delivery.POST("/environments/:id/bootstrap/sync", ctrl.SyncEnvironmentBootstrap)
		delivery.POST("/environments/:id/decommission", ctrl.DecommissionEnvironment)
		delivery.POST("/environments/:id/decommission/refresh-merge-request", ctrl.RefreshEnvironmentDecommissionMergeRequest)
		delivery.POST("/environments/:id/decommission/sync", ctrl.SyncEnvironmentDecommission)
		delivery.DELETE("/environments/:id", ctrl.DeleteEnvironment)

		delivery.GET("/clusters", ctrl.ListClusters)
		delivery.GET("/clusters/argocd", ctrl.ListArgoCDClusters)
		delivery.POST("/clusters", ctrl.CreateCluster)
		delivery.POST("/clusters/onboarding-yaml", ctrl.GenerateClusterOnboardingYAML)
		delivery.GET("/clusters/:id/preview/onboarding", ctrl.PreviewClusterOnboarding)
		delivery.POST("/clusters/:id/register", ctrl.RegisterClusterToArgoCD)
		delivery.POST("/clusters/:id/check", ctrl.CheckClusterConnection)
		delivery.DELETE("/clusters/:id/argocd-registration", ctrl.UnregisterClusterFromArgoCD)
		delivery.DELETE("/clusters/:id", ctrl.DeleteCluster)

		delivery.GET("/templates", ctrl.ListTemplates)
		delivery.POST("/templates", ctrl.CreateTemplate)
		delivery.GET("/templates/:id/preview", ctrl.PreviewTemplate)
		delivery.POST("/templates/:id/validate", ctrl.ValidateTemplate)
		delivery.PUT("/templates/:id", ctrl.UpdateTemplate)
		delivery.DELETE("/templates/:id", ctrl.DeleteTemplate)
		delivery.GET("/templates/:id/versions", ctrl.ListTemplateVersions)
		delivery.POST("/templates/:id/versions", ctrl.CreateTemplateVersion)
		delivery.POST("/templates/:id/versions/:versionId/default", ctrl.SetDefaultTemplateVersion)
		delivery.DELETE("/templates/:id/versions/:versionId", ctrl.DeleteTemplateVersion)

		delivery.GET("/apps", ctrl.ListApps)
		delivery.GET("/apps/:id", ctrl.GetApp)
		delivery.GET("/apps/:id/argocd-status", ctrl.GetAppArgoCDStatus)
		delivery.POST("/apps/:id/template-upgrade/preview", ctrl.PreviewAppTemplateUpgrade)
		delivery.POST("/apps/:id/template-upgrade", ctrl.CreateAppTemplateUpgradeRelease)
		delivery.POST("/apps/:id/image-release/preview", ctrl.PreviewAppImageRelease)
		delivery.POST("/apps/:id/image-release", ctrl.CreateAppImageRelease)
		delivery.GET("/apps/:id/decommission/preview", ctrl.PreviewAppDecommission)
		delivery.POST("/apps/:id/decommission", ctrl.CreateAppDecommissionRelease)
		delivery.POST("/apps/preview/onboard", ctrl.PreviewServiceOnboard)
		delivery.POST("/apps/onboard", ctrl.OnboardService)
		delivery.POST("/apps/:id/sync", ctrl.SyncApp)
		delivery.POST("/apps/:id/rollout-actions/:action", ctrl.RunRolloutAction)

		delivery.GET("/releases", ctrl.ListReleases)
		delivery.GET("/releases/:id", ctrl.GetRelease)
		delivery.GET("/releases/:id/preview", ctrl.PreviewRelease)
		delivery.GET("/releases/:id/onboard-form", ctrl.GetReleaseOnboardForm)
		delivery.POST("/releases", ctrl.CreateRelease)
		delivery.DELETE("/releases/:id", ctrl.DeleteRelease)
		delivery.POST("/releases/:id/submit", ctrl.SubmitReleaseApproval)
		delivery.POST("/releases/:id/approve", ctrl.ApproveRelease)
		delivery.POST("/releases/:id/reject", ctrl.RejectRelease)
		delivery.POST("/releases/:id/merge-request", ctrl.CreateReleaseMergeRequest)
		delivery.POST("/releases/:id/refresh-merge-request", ctrl.RefreshReleaseMergeRequestStatus)
		delivery.POST("/releases/:id/refresh-runtime-status", ctrl.RefreshReleaseRuntimeStatus)
		delivery.POST("/releases/:id/runtime-actions/:action/approve", ctrl.ApproveRuntimeAction)
		delivery.POST("/releases/:id/runtime-approvals/:stage/reject", ctrl.RejectRuntimeAction)

		delivery.GET("/approvals", ctrl.ListApprovals)
		delivery.GET("/runtime-approvals", ctrl.ListRuntimeApprovals)
		delivery.GET("/operations", ctrl.ListOperations)
	}
}
