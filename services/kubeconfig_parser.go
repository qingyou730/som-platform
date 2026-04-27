package services

import (
	"som-platform/pkg/kube"

	"k8s.io/client-go/tools/clientcmd"
	"k8s.io/client-go/tools/clientcmd/api"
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
func ValidateKubeconfig(kubeconfigContent string) error {
	config, err := clientcmd.Load([]byte(kubeconfigContent))
	if err != nil {
		return err
	}

	// Try to build REST config from the first context
	if len(config.Contexts) == 0 {
		return nil // No contexts, but still valid YAML
	}

	// Get first context
	var ctx *api.Context
	for _, c := range config.Contexts {
		ctx = c
		break
	}

	_ = ctx // ctx may be nil if no contexts, ValidateKubeconfig checks len above

	authInfo := config.AuthInfos[ctx.AuthInfo]
	cluster := config.Clusters[ctx.Cluster]

	if authInfo == nil || cluster == nil {
		return nil // Missing auth info or cluster, but still valid YAML
	}

	// Build config to validate
	_, err = kube.BuildRESTConfig([]byte(kubeconfigContent))
	return err
}
