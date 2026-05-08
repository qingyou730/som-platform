package controllers

import (
	stderrors "errors"
	"strconv"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"
)

type MenuController struct {
	svc *services.MenuService
}

func NewMenuController(svc *services.MenuService) *MenuController {
	return &MenuController{svc: svc}
}

func (ctrl *MenuController) GetMenus(c *gin.Context) {
	claims := jwt.ExtractClaims(c)
	role, _ := claims["role"].(string)
	menus, err := ctrl.svc.GetMenusByRole(role)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr.Message)
		} else {
			response.Error(c, 500, "系统内部错误，请稍后重试")
		}
		return
	}
	response.Success(c, menus)
}

func (ctrl *MenuController) Create(c *gin.Context) {
	var menu models.Menu
	if err := c.ShouldBind(&menu); err != nil {
		response.Error(c, 400, "请求参数无效")
		return
	}
	if err := ctrl.svc.Create(&menu); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr.Message)
		} else {
			response.Error(c, 500, "系统内部错误，请稍后重试")
		}
		return
	}
	response.Success(c, menu)
}

func (ctrl *MenuController) Update(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var menu models.Menu
	if err := c.ShouldBind(&menu); err != nil {
		response.Error(c, 400, "请求参数无效")
		return
	}
	menu.ID = uint(id)
	if err := ctrl.svc.Update(&menu); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr.Message)
		} else {
			response.Error(c, 500, "系统内部错误，请稍后重试")
		}
		return
	}
	response.Success(c, menu)
}

func (ctrl *MenuController) Delete(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctrl.svc.Delete(uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr.Message)
		} else {
			response.Error(c, 500, "系统内部错误，请稍后重试")
		}
		return
	}
	response.Success(c, nil)
}
