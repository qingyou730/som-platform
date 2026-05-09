package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

// RegisterWorkloadRoutes registers all K8s workload routes
func RegisterWorkloadRoutes(rg *gin.RouterGroup, workloadCtrl *controllers.WorkloadController, jwtMW *jwt.GinJWTMiddleware) {
	k8s := rg.Group("/k8s")
	k8s.Use(jwtMW.MiddlewareFunc())
	{
		// Cluster-level routes (no namespace)
		clusters := k8s.Group("/clusters/:cluster_id")
		{
			// Cluster overview (OVERVIEW-01, OVERVIEW-02, OVERVIEW-03)
			clusters.GET("/overview", workloadCtrl.GetClusterOverview)
			clusters.GET("/nodes", workloadCtrl.ListNodes)
			clusters.GET("/namespaces", workloadCtrl.ListNamespaces)

			// Namespace-scoped routes
			namespaces := clusters.Group("/namespaces/:namespace")
			{
				// Pods (WORKLOAD-01, WORKLOAD-02)
				namespaces.GET("/pods", workloadCtrl.ListPods)
				namespaces.GET("/pods/:pod", workloadCtrl.GetPod)
				namespaces.DELETE("/pods/:pod", workloadCtrl.DeletePod) // K8S-09
				namespaces.GET("/pods/:pod/logs/stream", workloadCtrl.StreamPodLogs) // LOGS-01, LOGS-02, LOGS-03

				// Deployments (WORKLOAD-03, WORKLOAD-04)
				namespaces.GET("/deployments", workloadCtrl.ListDeployments)
				namespaces.GET("/deployments/:deployment", workloadCtrl.GetDeployment)
				namespaces.PATCH("/deployments/:deployment", workloadCtrl.UpdateDeployment)
				namespaces.DELETE("/deployments/:deployment", workloadCtrl.DeleteDeployment)

				// Services (WORKLOAD-05)
				namespaces.GET("/services", workloadCtrl.ListServices)
				namespaces.GET("/services/:service", workloadCtrl.GetService)
				namespaces.DELETE("/services/:service", workloadCtrl.DeleteService) // K8S-10

				// ConfigMaps (WORKLOAD-06)
				namespaces.GET("/configmaps", workloadCtrl.ListConfigMaps)

				// Secrets (WORKLOAD-06)
				namespaces.GET("/secrets", workloadCtrl.ListSecrets)
			}
		}
	}
}
