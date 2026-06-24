package services

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"

	cmdb "som-platform/models/cmdb"

	"gorm.io/gorm"
)

// CMDBSvc provides all CMDB business logic
type CMDBSvc struct {
	db *gorm.DB
}

// NewCMDBSvc creates a new CMDB service
func NewCMDBSvc(db *gorm.DB) *CMDBSvc {
	return &CMDBSvc{db: db}
}

// ========================
// Model Management
// ========================

func (s *CMDBSvc) ListModels() ([]cmdb.CIModel, error) {
	var models []cmdb.CIModel
	if err := s.db.Order("created_at desc").Find(&models).Error; err != nil {
		return nil, err
	}
	return models, nil
}

func (s *CMDBSvc) GetModel(id uint) (*cmdb.CIModel, error) {
	var m cmdb.CIModel
	if err := s.db.First(&m, id).Error; err != nil {
		return nil, err
	}
	return &m, nil
}

func (s *CMDBSvc) CreateModel(m *cmdb.CIModel) error {
	return s.db.Create(m).Error
}

func (s *CMDBSvc) UpdateModel(id uint, updates map[string]interface{}) error {
	// Prevent updating builtin models' Name/IsBuiltin
	var existing cmdb.CIModel
	if err := s.db.First(&existing, id).Error; err != nil {
		return err
	}
	if existing.IsBuiltin {
		delete(updates, "name")
		delete(updates, "is_builtin")
	}
	return s.db.Model(&existing).Updates(updates).Error
}

func (s *CMDBSvc) DeleteModel(id uint) error {
	var m cmdb.CIModel
	if err := s.db.First(&m, id).Error; err != nil {
		return err
	}
	if m.IsBuiltin {
		return errors.New("内置模型不可删除")
	}
	// Check if instances exist
	var count int64
	s.db.Model(&cmdb.CIInstance{}).Where("model_id = ?", id).Count(&count)
	if count > 0 {
		return fmt.Errorf("该模型下存在 %d 个实例，无法删除", count)
	}
	return s.db.Delete(&m).Error
}

// ========================
// Attribute Management
// ========================

func (s *CMDBSvc) ListAttributes(modelID uint) ([]cmdb.CIAttribute, error) {
	var attrs []cmdb.CIAttribute
	if err := s.db.Where("model_id = ?", modelID).Order("sort_order asc").Find(&attrs).Error; err != nil {
		return nil, err
	}
	return attrs, nil
}

func (s *CMDBSvc) CreateAttribute(attr *cmdb.CIAttribute) error {
	// Validate model exists
	var m cmdb.CIModel
	if err := s.db.First(&m, attr.ModelID).Error; err != nil {
		return errors.New("模型不存在")
	}
	return s.db.Create(attr).Error
}

func (s *CMDBSvc) UpdateAttribute(id uint, updates map[string]interface{}) error {
	var attr cmdb.CIAttribute
	if err := s.db.First(&attr, id).Error; err != nil {
		return err
	}
	if attr.IsSystem {
		delete(updates, "name")
		delete(updates, "is_system")
	}
	return s.db.Model(&attr).Updates(updates).Error
}

func (s *CMDBSvc) DeleteAttribute(id uint) error {
	var attr cmdb.CIAttribute
	if err := s.db.First(&attr, id).Error; err != nil {
		return err
	}
	if attr.IsSystem {
		return errors.New("系统属性不可删除")
	}
	return s.db.Delete(&attr).Error
}

// ========================
// Relation Type Management
// ========================

func (s *CMDBSvc) ListRelationTypes() ([]cmdb.CIRelationType, error) {
	var types []cmdb.CIRelationType
	if err := s.db.Find(&types).Error; err != nil {
		return nil, err
	}
	return types, nil
}

func (s *CMDBSvc) CreateRelationType(rt *cmdb.CIRelationType) error {
	return s.db.Create(rt).Error
}

func (s *CMDBSvc) UpdateRelationType(id uint, updates map[string]interface{}) error {
	return s.db.Model(&cmdb.CIRelationType{}).Where("id = ?", id).Updates(updates).Error
}

// ========================
// Instance Management
// ========================

type InstanceQuery struct {
	ModelID  uint
	Status   string
	Search   string // search on Name and searchable attrs
	BizLine  string
	Page     int
	PageSize int
}

type InstanceListResult struct {
	List     []cmdb.CIInstance `json:"list"`
	Total    int64            `json:"total"`
	Page     int              `json:"page"`
	PageSize int              `json:"pageSize"`
}

func (s *CMDBSvc) ListInstances(q InstanceQuery) (*InstanceListResult, error) {
	query := s.db.Model(&cmdb.CIInstance{})

	if q.ModelID > 0 {
		query = query.Where("model_id = ?", q.ModelID)
	}
	if q.Status != "" {
		query = query.Where("status = ?", q.Status)
	}
	if q.BizLine != "" {
		query = query.Where("belongs_to = ?", q.BizLine)
	}
	if q.Search != "" {
		// Search by name first, then search attr index
		searchStr := "%" + q.Search + "%"
		query = query.Where("name LIKE ?", searchStr)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, err
	}

	page := q.Page
	if page < 1 {
		page = 1
	}
	pageSize := q.PageSize
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	var instances []cmdb.CIInstance
	if err := query.Offset((page - 1) * pageSize).Limit(pageSize).Order("updated_at desc").Find(&instances).Error; err != nil {
		return nil, err
	}

	return &InstanceListResult{
		List:     instances,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	}, nil
}

func (s *CMDBSvc) GetInstance(id uint) (*cmdb.CIInstance, error) {
	var inst cmdb.CIInstance
	if err := s.db.First(&inst, id).Error; err != nil {
		return nil, err
	}
	return &inst, nil
}

func (s *CMDBSvc) CreateInstance(inst *cmdb.CIInstance) error {
	if inst.Attrs == nil {
		inst.Attrs = cmdb.JSONMap{}
	}
	if inst.Labels == nil {
		inst.Labels = cmdb.JSONMap{}
	}
	if inst.Status == "" {
		inst.Status = "normal"
	}

	// Validate attrs against model definition
	if err := cmdb.ValidateAttrs(s.db, inst.ModelID, inst.Attrs, nil); err != nil {
		return err
	}

	if err := s.db.Create(inst).Error; err != nil {
		return err
	}

	// Sync searchable attrs to index
	_ = cmdb.SyncAttrIndex(s.db, inst.ID, inst.ModelID, inst.Attrs)

	// Broadcast CMDB event via SSE
	InitSSEService().SendCMDMEvent(map[string]interface{}{
		"eventType":   "instance.created",
		"modelId":     inst.ModelID,
		"instanceId":  inst.ID,
		"name":        inst.Name,
	})

	return nil
}

func (s *CMDBSvc) UpdateInstance(id uint, updates map[string]interface{}, operator string) error {
	var existing cmdb.CIInstance
	if err := s.db.First(&existing, id).Error; err != nil {
		return err
	}

	// For attrs updates, validate before saving
	if attrsVal, ok := updates["attrs"]; ok {
		attrs, ok := attrsVal.(map[string]interface{})
		if !ok {
			// Try JSON marshal/unmarshal for map coercion
			b, _ := json.Marshal(attrsVal)
			json.Unmarshal(b, &attrs)
		}
		if attrs != nil {
			if err := cmdb.ValidateAttrs(s.db, existing.ModelID, attrs, &id); err != nil {
				return err
			}
		}
	}

	if err := s.db.Model(&existing).Updates(updates).Error; err != nil {
		return err
	}

	// Sync searchable attrs if attrs were updated
	if _, ok := updates["attrs"]; ok {
		// Reload to get updated attrs
		var updated cmdb.CIInstance
		s.db.First(&updated, id)
		if updated.Attrs != nil {
			_ = cmdb.SyncAttrIndex(s.db, id, existing.ModelID, updated.Attrs)
		}
	}

	// Broadcast CMDB event via SSE
	InitSSEService().SendCMDMEvent(map[string]interface{}{
		"eventType":   "instance.updated",
		"modelId":     existing.ModelID,
		"instanceId":  id,
		"name":        existing.Name,
	})

	return nil
}

func (s *CMDBSvc) DeleteInstance(id uint) error {
	// Check if it has relations
	var relCount int64
	s.db.Model(&cmdb.CIRelation{}).
		Where("src_instance_id = ? OR dst_instance_id = ?", id, id).
		Count(&relCount)
	if relCount > 0 {
		return fmt.Errorf("该实例存在 %d 条关联关系，请先删除关联", relCount)
	}

	// Clean up attr index
	s.db.Where("instance_id = ?", id).Delete(&cmdb.CIInstanceAttrIndex{})
	// Clean up topology bindings
	s.db.Where("instance_id = ?", id).Delete(&cmdb.CIInstanceTopology{})

	// Broadcast CMDB event via SSE
	InitSSEService().SendCMDMEvent(map[string]interface{}{
		"eventType":   "instance.deleted",
		"instanceId":  id,
	})

	return s.db.Delete(&cmdb.CIInstance{}, id).Error
}

// ========================
// Relation Management
// ========================

func (s *CMDBSvc) ListInstanceRelations(instanceID uint) ([]cmdb.CIRelation, error) {
	var relations []cmdb.CIRelation
	if err := s.db.Where("src_instance_id = ? OR dst_instance_id = ?", instanceID, instanceID).
		Find(&relations).Error; err != nil {
		return nil, err
	}
	return relations, nil
}

func (s *CMDBSvc) CreateRelation(rel *cmdb.CIRelation) error {
	// Prevent self-reference
	if rel.SrcInstanceID == rel.DstInstanceID {
		return errors.New("不能创建自关联")
	}

	// Detect circular dependency (DFS)
	if rel.Direction == "directed" || rel.Direction == "" {
		if hasRelationCycle(s.db, rel.RelationTypeID, rel.DstInstanceID, rel.SrcInstanceID) {
			return errors.New("创建该关联会导致循环依赖")
		}
	}

	// Check for duplicate
	var count int64
	s.db.Model(&cmdb.CIRelation{}).
		Where("relation_type_id = ? AND src_instance_id = ? AND dst_instance_id = ?",
			rel.RelationTypeID, rel.SrcInstanceID, rel.DstInstanceID).
		Count(&count)
	if count > 0 {
		return errors.New("该关联关系已存在")
	}

	if rel.Direction == "" {
		rel.Direction = "directed"
	}

	return s.db.Create(rel).Error
}

func (s *CMDBSvc) DeleteRelation(id uint) error {
	return s.db.Delete(&cmdb.CIRelation{}, id).Error
}

// ========================
// Topology Management
// ========================

func (s *CMDBSvc) GetTopologyTree() ([]TopologyNode, error) {
	var all []cmdb.BizTopology
	if err := s.db.Order("sort_order asc, id asc").Find(&all).Error; err != nil {
		return nil, err
	}

	if len(all) == 0 {
		return []TopologyNode{}, nil
	}

	// First pass: create all nodes in the map
	nodeMap := make(map[uint]*TopologyNode)
	for _, t := range all {
		tn := TopologyNode{
			ID:          t.ID,
			ParentID:    t.ParentID,
			Name:        t.Name,
			Level:       t.Level,
			Description: t.Description,
			Children:    []TopologyNode{},
		}
		nodeMap[t.ID] = &tn
	}

	// Second pass: link children (reverse order so deeper children linked first)
	for i := len(all) - 1; i >= 0; i-- {
		t := all[i]
		if t.ParentID != nil {
			if parent, ok := nodeMap[*t.ParentID]; ok {
				if child, ok := nodeMap[t.ID]; ok {
					parent.Children = append(parent.Children, *child)
				}
			}
		}
	}

	// Third pass: collect roots (after all children linked)
	var roots []TopologyNode
	for _, t := range all {
		if t.ParentID == nil {
			if node, ok := nodeMap[t.ID]; ok {
				roots = append(roots, *node)
			}
		}
	}

	return roots, nil
}

type TopologyNode struct {
	ID          uint           `json:"id"`
	ParentID    *uint          `json:"parentId"`
	Name        string         `json:"name"`
	Level       string         `json:"level"`
	Description string         `json:"description"`
	Children    []TopologyNode `json:"children"`
}

func (s *CMDBSvc) CreateTopologyNode(t *cmdb.BizTopology) error {
	return s.db.Create(t).Error
}

func (s *CMDBSvc) UpdateTopologyNode(id uint, updates map[string]interface{}) error {
	return s.db.Model(&cmdb.BizTopology{}).Where("id = ?", id).Updates(updates).Error
}

func (s *CMDBSvc) DeleteTopologyNode(id uint) error {
	// Check for children
	var childCount int64
	s.db.Model(&cmdb.BizTopology{}).Where("parent_id = ?", id).Count(&childCount)
	if childCount > 0 {
		return fmt.Errorf("该节点下有 %d 个子节点，请先删除子节点", childCount)
	}
	// Check for bound instances
	var instCount int64
	s.db.Model(&cmdb.CIInstanceTopology{}).Where("topology_id = ?", id).Count(&instCount)
	if instCount > 0 {
		return fmt.Errorf("该节点下绑定了 %d 个实例", instCount)
	}
	return s.db.Delete(&cmdb.BizTopology{}, id).Error
}

func (s *CMDBSvc) GetTopologyInstances(topologyID uint) ([]cmdb.CIInstance, error) {
	var instanceIDs []uint
	s.db.Model(&cmdb.CIInstanceTopology{}).Where("topology_id = ?", topologyID).Pluck("instance_id", &instanceIDs)
	if len(instanceIDs) == 0 {
		return []cmdb.CIInstance{}, nil
	}
	var instances []cmdb.CIInstance
	s.db.Where("id IN ?", instanceIDs).Find(&instances)
	return instances, nil
}

func (s *CMDBSvc) BindInstanceToTopology(instanceID uint, topologyID uint) error {
	// Check unique
	var count int64
	s.db.Model(&cmdb.CIInstanceTopology{}).Where("instance_id = ? AND topology_id = ?", instanceID, topologyID).Count(&count)
	if count > 0 {
		return nil // already bound
	}
	return s.db.Create(&cmdb.CIInstanceTopology{
		InstanceID: instanceID,
		TopologyID: topologyID,
	}).Error
}

func (s *CMDBSvc) UnbindInstanceFromTopology(instanceID uint, topologyID uint) error {
	return s.db.Where("instance_id = ? AND topology_id = ?", instanceID, topologyID).
		Delete(&cmdb.CIInstanceTopology{}).Error
}

// ========================
// Change Record (Audit)
// ========================

func (s *CMDBSvc) CreateChangeRecord(operator string, action string, targetType string, targetID string, targetName string, detail cmdb.JSONMap) {
	record := cmdb.ChangeRecord{
		Operator:   operator,
		Action:     action,
		TargetType: targetType,
		TargetID:   targetID,
		TargetName: targetName,
		Detail:     detail,
	}
	s.db.Create(&record)
}

// GraphNode represents a node in the relationship topology graph
type GraphNode struct {
	ID       uint      `json:"id"`
	Name     string    `json:"name"`
	ModelID  uint      `json:"modelId"`
	ModelName string   `json:"modelName"`
	Status   string    `json:"status"`
}

// GraphEdge represents an edge in the relationship topology graph
type GraphEdge struct {
	ID             uint   `json:"id"`
	Source         uint   `json:"source"`
	Target         uint   `json:"target"`
	RelationTypeID uint   `json:"relationTypeId"`
	RelationName   string `json:"relationName"`
	Label          string `json:"label"`
}

// GraphData represents the full topology graph for a starting instance
type GraphData struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

// ModelStats represents instance count per model
type ModelStats struct {
	ModelID    uint   `json:"modelId"`
	ModelName  string `json:"modelName"`
	Count      int64  `json:"count"`
}

// OverviewStats represents CMDB overall statistics
type OverviewStats struct {
	TotalInstances int64        `json:"totalInstances"`
	TotalModels    int64        `json:"totalModels"`
	TotalRelations int64        `json:"totalRelations"`
	StatusDist     []StatusCount `json:"statusDistribution"`
	ByModel        []ModelStats `json:"byModel"`
}

type StatusCount struct {
	Status string `json:"status"`
	Count  int64  `json:"count"`
}

// GetOverviewStats returns CMDB overview statistics
func (s *CMDBSvc) GetOverviewStats() (*OverviewStats, error) {
	var totalInstances, totalModels, totalRelations int64
	s.db.Model(&cmdb.CIInstance{}).Count(&totalInstances)
	s.db.Model(&cmdb.CIModel{}).Count(&totalModels)
	s.db.Model(&cmdb.CIRelation{}).Count(&totalRelations)

	// Status distribution
	var statusDist []StatusCount
	s.db.Model(&cmdb.CIInstance{}).Select("status, count(*) as count").Group("status").Scan(&statusDist)

	// Count per model
	var byModel []ModelStats
	s.db.Model(&cmdb.CIInstance{}).
		Select("cmdb_instances.model_id as model_id, cmdb_models.display_name as model_name, count(*) as count").
		Joins("left join cmdb_models on cmdb_models.id = cmdb_instances.model_id").
		Group("cmdb_instances.model_id").Scan(&byModel)

	return &OverviewStats{
		TotalInstances: totalInstances,
		TotalModels:    totalModels,
		TotalRelations: totalRelations,
		StatusDist:     statusDist,
		ByModel:        byModel,
	}, nil
}

// GetInstanceGraph returns the full connected relationship graph (BFS up to depth 3)
func (s *CMDBSvc) GetInstanceGraph(instanceID uint) (*GraphData, error) {
	visited := map[uint]bool{}
	nodes := []GraphNode{}
	edges := []GraphEdge{}
	edgeAdded := map[uint]bool{}
	queue := []uint{instanceID}

	// Get relation type map for names
	var relTypes []cmdb.CIRelationType
	s.db.Find(&relTypes)
	relTypeNames := map[uint]string{}
	for _, rt := range relTypes {
		relTypeNames[rt.ID] = rt.DisplayName
	}

	// Get model names
	var models []cmdb.CIModel
	s.db.Find(&models)
	modelNames := map[uint]string{}
	for _, m := range models {
		modelNames[m.ID] = m.DisplayName
	}

	depth := 0
	for len(queue) > 0 && depth < 3 {
		next := []uint{}
		for _, id := range queue {
			if visited[id] {
				continue
			}
			visited[id] = true

			// Add node
			var inst cmdb.CIInstance
			if err := s.db.First(&inst, id).Error; err != nil {
				continue
			}
			nodes = append(nodes, GraphNode{
				ID:        inst.ID,
				Name:      inst.Name,
				ModelID:   inst.ModelID,
				ModelName: modelNames[inst.ModelID],
				Status:    inst.Status,
			})

			// Get relations (deduplicated)
			var rels []cmdb.CIRelation
			s.db.Where("src_instance_id = ? OR dst_instance_id = ?", id, id).Find(&rels)
			for _, r := range rels {
				if r.SrcInstanceID == id && !visited[r.DstInstanceID] {
					next = append(next, r.DstInstanceID)
				}
				if r.DstInstanceID == id && !visited[r.SrcInstanceID] {
					next = append(next, r.SrcInstanceID)
				}

				// Add edge (deduplicate by relation ID)
				if !edgeAdded[r.ID] {
					edgeAdded[r.ID] = true
					edges = append(edges, GraphEdge{
						ID:             r.ID,
						Source:         r.SrcInstanceID,
						Target:         r.DstInstanceID,
						RelationTypeID: r.RelationTypeID,
						RelationName:   relTypeNames[r.RelationTypeID],
						Label:          relTypeNames[r.RelationTypeID],
					})
				}
			}
		}
	queue = next
	depth++
	}

	return &GraphData{Nodes: nodes, Edges: edges}, nil
}

// Cycle detection helper (DFS)
func hasRelationCycle(db *gorm.DB, relationTypeID uint, currentID uint, targetID uint) bool {
	if currentID == targetID {
		return true
	}
	var rels []cmdb.CIRelation
	db.Where("relation_type_id = ? AND src_instance_id = ?", relationTypeID, currentID).Find(&rels)
	for _, r := range rels {
		if hasRelationCycle(db, relationTypeID, r.DstInstanceID, targetID) {
			return true
		}
	}
	return false
}

func (s *CMDBSvc) GetChangeRecord(id uint) (*cmdb.ChangeRecord, error) {
	var record cmdb.ChangeRecord
	if err := s.db.First(&record, id).Error; err != nil {
		return nil, err
	}
	return &record, nil
}

func (s *CMDBSvc) GetChangeRecordItems(changeID uint) ([]cmdb.ChangeRecordItem, error) {
	var items []cmdb.ChangeRecordItem
	if err := s.db.Where("change_id = ?", changeID).Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (s *CMDBSvc) ListChangeRecords(page, pageSize int) ([]cmdb.ChangeRecord, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	var total int64
	s.db.Model(&cmdb.ChangeRecord{}).Count(&total)

	var records []cmdb.ChangeRecord
	if err := s.db.Order("created_at desc").Offset((page-1)*pageSize).Limit(pageSize).Find(&records).Error; err != nil {
		return nil, 0, err
	}
	return records, total, nil
}

// ========================
// Search (attr index)
// ========================

func (s *CMDBSvc) SearchByAttr(modelName string, attrName string, attrValue string) ([]cmdb.CIInstance, error) {
	// If no attr/value, list all instances of the model (or all models)
	if attrName == "" && attrValue == "" {
		q := s.db.Model(&cmdb.CIInstance{})
		if modelName != "" {
			var m cmdb.CIModel
			if err := s.db.Where("name = ?", modelName).First(&m).Error; err != nil {
				return nil, err
			}
			q = q.Where("model_id = ?", m.ID)
		}
		var instances []cmdb.CIInstance
		q.Find(&instances)
		return instances, nil
	}

	query := s.db.Table("cmdb_instances").
		Joins("LEFT JOIN cmdb_attr_index ON cmdb_attr_index.instance_id = cmdb_instances.id")

	if modelName != "" {
		query = query.Joins("JOIN cmdb_models ON cmdb_models.id = cmdb_instances.model_id").
			Where("cmdb_models.name = ?", modelName)
	}

	if attrName != "" && attrValue != "" {
		query = query.Where("cmdb_attr_index.attr_name = ? AND cmdb_attr_index.attr_value LIKE ?", attrName, "%"+attrValue+"%")
	} else if attrName != "" {
		query = query.Where("cmdb_attr_index.attr_name = ?", attrName)
	}

	// Deduplicate
	query = query.Select("DISTINCT cmdb_instances.id")

	var instanceIDs []uint
	query.Find(&instanceIDs)

	if len(instanceIDs) == 0 {
		return []cmdb.CIInstance{}, nil
	}

	var instances []cmdb.CIInstance
	s.db.Where("id IN ?", instanceIDs).Find(&instances)
	return instances, nil
}

// ========================
// Built-in data migration support
// ========================

// MigrateFromServers imports existing servers table data into CMDB
func (s *CMDBSvc) MigrateFromServers(operator string) (int, error) {
	type OldServer struct {
		ID       uint
		Hostname string
		IP       string
		Status   string
		IDC      string
		CPUCores int
		MemoryGB int
		DiskGB   int
		OS       string
	}

	var oldServers []OldServer
	if err := s.db.Table("servers").Find(&oldServers).Error; err != nil {
		return 0, err
	}

	var model cmdb.CIModel
	if err := s.db.Where("name = ?", "server").First(&model).Error; err != nil {
		return 0, errors.New("server model not found, run SeedBuiltinModels first")
	}

	count := 0
	for _, old := range oldServers {
		attrs := cmdb.JSONMap{
			"ip":         old.IP,
			"os":         old.OS,
			"cpu_cores":  old.CPUCores,
			"memory_gb":  old.MemoryGB,
			"disk_gb":    old.DiskGB,
			"idc_id":     old.IDC,
		}

		status := old.Status
		if status == "" {
			status = "normal"
		}

		inst := cmdb.CIInstance{
			ModelID:  model.ID,
			Name:     old.Hostname,
			Status:   status,
			Attrs:    attrs,
			Creator:  operator,
		}

		if err := s.db.Create(&inst).Error; err != nil {
			continue // skip duplicates
		}
		count++
	}

	return count, nil
}

// MigrateFromServices imports existing services table data into CMDB
func (s *CMDBSvc) MigrateFromServices(operator string) (int, error) {
	type OldService struct {
		ID         uint
		Name       string
		Port       int
		ServerID   uint
	}

	var oldServices []OldService
	if err := s.db.Table("services").Find(&oldServices).Error; err != nil {
		return 0, err
	}

	var model cmdb.CIModel
	if err := s.db.Where("name = ?", "application").First(&model).Error; err != nil {
		return 0, errors.New("application model not found")
	}

	count := 0
	for _, old := range oldServices {
		attrs := cmdb.JSONMap{
			"port": old.Port,
		}

		inst := cmdb.CIInstance{
			ModelID: model.ID,
			Name:    old.Name,
			Status:  "normal",
			Attrs:   attrs,
			Creator: operator,
		}

		if err := s.db.Create(&inst).Error; err != nil {
			continue
		}
		count++
	}

	return count, nil
}

// Helper: safe float64 → int conversion
func toInt(v interface{}) int {
	switch val := v.(type) {
	case float64:
		return int(math.Round(val))
	case int:
		return val
	case int64:
		return int(val)
	default:
		return 0
	}
}

// Helper: safe string conversion
func toString(v interface{}) string {
	if v == nil {
		return ""
	}
	switch val := v.(type) {
	case string:
		return val
	case float64:
		return fmt.Sprintf("%v", val)
	default:
		return fmt.Sprintf("%v", val)
	}
}

// Ensure time import is used
var _ = time.Now
