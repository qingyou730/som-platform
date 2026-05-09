package controllers

import (
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/services"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type AssetController struct {
	assetService *services.AssetService
}

func NewAssetController(db *gorm.DB) *AssetController {
	return &AssetController{
		assetService: services.NewAssetService(db),
	}
}

// Server CRUD
func (c *AssetController) ListServers(ctx *gin.Context) {
	filter := map[string]interface{}{}
	if status := ctx.Query("status"); status != "" {
		filter["status"] = status
	}
	if tag := ctx.Query("tag"); tag != "" {
		filter["tag"] = tag
	}

	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	servers, err := c.assetService.ListServers(filter)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_SERVERS", "Failed to list servers", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, servers)
}

func (c *AssetController) GetServer(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SERVER_ID", "Invalid server ID", errors.LayerHandler, requestIDStr))
		return
	}

	server, err := c.assetService.GetServer(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, errors.New("ERR_SERVER_NOT_FOUND", "Server not found", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, server)
}

func (c *AssetController) CreateServer(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var server models.Server
	if err := ctx.ShouldBindJSON(&server); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.CreateServer(&server); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_CREATE_SERVER", "Failed to create server", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, server)
}

func (c *AssetController) UpdateServer(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SERVER_ID", "Invalid server ID", errors.LayerHandler, requestIDStr))
		return
	}

	var updates map[string]interface{}
	if err := ctx.ShouldBindJSON(&updates); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.UpdateServer(uint(id), updates); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_UPDATE_SERVER", "Failed to update server", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, nil)
}

func (c *AssetController) DeleteServer(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SERVER_ID", "Invalid server ID", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.DeleteServer(uint(id)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DELETE_SERVER", "Failed to delete server", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, nil)
}

// Service CRUD
func (c *AssetController) ListServices(ctx *gin.Context) {
	filter := map[string]interface{}{}
	if status := ctx.Query("status"); status != "" {
		filter["status"] = status
	}
	if srvType := ctx.Query("type"); srvType != "" {
		filter["type"] = srvType
	}

	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	svcs, err := c.assetService.ListServices(filter)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_SERVICES", "Failed to list services", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, svcs)
}

func (c *AssetController) CreateService(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var service models.Service
	if err := ctx.ShouldBindJSON(&service); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.CreateService(&service); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_CREATE_SERVICE", "Failed to create service", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, service)
}

func (c *AssetController) UpdateService(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SERVICE_ID", "Invalid service ID", errors.LayerHandler, requestIDStr))
		return
	}

	var updates map[string]interface{}
	if err := ctx.ShouldBindJSON(&updates); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.UpdateService(uint(id), updates); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_UPDATE_SERVICE", "Failed to update service", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, nil)
}

func (c *AssetController) DeleteService(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SERVICE_ID", "Invalid service ID", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.DeleteService(uint(id)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DELETE_SERVICE", "Failed to delete service", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, nil)
}

// Tag CRUD
func (c *AssetController) ListTags(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	tags, err := c.assetService.ListTags()
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_TAGS", "Failed to list tags", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, tags)
}

func (c *AssetController) CreateTag(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var tag models.AssetTag
	if err := ctx.ShouldBindJSON(&tag); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.CreateTag(&tag); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_CREATE_TAG", "Failed to create tag", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, tag)
}

func (c *AssetController) DeleteTag(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_TAG_ID", "Invalid tag ID", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.assetService.DeleteTag(uint(id)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DELETE_TAG", "Failed to delete tag", errors.LayerHandler, requestIDStr))
		return
	}
	response.Success(ctx, nil)
}
