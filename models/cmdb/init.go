package cmdb

import (
	"gorm.io/gorm"
)

// AutoMigrate creates all CMDB tables
func AutoMigrate(db *gorm.DB) error {
	return db.AutoMigrate(
		&CIModel{},
		&CIAttribute{},
		&CIRelationType{},
		&CIInstance{},
		&CIRelation{},
		&BizTopology{},
		&CIInstanceTopology{},
		&ChangeRecord{},
		&ChangeRecordItem{},
		&CIInstanceAttrIndex{},
		&DiscoverySource{},
		&DiscoveryHistory{},
	)
}

// SeedBuiltinModels creates the built-in models and their system attributes
func SeedBuiltinModels(db *gorm.DB) error {
	builtins := []struct {
		Model   CIModel
		Attrs   []CIAttribute
		RelTypes []CIRelationType
	}{
		{
			Model: CIModel{Name: "idc", DisplayName: "机房", Description: "数据中心/机房信息", Icon: "database", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "location", DisplayName: "位置", FieldType: "string", IsRequired: true, IsSearchable: true, SortOrder: 1, IsSystem: true},
				{Name: "level", DisplayName: "机房等级", FieldType: "enum", EnumValues: JSONMap{"options": []string{"T3", "T4", "T2"}}, DefaultVal: "T3", SortOrder: 2, IsSystem: true},
				{Name: "address", DisplayName: "详细地址", FieldType: "string", SortOrder: 3},
				{Name: "contact", DisplayName: "联系人", FieldType: "string", SortOrder: 4},
			},
		},
		{
			Model: CIModel{Name: "server", DisplayName: "服务器", Description: "物理服务器/虚拟机", Icon: "server", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "ip", DisplayName: "IP地址", FieldType: "string", IsRequired: true, IsUnique: true, IsSearchable: true, SortOrder: 1, IsSystem: true},
				{Name: "os", DisplayName: "操作系统", FieldType: "string", IsSearchable: true, SortOrder: 2, IsSystem: true},
				{Name: "cpu_cores", DisplayName: "CPU核心数", FieldType: "int", SortOrder: 3},
				{Name: "memory_gb", DisplayName: "内存(GB)", FieldType: "int", SortOrder: 4},
				{Name: "disk_gb", DisplayName: "磁盘(GB)", FieldType: "int", SortOrder: 5},
				{Name: "sn", DisplayName: "序列号", FieldType: "string", IsSearchable: true, SortOrder: 6},
				{Name: "brand", DisplayName: "品牌", FieldType: "string", SortOrder: 7},
				{Name: "warranty_date", DisplayName: "维保到期", FieldType: "date", SortOrder: 8},
				{Name: "idc_id", DisplayName: "所属机房", FieldType: "string", SortOrder: 9},
			},
		},
		{
			Model: CIModel{Name: "application", DisplayName: "应用服务", Description: "业务应用/微服务", Icon: "appstore", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "port", DisplayName: "端口", FieldType: "int", IsRequired: true, IsSearchable: true, SortOrder: 1, IsSystem: true},
				{Name: "protocol", DisplayName: "协议", FieldType: "enum", EnumValues: JSONMap{"options": []string{"HTTP", "HTTPS", "gRPC", "TCP", "UDP"}}, DefaultVal: "HTTP", SortOrder: 2},
				{Name: "language", DisplayName: "开发语言", FieldType: "enum", EnumValues: JSONMap{"options": []string{"Go", "Java", "Python", "Node.js", "Rust", "其他"}}, SortOrder: 3},
				{Name: "version", DisplayName: "版本", FieldType: "string", IsSearchable: true, SortOrder: 4},
				{Name: "health_check_url", DisplayName: "健康检查URL", FieldType: "string", SortOrder: 5},
				{Name: "deploy_type", DisplayName: "部署方式", FieldType: "enum", EnumValues: JSONMap{"options": []string{"container", "vm", "physical", "serverless"}}, SortOrder: 6},
			},
		},
		{
			Model: CIModel{Name: "database", DisplayName: "数据库", Description: "数据库实例", Icon: "database", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "engine", DisplayName: "数据库引擎", FieldType: "enum", EnumValues: JSONMap{"options": []string{"MySQL", "PostgreSQL", "Redis", "MongoDB", "Elasticsearch", "Kafka"}}, IsRequired: true, IsSearchable: true, SortOrder: 1, IsSystem: true},
				{Name: "version", DisplayName: "版本", FieldType: "string", IsSearchable: true, SortOrder: 2},
				{Name: "port", DisplayName: "端口", FieldType: "int", IsRequired: true, SortOrder: 3},
				{Name: "cluster_role", DisplayName: "集群角色", FieldType: "enum", EnumValues: JSONMap{"options": []string{"master", "slave", "sentinel", "proxy", "standalone"}}, SortOrder: 4},
				{Name: "backup_policy", DisplayName: "备份策略", FieldType: "string", SortOrder: 5},
			},
		},
		{
			Model: CIModel{Name: "middleware", DisplayName: "中间件", Description: "消息队列/负载均衡等服务", Icon: "cloud-server", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "mw_type", DisplayName: "中间件类型", FieldType: "enum", EnumValues: JSONMap{"options": []string{"Redis", "Kafka", "Nginx", "RabbitMQ", "Zookeeper", "etcd", "其他"}}, IsRequired: true, IsSearchable: true, SortOrder: 1, IsSystem: true},
				{Name: "version", DisplayName: "版本", FieldType: "string", SortOrder: 2},
				{Name: "port", DisplayName: "端口", FieldType: "int", SortOrder: 3},
				{Name: "cluster_mode", DisplayName: "集群模式", FieldType: "string", SortOrder: 4},
			},
		},
		{
			Model: CIModel{Name: "k8s_cluster", DisplayName: "K8s集群", Description: "Kubernetes集群", Icon: "cluster", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "k8s_version", DisplayName: "K8s版本", FieldType: "string", IsRequired: true, SortOrder: 1, IsSystem: true},
				{Name: "api_server", DisplayName: "API Server地址", FieldType: "string", IsRequired: true, SortOrder: 2},
				{Name: "node_count", DisplayName: "节点数", FieldType: "int", SortOrder: 3},
				{Name: "pod_capacity", DisplayName: "Pod容量", FieldType: "int", SortOrder: 4},
				{Name: "namespace_count", DisplayName: "命名空间数", FieldType: "int", SortOrder: 5},
			},
		},
		{
			Model: CIModel{Name: "pod", DisplayName: "Pod", Description: "Kubernetes Pod", Icon: "container", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "namespace", DisplayName: "命名空间", FieldType: "string", IsRequired: true, IsSearchable: true, SortOrder: 1, IsSystem: true},
				{Name: "cluster_id", DisplayName: "所属集群", FieldType: "string", IsRequired: true, SortOrder: 2},
				{Name: "node_name", DisplayName: "所在节点", FieldType: "string", SortOrder: 3},
				{Name: "image", DisplayName: "镜像", FieldType: "string", SortOrder: 4},
				{Name: "cpu_request", DisplayName: "CPU请求", FieldType: "string", SortOrder: 5},
				{Name: "mem_request", DisplayName: "内存请求", FieldType: "string", SortOrder: 6},
			},
		},
		{
			Model: CIModel{Name: "domain", DisplayName: "域名", Description: "域名/DNS记录", Icon: "link", IsBuiltin: true, Creator: "system"},
			Attrs: []CIAttribute{
				{Name: "domain_name", DisplayName: "域名", FieldType: "string", IsRequired: true, IsUnique: true, IsSearchable: true, SortOrder: 1, IsSystem: true},
				{Name: "dns_servers", DisplayName: "DNS服务器", FieldType: "string", SortOrder: 2},
				{Name: "cert_expire", DisplayName: "证书到期日", FieldType: "date", SortOrder: 3},
				{Name: "ssl_issuer", DisplayName: "SSL颁发者", FieldType: "string", SortOrder: 4},
				{Name: "record_type", DisplayName: "记录类型", FieldType: "enum", EnumValues: JSONMap{"options": []string{"A", "CNAME", "AAAA", "TXT", "MX"}}, SortOrder: 5},
			},
		},
	}

	for _, b := range builtins {
		// Check if model already exists
		var existing CIModel
		if err := db.Where("name = ?", b.Model.Name).First(&existing).Error; err == nil {
			// Model exists, skip creation but ensure attributes exist
			for _, attr := range b.Attrs {
				attr.ModelID = existing.ID
				var existingAttr CIAttribute
				if err := db.Where("model_id = ? AND name = ?", existing.ID, attr.Name).First(&existingAttr).Error; err != nil {
					db.Create(&attr)
				}
			}
			continue
		}

		// Create model
		if err := db.Create(&b.Model).Error; err != nil {
			return err
		}

		// Create attributes
		for i := range b.Attrs {
			b.Attrs[i].ModelID = b.Model.ID
			if err := db.Create(&b.Attrs[i]).Error; err != nil {
				return err
			}
		}
	}

	// Seed default relation types
	relTypes := []CIRelationType{
		{Name: "runs_on", DisplayName: "运行于", SrcLabel: "托管", DstLabel: "运行于"},
		{Name: "depends_on", DisplayName: "依赖", SrcLabel: "被依赖", DstLabel: "依赖"},
		{Name: "connects_to", DisplayName: "连接到", SrcLabel: "被连接", DstLabel: "连接到"},
		{Name: "deployed_on", DisplayName: "部署于", SrcLabel: "托管应用", DstLabel: "部署于"},
		{Name: "belongs_to", DisplayName: "属于", SrcLabel: "包含", DstLabel: "属于"},
	}

	for _, rt := range relTypes {
		var existing CIRelationType
		if err := db.Where("name = ?", rt.Name).First(&existing).Error; err != nil {
			if err := db.Create(&rt).Error; err != nil {
				return err
			}
		}
	}

	return nil
}
