import * as crypto from 'node:crypto';
import type { ToolId } from '../domain/types';

export interface WebviewHtmlOptions {
  cspSource: string;
  scriptUri: string;
  stylesCss: string;
  iconsSvg: string;
  initialTool: ToolId;
  nonce?: string;
}

export function generateNonce(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function buildWebviewHtml(options: WebviewHtmlOptions): string {
  const nonce = options.nonce ?? generateNonce();
  const csp = [
    "default-src 'none'",
    `style-src 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`,
    `img-src ${options.cspSource} data:`,
  ].join('; ');

  const safeTool = options.initialTool.replace(/[^a-z]/g, '');

  return `<!DOCTYPE html>
<html lang="en" data-initial-tool="${safeTool}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="${csp};" />
  <title>Work Deck Dev Utils</title>
  <style nonce="${nonce}">${options.stylesCss}</style>
</head>
<body>
  <div id="svg-sprite" hidden>${options.iconsSvg}</div>
  <div id="app" class="app-shell"></div>
  <script nonce="${nonce}" src="${options.scriptUri}"></script>
</body>
</html>`;
}
