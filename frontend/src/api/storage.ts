/** Typed wrappers for the storage servers' client interface (API/API_Storage_Storage.md). */
import { post, type RequestOptions } from './http';
import type { StorageEndpoint } from './naming';

const url = (e: StorageEndpoint, op: string) => `/dfs/storage/${encodeURIComponent(e.ip)}/${e.port}/${op}`;

export const endpointKey = (e: StorageEndpoint) => `${e.ip}:${e.port}`;

export const storage = {
  size: async (e: StorageEndpoint, path: string, o?: RequestOptions) =>
    (await post<{ size: number }>(url(e, 'storage_size'), { path }, o)).size,

  /** Reads `length` bytes at `offset`; the server answers with Base64. */
  read: async (e: StorageEndpoint, path: string, offset: number, length: number, o?: RequestOptions) =>
    (await post<{ data: string }>(url(e, 'storage_read'), { path, offset, length }, o)).data,

  /** Writes Base64 `data` at `offset` (does not truncate: the file must be fresh). */
  write: async (e: StorageEndpoint, path: string, offset: number, data: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url(e, 'storage_write'), { path, offset, data }, o)).success,
};
