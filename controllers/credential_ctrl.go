package controllers

import (
	stderrors "errors"
	"net/http"
	"strconv"
	"strings"

	"som-platform/models"
	"som-platform/services"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
)

// CredentialController handles credential HTTP requests
type CredentialController struct {
	svc *services.CredentialService
}

func NewCredentialController(svc *services.CredentialService) *CredentialController {
	return &CredentialController{svc: svc}
}

// CreateCredentialRequest is the request body for creating a credential
type CreateCredentialRequest struct {
	Name       string `json:"name" binding:"required,min=1,max=64"`
	Type       string `json:"type" binding:"required,oneof=password private_key"`
	Username   string `json:"username" binding:"required,min=1,max=100"`
	Password   string `json:"password"` // Required if type=password
	PrivateKey string `json:"privateKey"` // Required if type=private_key
}

// ListCredentials handles GET /api/v1/credentials
func (c *CredentialController) ListCredentials(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))
	name := ctx.Query("name")

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	creds, total, err := c.svc.ListCredentials(page, pageSize, name)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_CREDENTIALS", "Failed to list credentials", errors.LayerHandler, requestIDStr));
		return
	}

	// Convert to response format (no Secret)
	items := make([]models.CredentialResponse, len(creds))
	for i, cred := range creds {
		items[i] = cred.ToResponse()
	}

	response.Success(ctx, gin.H{
		"items":    items,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

// GetCredential handles GET /api/v1/credentials/:id
func (c *CredentialController) GetCredential(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_CREDENTIAL_ID", "Invalid credential ID", errors.LayerHandler, requestIDStr));
		return
	}

	cred, err := c.svc.GetCredential(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, errors.New("ERR_CREDENTIAL_NOT_FOUND", "Credential not found", errors.LayerHandler, requestIDStr));
		return
	}

	response.Success(ctx, cred.ToResponse())
}

// CreateCredential handles POST /api/v1/credentials
func (c *CredentialController) CreateCredential(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req CreateCredentialRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr));
		return
	}

	// Validate name format (alphanumeric, dash, underscore only)
	for _, ch := range req.Name {
		if !((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '-' || ch == '_') {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_NAME", "Invalid name: only alphanumeric, dash, and underscore allowed", errors.LayerHandler, requestIDStr));
			return
		}
	}

	var cred *models.Credential
	var err error

	switch req.Type {
	case "password":
		if req.Password == "" {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_PASSWORD_REQUIRED", "Password is required for password-type credentials", errors.LayerHandler, requestIDStr));
			return
		}
		cred, err = c.svc.CreatePasswordCredential(req.Name, req.Username, req.Password)

	case "private_key":
		if req.PrivateKey == "" {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_PRIVATE_KEY_REQUIRED", "Private key is required for private_key-type credentials", errors.LayerHandler, requestIDStr));
			return
		}
		if !strings.HasPrefix(req.PrivateKey, "-----BEGIN") {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_KEY_FORMAT", "Invalid private key format: must begin with -----BEGIN", errors.LayerHandler, requestIDStr));
			return
		}
		cred, err = c.svc.CreatePrivateKeyCredential(req.Name, req.Username, req.PrivateKey)

	default:
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_CREDENTIAL_TYPE", "Invalid credential type", errors.LayerHandler, requestIDStr));
		return
	}

	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr);
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
		}
		return
	}

	response.Success(ctx, cred.ToResponse())
}

// UpdateCredential handles PUT /api/v1/credentials/:id
func (c *CredentialController) UpdateCredential(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_CREDENTIAL_ID", "Invalid credential ID", errors.LayerHandler, requestIDStr));
		return
	}

	var req struct {
		Name       string `json:"name"`
		Username   string `json:"username"`
		Password   string `json:"password"`   // For password-type
		PrivateKey string `json:"privateKey"` // For private_key-type
	}

	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr));
		return
	}

	cred, err := c.svc.GetCredential(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, errors.New("ERR_CREDENTIAL_NOT_FOUND", "Credential not found", errors.LayerHandler, requestIDStr));
		return
	}

	// Update name/username if provided
	if req.Name != "" {
		updates := map[string]interface{}{"name": req.Name}
		if req.Username != "" {
			updates["username"] = req.Username
		}
		if err := c.svc.UpdateCredentialFields(uint(id), updates); err != nil {
			var domainErr *errors.DomainError
			if stderrors.As(err, &domainErr) {
				response.Error(ctx, http.StatusInternalServerError, domainErr);
			} else {
				response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
			}
			return
		}
	} else if req.Username != "" {
		updates := map[string]interface{}{"username": req.Username}
		if err := c.svc.UpdateCredentialFields(uint(id), updates); err != nil {
			var domainErr *errors.DomainError
			if stderrors.As(err, &domainErr) {
				response.Error(ctx, http.StatusInternalServerError, domainErr);
			} else {
				response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
			}
			return
		}
	}

	// Update secret if provided
	switch cred.Type {
	case models.CredentialTypePassword:
		if req.Password != "" {
			if err := c.svc.UpdateCredentialPassword(uint(id), req.Password); err != nil {
				var domainErr *errors.DomainError
				if stderrors.As(err, &domainErr) {
					response.Error(ctx, http.StatusInternalServerError, domainErr);
				} else {
					response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
				}
				return
			}
		}
	case models.CredentialTypePrivateKey:
		if req.PrivateKey != "" {
			if err := c.svc.UpdateCredentialPrivateKey(uint(id), req.PrivateKey); err != nil {
				var domainErr *errors.DomainError
				if stderrors.As(err, &domainErr) {
					response.Error(ctx, http.StatusInternalServerError, domainErr);
				} else {
					response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
				}
				return
			}
		}
	}

	response.Success(ctx, nil)
}

// DeleteCredential handles DELETE /api/v1/credentials/:id
func (c *CredentialController) DeleteCredential(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_CREDENTIAL_ID", "Invalid credential ID", errors.LayerHandler, requestIDStr));
		return
	}

	if err := c.svc.DeleteCredential(uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr);
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
		}
		return
	}

	response.Success(ctx, nil)
}
