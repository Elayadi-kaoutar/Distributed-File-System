import type { IncomingMessage, ServerResponse } from 'node:http';

export interface DfsProxyOptions {
  namingHost?: string;
  namingPort?: string | number;
  storageHosts?: string;
  /** Extra allowed Origin values, comma separated (reverse proxy setups). */
  allowedOrigins?: string;
}
export function createDfsProxy(
  options?: DfsProxyOptions,
): (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
