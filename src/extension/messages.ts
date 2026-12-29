import { VALID_TOOL_IDS, type ToolId } from '../domain/types';

export type WebviewToHostMessage =
  { action: 'ready' } | { action: 'copy'; text: string } | { action: 'selectTool'; tool: ToolId };

export type HostToWebviewMessage =
  { action: 'navigate'; tool: ToolId } | { action: 'clearAll' } | { action: 'copied'; ok: boolean };

const MAX_COPY_CHARS = 512 * 1024;

export function validateWebviewMessage(raw: unknown): WebviewToHostMessage | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  const action = obj.action;

  if (action === 'ready') {
    if (keys.length !== 1) return null;
    return { action: 'ready' };
  }

  if (action === 'copy') {
    if (keys.length !== 2 || typeof obj.text !== 'string') return null;
    if (obj.text.length > MAX_COPY_CHARS) return null;
    return { action: 'copy', text: obj.text };
  }

  if (action === 'selectTool') {
    if (keys.length !== 2 || typeof obj.tool !== 'string') return null;
    if (!VALID_TOOL_IDS.has(obj.tool)) return null;
    return { action: 'selectTool', tool: obj.tool as ToolId };
  }

  return null;
}

export function normalizeToolArg(arg: unknown): ToolId {
  if (arg && typeof arg === 'object' && 'tool' in arg) {
    const candidate = (arg as { tool?: unknown }).tool;
    if (typeof candidate === 'string' && VALID_TOOL_IDS.has(candidate)) {
      return candidate as ToolId;
    }
  }
  return 'hub';
}
