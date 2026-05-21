package monitoring

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"time"

	"som-platform/config"

	"github.com/spf13/viper"
)

type PrometheusClient struct {
	baseURL string
	client  *http.Client
}

type QueryResult struct {
	Status string `json:"status"`
	Data   struct {
		ResultType string `json:"resultType"`
		Result     []struct {
			Metric map[string]string `json:"metric"`
			Value  []interface{}     `json:"value"`
		} `json:"result"`
	} `json:"data"`
}

type MetricSummary struct {
	CPU       float64 `json:"cpu"`
	Memory    float64 `json:"memory"`
	Disk      float64 `json:"disk"`
	NetworkRx float64 `json:"networkRx"`
	NetworkTx float64 `json:"networkTx"`
}

func NewPrometheusClient(env string) *PrometheusClient {
	baseURL := viper.GetString(fmt.Sprintf("prometheus.%s.url", env))
	if baseURL == "" {
		baseURL = fmt.Sprintf("http://prometheus-%s:9090", env)
	}
	return &PrometheusClient{
		baseURL: baseURL,
		client: &http.Client{Timeout: 10 * time.Second},
	}
}

// NewPrometheusClientFromDB creates a PrometheusClient using database configuration
// It fetches the config from PrometheusConfigService based on the environment
func NewPrometheusClientFromDB(env string, dbURL string) *PrometheusClient {
	baseURL := dbURL
	if baseURL == "" {
		baseURL = fmt.Sprintf("http://prometheus-%s:9090", env)
	}
	return &PrometheusClient{
		baseURL: baseURL,
		client: &http.Client{Timeout: 10 * time.Second},
	}
}

func NewPrometheusClientWithConfig(cfg config.PrometheusEnv) *PrometheusClient {
	baseURL := cfg.URL
	if baseURL == "" {
		baseURL = "http://localhost:9090"
	}
	return &PrometheusClient{
		baseURL: baseURL,
		client: &http.Client{Timeout: 10 * time.Second},
	}
}


// NewPrometheusClientWithURL creates a PrometheusClient with a direct URL
func NewPrometheusClientWithURL(url string) *PrometheusClient {
	return &PrometheusClient{
		baseURL: url,
		client: &http.Client{Timeout: 10 * time.Second},
	}
}

func (c *PrometheusClient) QueryInstant(ctx context.Context, query string) (*QueryResult, error) {
	queryEncoded := url.QueryEscape(query)
	urlStr := fmt.Sprintf("%s/api/v1/query?query=%s", c.baseURL, queryEncoded)

	req, err := http.NewRequestWithContext(ctx, "GET", urlStr, nil)
	if err != nil {
		return nil, err
	}

	resp, err := c.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var result QueryResult
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}
	return &result, nil
}

func (c *PrometheusClient) QueryRange(ctx context.Context, query, start, end, step string) (*QueryResult, error) {
	queryEncoded := url.QueryEscape(query)
	urlStr := fmt.Sprintf("%s/api/v1/query_range?query=%s&start=%s&end=%s&step=%s",
		c.baseURL, queryEncoded, start, end, step)

	req, err := http.NewRequestWithContext(ctx, "GET", urlStr, nil)
	if err != nil {
		return nil, err
	}

	resp, err := c.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var result QueryResult
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}
	return &result, nil
}

func (c *PrometheusClient) GetMetricSummary(ctx context.Context, instance string) (*MetricSummary, error) {
	var cpuQuery, memQuery, diskQuery, netRxQuery, netTxQuery string

	if instance != "" {
		// Filter by specific instance
		cpuQuery = `100 - (rate(node_cpu_seconds_total{mode="idle",instance="` + instance + `"}[5m]) * 100)`
		memQuery = `(1 - (node_memory_MemAvailable_bytes{instance="` + instance + `"} / node_memory_MemTotal_bytes{instance="` + instance + `"})) * 100`
		diskQuery = `(node_filesystem_size_bytes{mountpoint="/",instance="` + instance + `"} - node_filesystem_avail_bytes{mountpoint="/",instance="` + instance + `"}) / node_filesystem_size_bytes{mountpoint="/",instance="` + instance + `"} * 100`
		netRxQuery = `rate(node_network_receive_bytes_total{instance="` + instance + `"}[5m])`
		netTxQuery = `rate(node_network_transmit_bytes_total{instance="` + instance + `"}[5m])`
	} else {
		// Use avg() for global average across all instances
		cpuQuery = `avg(100 - (rate(node_cpu_seconds_total{mode="idle"}[5m]) * 100))`
		memQuery = `avg((1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100)`
		diskQuery = `avg((node_filesystem_size_bytes{mountpoint="/"} - node_filesystem_avail_bytes{mountpoint="/"}) / node_filesystem_size_bytes{mountpoint="/"} * 100)`
		// Use sum() rate for network to get total bytes/sec across all interfaces
		netRxQuery = `sum(rate(node_network_receive_bytes_total[5m]))`
		netTxQuery = `sum(rate(node_network_transmit_bytes_total[5m]))`
	}

	cpu, _ := c.queryScalar(ctx, cpuQuery)
	mem, _ := c.queryScalar(ctx, memQuery)
	disk, _ := c.queryScalar(ctx, diskQuery)
	netRx, _ := c.queryScalar(ctx, netRxQuery)
	netTx, _ := c.queryScalar(ctx, netTxQuery)

	return &MetricSummary{
		CPU:       cpu,
		Memory:    mem,
		Disk:      disk,
		NetworkRx: netRx,
		NetworkTx: netTx,
	}, nil
}

// GetInstances returns list of available instance addresses from Prometheus (node_exporter only)
func (c *PrometheusClient) GetInstances(ctx context.Context) ([]string, error) {
	query := `count by (instance) (up{job=~"node-exporter.*"})`
	result, err := c.QueryInstant(ctx, query)
	if err != nil {
		return nil, err
	}

	instances := make([]string, 0, len(result.Data.Result))
	seen := make(map[string]bool)
	for _, r := range result.Data.Result {
		if inst, ok := r.Metric["instance"]; ok && !seen[inst] {
			instances = append(instances, inst)
			seen[inst] = true
		}
	}
	return instances, nil
}

func (c *PrometheusClient) queryScalar(ctx context.Context, query string) (float64, error) {
	result, err := c.QueryInstant(ctx, query)
	if err != nil {
		return 0, err
	}
	if len(result.Data.Result) == 0 || len(result.Data.Result[0].Value) < 2 {
		return 0, fmt.Errorf("no data")
	}
	val, ok := result.Data.Result[0].Value[1].(string)
	if !ok {
		return 0, fmt.Errorf("invalid value type")
	}
	var f float64
	fmt.Sscanf(val, "%f", &f)
	return f, nil
}
