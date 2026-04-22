CREATE TABLE IF NOT EXISTS asset_tags (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    color VARCHAR(20) DEFAULT '#1890ff',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_name (name)
);

CREATE TABLE IF NOT EXISTS servers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    hostname VARCHAR(255) NOT NULL,
    ip VARCHAR(45) NOT NULL,
    status ENUM('online', 'offline', 'maintenance') DEFAULT 'offline',
    idc VARCHAR(100),
    cpu_cores INT,
    memory_gb INT,
    disk_gb INT,
    os VARCHAR(100),
    tags JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    INDEX idx_status (status),
    INDEX idx_ip (ip)
);

CREATE TABLE IF NOT EXISTS services (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type ENUM('web', 'database', 'cache', 'queue', 'storage', 'other') NOT NULL,
    port INT,
    status ENUM('running', 'stopped', 'warning', 'unknown') DEFAULT 'unknown',
    version VARCHAR(50),
    server_id BIGINT UNSIGNED,
    tags JSON,
    metadata JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE SET NULL,
    INDEX idx_type (type),
    INDEX idx_status (status)
);

CREATE TABLE IF NOT EXISTS server_tag_relations (
    server_id BIGINT UNSIGNED,
    tag_id BIGINT UNSIGNED,
    PRIMARY KEY (server_id, tag_id),
    FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES asset_tags(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS service_tag_relations (
    service_id BIGINT UNSIGNED,
    tag_id BIGINT UNSIGNED,
    PRIMARY KEY (service_id, tag_id),
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES asset_tags(id) ON DELETE CASCADE
);
