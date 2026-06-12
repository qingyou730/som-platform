package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterCMDBRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware) {
	ctrl := controllers.NewCMDBController(db)
	cmdb := rg.Group("/cmdb")
	cmdb.Use(jwtMW.MiddlewareFunc())
	{
		// Models
		cmdb.GET("/models", ctrl.ListModels)
		cmdb.GET("/models/:id", ctrl.GetModel)
		cmdb.POST("/models", ctrl.CreateModel)
		cmdb.PUT("/models/:id", ctrl.UpdateModel)
		cmdb.DELETE("/models/:id", ctrl.DeleteModel)

		// Attributes (query-based to avoid Gin route conflict with :id)
		cmdb.GET("/attributes", ctrl.ListAttributes)
		cmdb.POST("/attributes", ctrl.CreateAttribute)
		cmdb.PUT("/attributes/:id", ctrl.UpdateAttribute)
		cmdb.DELETE("/attributes/:id", ctrl.DeleteAttribute)

		// Relation Types
		cmdb.GET("/relation-types", ctrl.ListRelationTypes)
		cmdb.POST("/relation-types", ctrl.CreateRelationType)
		cmdb.PUT("/relation-types/:id", ctrl.UpdateRelationType)

		// Instances
		cmdb.GET("/instances", ctrl.ListInstances)
		cmdb.GET("/instances/:id", ctrl.GetInstance)
		cmdb.POST("/instances", ctrl.CreateInstance)
		cmdb.PUT("/instances/:id", ctrl.UpdateInstance)
		cmdb.DELETE("/instances/:id", ctrl.DeleteInstance)

		// Relations
		cmdb.GET("/instances/:id/relations", ctrl.ListInstanceRelations)
		cmdb.GET("/instances/:id/graph", ctrl.GetInstanceGraph)
		cmdb.POST("/relations", ctrl.CreateRelation)
		cmdb.DELETE("/relations/:id", ctrl.DeleteRelation)

		// Topology
		cmdb.GET("/topology", ctrl.GetTopologyTree)
		cmdb.POST("/topology", ctrl.CreateTopologyNode)
		cmdb.PUT("/topology/:id", ctrl.UpdateTopologyNode)
		cmdb.DELETE("/topology/:id", ctrl.DeleteTopologyNode)
		cmdb.GET("/topology/:id/instances", ctrl.GetTopologyInstances)
		cmdb.POST("/topology/bind", ctrl.BindInstanceToTopology)
		cmdb.POST("/topology/unbind", ctrl.UnbindInstanceFromTopology)

		// Statistics
		cmdb.GET("/statistics/overview", ctrl.GetOverviewStats)

		// Search
		cmdb.GET("/search", ctrl.SearchInstances)

		// Change Records (Audit)
		cmdb.GET("/changes", ctrl.ListChangeRecords)
		cmdb.GET("/changes/:id", ctrl.GetChangeRecord)

		// Migration
		cmdb.POST("/migrate/servers", ctrl.MigrateServers)
		cmdb.POST("/migrate/services", ctrl.MigrateServices)
	}
}
