package controllers

import (
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/services"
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

	servers, err := c.assetService.ListServers(filter)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to list servers")
		return
	}
	response.Success(ctx, servers)
}

func (c *AssetController) GetServer(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid server ID")
		return
	}

	server, err := c.assetService.GetServer(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, "Server not found")
		return
	}
	response.Success(ctx, server)
}

func (c *AssetController) CreateServer(ctx *gin.Context) {
	var server models.Server
	if err := ctx.ShouldBindJSON(&server); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	if err := c.assetService.CreateServer(&server); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to create server")
		return
	}
	response.Success(ctx, server)
}

func (c *AssetController) UpdateServer(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid server ID")
		return
	}

	var updates map[string]interface{}
	if err := ctx.ShouldBindJSON(&updates); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	if err := c.assetService.UpdateServer(uint(id), updates); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to update server")
		return
	}
	response.Success(ctx, nil)
}

func (c *AssetController) DeleteServer(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid server ID")
		return
	}

	if err := c.assetService.DeleteServer(uint(id)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to delete server")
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

	svcs, err := c.assetService.ListServices(filter)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to list services")
		return
	}
	response.Success(ctx, svcs)
}

func (c *AssetController) CreateService(ctx *gin.Context) {
	var service models.Service
	if err := ctx.ShouldBindJSON(&service); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	if err := c.assetService.CreateService(&service); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to create service")
		return
	}
	response.Success(ctx, service)
}

func (c *AssetController) UpdateService(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid service ID")
		return
	}

	var updates map[string]interface{}
	if err := ctx.ShouldBindJSON(&updates); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	if err := c.assetService.UpdateService(uint(id), updates); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to update service")
		return
	}
	response.Success(ctx, nil)
}

func (c *AssetController) DeleteService(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid service ID")
		return
	}

	if err := c.assetService.DeleteService(uint(id)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to delete service")
		return
	}
	response.Success(ctx, nil)
}

// Tag CRUD
func (c *AssetController) ListTags(ctx *gin.Context) {
	tags, err := c.assetService.ListTags()
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to list tags")
		return
	}
	response.Success(ctx, tags)
}

func (c *AssetController) CreateTag(ctx *gin.Context) {
	var tag models.AssetTag
	if err := ctx.ShouldBindJSON(&tag); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	if err := c.assetService.CreateTag(&tag); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to create tag")
		return
	}
	response.Success(ctx, tag)
}

func (c *AssetController) DeleteTag(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid tag ID")
		return
	}

	if err := c.assetService.DeleteTag(uint(id)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to delete tag")
		return
	}
	response.Success(ctx, nil)
}
