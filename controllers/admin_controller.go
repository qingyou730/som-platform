package controllers

import (
	"log"
	"net/http"
	"strconv"

	"som-platform/pkg/errors"
	"som-platform/services"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
)

// AdminController handles admin-only operations
type AdminController struct {
	refreshTokenSvc *services.RefreshTokenService
}

func NewAdminController(refreshTokenSvc *services.RefreshTokenService) *AdminController {
	return &AdminController{
		refreshTokenSvc: refreshTokenSvc,
	}
}

// ForceLogout revokes all refresh tokens for a user (admin force logout)
// SESSION-03: 管理员可强制用户下线（撤销其 refresh token）
// Requires admin role (enforced by middleware)
func (ctrl *AdminController) ForceLogout(c *gin.Context) {
	userIDStr := c.Param("userId")
	userID, err := strconv.ParseUint(userIDStr, 10, 32)
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_USER_ID", "invalid user id", errors.LayerHandler, requestIDStr))
		return
	}

	if ctrl.refreshTokenSvc == nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_REFRESH_TOKEN_SVC", "refresh token service not available", errors.LayerHandler, requestIDStr))
		return
	}

	err = ctrl.refreshTokenSvc.RevokeAllForUser(c.Request.Context(), uint(userID))
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_REVOKE_SESSION", "failed to revoke sessions", errors.LayerHandler, requestIDStr))
		return
	}

	log.Printf("[AUDIT] Admin %d force logged out user %d, all sessions revoked", c.MustGet("userId"), userID)
	response.Success(c, gin.H{"message": "all sessions revoked"})
}
