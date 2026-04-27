package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

// RegisterHPARoutes registers all K8s HPA routes
func RegisterHPARoutes(rg *gin.RouterGroup, hpaCtrl *controllers.HPAController, jwtMW *jwt.GinJWTMiddleware) {
	k8s := rg.Group("/k8s")
	k8s.Use(jwtMW.MiddlewareFunc())
	{
		clusters := k8s.Group("/clusters/:cluster_id")
		{
			// HPA list (HPA-01)
			// GET /api/v1/k8s/clusters/:cluster_id/hpas?namespace=xxx
			clusters.GET("/hpas", hpaCtrl.ListHPAs)

			// Namespace-scoped HPA routes
			namespaces := clusters.Group("/namespaces/:namespace")
			{
				// HPA detail (HPA-02)
				// GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name
				namespaces.GET("/hpas/:name", hpaCtrl.GetHPA)

				// Update HPA (HPA-03, HPA-04)
				// PATCH /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name
				namespaces.PATCH("/hpas/:name", hpaCtrl.UpdateHPA)
			}
		}
	}
}