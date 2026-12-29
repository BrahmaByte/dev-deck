import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { ToolId } from '../domain/types';
import { validateWebviewMessage, type HostToWebviewMessage } from './messages';
import { buildWebviewHtml } from './webviewHtml';

export class DevUtilsPanel {
  private static current: DevUtilsPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly extensionUri: vscode.Uri;
  private pendingTool: ToolId;
  private isReady = false;
  private readonly disposables: vscode.Disposable[] = [];

  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri, initialTool: ToolId) {
    this.panel = panel;
    this.extensionUri = extensionUri;
    this.pendingTool = initialTool;

    this.render(initialTool);

    this.panel.webview.onDidReceiveMessage(
      async (raw: unknown) => {
        const msg = validateWebviewMessage(raw);
        if (!msg) {
          return;
        }
        if (msg.action === 'ready') {
          this.isReady = true;
          this.post({ action: 'navigate', tool: this.pendingTool });
        } else if (msg.action === 'copy') {
          try {
            await vscode.env.clipboard.writeText(msg.text);
            this.post({ action: 'copied', ok: true });
          } catch {
            this.post({ action: 'copied', ok: false });
          }
        }
      },
      null,
      this.disposables
    );

    // Clear all sensitive payloads whenever the panel is hidden
    this.panel.onDidChangeViewState(
      (e) => {
        if (!e.webviewPanel.visible) {
          this.post({ action: 'clearAll' });
        }
      },
      null,
      this.disposables
    );

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  public static open(extensionUri: vscode.Uri, tool: ToolId): void {
    if (DevUtilsPanel.current) {
      DevUtilsPanel.current.pendingTool = tool;
      DevUtilsPanel.current.panel.reveal(vscode.ViewColumn.Active);
      if (DevUtilsPanel.current.isReady) {
        DevUtilsPanel.current.post({ action: 'navigate', tool });
      }
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'workDeckDevUtils',
      'Work Deck Dev Utils',
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: false,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'dist')],
      }
    );

    DevUtilsPanel.current = new DevUtilsPanel(panel, extensionUri, tool);
  }

  private render(initialTool: ToolId): void {
    const distPath = path.join(this.extensionUri.fsPath, 'dist');
    const stylesCss = fs.readFileSync(path.join(distPath, 'styles.css'), 'utf8');
    const iconsSvg = fs.readFileSync(path.join(distPath, 'icons.svg'), 'utf8');
    const scriptUri = this.panel.webview
      .asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js'))
      .toString();

    this.panel.webview.html = buildWebviewHtml({
      cspSource: this.panel.webview.cspSource,
      scriptUri,
      stylesCss,
      iconsSvg,
      initialTool,
    });
  }

  private post(message: HostToWebviewMessage): void {
    void this.panel.webview.postMessage(message);
  }

  public dispose(): void {
    DevUtilsPanel.current = undefined;
    while (this.disposables.length > 0) {
      this.disposables.pop()?.dispose();
    }
  }
}
