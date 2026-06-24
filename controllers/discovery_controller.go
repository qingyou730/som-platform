package controllers

import (
	"net/http"
	"strconv"

	cmdb "som-platform/models/cmdb"
	"som-platform/services"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type DiscoveryController struct {
	svc *services.DiscoverySvc
}

func NewDiscoveryController(db *gorm.DB) *DiscoveryController {
	return &DiscoveryController{svc: services.NewDiscoverySvc(db)}
}

func (ctr *DiscoveryController) ListSources(c *gin.Context) {
	sources, err := ctr.svc.ListSources()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": sources})
}

func (ctr *DiscoveryController) CreateSource(c *gin.Context) {
	var src cmdb.DiscoverySource
	if err := c.ShouldBindJSON(&src); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误: " + err.Error()})
		return
	}
	src.Creator = getCurrentUser(c)
	if err := ctr.svc.CreateSource(&src); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"code": 200, "message": "创建成功", "data": src})
}

func (ctr *DiscoveryController) UpdateSource(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误"})
		return
	}
	if err := ctr.svc.UpdateSource(uint(id), updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "更新成功"})
}

func (ctr *DiscoveryController) DeleteSource(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctr.svc.DeleteSource(uint(id)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "删除成功"})
}

func (ctr *DiscoveryController) SyncSource(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	history, err := ctr.svc.Sync(uint(id))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "同步完成", "data": history})
}

func (ctr *DiscoveryController) ListHistory(c *gin.Context) {
	sourceID, _ := strconv.ParseUint(c.Query("sourceId"), 10, 64)
	history, err := ctr.svc.ListHistory(uint(sourceID))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": history})
}
