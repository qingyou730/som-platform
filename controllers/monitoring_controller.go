package controllers

import (
	"net/http"

	"som-platform/pkg/monitoring"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
)

type MonitoringController struct {
	prometheusClients map[string]*monitoring.PrometheusClient
}

func NewMonitoringController() *MonitoringController {
	return &MonitoringController{
		prometheusClients: make(map[string]*monitoring.PrometheusClient),
	}
}

func (c *MonitoringController) GetMetricsSummary(ctx *gin.Context) {
	env := ctx.Query("env")
	if env == "" {
		env = "prod"
	}

	client := c.getClient(env)
	summary, err := client.GetMetricSummary()
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to query Prometheus")
		return
	}

	response.Success(ctx, summary)
}

func (c *MonitoringController) QueryPrometheus(ctx *gin.Context) {
	query := ctx.Query("query")
	env := ctx.Query("env")

	if query == "" {
		response.Error(ctx, http.StatusBadRequest, "query parameter required")
		return
	}
	if env == "" {
		env = "prod"
	}

	client := c.getClient(env)
	result, err := client.QueryInstant(query)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to query Prometheus")
		return
	}

	response.Success(ctx, result)
}

func (c *MonitoringController) getClient(env string) *monitoring.PrometheusClient {
	if client, ok := c.prometheusClients[env]; ok {
		return client
	}
	client := monitoring.NewPrometheusClient(env)
	c.prometheusClients[env] = client
	return client
}
