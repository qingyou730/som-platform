package controllers

import (
	"log"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"som-platform/services"
	"som-platform/utils/response"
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
	if err != nil {
		response.Error(c, http.StatusBadRequest, "invalid user id")
		return
	}

	if ctrl.refreshTokenSvc == nil {
		response.Error(c, http.StatusInternalServerError, "refresh token service not available")
		return
	}

	err = ctrl.refreshTokenSvc.RevokeAllForUser(c.Request.Context(), uint(userID))
	if err != nil {
		response.Error(c, http.StatusInternalServerError, "failed to revoke sessions")
		return
	}

	log.Printf("[AUDIT] Admin %d force logged out user %d, all sessions revoked", c.MustGet("userId"), userID)
	response.Success(c, gin.H{"message": "all sessions revoked"})
}
