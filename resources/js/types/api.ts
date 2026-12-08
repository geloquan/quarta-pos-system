export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface ApiErrorResponse {
  code?: string;
  errors?: Record<string, string[]>;
  message?: string;
}
