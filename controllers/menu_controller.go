package controllers

import (
	"strconv"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"

	"som-platform/models"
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
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, menus)
}

func (ctrl *MenuController) Create(c *gin.Context) {
	var menu models.Menu
	if err := c.ShouldBind(&menu); err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	if err := ctrl.svc.Create(&menu); err != nil {
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, menu)
}

func (ctrl *MenuController) Update(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var menu models.Menu
	if err := c.ShouldBind(&menu); err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	menu.ID = uint(id)
	if err := ctrl.svc.Update(&menu); err != nil {
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, menu)
}

func (ctrl *MenuController) Delete(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctrl.svc.Delete(uint(id)); err != nil {
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, nil)
}
