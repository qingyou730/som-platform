package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterCredentialRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware, credCtrl *controllers.CredentialController) {
	creds := rg.Group("/credentials")
	creds.Use(jwtMW.MiddlewareFunc())
	{
		creds.GET("", credCtrl.ListCredentials)
		creds.GET("/:id", credCtrl.GetCredential)
		creds.POST("", credCtrl.CreateCredential)
		creds.PUT("/:id", credCtrl.UpdateCredential)
		creds.DELETE("/:id", credCtrl.DeleteCredential)
	}
}