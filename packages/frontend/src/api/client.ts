import axios from "axios";
import type { ApiResponse } from "@aimoney/shared";

export const api = axios.create({
  baseURL: "/api/v1",
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const errData = error.response?.data?.error;
    let msg: string;
    if (errData?.name === "ZodError" && Array.isArray(errData.issues)) {
      msg = errData.issues
        .map((i: { path?: string[]; message?: string }) =>
          `${i.path?.join(".") ?? "field"}: ${i.message ?? "invalid"}`,
        )
        .join("; ");
    } else {
      msg = errData?.message ?? error.message;
    }
    return Promise.reject(new Error(msg));
  },
);

/** Typed GET helper — returns the API envelope directly */
export async function apiGet<T>(url: string): Promise<ApiResponse<T>> {
  return api.get(url) as unknown as ApiResponse<T>;
}

/** Typed POST helper */
export async function apiPost<T>(url: string, data?: unknown): Promise<ApiResponse<T>> {
  return api.post(url, data) as unknown as ApiResponse<T>;
}

/** Typed PUT helper */
export async function apiPut<T>(url: string, data?: unknown): Promise<ApiResponse<T>> {
  return api.put(url, data) as unknown as ApiResponse<T>;
}
