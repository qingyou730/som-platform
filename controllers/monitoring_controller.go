package controllers

import (
	"net/http"

	"som-platform/pkg/errors"
	"som-platform/pkg/monitoring"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

type MonitoringController struct {
	prometheusClients map[string]*monitoring.PrometheusClient
	svc                *services.PrometheusConfigService
}

func NewMonitoringController(svc *services.PrometheusConfigService) *MonitoringController {
	return &MonitoringController{
		prometheusClients: make(map[string]*monitoring.PrometheusClient),
		svc:               svc,
	}
}

func (c *MonitoringController) GetMetricsSummary(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	env := ctx.Query("env")
	if env == "" {
		env = "prod"
	}
	instance := ctx.Query("instance") // optional instance filter

	client := c.getClient(env)
	summary, err := client.GetMetricSummary(ctx.Request.Context(), instance)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_PROMETHEUS_QUERY", "Failed to query Prometheus", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, summary)
}

func (c *MonitoringController) QueryPrometheus(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	query := ctx.Query("query")
	env := ctx.Query("env")

	if query == "" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "query parameter required", errors.LayerHandler, requestIDStr))
		return
	}
	if env == "" {
		env = "prod"
	}

	client := c.getClient(env)
	result, err := client.QueryInstant(ctx.Request.Context(), query)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_PROMETHEUS_QUERY", "Failed to query Prometheus", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, result)
}

// GetInstances returns list of available instances from Prometheus
func (c *MonitoringController) GetInstances(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	env := ctx.Query("env")
	if env == "" {
		env = "prod"
	}

	client := c.getClient(env)
	instances, err := client.GetInstances(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_PROMETHEUS_QUERY", "Failed to query Prometheus", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, instances)
}

func (c *MonitoringController) getClient(env string) *monitoring.PrometheusClient {
	if client, ok := c.prometheusClients[env]; ok {
		return client
	}

	var baseURL string
	// Try to get config from database if service is available
	if c.svc != nil {
		if config, err := c.svc.GetByEnv(env); err == nil {
			baseURL = config.URL
		}
	}

	// Fallback to config file or default
	if baseURL == "" {
		client := monitoring.NewPrometheusClient(env)
		c.prometheusClients[env] = client
		return client
	}

	client := monitoring.NewPrometheusClientFromDB(env, baseURL)
	c.prometheusClients[env] = client
	return client
}
