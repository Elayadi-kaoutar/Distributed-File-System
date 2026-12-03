/** Typed wrappers for the naming server's service interface (API/API_Naming_Service.md). */
import { post, type RequestOptions } from './http';

const url = (op: string) => `/dfs/naming/${op}`;

export interface StorageEndpoint { ip: string; port: number }

export const naming = {
  isValidPath: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('is_valid_path'), { path }, o)).success,

  /** Returns *names* of the children (the server sends bare names, not full paths). */
  list: async (path: string, o?: RequestOptions) =>
    (await post<{ files: string[] }>(url('list'), { path }, o)).files,

  isDirectory: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('is_directory'), { path }, o)).success,

  getStorage: async (path: string, o?: RequestOptions): Promise<StorageEndpoint> => {
    const r = await post<{ server_ip: string; server_port: number }>(url('getstorage'), { path }, o);
    return { ip: r.server_ip, port: r.server_port };
  },

  createDirectory: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('create_directory'), { path }, o)).success,

  createFile: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('create_file'), { path }, o)).success,

  delete: async (path: string, o?: RequestOptions) =>
    (await post<{ success: boolean }>(url('delete'), { path }, o)).success,

  lock: (path: string, exclusive: boolean, o?: RequestOptions) => post<void>(url('lock'), { path, exclusive }, o),
  unlock: (path: string, exclusive: boolean, o?: RequestOptions) => post<void>(url('unlock'), { path, exclusive }, o),
};

export interface ProxyConfig { namingHost: string; namingPort: number }

export async function fetchProxyConfig(): Promise<ProxyConfig> {
  const r = await fetch('/dfs/config');
  if (!r.ok) throw new Error('config unavailable');
  return r.json() as Promise<ProxyConfig>;
}
