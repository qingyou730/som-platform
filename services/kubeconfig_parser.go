package services

import (
	"som-platform/pkg/kube"

	"k8s.io/client-go/tools/clientcmd"
)

// ClusterRecord represents a parsed cluster from kubeconfig
type ClusterRecord struct {
	ContextName              string
	ClusterName              string
	Server                   string
	CertificateAuthorityData []byte
	ClientCertificateData    []byte
	ClientKeyData            []byte
	Token                    string
}

// ParseKubeconfig parses kubeconfig YAML content and extracts all contexts.
// Each context becomes an independent ClusterRecord.
func ParseKubeconfig(kubeconfigContent string) ([]*ClusterRecord, error) {
	config, err := clientcmd.Load([]byte(kubeconfigContent))
	if err != nil {
		return nil, err
	}

	var records []*ClusterRecord
	for contextName, ctx := range config.Contexts {
		authInfo := config.AuthInfos[ctx.AuthInfo]
		cluster := config.Clusters[ctx.Cluster]

		record := &ClusterRecord{
			ContextName: contextName,
			ClusterName: ctx.Cluster,
			Server:      cluster.Server,
		}

		if cluster != nil {
			record.CertificateAuthorityData = cluster.CertificateAuthorityData
		}

		if authInfo != nil {
			record.ClientCertificateData = authInfo.ClientCertificateData
			record.ClientKeyData = authInfo.ClientKeyData
			record.Token = authInfo.Token
		}

		records = append(records, record)
	}

	return records, nil
}

// ValidateKubeconfig attempts to parse kubeconfig and build a REST config.
// Returns error if the kubeconfig is invalid.
// Uses BuildRESTConfig like TestKubeconfig does, for consistent validation.
func ValidateKubeconfig(kubeconfigContent string) error {
	_, err := kube.BuildRESTConfig([]byte(kubeconfigContent))
	return err
}
