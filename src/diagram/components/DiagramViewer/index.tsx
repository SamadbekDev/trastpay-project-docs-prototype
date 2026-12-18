import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  type NodeTypes,
  BackgroundVariant,
  MarkerType,
  Panel,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { LayoutGrid } from 'lucide-react';
import { parseMermaidCode, convertToReactFlow } from '../../utils/mermaidParser';
import { applyHierarchicalLayout } from '../../utils/layoutEngine';
import ServiceNode from '../DiagramEditor/CustomNodes/ServiceNode';
import GroupNode from '../DiagramEditor/CustomNodes/GroupNode';
import styles from './styles.module.css';

const nodeTypes: NodeTypes = {
  default: ServiceNode,
  database: ServiceNode,
  diamond: ServiceNode,
  circle: ServiceNode,
  rounded: ServiceNode,
  parallelogram: ServiceNode,
  group: GroupNode,
};

interface DiagramViewerProps {
  mermaidCode: string;
  nodePositions?: Record<string, { x: number; y: number; width?: number; height?: number }>;
  nodeMetadata?: Record<string, { note?: string; color?: string }>;
  name?: string;
}

// Stable defaults: a fresh `{}` per render would re-run the parse effect forever.
const NO_POSITIONS: NonNullable<DiagramViewerProps['nodePositions']> = {};
const NO_METADATA: NonNullable<DiagramViewerProps['nodeMetadata']> = {};

const DiagramViewerInner: React.FC<DiagramViewerProps> = ({
  mermaidCode,
  nodePositions = NO_POSITIONS,
  nodeMetadata = NO_METADATA,
  name = 'Diagram',
}) => {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [allEdges, setAllEdges] = useState<Edge[]>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const parseResult = parseMermaidCode(mermaidCode);

      if (parseResult.error) {
        setError(parseResult.error);
        return;
      }

      const hasSavedPositions = Object.keys(nodePositions).length > 0;
      const { nodes: parsedNodes, edges: parsedEdges } = convertToReactFlow(
        parseResult,
        hasSavedPositions ? nodePositions : {}
      );

      let layoutedNodes = parsedNodes;
      if (!hasSavedPositions) {
        layoutedNodes = applyHierarchicalLayout(parsedNodes, parsedEdges, {
          direction: parseResult.direction,
          rankSep: 180,
          nodeSep: 100,
          edgeSep: 80,
          layerMode: true,
        });
      }

      const nodesWithMetadata = layoutedNodes.map((node) => {
        const meta = nodeMetadata[node.id];
        if (meta) {
          return {
            ...node,
            data: {
              ...node.data,
              note: meta.note,
              color: meta.color,
            },
          };
        }
        return node;
      });

      const getHandleIds = (direction: string) => {
        switch (direction) {
          case 'LR': return { sourceHandle: 'right', targetHandle: 'left' };
          case 'RL': return { sourceHandle: 'left', targetHandle: 'right' };
          case 'BT': return { sourceHandle: 'top', targetHandle: 'bottom' };
          default: return { sourceHandle: 'bottom', targetHandle: 'top' };
        }
      };

      const handles = getHandleIds(parseResult.direction);

      const edgesWithMarkers = parsedEdges.map((edge) => ({
        ...edge,
        sourceHandle: handles.sourceHandle,
        targetHandle: handles.targetHandle,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 15,
          height: 15,
        },
      }));

      const sortedNodes = [...nodesWithMetadata].sort((a, b) => {
        if (a.type === 'group' && b.type !== 'group') return -1;
        if (a.type !== 'group' && b.type === 'group') return 1;
        return 0;
      });

      setNodes(sortedNodes);
      setAllEdges(edgesWithMarkers);
      setEdges([]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse diagram');
    }
  }, [mermaidCode, nodePositions, nodeMetadata]);

  useEffect(() => {
    const activeNodeId = isLocked ? selectedNodeId : hoveredNodeId;

    if (activeNodeId) {
      const filteredEdges = allEdges.filter(
        (edge) => edge.source === activeNodeId || edge.target === activeNodeId
      );
      const highlightedEdges = filteredEdges.map((edge) => ({
        ...edge,
        style: {
          ...edge.style,
          stroke: isLocked ? '#4285f4' : '#34a853',
          strokeWidth: 3,
        },
        animated: true,
      }));
      setEdges(highlightedEdges);
    } else {
      setEdges([]);
    }
  }, [selectedNodeId, hoveredNodeId, isLocked, allEdges]);

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (selectedNodeId === node.id && isLocked) {
        setIsLocked(false);
        setSelectedNodeId(null);
      } else {
        setSelectedNodeId(node.id);
        setIsLocked(true);
      }
    },
    [selectedNodeId, isLocked]
  );

  const handleNodeMouseEnter = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (!isLocked) {
        setHoveredNodeId(node.id);
      }
    },
    [isLocked]
  );

  const handleNodeMouseLeave = useCallback(() => {
    if (!isLocked) {
      setHoveredNodeId(null);
    }
  }, [isLocked]);

  const handlePaneClick = useCallback(() => {
    setSelectedNodeId(null);
    setIsLocked(false);
    setHoveredNodeId(null);
  }, []);

  const nodeColor = useCallback((node: Node) => {
    if (node.type === 'group') return '#4285f4';
    if (node.data?.color) return node.data.color as string;
    return '#64748b';
  }, []);

  const nodeCount = useMemo(() => nodes.filter(n => n.type !== 'group').length, [nodes]);
  const edgeCount = allEdges.length;

  if (error) {
    return (
      <div className={styles.container}>
        <div className={styles.error}>
          <h3>Failed to load diagram</h3>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.title}>
          <LayoutGrid size={20} />
          <span>{name}</span>
          <span className={styles.viewOnlyBadge}>View Only</span>
        </div>
        <div className={styles.stats}>
          {nodeCount} nodes, {edgeCount} edges
        </div>
      </div>
      <div className={styles.canvas}>
        {nodes.length === 0 ? (
          <div className={styles.loading}>
            <div className={styles.spinner} />
            <span>Loading diagram...</span>
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodeClick={handleNodeClick}
            onNodeMouseEnter={handleNodeMouseEnter}
            onNodeMouseLeave={handleNodeMouseLeave}
            onPaneClick={handlePaneClick}
            nodeTypes={nodeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            fitView
            fitViewOptions={{ padding: 0.1, maxZoom: 1 }}
            minZoom={0.05}
            maxZoom={2}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
            <Controls showInteractive={false} />
            <MiniMap
              nodeColor={nodeColor}
              nodeStrokeWidth={3}
              zoomable
              pannable
              style={{ height: 100 }}
            />
            <Panel position="bottom-left">
              <div className={styles.hint}>
                {isLocked ? (
                  <span>
                    <span className={styles.hintLocked}>Locked</span>
                    {' - Click node again or background to unlock'}
                  </span>
                ) : hoveredNodeId ? (
                  <span>
                    <span className={styles.hintPreview}>Preview</span>
                    {' - Click to lock selection'}
                  </span>
                ) : (
                  'Hover over a node to see its connections - Click to lock'
                )}
              </div>
            </Panel>
          </ReactFlow>
        )}
      </div>
    </div>
  );
};

const DiagramViewer: React.FC<DiagramViewerProps> = (props) => {
  return (
    <ReactFlowProvider>
      <DiagramViewerInner {...props} />
    </ReactFlowProvider>
  );
};

export default DiagramViewer;
