package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterScriptRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware, scriptCtrl *controllers.ScriptController) {
	scripts := rg.Group("/scripts")
	scripts.Use(jwtMW.MiddlewareFunc())
	{
		scripts.GET("", scriptCtrl.ListScripts)
		scripts.GET("/:id", scriptCtrl.GetScript)
		scripts.POST("", scriptCtrl.CreateScript)
		scripts.PUT("/:id", scriptCtrl.UpdateScript)
		scripts.DELETE("/:id", scriptCtrl.DeleteScript)
	}
}