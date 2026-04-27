export interface User {
  id: number;
  email: string;
  username: string;
  roleId: number;
  role?: Role;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Role {
  id: number;
  name: string;
  description: string;
}

export interface MenuItem {
  id: number;
  name: string;
  path: string;
  icon: string;
  parentId: number;
  sortOrder: number;
  children?: MenuItem[];
}

export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
}
