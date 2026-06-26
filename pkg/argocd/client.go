package argocd

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type Client struct {
	baseURL    string
	token      string
	httpClient *http.Client
}

func NewClient(baseURL, token string) *Client {
	return NewClientWithOptions(baseURL, token, false)
}

func NewClientWithOptions(baseURL, token string, insecureSkipTLSVerify bool) *Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	if insecureSkipTLSVerify {
		transport.TLSClientConfig = &tls.Config{InsecureSkipVerify: true} //nolint:gosec
	}
	return &Client{
		baseURL: strings.TrimRight(baseURL, "/"),
		token:   token,
		httpClient: &http.Client{
			Timeout:   30 * time.Second,
			Transport: transport,
		},
	}
}

type SyncApplicationRequest struct {
	Prune  bool `json:"prune"`
	DryRun bool `json:"dryRun"`
}

type ApplicationResponse struct {
	Metadata struct {
		Name string `json:"name"`
	} `json:"metadata"`
	Status struct {
		Sync struct {
			Status   string `json:"status"`
			Revision string `json:"revision"`
		} `json:"sync"`
		Health struct {
			Status string `json:"status"`
		} `json:"health"`
	} `json:"status"`
	ConsoleURL string `json:"consoleUrl,omitempty"`
	RolloutURL string `json:"rolloutUrl,omitempty"`
}

type VersionResponse struct {
	Version string `json:"Version"`
}

type ResourceActionParameter struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

type RunResourceActionRequest struct {
	Name                     string                    `json:"name"`
	Namespace                string                    `json:"namespace,omitempty"`
	ResourceName             string                    `json:"resourceName"`
	Version                  string                    `json:"version"`
	Group                    string                    `json:"group,omitempty"`
	Kind                     string                    `json:"kind"`
	Action                   string                    `json:"action"`
	AppNamespace             string                    `json:"appNamespace,omitempty"`
	Project                  string                    `json:"project,omitempty"`
	ResourceActionParameters []ResourceActionParameter `json:"resourceActionParameters,omitempty"`
}

type RegisterClusterRequest struct {
	Server           string        `json:"server"`
	Name             string        `json:"name"`
	Namespaces       []string      `json:"namespaces,omitempty"`
	ClusterResources bool          `json:"clusterResources"`
	Config           ClusterConfig `json:"config"`
}

type ClusterConfig struct {
	BearerToken     string          `json:"bearerToken"`
	TLSClientConfig TLSClientConfig `json:"tlsClientConfig"`
}

type TLSClientConfig struct {
	Insecure bool   `json:"insecure"`
	CAData   string `json:"caData,omitempty"`
}

type ClusterResponse struct {
	Server          string                 `json:"server"`
	Name            string                 `json:"name"`
	ConnectionState ClusterConnectionState `json:"connectionState"`
	ServerVersion   string                 `json:"serverVersion"`
	Namespaces      []string               `json:"namespaces"`
}

type ClusterConnectionState struct {
	Status     string `json:"status"`
	Message    string `json:"message"`
	ModifiedAt string `json:"modifiedAt"`
}

type ClusterListResponse struct {
	Items []ClusterResponse `json:"items"`
}

func (c *Client) GetApplication(ctx context.Context, name, project string) (*ApplicationResponse, error) {
	path := fmt.Sprintf("/api/v1/applications/%s", url.PathEscape(name))
	if project != "" {
		path += "?project=" + url.QueryEscape(project)
	}
	var out ApplicationResponse
	if err := c.do(ctx, http.MethodGet, path, nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetVersion(ctx context.Context) (*VersionResponse, error) {
	var out VersionResponse
	if err := c.do(ctx, http.MethodGet, "/api/version", nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) CheckApplicationsAccess(ctx context.Context) error {
	return c.do(ctx, http.MethodGet, "/api/v1/applications", nil, nil)
}

func (c *Client) UpsertProject(ctx context.Context, project map[string]interface{}) error {
	payload := map[string]interface{}{
		"project": project,
		"upsert":  true,
	}
	return c.do(ctx, http.MethodPost, "/api/v1/projects", payload, nil)
}

func (c *Client) UpsertApplication(ctx context.Context, application map[string]interface{}) (*ApplicationResponse, error) {
	var out ApplicationResponse
	if err := c.do(ctx, http.MethodPost, "/api/v1/applications?upsert=true&validate=false", application, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) SyncApplication(ctx context.Context, name, project string, req SyncApplicationRequest) (*ApplicationResponse, error) {
	path := fmt.Sprintf("/api/v1/applications/%s/sync", url.PathEscape(name))
	if project != "" {
		path += "?project=" + url.QueryEscape(project)
	}
	var out ApplicationResponse
	if err := c.do(ctx, http.MethodPost, path, req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) RunResourceAction(ctx context.Context, req RunResourceActionRequest) error {
	path := fmt.Sprintf("/api/v1/applications/%s/resource/actions/v2", url.PathEscape(req.Name))
	return c.do(ctx, http.MethodPost, path, req, nil)
}

func (c *Client) RegisterCluster(ctx context.Context, req RegisterClusterRequest) (*ClusterResponse, error) {
	var out ClusterResponse
	if err := c.do(ctx, http.MethodPost, "/api/v1/clusters", req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) ListClusters(ctx context.Context) ([]ClusterResponse, error) {
	var out ClusterListResponse
	if err := c.do(ctx, http.MethodGet, "/api/v1/clusters", nil, &out); err != nil {
		return nil, err
	}
	return out.Items, nil
}

func (c *Client) GetCluster(ctx context.Context, server string) (*ClusterResponse, error) {
	var out ClusterResponse
	path := fmt.Sprintf("/api/v1/clusters/%s", url.PathEscape(server))
	if err := c.do(ctx, http.MethodGet, path, nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) DeleteCluster(ctx context.Context, server string) error {
	path := fmt.Sprintf("/api/v1/clusters/%s", url.PathEscape(server))
	return c.do(ctx, http.MethodDelete, path, nil, nil)
}

func (c *Client) do(ctx context.Context, method, path string, payload interface{}, out interface{}) error {
	if c.baseURL == "" {
		return fmt.Errorf("argocd base url is empty")
	}
	if c.token == "" {
		return fmt.Errorf("argocd token is empty")
	}

	var body io.Reader
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		body = bytes.NewReader(raw)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.token)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("argocd api failed: status=%d body=%s", resp.StatusCode, string(respBody))
	}
	if out == nil || len(respBody) == 0 {
		return nil
	}
	return json.Unmarshal(respBody, out)
}
