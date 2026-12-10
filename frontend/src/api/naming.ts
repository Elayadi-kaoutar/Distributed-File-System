/** Typed wrappers for the naming server's service interface (API/API_Naming_Service.md). */
import { post, type RequestOptions } from './http';
import { toBackend } from '@/lib/scope';

const url = (op: string) => `/dfs/naming/${op}`;

export interface StorageEndpoint {
  ip: string;
  port: number;
  /** Short-lived, single-path token the storage server requires when authentication is on. */
  token?: string;
}

/* Every wrapper takes the path as the UI shows it and sends the backend path (see lib/scope.ts). */
export const naming = {
  isValidPath: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('is_valid_path'), { path: toBackend(path) }, o)).success,

  /** Returns *names* of the children (the server sends bare names, not full paths). */
  list: async (path: string, o?: RequestOptions) =>
    (await post<{ files: string[] }>(url('list'), { path: toBackend(path) }, o)).files,

  isDirectory: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('is_directory'), { path: toBackend(path) }, o)).success,

  getStorage: async (path: string, o?: RequestOptions): Promise<StorageEndpoint> => {
    const r = await post<{ server_ip: string; server_port: number; storage_token?: string }>(url('getstorage'), { path: toBackend(path) }, o);
    return { ip: r.server_ip, port: r.server_port, token: r.storage_token };
  },

  createDirectory: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('create_directory'), { path: toBackend(path) }, o)).success,

  createFile: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('create_file'), { path: toBackend(path) }, o)).success,

  delete: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('delete'), { path: toBackend(path) }, o)).success,

  storages: async (o?: RequestOptions): Promise<StorageEndpoint[]> =>
    (await post<{ storages: { server_ip: string; server_port: number }[] }>(url('storages'), {}, o))
      .storages.map((s) => ({ ip: s.server_ip, port: s.server_port })),

  rename: async (path: string, newPath: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('rename'), { path: toBackend(path), new_path: toBackend(newPath) }, o)).success,

  lock: (path: string, exclusive: boolean, o?: RequestOptions) => post<void>(url('lock'), { path: toBackend(path), exclusive }, o),
  unlock: (path: string, exclusive: boolean, o?: RequestOptions) => post<void>(url('unlock'), { path: toBackend(path), exclusive }, o),
};

export interface ProxyConfig { namingHost: string; namingPort: number }

export async function fetchProxyConfig(): Promise<ProxyConfig> {
  const r = await fetch('/dfs/config');
  if (!r.ok) throw new Error('config unavailable');
  return r.json() as Promise<ProxyConfig>;
}
