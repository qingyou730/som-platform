ALTER TABLE `delivery_argocd_instances`
    ADD COLUMN `insecure_skip_tls_verify` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否跳过TLS证书校验' AFTER `namespace`;
