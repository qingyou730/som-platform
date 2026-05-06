package monitoring

import (
	"encoding/json"
	"fmt"
	"net/http"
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

func (c *PrometheusClient) QueryInstant(query string) (*QueryResult, error) {
	url := fmt.Sprintf("%s/api/v1/query?query=%s", c.baseURL, query)
	resp, err := c.client.Get(url)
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

func (c *PrometheusClient) QueryRange(query, start, end, step string) (*QueryResult, error) {
	url := fmt.Sprintf("%s/api/v1/query_range?query=%s&start=%s&end=%s&step=%s",
		c.baseURL, query, start, end, step)
	resp, err := c.client.Get(url)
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

func (c *PrometheusClient) GetMetricSummary() (*MetricSummary, error) {
	cpuQuery := `100 - (rate(node_cpu_seconds_total{mode="idle"}[5m]) * 100)`
	memQuery := `(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100`
	diskQuery := `(node_filesystem_size_bytes{mountpoint="/"} - node_filesystem_avail_bytes{mountpoint="/"}) / node_filesystem_size_bytes{mountpoint="/"} * 100`
	netRxQuery := `rate(node_network_receive_bytes_total[5m])`
	netTxQuery := `rate(node_network_transmit_bytes_total[5m])`

	cpu, _ := c.queryScalar(cpuQuery)
	mem, _ := c.queryScalar(memQuery)
	disk, _ := c.queryScalar(diskQuery)
	netRx, _ := c.queryScalar(netRxQuery)
	netTx, _ := c.queryScalar(netTxQuery)

	return &MetricSummary{
		CPU:       cpu,
		Memory:    mem,
		Disk:      disk,
		NetworkRx: netRx,
		NetworkTx: netTx,
	}, nil
}

func (c *PrometheusClient) queryScalar(query string) (float64, error) {
	result, err := c.QueryInstant(query)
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
