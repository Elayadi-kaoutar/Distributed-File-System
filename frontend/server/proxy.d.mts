import type { IncomingMessage, ServerResponse } from 'node:http';

export interface DfsProxyOptions {
  namingHost?: string;
  namingPort?: string | number;
  storageHosts?: string;
}
export function createDfsProxy(
  options?: DfsProxyOptions,
): (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
