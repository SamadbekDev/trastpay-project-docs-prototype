import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type Node,
  type Edge,
  type NodeTypes,
  BackgroundVariant,
  MarkerType,
  Panel,
  ConnectionLineType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { LayoutGrid } from 'lucide-react';

import { useDiagramStore } from '../../stores/diagramStore';
import { parseMermaidCode, convertToReactFlow } from '../../utils/mermaidParser';
import { applyHierarchicalLayout } from '../../utils/layoutEngine';
import { parsePositionsFromMermaid } from '../../utils/mermaidSerializer';
import ServiceNode from './CustomNodes/ServiceNode';
import GroupNode from './CustomNodes/GroupNode';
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

interface VisualCanvasPanelProps {
  onNodesChange?: (nodes: Node[]) => void;
  onEdgesChange?: (edges: Edge[]) => void;
}

const VisualCanvasPanel: React.FC<VisualCanvasPanelProps> = ({ onNodesChange, onEdgesChange }) => {
  const {
    mermaidCode,
    nodePositions,
    nodeMetadata,
    selectedNodeId,
    nodes: storeNodes,
    edges: storeEdges,
    setNodes: setStoreNodes,
    setEdges: setStoreEdges,
    updateNodePosition,
    setSelectedNodeId,
    setSelectedEdgeId,
    setParseError,
  } = useDiagramStore();

  const [nodes, setNodes, onNodesChangeInternal] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChangeInternal] = useEdgesState<Edge>([]);
  const [allEdges, setAllEdges] = useState<Edge[]>([]);
  const [nodeCount, setNodeCount] = useState(0);
  const [edgeCount, setEdgeCount] = useState(0);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  const lastParsedCodeRef = useRef<string>('');
  const lastPositionsHashRef = useRef<string>('');

  useEffect(() => {
    const positionsHash = JSON.stringify(nodePositions);
    const codeChanged = lastParsedCodeRef.current !== mermaidCode;
    const positionsChanged = lastPositionsHashRef.current !== positionsHash;

    const isNewDiagramLoad = storeNodes.length === 0 && Object.keys(nodePositions).length > 0;
    const shouldParse = codeChanged || isNewDiagramLoad;

    if (!shouldParse) {
      return;
    }

    try {
      const parseResult = parseMermaidCode(mermaidCode);

      if (parseResult.error) {
        setParseError(parseResult.error);
        return;
      }

      setParseError(null);
      lastParsedCodeRef.current = mermaidCode;
      lastPositionsHashRef.current = positionsHash;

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
      setEdges(edgesWithMarkers);
      setStoreNodes(sortedNodes);
      setStoreEdges(edgesWithMarkers);
      setNodeCount(sortedNodes.filter(n => n.type !== 'group').length);
      setEdgeCount(edgesWithMarkers.length);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : 'Failed to parse diagram');
    }
  }, [mermaidCode, nodeMetadata, nodePositions]);

  useEffect(() => {
    setNodes((currentNodes) => {
      if (currentNodes.length === 0 && storeNodes.length === 0) return currentNodes;

      const storeNodeIds = new Set(storeNodes.map((n) => n.id));
      let updatedNodes = currentNodes.filter((node) => storeNodeIds.has(node.id));

      updatedNodes = updatedNodes.map((node) => {
        const storeNode = storeNodes.find((n) => n.id === node.id);
        if (storeNode) {
          return {
            ...node,
            data: { ...node.data, ...storeNode.data },
            style: { ...node.style, ...storeNode.style },
            position: storeNode.position || node.position,
          };
        }
        return node;
      });

      const currentNodeIds = new Set(currentNodes.map((n) => n.id));
      const newNodes = storeNodes.filter((n) => !currentNodeIds.has(n.id));
      if (newNodes.length > 0) {
        updatedNodes = [...updatedNodes, ...newNodes];
      }

      setNodeCount(updatedNodes.filter((n) => n.type !== 'group').length);

      return updatedNodes;
    });
  }, [storeNodes, setNodes]);

  useEffect(() => {
    const updatedEdges = storeEdges.map((storeEdge) => {
      const existingEdge = allEdges.find((e) => e.id === storeEdge.id);
      if (existingEdge) {
        return {
          ...existingEdge,
          source: storeEdge.source,
          target: storeEdge.target,
          label: storeEdge.label,
        };
      }
      return {
        ...storeEdge,
        type: 'default',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 15,
          height: 15,
        },
      };
    });

    setAllEdges(updatedEdges);
    setEdgeCount(updatedEdges.length);
  }, [storeEdges]);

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
  }, [selectedNodeId, hoveredNodeId, isLocked, allEdges, setEdges]);

  const handleNodesChange = useCallback(
    (changes: Parameters<typeof onNodesChangeInternal>[0]) => {
      onNodesChangeInternal(changes);

      changes.forEach((change) => {
        if (change.type === 'position' && change.position && change.dragging === false) {
          updateNodePosition(change.id, change.position.x, change.position.y);
        }
        if (change.type === 'dimensions' && change.dimensions && change.resizing === false) {
          const node = nodes.find(n => n.id === change.id);
          if (node) {
            useDiagramStore.getState().updateNodeSize(
              change.id,
              change.dimensions.width,
              change.dimensions.height
            );
          }
        }
      });

      onNodesChange?.(nodes);
    },
    [onNodesChangeInternal, updateNodePosition, nodes, onNodesChange]
  );

  const handleEdgesChange = useCallback(
    (changes: Parameters<typeof onEdgesChangeInternal>[0]) => {
      onEdgesChangeInternal(changes);
      onEdgesChange?.(edges);
    },
    [onEdgesChangeInternal, edges, onEdgesChange]
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            type: 'smoothstep',
            markerEnd: { type: MarkerType.ArrowClosed, width: 15, height: 15 },
          },
          eds
        )
      );
    },
    [setEdges]
  );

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
    [selectedNodeId, isLocked, setSelectedNodeId]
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

  const handleEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      setSelectedEdgeId(edge.id);
    },
    [setSelectedEdgeId]
  );

  const handlePaneClick = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setIsLocked(false);
    setHoveredNodeId(null);
  }, [setSelectedNodeId, setSelectedEdgeId]);

  const nodeColor = useCallback((node: Node) => {
    if (node.type === 'group') return '#4285f4';
    if (node.data?.color) return node.data.color as string;
    return '#64748b';
  }, []);

  return (
    <div className={styles.canvasPanel}>
      <div className={styles.canvasPanelHeader}>
        <div className={styles.codePanelTitle}>
          <span className={styles.codePanelTitleIcon}>Canvas</span>
          Visual Canvas
          {isLocked && (
            <span style={{
              marginLeft: '8px',
              fontSize: '10px',
              backgroundColor: '#4285f4',
              color: 'white',
              padding: '2px 6px',
              borderRadius: '4px'
            }}>
              LOCKED
            </span>
          )}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--ifm-color-content-secondary)' }}>
          {nodeCount} nodes, {(hoveredNodeId || (isLocked && selectedNodeId)) ? (
            <span style={{ color: isLocked ? '#4285f4' : '#34a853', fontWeight: 500 }}>
              {edges.length}/{edgeCount} connections
            </span>
          ) : (
            <span style={{ color: 'var(--ifm-color-content-secondary)' }}>
              {edgeCount} edges (hidden)
            </span>
          )}
        </div>
      </div>
      <div className={styles.canvasWrapper}>
        {nodes.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyStateIcon}>
              <LayoutGrid size={48} strokeWidth={1.5} />
            </div>
            <div className={styles.emptyStateText}>
              Enter Mermaid code in the editor to visualize your diagram
            </div>
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onConnect={handleConnect}
            onNodeClick={handleNodeClick}
            onNodeMouseEnter={handleNodeMouseEnter}
            onNodeMouseLeave={handleNodeMouseLeave}
            onEdgeClick={handleEdgeClick}
            onPaneClick={handlePaneClick}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.1, maxZoom: 1 }}
            minZoom={0.05}
            maxZoom={2}
            defaultEdgeOptions={{
              type: 'default',
              animated: false,
            }}
            connectionLineType={ConnectionLineType.Bezier}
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
              <div style={{
                fontSize: '11px',
                color: 'var(--ifm-color-content-secondary)',
                backgroundColor: 'var(--ifm-background-surface-color)',
                padding: '6px 10px',
                borderRadius: '6px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
              }}>
                {isLocked ? (
                  <span>
                    <span style={{ color: '#4285f4', fontWeight: 600 }}>Locked</span>
                    {' - Click node again or background to unlock'}
                  </span>
                ) : hoveredNodeId ? (
                  <span>
                    <span style={{ color: '#34a853', fontWeight: 600 }}>Preview</span>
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

export default VisualCanvasPanel;
