package controllers

import (
	"strconv"

	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

type UserController struct {
	svc *services.UserService
}

func NewUserController(svc *services.UserService) *UserController {
	return &UserController{svc: svc}
}

func (ctrl *UserController) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	users, total, err := ctrl.svc.List(page, pageSize)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, gin.H{"list": users, "total": total, "page": page, "pageSize": pageSize})
}

func (ctrl *UserController) GetByID(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	user, err := ctrl.svc.GetByID(uint(id))
	if err != nil {
		response.Error(c, 404, "user not found")
		return
	}
	response.Success(c, user)
}

func (ctrl *UserController) Update(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var updates map[string]interface{}
	if err := c.ShouldBind(&updates); err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	if err := ctrl.svc.Update(uint(id), updates); err != nil {
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, nil)
}

func (ctrl *UserController) Delete(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := ctrl.svc.Delete(uint(id)); err != nil {
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, nil)
}

func (ctrl *UserController) AssignRole(c *gin.Context) {
	var req struct {
		UserID uint `json:"userId" binding:"required"`
		RoleID uint `json:"roleId" binding:"required"`
	}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, err.Error())
		return
	}
	if err := ctrl.svc.AssignRole(req.UserID, req.RoleID); err != nil {
		response.Error(c, 500, err.Error())
		return
	}
	response.Success(c, nil)
}
