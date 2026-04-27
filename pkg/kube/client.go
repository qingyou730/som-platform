package kube

import (
	"os"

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
