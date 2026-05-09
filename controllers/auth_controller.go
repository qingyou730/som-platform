package controllers

import (
	stderrors "errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"som-platform/config"
	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/logger"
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
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req struct {
		Email    string `json:"email" binding:"required,email"`
		Username string `json:"username" binding:"required,min=3,max=50"`
		Password string `json:"password" binding:"required,min=6"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}
	user, err := ctrl.authService.Register(req.Email, req.Username, req.Password)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 400, domainErr)
		} else {
			response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, gin.H{"user": user})
}

func (ctrl *AuthController) Login(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req struct {
		Email    string `json:"email" binding:"required,email"`
		Password string `json:"password" binding:"required"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}

	user, err := ctrl.authService.Login(req.Email, req.Password)
	if err != nil {
		response.Error(c, 401, errors.New("ERR_AUTH_FAILED", "invalid email or password", errors.LayerHandler, requestIDStr))
		return
	}

	// AUTH-01: Check user status before issuing JWT (D-02: new users = pending)
	// Login only succeeds if Status == approved
	if user.Status != models.UserStatusApproved {
		response.Error(c, 403, errors.New("ERR_ACCOUNT_NOT_APPROVED", "account pending approval or rejected", errors.LayerHandler, requestIDStr))
		return
	}

	// Generate JWT access token
	token, expire, err := ctrl.jwtMiddleware.TokenGenerator(user)
	if err != nil {
		response.Error(c, 500, errors.New("ERR_TOKEN_GENERATION", "failed to generate token", errors.LayerHandler, requestIDStr))
		return
	}

	// AUTH-03 + SESSION-03: Generate and store refresh token in Redis
	var sessionID string
	if ctrl.refreshTokenSvc != nil {
		// Generate returns: cookieValue (userId_sessionId), token (UUID), sessionID, error
		cookieValue, _, sessID, err := ctrl.refreshTokenSvc.Generate(c.Request.Context(), user.ID)
		if err != nil {
			response.Error(c, 500, errors.New("ERR_REFRESH_TOKEN", "failed to generate refresh token", errors.LayerHandler, requestIDStr))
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

// RefreshToken handles access token refresh using httpOnly cookie
// Reads refresh_token from cookie (format: userId_sessionId_token), validates via RefreshTokenService,
// and issues new JWT access token
func (ctrl *AuthController) RefreshToken(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	// Read refresh token from httpOnly cookie
	// Cookie value format: userId_sessionId_token (set by Generate())
	cookieValue, err := c.Cookie("refresh_token")
	if err != nil || cookieValue == "" {
		response.Error(c, 401, errors.New("ERR_REFRESH_TOKEN_MISSING", "refresh token missing", errors.LayerHandler, requestIDStr))
		return
	}

	// Parse cookie value to get userId, sessionId, and token (format: userId_sessionId_token)
	parts := strings.Split(cookieValue, "_")
	if len(parts) < 3 {
		response.Error(c, 401, errors.New("ERR_INVALID_TOKEN_FORMAT", "invalid refresh token format", errors.LayerHandler, requestIDStr))
		return
	}

	userID, err := strconv.ParseUint(parts[0], 10, 32)
	if err != nil {
		response.Error(c, 401, errors.New("ERR_INVALID_TOKEN", "invalid refresh token", errors.LayerHandler, requestIDStr))
		return
	}
	sessionID := parts[1]
	token := parts[2] // The UUID token stored in Redis

	// Validate refresh token against Redis
	if ctrl.refreshTokenSvc == nil || !ctrl.refreshTokenSvc.Validate(c.Request.Context(), uint(userID), sessionID, token) {
		response.Error(c, 401, errors.New("ERR_TOKEN_INVALID", "refresh token invalid or expired", errors.LayerHandler, requestIDStr))
		return
	}

	// Fetch user from database
	var user models.User
	if err := ctrl.db.First(&user, userID).Error; err != nil {
		response.Error(c, 401, errors.New("ERR_USER_NOT_FOUND", "user not found", errors.LayerHandler, requestIDStr))
		return
	}

	// Check user is still approved
	if user.Status != models.UserStatusApproved {
		response.Error(c, 403, errors.New("ERR_ACCOUNT_NOT_APPROVED", "account not approved", errors.LayerHandler, requestIDStr))
		return
	}

	// Generate new JWT access token
	token, expire, err := ctrl.jwtMiddleware.TokenGenerator(user)
	if err != nil {
		response.Error(c, 500, errors.New("ERR_TOKEN_GENERATION", "failed to generate token", errors.LayerHandler, requestIDStr))
		return
	}

	// Revoke old refresh token (rotation)
	if err := ctrl.refreshTokenSvc.Revoke(c.Request.Context(), uint(userID), sessionID); err != nil {
		logger.L().Warn("failed to revoke old refresh token", zap.Error(err))
	}

	// Generate new refresh token
	newCookieValue, _, _, err := ctrl.refreshTokenSvc.Generate(c.Request.Context(), user.ID)
	if err != nil {
		response.Error(c, 500, errors.New("ERR_REFRESH_TOKEN", "failed to generate refresh token", errors.LayerHandler, requestIDStr))
		return
	}

	// Set new httpOnly cookie
	ctrl.setRefreshTokenCookie(c, newCookieValue)

	response.Success(c, gin.H{
		"token":  token,
		"expire": expire.Format(time.RFC3339),
	})
}

func (ctrl *AuthController) setRefreshTokenCookie(c *gin.Context, cookieValue string) {
	maxAge := ctrl.refreshTokenCfg.ExpiryDays * 24 * 60 * 60 // Convert days to seconds
	c.SetSameSite(http.SameSiteStrictMode)
	c.SetCookie(
		"refresh_token",
		cookieValue,
		maxAge,
		"/",
		"",
		ctrl.refreshTokenCfg.Secure,
		true,
	)
}

func (ctrl *AuthController) ResetPassword(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req struct {
		Email string `json:"email" binding:"required,email"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}
	if err := ctrl.authService.ResetPassword(req.Email); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 400, domainErr)
		} else {
			response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, gin.H{"message": "password reset link sent"})
}

func (ctrl *AuthController) GetCurrentUser(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	userId := c.MustGet("userId").(uint)
	var user models.User
	if err := ctrl.db.Preload("Role").First(&user, userId).Error; err != nil {
		response.Error(c, 404, errors.New("ERR_USER_NOT_FOUND", "user not found", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(c, user)
}
