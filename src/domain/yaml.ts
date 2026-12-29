import * as yaml from 'js-yaml';
import { assertMaxBytes, MAX_CONVERTER_BYTES } from './types';

export const MAX_YAML_DEPTH = 32;
export const MAX_YAML_ANCHORS = 20;
export const MAX_YAML_ALIASES = 50;
export const MAX_YAML_NODES = 10000;

const UNSAFE_TAG_RE = /(?:^|[\s:[,{])!+(?:js\/|tag:|<)/i;
const ANCHOR_RE = /(?:^|[\s:[,{])&[A-Za-z0-9_-]+/g;
const ALIAS_RE = /(?:^|[\s:[,{])\*[A-Za-z0-9_-]+/g;
const HAS_ANCHOR_RE = /(?:^|[\s:[,{])&[A-Za-z0-9_-]+/;
const HAS_ALIAS_RE = /(?:^|[\s:[,{])\*[A-Za-z0-9_-]+/;

function validateYamlStructure(value: unknown): void {
  let nodes = 0;

  function walk(node: unknown, depth: number): void {
    if (depth > MAX_YAML_DEPTH) {
      throw new Error(`YAML exceeds maximum nesting depth of ${MAX_YAML_DEPTH}.`);
    }
    nodes += 1;
    if (nodes > MAX_YAML_NODES) {
      throw new Error(`YAML exceeds maximum expanded node count of ${MAX_YAML_NODES}.`);
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, depth + 1);
      }
    } else if (node !== null && typeof node === 'object') {
      for (const val of Object.values(node as Record<string, unknown>)) {
        walk(val, depth + 1);
      }
    }
  }

  walk(value, 0);
}

export function parseSafeYaml(input: string, maxBytes = MAX_CONVERTER_BYTES): unknown {
  assertMaxBytes(input, maxBytes, 'YAML input');

  if (UNSAFE_TAG_RE.test(input)) {
    throw new Error('Unsafe or custom YAML tags are not allowed.');
  }

  const anchors = input.match(ANCHOR_RE);
  if (anchors && anchors.length > MAX_YAML_ANCHORS) {
    throw new Error(`YAML exceeds maximum anchor limit of ${MAX_YAML_ANCHORS}.`);
  }

  const aliases = input.match(ALIAS_RE);
  if (aliases && aliases.length > MAX_YAML_ALIASES) {
    throw new Error(`YAML exceeds maximum alias limit of ${MAX_YAML_ALIASES}.`);
  }

  // Detect alias-bomb pattern: an anchor whose value contains multiple aliases
  if (anchors && aliases && anchors.length >= 2 && aliases.length >= 4) {
    const lines = input.split(/\r?\n/);
    let nestedAliasAnchors = 0;
    for (const line of lines) {
      if (HAS_ANCHOR_RE.test(line) && HAS_ALIAS_RE.test(line)) {
        nestedAliasAnchors += 1;
      }
    }
    if (nestedAliasAnchors >= 2) {
      throw new Error('Nested YAML alias expansion is blocked to prevent DoS.');
    }
  }

  const parsed = yaml.load(input, { schema: yaml.JSON_SCHEMA });
  validateYamlStructure(parsed);
  return parsed;
}

export function stringifySafeYaml(value: unknown, compact = false): string {
  return yaml.dump(value, {
    schema: yaml.JSON_SCHEMA,
    noRefs: true,
    flowLevel: compact ? 0 : -1,
    lineWidth: compact ? -1 : 100,
    indent: 2,
  });
}
