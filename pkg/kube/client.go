package kube

import (
	"encoding/base64"
	"errors"
	"os"

	"som-platform/models"
	"som-platform/pkg/crypto"

	"k8s.io/client-go/rest"
	"k8s.io/client-go/tools/clientcmd"
)

// BuildRESTConfig builds a REST config from kubeconfig bytes.
// The kubeconfig content is written to a temp file because clientcmd requires a file path.
func BuildRESTConfig(kubeconfigBytes []byte) (*rest.Config, error) {
	// Create a temp file with kubeconfig content
	tmpFile, err := os.CreateTemp("", "kubeconfig-*.yaml")
	if err != nil {
		return nil, err
	}
	defer os.Remove(tmpFile.Name())

	if _, err := tmpFile.Write(kubeconfigBytes); err != nil {
		return nil, err
	}
	tmpFile.Close()

	// Build config from the temp file
	return clientcmd.BuildConfigFromFlags("", tmpFile.Name())
}

// BuildRESTConfigFromCluster builds a REST config from a K8sCluster model
func BuildRESTConfigFromCluster(cluster *models.K8sCluster, aesKey string) (*rest.Config, error) {
	// Decode base64 encoded kubeconfig
	encrypted, err := base64.StdEncoding.DecodeString(cluster.Kubeconfig)
	if err != nil {
		return nil, errors.New("failed to decode kubeconfig: " + err.Error())
	}

	// Decrypt kubeconfig
	decrypted, err := crypto.Decrypt(encrypted, aesKey)
	if err != nil {
		return nil, errors.New("failed to decrypt kubeconfig")
	}

	// Build REST config
	return BuildRESTConfig(decrypted)
}
