package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterK8sRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware, k8sCtrl *controllers.K8sController) {
	clusters := rg.Group("/clusters")
	clusters.Use(jwtMW.MiddlewareFunc())
	{
		clusters.GET("", k8sCtrl.ListClusters)
		clusters.GET("/:id", k8sCtrl.GetCluster)
		clusters.POST("", k8sCtrl.CreateCluster)
		clusters.PUT("/:id", k8sCtrl.UpdateCluster)
		clusters.DELETE("/:id", k8sCtrl.DeleteCluster)
		clusters.POST("/:id/test", k8sCtrl.TestConnectivity)
	}

	// Test kubeconfig endpoint - no auth required (tests before saving)
	rg.POST("/clusters/test-kubeconfig", k8sCtrl.TestKubeconfig)
}
