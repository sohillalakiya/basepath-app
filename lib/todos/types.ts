export type Todo = {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TodoCounts = {
  total: number;
  active: number;
  completed: number;
};

export type TodoStatus = "all" | "active" | "completed";
export type TodoSort = "createdAt" | "title" | "status";
export type SortOrder = "asc" | "desc";
