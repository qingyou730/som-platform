package services

import (
	"github.com/casbin/casbin/v2"
	"github.com/casbin/casbin/v2/model"
	"github.com/casbin/casbin/v2/persist/file-adapter"
	"gorm.io/gorm"
)

const modelText = `
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[role_definition]
g = _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub) && keyMatch2(r.obj, p.obj) && r.act == p.act
`

type CasbinService struct {
	enforcer *casbin.Enforcer
}

func InitCasbin(db *gorm.DB) (*CasbinService, error) {
	m, err := model.NewModelFromString(modelText)
	if err != nil {
		return nil, err
	}

	// Use file adapter (policies stored in memory, will be seeded if empty)
	// TODO: Switch to gorm-adapter v3 after resolving version compatibility
	adapter := fileadapter.NewAdapter("")
	enforcer, err := casbin.NewEnforcer(m, adapter)
	if err != nil {
		return nil, err
	}

	// Seed default policies
	seedDefaultPolicies(enforcer)

	return &CasbinService{enforcer: enforcer}, nil
}

func seedDefaultPolicies(e *casbin.Enforcer) {
	// Admin: explicit paths (keyMatch wildcard has compatibility issues)
	e.AddPolicy("admin", "/", "GET")
	e.AddPolicy("admin", "/monitoring", "GET")
	e.AddPolicy("admin", "/monitoring/alerts", "GET")
	e.AddPolicy("admin", "/api/v1/auth/register", "POST")
	e.AddPolicy("admin", "/health/live", "GET")
	e.AddPolicy("admin", "/health/ready", "GET")
	e.AddPolicy("admin", "/api/v1/users", "GET")
	e.AddPolicy("admin", "/api/v1/users/:id", "GET")
	e.AddPolicy("admin", "/api/v1/users/:id", "PUT")
	e.AddPolicy("admin", "/api/v1/users/:id", "DELETE")
	e.AddPolicy("admin", "/api/v1/users/assign-role", "POST")
	e.AddPolicy("admin", "/api/v1/menus", "GET")
	e.AddPolicy("admin", "/api/v1/menus", "POST")
	e.AddPolicy("admin", "/api/v1/menus/:id", "PUT")
	e.AddPolicy("admin", "/api/v1/menus/:id", "DELETE")
	e.AddPolicy("admin", "/api/v1/monitoring/metrics/summary", "GET")
	e.AddPolicy("admin", "/api/v1/monitoring/query", "GET")
	e.AddPolicy("admin", "/monitoring/configs", "GET")
	e.AddPolicy("admin", "/monitoring/alert-rules", "GET")
	e.AddPolicy("admin", "/api/v1/monitoring/configs", "GET")
	e.AddPolicy("admin", "/api/v1/monitoring/configs", "POST")
	e.AddPolicy("admin", "/api/v1/monitoring/configs/:id", "GET")
	e.AddPolicy("admin", "/api/v1/monitoring/configs/:id", "PUT")
	e.AddPolicy("admin", "/api/v1/monitoring/configs/:id", "DELETE")
	e.AddPolicy("admin", "/api/v1/alerts/webhook", "POST")
	e.AddPolicy("admin", "/api/v1/alerts", "GET")
	e.AddPolicy("admin", "/api/v1/alerts/:id", "GET")
	e.AddPolicy("admin", "/api/v1/alerts/:id/status", "PUT")
	e.AddPolicy("admin", "/api/v1/sse/metrics", "GET")

	adminMenuPaths := []string{
		"/monitoring/alert-rules",
		"/monitoring/configs",
		"/delivery/projects",
		"/delivery/environments",
		"/delivery/clusters",
		"/delivery/templates",
		"/delivery/apps",
		"/delivery/releases",
		"/delivery/settings",
		"/workflows",
		"/approvals",
		"/kubernetes",
		"/kubernetes/overview",
		"/kubernetes/workloads/namespaces/:namespace/pods",
		"/kubernetes/workloads/namespaces/:namespace/deployments",
		"/kubernetes/workloads/namespaces/:namespace/services",
		"/kubernetes/workloads/namespaces/:namespace/configmaps",
		"/kubernetes/workloads/namespaces/:namespace/secrets",
		"/kubernetes/workloads/hpa",
		"/operations/credentials",
		"/operations/hosts",
		"/operations/scripts",
		"/operations/executions",
		"/operations/users",
		"/operations/pending-users",
		"/announcements",
		"/settings",
	}
	for _, path := range adminMenuPaths {
		e.AddPolicy("admin", path, "GET")
	}

	e.AddPolicy("viewer", "/", "GET")
	e.AddPolicy("viewer", "/health/live", "GET")
	e.AddPolicy("viewer", "/health/ready", "GET")
	e.AddPolicy("viewer", "/monitoring", "GET")
	e.AddPolicy("viewer", "/monitoring/alerts", "GET")
	e.AddPolicy("viewer", "/api/v1/monitoring/metrics/summary", "GET")
	e.AddPolicy("viewer", "/api/v1/monitoring/query", "GET")
	e.AddPolicy("viewer", "/api/v1/alerts", "GET")
	e.AddPolicy("viewer", "/api/v1/alerts/:id", "GET")
	e.AddPolicy("viewer", "/api/v1/alerts/:id/status", "PUT")
	e.AddPolicy("viewer", "/api/v1/sse/metrics", "GET")
	e.AddPolicy("operator", "/", "GET")
	e.AddPolicy("operator", "/monitoring", "GET")
	e.AddPolicy("operator", "/monitoring/alerts", "GET")
	e.AddPolicy("operator", "/monitoring/alert-rules", "GET")
	e.AddPolicy("operator", "/operations", "GET")
	operatorMenuPaths := []string{
		"/workflows",
		"/approvals",
		"/kubernetes",
		"/kubernetes/overview",
		"/kubernetes/workloads/namespaces/:namespace/pods",
		"/kubernetes/workloads/namespaces/:namespace/deployments",
		"/kubernetes/workloads/namespaces/:namespace/services",
		"/kubernetes/workloads/namespaces/:namespace/configmaps",
		"/kubernetes/workloads/namespaces/:namespace/secrets",
		"/kubernetes/workloads/hpa",
		"/operations/credentials",
		"/operations/hosts",
		"/operations/scripts",
		"/operations/executions",
		"/announcements",
	}
	for _, path := range operatorMenuPaths {
		e.AddPolicy("operator", path, "GET")
	}
	e.AddGroupingPolicy("admin", "operator")
	e.AddGroupingPolicy("operator", "viewer")

	// Execution endpoints (admin only for submit/cancel, viewer can view)
	e.AddPolicy("admin", "/api/v1/executions", "POST")
	e.AddPolicy("admin", "/api/v1/executions/:executionId", "DELETE")
	e.AddPolicy("admin", "/api/v1/executions", "GET")
	e.AddPolicy("viewer", "/api/v1/executions", "GET")
	e.AddPolicy("viewer", "/api/v1/executions/:executionId", "GET")

	// User approval workflow (Phase 12)
	e.AddPolicy("admin", "/api/v1/pending-users", "GET")
	e.AddPolicy("admin", "/api/v1/pending-users/:id/approve", "POST")
	e.AddPolicy("admin", "/api/v1/pending-users/:id/reject", "POST")

	// User roles list (Phase 17)
	e.AddPolicy("admin", "/api/v1/users/roles", "GET")
	e.AddPolicy("admin", "/api/v1/users/:id/approval-records", "GET")

	// CMDB frontend menu paths (Phase 1a)
	e.AddPolicy("admin", "/cmdb/models", "GET")
	e.AddPolicy("admin", "/cmdb/instances", "GET")
	e.AddPolicy("admin", "/cmdb/topology", "GET")
	e.AddPolicy("admin", "/cmdb/graph", "GET")
	e.AddPolicy("viewer", "/cmdb/graph", "GET")
	e.AddPolicy("operator", "/cmdb/graph", "GET")
	e.AddPolicy("admin", "/cmdb/test-rf", "GET")
	e.AddPolicy("viewer", "/cmdb/test-rf", "GET")
	e.AddPolicy("operator", "/cmdb/test-rf", "GET")
	e.AddPolicy("viewer", "/cmdb/models", "GET")
	e.AddPolicy("viewer", "/cmdb/instances", "GET")
	e.AddPolicy("viewer", "/cmdb/topology", "GET")
	e.AddPolicy("viewer", "/cmdb/graph", "GET")
	e.AddPolicy("operator", "/cmdb/models", "GET")
	e.AddPolicy("operator", "/cmdb/instances", "GET")
	e.AddPolicy("operator", "/cmdb/topology", "GET")
	e.AddPolicy("operator", "/cmdb/graph", "GET")
	e.AddPolicy("admin", "/cmdb/search", "GET")
	e.AddPolicy("viewer", "/cmdb/search", "GET")
	e.AddPolicy("operator", "/cmdb/search", "GET")
	e.AddPolicy("admin", "/cmdb/reports", "GET")
	e.AddPolicy("viewer", "/cmdb/reports", "GET")
	e.AddPolicy("operator", "/cmdb/reports", "GET")
	e.AddPolicy("admin", "/cmdb/changes", "GET")
	e.AddPolicy("viewer", "/cmdb/changes", "GET")
	e.AddPolicy("operator", "/cmdb/changes", "GET")
	e.AddPolicy("admin", "/cmdb/discovery", "GET")
	e.AddPolicy("admin", "/cmdb/discovery/sources", "GET")
	e.AddPolicy("admin", "/cmdb/discovery/sources/:id", "POST")
}

func (s *CasbinService) Enforce(sub string, obj string, act string) (bool, error) {
	return s.enforcer.Enforce(sub, obj, act)
}

func (s *CasbinService) AddPolicy(sub, obj, act string) (bool, error) {
	return s.enforcer.AddPolicy(sub, obj, act)
}

func (s *CasbinService) RemovePolicy(sub, obj, act string) (bool, error) {
	return s.enforcer.RemovePolicy(sub, obj, act)
}

func (s *CasbinService) GetEnforcer() *casbin.Enforcer {
	return s.enforcer
}

// InvalidateCache clears Casbin's internal policy cache
// D-10: Called when user role changes to ensure immediate effect
// SESSION-02: Casbin策略缓存主动失效
// Note: Using BuildRoleLinks() since InvalidateCache() is not available in casbin v2.
// BuildRoleLinks() rebuilds role relationships from policy store, achieving same effect.
func (s *CasbinService) InvalidateCache() {
	s.enforcer.BuildRoleLinks()
}
