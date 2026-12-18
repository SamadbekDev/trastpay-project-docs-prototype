import type { Node, Edge } from '@xyflow/react';

export interface ParsedNode {
  id: string;
  label: string;
  shape: 'rectangle' | 'rounded' | 'circle' | 'diamond' | 'database' | 'parallelogram';
  parentId?: string;
}

export interface ParsedEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  type: 'arrow' | 'dotted' | 'thick';
}

export interface ParsedSubgraph {
  id: string;
  label: string;
  nodes: string[];
}

export interface ParseResult {
  nodes: ParsedNode[];
  edges: ParsedEdge[];
  subgraphs: ParsedSubgraph[];
  direction: 'TB' | 'BT' | 'LR' | 'RL';
  error?: string;
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function parseNodeShape(nodeText: string): { id: string; label: string; shape: ParsedNode['shape'] } {
  const text = nodeText.trim();

  const dbMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\[\(["']?(.+?)["']?\)\]$/);
  if (dbMatch) {
    return { id: sanitizeId(dbMatch[1]), label: dbMatch[2], shape: 'database' };
  }

  const circleMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\(\(["']?(.+?)["']?\)\)$/);
  if (circleMatch) {
    return { id: sanitizeId(circleMatch[1]), label: circleMatch[2], shape: 'circle' };
  }

  const diamondMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\{["']?(.+?)["']?\}$/);
  if (diamondMatch) {
    return { id: sanitizeId(diamondMatch[1]), label: diamondMatch[2], shape: 'diamond' };
  }

  const parallelogramMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\[\/["']?(.+?)["']?\/\]$/);
  if (parallelogramMatch) {
    return { id: sanitizeId(parallelogramMatch[1]), label: parallelogramMatch[2], shape: 'parallelogram' };
  }

  const roundedMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\(["']?(.+?)["']?\)$/);
  if (roundedMatch) {
    return { id: sanitizeId(roundedMatch[1]), label: roundedMatch[2], shape: 'rounded' };
  }

  const rectMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\[["']?(.+?)["']?\]$/);
  if (rectMatch) {
    return { id: sanitizeId(rectMatch[1]), label: rectMatch[2], shape: 'rectangle' };
  }

  const iconMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\[([^\]]+)\]$/);
  if (iconMatch) {
    return { id: sanitizeId(iconMatch[1]), label: iconMatch[2], shape: 'rectangle' };
  }

  const idOnlyMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)$/);
  if (idOnlyMatch) {
    return { id: sanitizeId(idOnlyMatch[1]), label: idOnlyMatch[1], shape: 'rectangle' };
  }

  const numericIdMatch = text.match(/^(\d+[a-zA-Z_][a-zA-Z0-9_]*)(?:\[["']?(.+?)["']?\])?$/);
  if (numericIdMatch) {
    return {
      id: sanitizeId(numericIdMatch[1]),
      label: numericIdMatch[2] || numericIdMatch[1],
      shape: 'rectangle'
    };
  }

  return { id: sanitizeId(text), label: text, shape: 'rectangle' };
}

function parseEdgeLine(line: string): { source: string; target: string; sourceRaw: string; targetRaw: string; label?: string; type: ParsedEdge['type'] } | null {
  const trimmed = line.trim();

  const connectorPatterns = [
    { pattern: /\s*-\.+->\s*/, type: 'dotted' as const },
    { pattern: /\s*==+>\s*/, type: 'thick' as const },
    { pattern: /\s*--+>\s*/, type: 'arrow' as const },
  ];

  for (const { pattern, type } of connectorPatterns) {
    const connectorMatch = trimmed.match(pattern);
    if (!connectorMatch) continue;

    const connectorIndex = trimmed.search(pattern);
    const connectorEnd = connectorIndex + connectorMatch[0].length;

    let sourcePart = trimmed.substring(0, connectorIndex).trim();

    let targetPart = trimmed.substring(connectorEnd).trim();
    let label: string | undefined;

    const labelAtEndMatch = sourcePart.match(/^(.+?)\|["']?([^|]+?)["']?\|?$/);
    if (labelAtEndMatch) {
      sourcePart = labelAtEndMatch[1].trim();
      label = labelAtEndMatch[2];
    }

    const labelAtStartMatch = targetPart.match(/^\|["']?([^|]+?)["']?\|\s*(.+)$/);
    if (labelAtStartMatch) {
      label = labelAtStartMatch[1];
      targetPart = labelAtStartMatch[2].trim();
    }

    if (sourcePart && targetPart) {
      const sourceNode = parseNodeShape(sourcePart);
      const targetNode = parseNodeShape(targetPart);

      return {
        source: sourceNode.id,
        target: targetNode.id,
        sourceRaw: sourcePart,
        targetRaw: targetPart,
        label,
        type,
      };
    }
  }

  return null;
}

export function parseMermaidCode(code: string): ParseResult {
  const result: ParseResult = {
    nodes: [],
    edges: [],
    subgraphs: [],
    direction: 'TB',
  };

  const nodeMap = new Map<string, ParsedNode>();
  const subgraphStack: ParsedSubgraph[] = [];
  let edgeCounter = 0;

  try {
    const lines = code.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('%%'));

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (!line || line.startsWith('%%')) continue;

      const directionMatch = line.match(/^(?:flowchart|graph)\s+(TB|BT|LR|RL)/i);
      if (directionMatch) {
        result.direction = directionMatch[1].toUpperCase() as ParseResult['direction'];
        continue;
      }

      let subgraphMatch = line.match(/^subgraph\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\[["']?(.+?)["']?\]\s*$/);
      if (!subgraphMatch) {
        subgraphMatch = line.match(/^subgraph\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+(.+)$/);
      }
      if (!subgraphMatch) {
        subgraphMatch = line.match(/^subgraph\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*$/);
      }
      if (!subgraphMatch) {
        const labelOnlyMatch = line.match(/^subgraph\s+["'](.+?)["']\s*$/);
        if (labelOnlyMatch) {
          subgraphMatch = [line, sanitizeId(labelOnlyMatch[1]), labelOnlyMatch[1]] as RegExpMatchArray;
        }
      }
      if (subgraphMatch) {
        const subgraph: ParsedSubgraph = {
          id: sanitizeId(subgraphMatch[1]),
          label: subgraphMatch[2] || subgraphMatch[1],
          nodes: [],
        };
        subgraphStack.push(subgraph);
        result.subgraphs.push(subgraph);
        continue;
      }

      if (line.match(/^direction\s+(TB|BT|LR|RL)$/i)) {
        continue;
      }

      if (line === 'end') {
        subgraphStack.pop();
        continue;
      }

      const edgeParsed = parseEdgeLine(line);
      if (edgeParsed) {
        const currentParentId = subgraphStack.length > 0 ? subgraphStack[subgraphStack.length - 1].id : undefined;

        if (!nodeMap.has(edgeParsed.source)) {
          const sourceInfo = parseNodeShape(edgeParsed.sourceRaw || edgeParsed.source);
          const node: ParsedNode = {
            id: edgeParsed.source,
            label: sourceInfo.label,
            shape: sourceInfo.shape,
            parentId: currentParentId,
          };
          nodeMap.set(edgeParsed.source, node);
          if (currentParentId) {
            const parentSubgraph = subgraphStack[subgraphStack.length - 1];
            if (!parentSubgraph.nodes.includes(edgeParsed.source)) {
              parentSubgraph.nodes.push(edgeParsed.source);
            }
          }
        }

        if (!nodeMap.has(edgeParsed.target)) {
          const targetInfo = parseNodeShape(edgeParsed.targetRaw || edgeParsed.target);
          const node: ParsedNode = {
            id: edgeParsed.target,
            label: targetInfo.label,
            shape: targetInfo.shape,
            parentId: currentParentId,
          };
          nodeMap.set(edgeParsed.target, node);
          if (currentParentId) {
            const parentSubgraph = subgraphStack[subgraphStack.length - 1];
            if (!parentSubgraph.nodes.includes(edgeParsed.target)) {
              parentSubgraph.nodes.push(edgeParsed.target);
            }
          }
        }

        result.edges.push({
          id: `edge_${edgeCounter++}`,
          source: edgeParsed.source,
          target: edgeParsed.target,
          label: edgeParsed.label,
          type: edgeParsed.type,
        });
        continue;
      }

      const nodeMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)(?:\[["']?(.+?)["']?\]|\(["']?(.+?)["']?\)|\{["']?(.+?)["']?\}|\[\(["']?(.+?)["']?\)\])?$/);
      if (nodeMatch && nodeMatch[1]) {
        const parsedNode = parseNodeShape(line);
        if (!nodeMap.has(parsedNode.id)) {
          const node: ParsedNode = {
            ...parsedNode,
            parentId: subgraphStack.length > 0 ? subgraphStack[subgraphStack.length - 1].id : undefined,
          };
          nodeMap.set(parsedNode.id, node);
          if (subgraphStack.length > 0) {
            subgraphStack[subgraphStack.length - 1].nodes.push(parsedNode.id);
          }
        }
      }
    }

    result.nodes = Array.from(nodeMap.values());
  } catch (error) {
    result.error = error instanceof Error ? error.message : 'Failed to parse Mermaid code';
  }

  return result;
}

function getNodeType(shape: ParsedNode['shape']): string {
  switch (shape) {
    case 'database':
      return 'database';
    case 'diamond':
      return 'diamond';
    case 'circle':
      return 'circle';
    case 'rounded':
      return 'rounded';
    case 'parallelogram':
      return 'parallelogram';
    default:
      return 'default';
  }
}

export function convertToReactFlow(
  parseResult: ParseResult,
  positions?: Record<string, { x: number; y: number; width?: number; height?: number }>
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  parseResult.subgraphs.forEach((subgraph, index) => {
    const pos = positions?.[subgraph.id] || { x: index * 300, y: 0 };
    const savedData = positions?.[subgraph.id] as { x: number; y: number; width?: number; height?: number } | undefined;
    nodes.push({
      id: subgraph.id,
      type: 'group',
      position: pos,
      data: { label: subgraph.label },
      style: {
        width: savedData?.width || 400,
        height: savedData?.height || 200,
        backgroundColor: 'rgba(66, 133, 244, 0.1)',
        border: '1px dashed #4285f4',
        borderRadius: '8px',
        padding: '20px',
      },
    });
  });

  parseResult.nodes.forEach((parsedNode, index) => {
    const savedData = positions?.[parsedNode.id];
    const pos = savedData || { x: (index % 5) * 200, y: Math.floor(index / 5) * 150 };
    const node: Node = {
      id: parsedNode.id,
      type: getNodeType(parsedNode.shape),
      position: { x: pos.x, y: pos.y },
      data: {
        label: parsedNode.label,
        shape: parsedNode.shape,
      },
      parentId: parsedNode.parentId,
      style: {
        width: savedData?.width || 200,
        height: savedData?.height || 90,
      },
    };
    nodes.push(node);
  });

  parseResult.edges.forEach((parsedEdge) => {
    const edge: Edge = {
      id: parsedEdge.id,
      source: parsedEdge.source,
      target: parsedEdge.target,
      label: parsedEdge.label,
      type: 'default',
      animated: parsedEdge.type === 'dotted',
      style: {
        strokeWidth: parsedEdge.type === 'thick' ? 3 : 2,
        strokeDasharray: parsedEdge.type === 'dotted' ? '5,5' : undefined,
      },
    };
    edges.push(edge);
  });

  return { nodes, edges };
}
