package controllers

import (
	stderrors "errors"
	"strconv"

	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

type UserController struct {
	svc *services.UserService
}

func NewUserController(svc *services.UserService) *UserController {
	return &UserController{svc: svc}
}

func (ctrl *UserController) List(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	status := c.Query("status") // D-14: Optional status filter
	users, total, err := ctrl.svc.List(page, pageSize, status)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr)
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, gin.H{"list": users, "total": total, "page": page, "pageSize": pageSize})
}

func (ctrl *UserController) GetByID(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	user, err := ctrl.svc.GetByID(uint(id))
	if err != nil {
		response.Error(c, 404, errors.New("ERR_USER_NOT_FOUND", "user not found", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(c, user)
}

func (ctrl *UserController) Update(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBind(&updates); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}
	if err := ctrl.svc.Update(uint(id), updates); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

func (ctrl *UserController) Delete(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctrl.svc.Delete(uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

func (ctrl *UserController) AssignRole(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req struct {
		UserID uint `json:"userId" binding:"required"`
		RoleID uint `json:"roleId" binding:"required"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr));
		return
	}
	if err := ctrl.svc.AssignRoleWithCacheInvalidation(req.UserID, req.RoleID); err != nil { // D-15: Uses AssignRoleWithCacheInvalidation
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

// GetPendingUsers handles GET /pending-users (admin only)
// Returns paginated list of users with status=pending
func (ctrl *UserController) GetPendingUsers(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	users, total, err := ctrl.svc.ListPendingUsers(page, pageSize)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, gin.H{"list": users, "total": total, "page": page, "pageSize": pageSize})
}

// ApproveUser handles POST /pending-users/:id/approve
// Approves a pending user registration
func (ctrl *UserController) ApproveUser(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	adminID := c.MustGet("userId").(uint)
	if err := ctrl.svc.ApproveUser(uint(id), adminID); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

// RejectUser handles POST /pending-users/:id/reject
// D-03: Rejection requires reason field
func (ctrl *UserController) RejectUser(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	adminID := c.MustGet("userId").(uint)
	var req struct {
		Reason string `json:"reason" binding:"required"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr));
		return
	}
	if err := ctrl.svc.RejectUser(uint(id), adminID, req.Reason); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

// ListRoles handles GET /roles
// D-17: Returns all roles, supports ?isActive=true filter
func (ctrl *UserController) ListRoles(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	isActive := c.Query("isActive")
	roles, err := ctrl.svc.ListRoles(isActive)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, roles)
}

// GetApprovalHistory handles GET /users/:id/approval-records
// D-18: Response includes admin preloaded info
// D-19: Regular users can only view their own records, admins can view any
func (ctrl *UserController) GetApprovalHistory(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	targetUserID, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	currentUserID := c.MustGet("userId").(uint)

	claims := jwt.ExtractClaims(c)
	role, _ := claims["role"].(string)

	// D-19: Authorization check - regular users can only view their own records
	if role != "admin" && currentUserID != uint(targetUserID) {
		response.Error(c, 403, errors.New("ERR_PERMISSION_DENIED", "permission denied", errors.LayerHandler, requestIDStr));
		return
	}

	records, err := ctrl.svc.GetApprovalHistory(uint(targetUserID))
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, records)
}
