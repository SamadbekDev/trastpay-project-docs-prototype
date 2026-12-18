import type { Node, Edge } from '@xyflow/react';
import type { LayoutDirection } from './layoutEngine';

export interface SerializerOptions {
  direction?: LayoutDirection;
  includePositions?: boolean;
}

function nodeToMermaid(node: Node): string {
  const label = node.data?.label || node.id;
  const shape = node.data?.shape || 'rectangle';

  switch (shape) {
    case 'database':
      return `${node.id}[("${label}")]`;
    case 'circle':
      return `${node.id}(("${label}"))`;
    case 'diamond':
      return `${node.id}{"${label}"}`;
    case 'rounded':
      return `${node.id}("${label}")`;
    case 'parallelogram':
      return `${node.id}[/"${label}"/]`;
    default:
      return `${node.id}["${label}"]`;
  }
}

function edgeToMermaid(edge: Edge, sourceNode: Node, targetNode: Node): string {
  const source = nodeToMermaid(sourceNode);
  const target = nodeToMermaid(targetNode);

  let connector = '-->';

  if (edge.animated || edge.style?.strokeDasharray) {
    connector = '-.->';
  } else if (edge.style?.strokeWidth && Number(edge.style.strokeWidth) > 2) {
    connector = '==>';
  }

  if (edge.label) {
    return `${source} ${connector}|"${edge.label}"| ${target}`;
  }

  return `${source} ${connector} ${target}`;
}

function serializePositions(nodes: Node[]): string {
  const positions: Record<string, { x: number; y: number }> = {};

  nodes.forEach((node) => {
    if (node.type !== 'group') {
      positions[node.id] = {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
      };
    }
  });

  return `%% layout: ${JSON.stringify(positions)}`;
}

function groupNodesByParent(nodes: Node[]): Map<string | undefined, Node[]> {
  const groups = new Map<string | undefined, Node[]>();

  nodes.forEach((node) => {
    if (node.type === 'group') return;

    const parentId = node.parentId;
    if (!groups.has(parentId)) {
      groups.set(parentId, []);
    }
    groups.get(parentId)!.push(node);
  });

  return groups;
}

export function serializeToMermaid(
  nodes: Node[],
  edges: Edge[],
  options: SerializerOptions = {}
): string {
  const { direction = 'TB', includePositions = false } = options;

  const lines: string[] = [];

  lines.push(`flowchart ${direction}`);

  if (includePositions) {
    lines.push(serializePositions(nodes));
  }

  const groupNodes = nodes.filter((n) => n.type === 'group');
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const nodesByParent = groupNodesByParent(nodes);

  const definedNodes = new Set<string>();

  groupNodes.forEach((group) => {
    const childNodes = nodesByParent.get(group.id) || [];
    if (childNodes.length > 0) {
      lines.push('');
      lines.push(`    subgraph ${group.id}["${group.data?.label || group.id}"]`);

      childNodes.forEach((node) => {
        lines.push(`        ${nodeToMermaid(node)}`);
        definedNodes.add(node.id);
      });

      lines.push('    end');
    }
  });

  const rootNodes = nodesByParent.get(undefined) || [];
  rootNodes.forEach((node) => {
    if (!definedNodes.has(node.id)) {
      lines.push('');
      lines.push(`    ${nodeToMermaid(node)}`);
      definedNodes.add(node.id);
    }
  });

  if (edges.length > 0) {
    lines.push('');

    edges.forEach((edge) => {
      const sourceNode = nodeMap.get(edge.source);
      const targetNode = nodeMap.get(edge.target);

      if (sourceNode && targetNode) {
        let connector = '-->';
        if (edge.animated || edge.style?.strokeDasharray) {
          connector = '-.->';
        } else if (edge.style?.strokeWidth && Number(edge.style.strokeWidth) > 2) {
          connector = '==>';
        }

        if (edge.label) {
          lines.push(`    ${edge.source} ${connector}|"${edge.label}"| ${edge.target}`);
        } else {
          lines.push(`    ${edge.source} ${connector} ${edge.target}`);
        }
      }
    });
  }

  return lines.join('\n');
}

export function parsePositionsFromMermaid(code: string): Record<string, { x: number; y: number }> {
  const match = code.match(/%% layout: (.+)/);
  if (match) {
    try {
      return JSON.parse(match[1]);
    } catch {
      return {};
    }
  }
  return {};
}
