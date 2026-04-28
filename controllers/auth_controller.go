package controllers

import (
	"log"
	"net/http"
	"time"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"som-platform/config"
	"som-platform/models"
	"som-platform/pkg/response"
	"som-platform/services"
)

type AuthController struct {
	authService     *services.AuthService
	jwtMiddleware   *jwt.GinJWTMiddleware
	db              *gorm.DB
	refreshTokenSvc *services.RefreshTokenService
	refreshTokenCfg config.RefreshTokenConfig
}

func NewAuthController(authService *services.AuthService, jwtMiddleware *jwt.GinJWTMiddleware, db *gorm.DB, refreshTokenSvc *services.RefreshTokenService, refreshTokenCfg config.RefreshTokenConfig) *AuthController {
	return &AuthController{
		authService:     authService,
		jwtMiddleware:   jwtMiddleware,
		db:              db,
		refreshTokenSvc: refreshTokenSvc,
		refreshTokenCfg: refreshTokenCfg,
	}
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

	// AUTH-01: Check user status before issuing JWT (D-02: new users = pending)
	// Login only succeeds if Status == approved
	if user.Status != models.UserStatusApproved {
		response.Error(c, 403, "account pending approval or rejected")
		return
	}

	// Generate JWT access token
	token, expire, err := ctrl.jwtMiddleware.TokenGenerator(user)
	if err != nil {
		response.Error(c, 500, "failed to generate token")
		return
	}

	// AUTH-03 + SESSION-03: Generate and store refresh token in Redis
	var sessionID string
	if ctrl.refreshTokenSvc != nil {
		// Generate returns: cookieValue (userId_sessionId), token (UUID), sessionID, error
		cookieValue, _, sessID, err := ctrl.refreshTokenSvc.Generate(c.Request.Context(), user.ID)
		if err != nil {
			response.Error(c, 500, "failed to generate refresh token")
			return
		}
		sessionID = sessID

		// SESSION-01: Set httpOnly cookie with Secure + SameSite attributes
		// Cookie value is userId_sessionId format for parsing during refresh
		// Set SameSite first, then set the cookie with all attributes
		c.SetSameSite(http.SameSiteStrictMode)
		c.SetCookie(
			"refresh_token",                              // name
			cookieValue,                                  // value: userId_sessionId format
			ctrl.refreshTokenCfg.ExpiryDays*24*60*60,    // maxAge in seconds
			"/",                                          // path
			"",                                           // domain (empty = current)
			ctrl.refreshTokenCfg.Secure,                 // secure (HTTPS only)
			true,                                         // httpOnly (JavaScript cannot access)
		)
	}

	response.Success(c, gin.H{
		"token":     token,
		"expire":    expire.Format(time.RFC3339),
		"user":      user,
		"sessionId": sessionID, // Return sessionId for client to use in refresh requests
	})
}

func (ctrl *AuthController) Refresh(c *gin.Context) {
	ctrl.jwtMiddleware.RefreshHandler(c)
}

func (ctrl *AuthController) Logout(c *gin.Context) {
	userId := c.MustGet("userId").(uint)
	sessionID := c.GetHeader("X-Session-ID")

	// SESSION-03: Revoke refresh token from Redis
	if ctrl.refreshTokenSvc != nil && sessionID != "" {
		ctrl.refreshTokenSvc.Revoke(c.Request.Context(), userId, sessionID)
	}

	// Clear httpOnly cookie
	c.SetCookie("refresh_token", "", -1, "/", "", true, true)

	log.Printf("[AUDIT] User %d logged out, session %s revoked", userId, sessionID)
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
