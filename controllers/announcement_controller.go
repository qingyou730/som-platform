package controllers

import (
	stderrors "errors"
	"strconv"
	"time"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

type AnnouncementController struct {
	svc *services.AnnouncementService
}

func NewAnnouncementController(svc *services.AnnouncementService) *AnnouncementController {
	return &AnnouncementController{svc: svc}
}

// List handles GET /api/v1/announcements (admin only)
// Returns paginated announcement list sorted by priority DESC, created_at DESC
func (ctrl *AnnouncementController) List(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	announcements, total, err := ctrl.svc.List(page, pageSize)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr)
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, gin.H{"list": announcements, "total": total, "page": page, "pageSize": pageSize})
}

// GetByID handles GET /api/v1/announcements/:id (admin only)
func (ctrl *AnnouncementController) GetByID(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	announcement, err := ctrl.svc.GetByID(uint(id))
	if err != nil {
		response.Error(c, 404, errors.New("ERR_NOT_FOUND", "announcement not found", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(c, announcement)
}

// Create handles POST /api/v1/announcements (admin only)
func (ctrl *AnnouncementController) Create(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req struct {
		Title     string `json:"title" binding:"required,max=255"`
		Content   string `json:"content" binding:"required"`
		Priority  string `json:"priority" binding:"required,oneof=normal high urgent"`
		IsPinned  bool   `json:"isPinned"`
		StartTime string `json:"startTime"` // RFC3339 format, optional, UTC
		ExpiredAt string `json:"expiredAt"` // RFC3339 format, optional, UTC
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}

	createdBy := c.MustGet("userId").(uint)
	announcement := &models.Announcement{
		Title:     req.Title,
		Content:   req.Content,
		Priority:  req.Priority,
		IsPinned:  req.IsPinned,
		CreatedBy: createdBy,
	}

	// Parse optional time fields (REVIEW FIX MEDIUM: timezone handling)
	// All times stored in UTC
	if req.StartTime != "" {
		t, err := time.Parse(time.RFC3339, req.StartTime)
		if err == nil {
			announcement.StartTime = ptrTime(t.UTC())
		}
	}
	if req.ExpiredAt != "" {
		t, err := time.Parse(time.RFC3339, req.ExpiredAt)
		if err == nil {
			announcement.ExpiredAt = ptrTime(t.UTC())
		}
	}

	if err := ctrl.svc.Create(announcement); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr)
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

// Update handles PUT /api/v1/announcements/:id (admin only)
func (ctrl *AnnouncementController) Update(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var req map[string]interface{}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}

	// Parse time fields if present (REVIEW FIX MEDIUM: timezone handling)
	if startTimeStr, ok := req["startTime"].(string); ok && startTimeStr != "" {
		if t, err := time.Parse(time.RFC3339, startTimeStr); err == nil {
			req["startTime"] = t.UTC()
		}
	}
	if expiredAtStr, ok := req["expiredAt"].(string); ok && expiredAtStr != "" {
		if t, err := time.Parse(time.RFC3339, expiredAtStr); err == nil {
			req["expiredAt"] = t.UTC()
		}
	}

	if err := ctrl.svc.Update(uint(id), req); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr)
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

// Delete handles DELETE /api/v1/announcements/:id (admin only, soft delete)
func (ctrl *AnnouncementController) Delete(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctrl.svc.Delete(uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr)
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

// GetActive handles GET /api/v1/announcements/active
// Returns active (not expired, within time window, unread) announcements for current user
func (ctrl *AnnouncementController) GetActive(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	userID := c.MustGet("userId").(uint)
	announcements, err := ctrl.svc.GetActiveForUser(userID)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr)
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, announcements)
}

// MarkAsRead handles POST /api/v1/announcements/:id/read
// D-15: Called when user clicks close button on normal/high priority banner
// REVIEW FIX (HIGH): Service handles idempotency via ON DUPLICATE KEY UPDATE
func (ctrl *AnnouncementController) MarkAsRead(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	userID := c.MustGet("userId").(uint)
	if err := ctrl.svc.MarkAsRead(userID, uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr)
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}
	response.Success(c, nil)
}

// ptrTime helper to create *time.Time pointer
func ptrTime(t time.Time) *time.Time {
	return &t
}
