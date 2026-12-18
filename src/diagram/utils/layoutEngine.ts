import dagre from 'dagre';
import type { Node, Edge } from '@xyflow/react';

export type LayoutDirection = 'TB' | 'BT' | 'LR' | 'RL';

export interface LayoutOptions {
  direction?: LayoutDirection;
  nodeWidth?: number;
  nodeHeight?: number;
  rankSep?: number;
  nodeSep?: number;
  edgeSep?: number;
  marginX?: number;
  marginY?: number;
  groupPadding?: number;
  layerMode?: boolean;
}

const DEFAULT_OPTIONS: Required<LayoutOptions> = {
  direction: 'TB',
  nodeWidth: 200,
  nodeHeight: 90,
  rankSep: 180,
  nodeSep: 100,
  edgeSep: 80,
  marginX: 60,
  marginY: 60,
  groupPadding: 50,
  layerMode: true,
};

export function applyHierarchicalLayout(
  nodes: Node[],
  edges: Edge[],
  options: LayoutOptions = {}
): Node[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (nodes.length === 0) return [];

  const groupNodes = nodes.filter((n) => n.type === 'group');
  const regularNodes = nodes.filter((n) => n.type !== 'group');

  if (groupNodes.length === 0) {
    return applyFlatLayout(regularNodes, edges, opts);
  }

  return applyLayeredGroupLayout(groupNodes, regularNodes, edges, opts);
}

function applyLayeredGroupLayout(
  groupNodes: Node[],
  regularNodes: Node[],
  edges: Edge[],
  opts: Required<LayoutOptions>
): Node[] {
  const positionedNodes: Node[] = [];

  const nodesByParent = new Map<string | undefined, Node[]>();
  regularNodes.forEach((node) => {
    const parentId = node.parentId;
    if (!nodesByParent.has(parentId)) {
      nodesByParent.set(parentId, []);
    }
    nodesByParent.get(parentId)!.push(node);
  });

  const groupSizes = new Map<string, { width: number; height: number; childCount: number }>();

  groupNodes.forEach((group) => {
    const children = nodesByParent.get(group.id) || [];
    const childCount = Math.max(1, children.length);

    const isVertical = opts.direction === 'TB' || opts.direction === 'BT';

    let width: number, height: number;

    if (isVertical) {
      const cols = childCount;
      const rows = 1;
      width = Math.max(400, cols * (opts.nodeWidth + opts.nodeSep) + opts.groupPadding * 2);
      height = Math.max(140, rows * (opts.nodeHeight + opts.nodeSep / 2) + opts.groupPadding * 2 + 40);
    } else {
      const cols = 1;
      const rows = childCount;
      width = Math.max(280, cols * (opts.nodeWidth + opts.nodeSep / 2) + opts.groupPadding * 2);
      height = Math.max(200, rows * (opts.nodeHeight + opts.nodeSep) + opts.groupPadding * 2 + 40);
    }

    groupSizes.set(group.id, { width, height, childCount });
  });

  const layerGraph = new dagre.graphlib.Graph();
  layerGraph.setDefaultEdgeLabel(() => ({}));
  layerGraph.setGraph({
    rankdir: opts.direction,
    ranksep: opts.rankSep,
    nodesep: opts.nodeSep,
    marginx: opts.marginX,
    marginy: opts.marginY,
    ranker: 'tight-tree',
  });

  groupNodes.forEach((group) => {
    const size = groupSizes.get(group.id)!;
    layerGraph.setNode(group.id, {
      width: size.width,
      height: size.height,
    });
  });

  const ungroupedNodes = nodesByParent.get(undefined) || [];
  ungroupedNodes.forEach((node) => {
    layerGraph.setNode(node.id, {
      width: opts.nodeWidth + opts.nodeSep,
      height: opts.nodeHeight + opts.nodeSep / 2,
    });
  });

  const addedEdges = new Set<string>();
  edges.forEach((edge) => {
    const sourceNode = regularNodes.find((n) => n.id === edge.source);
    const targetNode = regularNodes.find((n) => n.id === edge.target);

    const sourceGroup = sourceNode?.parentId;
    const targetGroup = targetNode?.parentId;

    if (sourceGroup !== targetGroup) {
      const from = sourceGroup || edge.source;
      const to = targetGroup || edge.target;
      const edgeKey = `${from}->${to}`;

      if (!addedEdges.has(edgeKey) && layerGraph.hasNode(from) && layerGraph.hasNode(to)) {
        addedEdges.add(edgeKey);
        layerGraph.setEdge(from, to);
      }
    }
  });

  edges.forEach((edge) => {
    const sourceUngrouped = ungroupedNodes.some(n => n.id === edge.source);
    const targetUngrouped = ungroupedNodes.some(n => n.id === edge.target);
    if (sourceUngrouped && targetUngrouped) {
      layerGraph.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(layerGraph);

  groupNodes.forEach((group) => {
    const layoutNode = layerGraph.node(group.id);
    if (layoutNode) {
      const size = groupSizes.get(group.id)!;
      positionedNodes.push({
        ...group,
        position: {
          x: layoutNode.x - size.width / 2,
          y: layoutNode.y - size.height / 2,
        },
        style: {
          ...group.style,
          width: size.width,
          height: size.height,
        },
      });
    }
  });

  groupNodes.forEach((group) => {
    const children = nodesByParent.get(group.id) || [];
    if (children.length === 0) return;

    const size = groupSizes.get(group.id)!;
    const isVertical = opts.direction === 'TB' || opts.direction === 'BT';

    if (isVertical) {
      const totalWidth = children.length * opts.nodeWidth + (children.length - 1) * opts.nodeSep;
      const startX = (size.width - totalWidth) / 2;
      const y = (size.height - opts.nodeHeight) / 2 + 15;

      children.forEach((child, index) => {
        positionedNodes.push({
          ...child,
          position: {
            x: startX + index * (opts.nodeWidth + opts.nodeSep),
            y: y,
          },
          parentId: group.id,
          style: {
            ...child.style,
            width: opts.nodeWidth,
            height: opts.nodeHeight,
          },
        });
      });
    } else {
      const totalHeight = children.length * opts.nodeHeight + (children.length - 1) * (opts.nodeSep / 2);
      const startY = (size.height - totalHeight) / 2 + 20;
      const x = (size.width - opts.nodeWidth) / 2;

      children.forEach((child, index) => {
        positionedNodes.push({
          ...child,
          position: {
            x: x,
            y: startY + index * (opts.nodeHeight + opts.nodeSep / 2),
          },
          parentId: group.id,
          style: {
            ...child.style,
            width: opts.nodeWidth,
            height: opts.nodeHeight,
          },
        });
      });
    }
  });

  ungroupedNodes.forEach((node) => {
    const layoutNode = layerGraph.node(node.id);
    if (layoutNode) {
      positionedNodes.push({
        ...node,
        position: {
          x: layoutNode.x - opts.nodeWidth / 2,
          y: layoutNode.y - opts.nodeHeight / 2,
        },
        style: {
          ...node.style,
          width: opts.nodeWidth,
          height: opts.nodeHeight,
        },
      });
    }
  });

  return positionedNodes;
}

function applyFlatLayout(
  nodes: Node[],
  edges: Edge[],
  opts: Required<LayoutOptions>
): Node[] {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: opts.direction,
    ranksep: opts.rankSep,
    nodesep: opts.nodeSep,
    edgesep: opts.edgeSep,
    marginx: opts.marginX,
    marginy: opts.marginY,
    ranker: 'network-simplex',
  });

  nodes.forEach((node) => {
    graph.setNode(node.id, {
      width: opts.nodeWidth + opts.nodeSep / 2,
      height: opts.nodeHeight + opts.nodeSep / 4,
    });
  });

  edges.forEach((edge) => {
    if (graph.hasNode(edge.source) && graph.hasNode(edge.target)) {
      graph.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(graph);

  return nodes.map((node) => {
    const layoutNode = graph.node(node.id);
    if (layoutNode) {
      return {
        ...node,
        position: {
          x: layoutNode.x - opts.nodeWidth / 2,
          y: layoutNode.y - opts.nodeHeight / 2,
        },
        style: {
          ...node.style,
          width: opts.nodeWidth,
          height: opts.nodeHeight,
        },
      };
    }
    return node;
  });
}

export function applyDagreLayout(
  nodes: Node[],
  edges: Edge[],
  options: LayoutOptions = {}
): Node[] {
  return applyHierarchicalLayout(nodes, edges, options);
}

export function calculateViewport(
  nodes: Node[],
  containerWidth: number,
  containerHeight: number,
  padding = 80
): { x: number; y: number; zoom: number } {
  if (nodes.length === 0) {
    return { x: 0, y: 0, zoom: 1 };
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  nodes.forEach((node) => {
    const width = (node.style?.width as number) || (node.type === 'group' ? 400 : 200);
    const height = (node.style?.height as number) || (node.type === 'group' ? 140 : 90);

    const parentNode = node.parentId ? nodes.find(n => n.id === node.parentId) : null;
    const absX = node.position.x + (parentNode?.position.x || 0);
    const absY = node.position.y + (parentNode?.position.y || 0);

    minX = Math.min(minX, absX);
    minY = Math.min(minY, absY);
    maxX = Math.max(maxX, absX + width);
    maxY = Math.max(maxY, absY + height);
  });

  const graphWidth = maxX - minX + padding * 2;
  const graphHeight = maxY - minY + padding * 2;

  const zoomX = containerWidth / graphWidth;
  const zoomY = containerHeight / graphHeight;
  const zoom = Math.min(zoomX, zoomY, 1);

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    x: containerWidth / 2 - centerX * zoom,
    y: containerHeight / 2 - centerY * zoom,
    zoom: Math.max(0.1, Math.min(zoom, 0.8)),
  };
}
