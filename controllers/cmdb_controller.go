package controllers

import (
	"fmt"
	"net/http"
	"strconv"

	cmdb "som-platform/models/cmdb"
	"som-platform/services"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type CMDBController struct {
	svc *services.CMDBSvc
}

func NewCMDBController(db *gorm.DB) *CMDBController {
	return &CMDBController{svc: services.NewCMDBSvc(db)}
}

// getCurrentUser extracts username from JWT context
func getCurrentUser(c *gin.Context) string {
	user, exists := c.Get("username")
	if !exists {
		return "system"
	}
	return fmt.Sprintf("%v", user)
}

// ========================
// Models
// ========================

func (ctr *CMDBController) ListModels(c *gin.Context) {
	models, err := ctr.svc.ListModels()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": models})
}

func (ctr *CMDBController) GetModel(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	model, err := ctr.svc.GetModel(uint(id))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "模型不存在", "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": model})
}

func (ctr *CMDBController) CreateModel(c *gin.Context) {
	var m cmdb.CIModel
	if err := c.ShouldBindJSON(&m); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误: " + err.Error(), "data": nil})
		return
	}
	m.Creator = getCurrentUser(c)
	if err := ctr.svc.CreateModel(&m); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(m.Creator, "create", "model", fmt.Sprintf("%d", m.ID), m.DisplayName, nil)
	c.JSON(http.StatusCreated, gin.H{"code": 200, "message": "创建成功", "data": m})
}

func (ctr *CMDBController) UpdateModel(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.UpdateModel(uint(id), updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(getCurrentUser(c), "update", "model", fmt.Sprintf("%d", id), "", nil)
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "更新成功", "data": nil})
}

func (ctr *CMDBController) DeleteModel(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctr.svc.DeleteModel(uint(id)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(getCurrentUser(c), "delete", "model", fmt.Sprintf("%d", id), "", nil)
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "删除成功", "data": nil})
}

// ========================
// Attributes
// ========================

func (ctr *CMDBController) ListAttributes(c *gin.Context) {
	modelID, _ := strconv.ParseUint(c.Query("modelId"), 10, 64)
	attrs, err := ctr.svc.ListAttributes(uint(modelID))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": attrs})
}

func (ctr *CMDBController) CreateAttribute(c *gin.Context) {
	var attr cmdb.CIAttribute
	if err := c.ShouldBindJSON(&attr); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误: " + err.Error(), "data": nil})
		return
	}
	if err := ctr.svc.CreateAttribute(&attr); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"code": 200, "message": "创建成功", "data": attr})
}

func (ctr *CMDBController) UpdateAttribute(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.UpdateAttribute(uint(id), updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "更新成功", "data": nil})
}

func (ctr *CMDBController) DeleteAttribute(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctr.svc.DeleteAttribute(uint(id)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "删除成功", "data": nil})
}

// ========================
// Relation Types
// ========================

func (ctr *CMDBController) ListRelationTypes(c *gin.Context) {
	types, err := ctr.svc.ListRelationTypes()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": types})
}

func (ctr *CMDBController) CreateRelationType(c *gin.Context) {
	var rt cmdb.CIRelationType
	if err := c.ShouldBindJSON(&rt); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.CreateRelationType(&rt); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"code": 200, "message": "创建成功", "data": rt})
}

func (ctr *CMDBController) UpdateRelationType(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.UpdateRelationType(uint(id), updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "更新成功", "data": nil})
}

// ========================
// Instances
// ========================

func (ctr *CMDBController) ListInstances(c *gin.Context) {
	modelID, _ := strconv.ParseUint(c.Query("model"), 10, 64)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))

	q := services.InstanceQuery{
		ModelID:  uint(modelID),
		Status:   c.Query("status"),
		Search:   c.Query("q"),
		BizLine:  c.Query("belongsTo"),
		Page:     page,
		PageSize: pageSize,
	}

	result, err := ctr.svc.ListInstances(q)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": result})
}

func (ctr *CMDBController) GetInstance(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	inst, err := ctr.svc.GetInstance(uint(id))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "实例不存在", "data": nil})
		return
	}
	// Attach relations
	relations, _ := ctr.svc.ListInstanceRelations(uint(id))
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": gin.H{
		"instance":  inst,
		"relations": relations,
	}})
}

func (ctr *CMDBController) CreateInstance(c *gin.Context) {
	var inst cmdb.CIInstance
	if err := c.ShouldBindJSON(&inst); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误: " + err.Error(), "data": nil})
		return
	}
	inst.Creator = getCurrentUser(c)
	if err := ctr.svc.CreateInstance(&inst); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(inst.Creator, "create", "instance", fmt.Sprintf("%d", inst.ID), inst.Name, nil)
	c.JSON(http.StatusCreated, gin.H{"code": 200, "message": "创建成功", "data": inst})
}

func (ctr *CMDBController) UpdateInstance(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.UpdateInstance(uint(id), updates, getCurrentUser(c)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(getCurrentUser(c), "update", "instance", fmt.Sprintf("%d", id), "", nil)
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "更新成功", "data": nil})
}

func (ctr *CMDBController) DeleteInstance(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctr.svc.DeleteInstance(uint(id)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(getCurrentUser(c), "delete", "instance", fmt.Sprintf("%d", id), "", nil)
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "删除成功", "data": nil})
}

// ========================
// Relations
// ========================

func (ctr *CMDBController) ListInstanceRelations(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	relations, err := ctr.svc.ListInstanceRelations(uint(id))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": relations})
}

func (ctr *CMDBController) CreateRelation(c *gin.Context) {
	var rel cmdb.CIRelation
	if err := c.ShouldBindJSON(&rel); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.CreateRelation(&rel); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(getCurrentUser(c), "relate", "relation", fmt.Sprintf("%d", rel.ID), "", nil)
	c.JSON(http.StatusCreated, gin.H{"code": 200, "message": "创建成功", "data": rel})
}

func (ctr *CMDBController) DeleteRelation(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctr.svc.DeleteRelation(uint(id)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "删除成功", "data": nil})
}

// ========================
// Topology
// ========================

func (ctr *CMDBController) GetTopologyTree(c *gin.Context) {
	tree, err := ctr.svc.GetTopologyTree()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": tree})
}

func (ctr *CMDBController) CreateTopologyNode(c *gin.Context) {
	var t cmdb.BizTopology
	if err := c.ShouldBindJSON(&t); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.CreateTopologyNode(&t); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"code": 200, "message": "创建成功", "data": t})
}

func (ctr *CMDBController) UpdateTopologyNode(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.UpdateTopologyNode(uint(id), updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "更新成功", "data": nil})
}

func (ctr *CMDBController) DeleteTopologyNode(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctr.svc.DeleteTopologyNode(uint(id)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "删除成功", "data": nil})
}

func (ctr *CMDBController) GetTopologyInstances(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	instances, err := ctr.svc.GetTopologyInstances(uint(id))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": instances})
}

func (ctr *CMDBController) BindInstanceToTopology(c *gin.Context) {
	var req struct {
		InstanceID uint `json:"instanceId"`
		TopologyID uint `json:"topologyId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.BindInstanceToTopology(req.InstanceID, req.TopologyID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "绑定成功", "data": nil})
}

func (ctr *CMDBController) UnbindInstanceFromTopology(c *gin.Context) {
	var req struct {
		InstanceID uint `json:"instanceId"`
		TopologyID uint `json:"topologyId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "参数错误", "data": nil})
		return
	}
	if err := ctr.svc.UnbindInstanceFromTopology(req.InstanceID, req.TopologyID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "解绑成功", "data": nil})
}

// ========================
// Relationship Graph
// ========================

func (ctr *CMDBController) GetInstanceGraph(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	graph, err := ctr.svc.GetInstanceGraph(uint(id))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": graph})
}

// ========================
// Change Records (Audit)
// ========================

func (ctr *CMDBController) GetChangeRecord(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	record, err := ctr.svc.GetChangeRecord(uint(id))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "记录不存在", "data": nil})
		return
	}
	items, _ := ctr.svc.GetChangeRecordItems(uint(id))
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": gin.H{"record": record, "items": items}})
}

func (ctr *CMDBController) ListChangeRecords(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	records, total, err := ctr.svc.ListChangeRecords(page, pageSize)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": gin.H{
		"list":     records,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	}})
}

// ========================
// Statistics
// ========================

func (ctr *CMDBController) GetOverviewStats(c *gin.Context) {
	stats, err := ctr.svc.GetOverviewStats()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": stats})
}

// ========================
// Search
// ========================

func (ctr *CMDBController) SearchInstances(c *gin.Context) {
	modelName := c.Query("model")
	attrName := c.Query("attr")
	attrValue := c.Query("q")
	instances, err := ctr.svc.SearchByAttr(modelName, attrName, attrValue)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": "success", "data": instances})
}

// ========================
// Migration
// ========================

func (ctr *CMDBController) MigrateServers(c *gin.Context) {
	count, err := ctr.svc.MigrateFromServers(getCurrentUser(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(getCurrentUser(c), "import", "migration", "servers", "服务器数据迁移", cmdb.JSONMap{"count": count})
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": fmt.Sprintf("迁移完成，共导入 %d 条服务器记录", count), "data": gin.H{"count": count}})
}

func (ctr *CMDBController) MigrateServices(c *gin.Context) {
	count, err := ctr.svc.MigrateFromServices(getCurrentUser(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": err.Error(), "data": nil})
		return
	}
	ctr.svc.CreateChangeRecord(getCurrentUser(c), "import", "migration", "services", "服务数据迁移", cmdb.JSONMap{"count": count})
	c.JSON(http.StatusOK, gin.H{"code": 200, "message": fmt.Sprintf("迁移完成，共导入 %d 条服务记录", count), "data": gin.H{"count": count}})
}
