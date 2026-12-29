import * as vscode from 'vscode';
import type { ToolId } from '../domain/types';
import { normalizeToolArg } from './messages';
import { DevUtilsPanel } from './panel';

const QUICK_COMMANDS: Array<[string, ToolId]> = [
  ['devutils.openConverter', 'converter'],
  ['devutils.openCurl', 'curl'],
  ['devutils.openString', 'string'],
  ['devutils.openJwt', 'jwt'],
  ['devutils.openCodec', 'codec'],
  ['devutils.openDiff', 'diff'],
  ['devutils.openEpoch', 'epoch'],
  ['devutils.openRegex', 'regex'],
  ['devutils.openCron', 'cron'],
  ['devutils.openQuery', 'query'],
  ['devutils.openHash', 'hash'],
];

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('devutils.open', (arg?: unknown) => {
      const tool = normalizeToolArg(arg);
      DevUtilsPanel.open(context.extensionUri, tool);
    })
  );

  for (const [command, tool] of QUICK_COMMANDS) {
    context.subscriptions.push(
      vscode.commands.registerCommand(command, () => {
        DevUtilsPanel.open(context.extensionUri, tool);
      })
    );
  }
}

export function deactivate(): void {
  // Nothing to persist or clean up globally.
}
