package services

import (
	"som-platform/models"

	"gorm.io/gorm"
)

type MenuService struct {
	db        *gorm.DB
	casbinSvc *CasbinService
}

func NewMenuService(db *gorm.DB, casbinSvc *CasbinService) *MenuService {
	return &MenuService{db: db, casbinSvc: casbinSvc}
}

func (s *MenuService) GetMenusByRole(role string) ([]models.Menu, error) {
	var allMenus []models.Menu
	s.db.Where("is_active = ?", true).Order("sort_order").Find(&allMenus)

	var filtered []models.Menu
	for _, menu := range allMenus {
		if menu.Path == "" {
			// Parent menus (containers) - always include
			filtered = append(filtered, menu)
		} else {
			// Child menus - check permission
			ok, _ := s.casbinSvc.Enforce(role, menu.Path, "GET")
			if ok {
				filtered = append(filtered, menu)
			}
		}
	}
	return buildMenuTree(filtered, 0), nil
}

func buildMenuTree(menus []models.Menu, parentID uint) []models.Menu {
	var tree []models.Menu
	for _, menu := range menus {
		if menu.ParentID == parentID {
			menu.Children = buildMenuTree(menus, menu.ID)
			tree = append(tree, menu)
		}
	}
	return tree
}

func (s *MenuService) Create(menu *models.Menu) error {
	return s.db.Create(menu).Error
}

func (s *MenuService) Update(menu *models.Menu) error {
	return s.db.Save(menu).Error
}

func (s *MenuService) Delete(id uint) error {
	return s.db.Delete(&models.Menu{}, id).Error
}
