package gitlab

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

var ErrFileNotFound = fmt.Errorf("gitlab file not found")

type Client struct {
	baseURL    string
	token      string
	httpClient *http.Client
}

func NewClient(baseURL, token string) *Client {
	return &Client{
		baseURL: strings.TrimRight(baseURL, "/"),
		token:   token,
		httpClient: &http.Client{
			Timeout: 20 * time.Second,
		},
	}
}

type CommitAction struct {
	Action   string `json:"action"`
	FilePath string `json:"file_path"`
	Content  string `json:"content,omitempty"`
}

type CreateCommitRequest struct {
	Branch        string         `json:"branch"`
	StartBranch   string         `json:"start_branch,omitempty"`
	CommitMessage string         `json:"commit_message"`
	Actions       []CommitAction `json:"actions"`
}

type CommitResponse struct {
	ID      string `json:"id"`
	ShortID string `json:"short_id"`
	WebURL  string `json:"web_url"`
}

type CreateMergeRequestRequest struct {
	SourceBranch       string `json:"source_branch"`
	TargetBranch       string `json:"target_branch"`
	Title              string `json:"title"`
	Description        string `json:"description,omitempty"`
	RemoveSourceBranch bool   `json:"remove_source_branch"`
}

type MergeRequestResponse struct {
	IID      int     `json:"iid"`
	WebURL   string  `json:"web_url"`
	State    string  `json:"state"`
	MergedAt *string `json:"merged_at"`
}

type BranchResponse struct {
	Name      string `json:"name"`
	CanPush   bool   `json:"can_push"`
	Protected bool   `json:"protected"`
	Commit    struct {
		ID      string `json:"id"`
		ShortID string `json:"short_id"`
	} `json:"commit"`
}

func (c *Client) GetBranch(ctx context.Context, projectPath, branch string) (*BranchResponse, error) {
	var out BranchResponse
	if err := c.do(ctx, http.MethodGet, fmt.Sprintf("/api/v4/projects/%s/repository/branches/%s", encodeProjectPath(projectPath), url.PathEscape(branch)), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) CreateCommit(ctx context.Context, projectPath string, req CreateCommitRequest) (*CommitResponse, error) {
	var out CommitResponse
	if err := c.do(ctx, http.MethodPost, fmt.Sprintf("/api/v4/projects/%s/repository/commits", encodeProjectPath(projectPath)), req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) CreateMergeRequest(ctx context.Context, projectPath string, req CreateMergeRequestRequest) (*MergeRequestResponse, error) {
	var out MergeRequestResponse
	if err := c.do(ctx, http.MethodPost, fmt.Sprintf("/api/v4/projects/%s/merge_requests", encodeProjectPath(projectPath)), req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetMergeRequest(ctx context.Context, projectPath string, iid string) (*MergeRequestResponse, error) {
	var out MergeRequestResponse
	if err := c.do(ctx, http.MethodGet, fmt.Sprintf("/api/v4/projects/%s/merge_requests/%s", encodeProjectPath(projectPath), url.PathEscape(iid)), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetRepositoryFileRaw(ctx context.Context, projectPath, filePath, ref string) (string, error) {
	if ref == "" {
		ref = "main"
	}
	path := fmt.Sprintf(
		"/api/v4/projects/%s/repository/files/%s/raw?ref=%s",
		encodeProjectPath(projectPath),
		url.PathEscape(strings.Trim(filePath, "/")),
		url.QueryEscape(ref),
	)
	raw, status, err := c.doRaw(ctx, http.MethodGet, path, nil)
	if err != nil {
		return "", err
	}
	if status == http.StatusNotFound {
		return "", ErrFileNotFound
	}
	if status < 200 || status >= 300 {
		return "", fmt.Errorf("gitlab api failed: status=%d body=%s", status, raw)
	}
	return raw, nil
}

func (c *Client) do(ctx context.Context, method, path string, payload interface{}, out interface{}) error {
	respBody, status, err := c.doRaw(ctx, method, path, payload)
	if err != nil {
		return err
	}
	if status < 200 || status >= 300 {
		return fmt.Errorf("gitlab api failed: status=%d body=%s", status, respBody)
	}
	if out == nil || len(respBody) == 0 {
		return nil
	}
	return json.Unmarshal([]byte(respBody), out)
}

func (c *Client) doRaw(ctx context.Context, method, path string, payload interface{}) (string, int, error) {
	if c.baseURL == "" {
		return "", 0, fmt.Errorf("gitlab base url is empty")
	}
	if c.token == "" {
		return "", 0, fmt.Errorf("gitlab token is empty")
	}

	var body io.Reader
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			return "", 0, err
		}
		body = bytes.NewReader(raw)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return "", 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("PRIVATE-TOKEN", c.token)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return "", 0, err
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", resp.StatusCode, err
	}
	return string(respBody), resp.StatusCode, nil
}

func encodeProjectPath(projectPath string) string {
	return url.PathEscape(strings.Trim(projectPath, "/"))
}

func ProjectPathFromRepoURL(repoURL string) (string, error) {
	parsed, err := url.Parse(repoURL)
	if err != nil {
		return "", err
	}
	path := strings.Trim(parsed.Path, "/")
	path = strings.TrimSuffix(path, ".git")
	if path == "" {
		return "", fmt.Errorf("cannot parse gitlab project path from repo url")
	}
	return path, nil
}
