package controllers

import (
	"log"
	"time"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"som-platform/models"
	"som-platform/pkg/response"
	"som-platform/services"
)

type AuthController struct {
	authService   *services.AuthService
	jwtMiddleware *jwt.GinJWTMiddleware
	db            *gorm.DB
}

func NewAuthController(authService *services.AuthService, jwtMiddleware *jwt.GinJWTMiddleware, db *gorm.DB) *AuthController {
	return &AuthController{authService: authService, jwtMiddleware: jwtMiddleware, db: db}
}

func (ctrl *AuthController) Register(c *gin.Context) {
	var req struct {
		Email    string `json:"email" binding:"required,email"`
		Username string `json:"username" binding:"required,min=3,max=50"`
		Password string `json:"password" binding:"required,min=6"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	user, err := ctrl.authService.Register(req.Email, req.Username, req.Password)
	if err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	response.Success(c, gin.H{"user": user})
}

func (ctrl *AuthController) Login(c *gin.Context) {
	var req struct {
		Email    string `json:"email" binding:"required,email"`
		Password string `json:"password" binding:"required"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, err.Error())
		return
	}

	user, err := ctrl.authService.Login(req.Email, req.Password)
	if err != nil {
		response.Error(c, 401, "invalid email or password")
		return
	}

	// Generate JWT token
	token, expire, err := ctrl.jwtMiddleware.TokenGenerator(user)
	if err != nil {
		response.Error(c, 500, "failed to generate token")
		return
	}

	response.Success(c, gin.H{
		"token":  token,
		"expire": expire.Format(time.RFC3339),
		"user":   user,
	})
}

func (ctrl *AuthController) Refresh(c *gin.Context) {
	ctrl.jwtMiddleware.RefreshHandler(c)
}

func (ctrl *AuthController) Logout(c *gin.Context) {
	userId := c.MustGet("userId").(uint)
	log.Printf("[AUDIT] User %d logged out", userId)
	response.Success(c, nil)
}

func (ctrl *AuthController) ResetPassword(c *gin.Context) {
	var req struct {
		Email string `json:"email" binding:"required,email"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	if err := ctrl.authService.ResetPassword(req.Email); err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	response.Success(c, gin.H{"message": "password reset link sent"})
}

func (ctrl *AuthController) GetCurrentUser(c *gin.Context) {
	userId := c.MustGet("userId").(uint)
	var user models.User
	if err := ctrl.db.Preload("Role").First(&user, userId).Error; err != nil {
		response.Error(c, 404, "user not found")
		return
	}
	response.Success(c, user)
}
