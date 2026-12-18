import React, { useCallback, useState, useEffect } from 'react';
import {
  Settings,
  Plus,
  X,
  Copy,
  Trash2,
  Box,
  GitBranch,
  Layers,
  Square,
  Link2,
  MousePointer,
} from 'lucide-react';
import { useDiagramStore } from '../../stores/diagramStore';
import styles from './styles.module.css';

const COLOR_PALETTE = [
  '#4285f4', '#34a853', '#fbbc05', '#ea4335',
  '#9c27b0', '#00bcd4', '#ff5722', '#607d8b',
  '#e91e63', '#3f51b5', '#795548', '#009688',
];

type TabType = 'properties' | 'create';

const PropertiesPanel: React.FC = () => {
  const {
    selectedNodeId,
    selectedEdgeId,
    nodes,
    edges,
    nodeMetadata,
    edgeMetadata,
    setNodeMetadata,
    setEdgeMetadata,
    updateNodeLabel,
    updateNodeSize,
    updateEdge,
    removeNode,
    removeEdge,
    duplicateNode,
    addNode,
    addEdge,
    addLayer,
    setSelectedNodeId,
    setSelectedEdgeId,
  } = useDiagramStore();

  const [activeTab, setActiveTab] = useState<TabType>('properties');

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId);

  const currentNodeMeta = selectedNodeId ? nodeMetadata[selectedNodeId] : undefined;
  const currentEdgeMeta = selectedEdgeId ? edgeMetadata[selectedEdgeId] : undefined;

  const [nodeLabel, setNodeLabel] = useState('');
  const [nodeWidth, setNodeWidth] = useState(200);
  const [nodeHeight, setNodeHeight] = useState(90);
  const [edgeSource, setEdgeSource] = useState('');
  const [edgeTarget, setEdgeTarget] = useState('');
  const [edgeLabel, setEdgeLabel] = useState('');
  const [note, setNote] = useState('');

  const [newNodeId, setNewNodeId] = useState('');
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeGroup, setNewNodeGroup] = useState('');
  const [newEdgeSource, setNewEdgeSource] = useState('');
  const [newEdgeTarget, setNewEdgeTarget] = useState('');
  const [newEdgeLabel, setNewEdgeLabel] = useState('');
  const [newLayerId, setNewLayerId] = useState('');
  const [newLayerLabel, setNewLayerLabel] = useState('');

  useEffect(() => {
    if (selectedNode) {
      setNodeLabel((selectedNode.data?.label as string) || selectedNode.id);
      setNodeWidth((selectedNode.style?.width as number) || 200);
      setNodeHeight((selectedNode.style?.height as number) || 90);
      setNote(currentNodeMeta?.note || '');
      setActiveTab('properties');
    }
  }, [selectedNode, currentNodeMeta]);

  useEffect(() => {
    if (selectedEdge) {
      setEdgeSource(selectedEdge.source);
      setEdgeTarget(selectedEdge.target);
      setEdgeLabel((selectedEdge.label as string) || '');
      setNote(currentEdgeMeta?.note || '');
      setActiveTab('properties');
    }
  }, [selectedEdge, currentEdgeMeta]);

  const availableNodes = nodes.filter((n) => n.type !== 'group');
  const groupNodes = nodes.filter((n) => n.type === 'group');

  const incomingEdges = selectedNodeId ? edges.filter((e) => e.target === selectedNodeId) : [];
  const outgoingEdges = selectedNodeId ? edges.filter((e) => e.source === selectedNodeId) : [];

  const getNodeLabel = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    return (node?.data?.label as string) || nodeId;
  };

  const handleUpdateNodeLabel = useCallback((value: string) => {
    if (selectedNodeId) {
      setNodeLabel(value);
      updateNodeLabel(selectedNodeId, value);
    }
  }, [selectedNodeId, updateNodeLabel]);

  const handleUpdateNodeSize = useCallback((width: number, height: number) => {
    if (selectedNodeId) {
      setNodeWidth(width);
      setNodeHeight(height);
      updateNodeSize(selectedNodeId, width, height);
    }
  }, [selectedNodeId, updateNodeSize]);

  const handleUpdateEdgeSource = useCallback((value: string) => {
    if (selectedEdgeId) {
      setEdgeSource(value);
      updateEdge(selectedEdgeId, { source: value, target: edgeTarget, label: edgeLabel });
    }
  }, [selectedEdgeId, edgeTarget, edgeLabel, updateEdge]);

  const handleUpdateEdgeTarget = useCallback((value: string) => {
    if (selectedEdgeId) {
      setEdgeTarget(value);
      updateEdge(selectedEdgeId, { source: edgeSource, target: value, label: edgeLabel });
    }
  }, [selectedEdgeId, edgeSource, edgeLabel, updateEdge]);

  const handleUpdateEdgeLabel = useCallback((value: string) => {
    if (selectedEdgeId) {
      setEdgeLabel(value);
      updateEdge(selectedEdgeId, { source: edgeSource, target: edgeTarget, label: value });
    }
  }, [selectedEdgeId, edgeSource, edgeTarget, updateEdge]);

  const handleUpdateNote = useCallback((value: string) => {
    setNote(value);
    if (selectedNodeId) {
      setNodeMetadata(selectedNodeId, { note: value });
    } else if (selectedEdgeId) {
      setEdgeMetadata(selectedEdgeId, { note: value });
    }
  }, [selectedNodeId, selectedEdgeId, setNodeMetadata, setEdgeMetadata]);

  const handleColorSelect = useCallback((color: string) => {
    if (selectedNodeId) {
      setNodeMetadata(selectedNodeId, { color });
    } else if (selectedEdgeId) {
      setEdgeMetadata(selectedEdgeId, { color });
    }
  }, [selectedNodeId, selectedEdgeId, setNodeMetadata, setEdgeMetadata]);

  const handleDelete = useCallback(() => {
    if (selectedNodeId) {
      if (window.confirm('Delete this node and all its connections?')) {
        removeNode(selectedNodeId);
      }
    } else if (selectedEdgeId) {
      removeEdge(selectedEdgeId);
    }
  }, [selectedNodeId, selectedEdgeId, removeNode, removeEdge]);

  const handleSelectEdge = useCallback((edgeId: string) => {
    setSelectedNodeId(null);
    setSelectedEdgeId(edgeId);
  }, [setSelectedNodeId, setSelectedEdgeId]);

  const handleDeleteConnection = useCallback((edgeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    removeEdge(edgeId);
  }, [removeEdge]);

  const handleAddIncomingConnection = useCallback((sourceNodeId: string) => {
    if (!selectedNodeId || sourceNodeId === selectedNodeId) return;

    const newEdge = {
      id: `edge_${Date.now()}`,
      source: sourceNodeId,
      target: selectedNodeId,
      type: 'default',
    };
    addEdge(newEdge);
  }, [selectedNodeId, addEdge]);

  const handleAddOutgoingConnection = useCallback((targetNodeId: string) => {
    if (!selectedNodeId || targetNodeId === selectedNodeId) return;

    const newEdge = {
      id: `edge_${Date.now()}`,
      source: selectedNodeId,
      target: targetNodeId,
      type: 'default',
    };
    addEdge(newEdge);
  }, [selectedNodeId, addEdge]);

  const getAvailableSourceNodes = useCallback(() => {
    const existingSources = new Set(incomingEdges.map(e => e.source));
    return availableNodes.filter(n => n.id !== selectedNodeId && !existingSources.has(n.id));
  }, [availableNodes, incomingEdges, selectedNodeId]);

  const getAvailableTargetNodes = useCallback(() => {
    const existingTargets = new Set(outgoingEdges.map(e => e.target));
    return availableNodes.filter(n => n.id !== selectedNodeId && !existingTargets.has(n.id));
  }, [availableNodes, outgoingEdges, selectedNodeId]);

  const handleCreateNode = useCallback(() => {
    if (!newNodeId.trim() || !newNodeLabel.trim()) {
      alert('Please enter both ID and Label for the new node.');
      return;
    }

    const existingNode = nodes.find(n => n.id === newNodeId.trim());
    if (existingNode) {
      alert('A node with this ID already exists.');
      return;
    }

    const newNode = {
      id: newNodeId.trim(),
      type: 'default',
      position: { x: 100, y: 100 },
      data: { label: newNodeLabel.trim(), shape: 'rectangle' },
      parentId: newNodeGroup || undefined,
      style: { width: 200, height: 90 },
    };

    addNode(newNode);
    setSelectedNodeId(newNode.id);
    setNewNodeId('');
    setNewNodeLabel('');
    setNewNodeGroup('');
    setActiveTab('properties');
  }, [newNodeId, newNodeLabel, newNodeGroup, nodes, addNode, setSelectedNodeId]);

  const handleCreateEdge = useCallback(() => {
    if (!newEdgeSource || !newEdgeTarget) {
      alert('Please select both Source and Target nodes.');
      return;
    }

    if (newEdgeSource === newEdgeTarget) {
      alert('Source and Target cannot be the same node.');
      return;
    }

    const newEdge = {
      id: `edge_${Date.now()}`,
      source: newEdgeSource,
      target: newEdgeTarget,
      label: newEdgeLabel || undefined,
      type: 'default',
    };

    addEdge(newEdge);
    setSelectedEdgeId(newEdge.id);
    setNewEdgeSource('');
    setNewEdgeTarget('');
    setNewEdgeLabel('');
    setActiveTab('properties');
  }, [newEdgeSource, newEdgeTarget, newEdgeLabel, addEdge, setSelectedEdgeId]);

  const handleCreateLayer = useCallback(() => {
    if (!newLayerId.trim() || !newLayerLabel.trim()) {
      alert('Please enter both ID and Label for the new layer.');
      return;
    }

    const existingNode = nodes.find(n => n.id === newLayerId.trim());
    if (existingNode) {
      alert('A node with this ID already exists.');
      return;
    }

    addLayer({
      id: newLayerId.trim(),
      label: newLayerLabel.trim(),
    });

    setSelectedNodeId(newLayerId.trim());
    setNewLayerId('');
    setNewLayerLabel('');
    setActiveTab('properties');
  }, [newLayerId, newLayerLabel, nodes, addLayer, setSelectedNodeId]);

  const selectedColor = currentNodeMeta?.color || currentEdgeMeta?.color;

  return (
    <div className={styles.propertiesPanel}>
      <div className={styles.tabNavigation}>
        <button
          className={`${styles.tabButton} ${activeTab === 'properties' ? styles.tabButtonActive : ''}`}
          onClick={() => setActiveTab('properties')}
        >
          <Settings size={14} />
          <span>Properties</span>
        </button>
        <button
          className={`${styles.tabButton} ${activeTab === 'create' ? styles.tabButtonActive : ''}`}
          onClick={() => setActiveTab('create')}
        >
          <Plus size={14} />
          <span>Create</span>
        </button>
      </div>

      <div className={styles.propertiesContent}>
        {activeTab === 'properties' && (
          <>
            {!selectedNode && !selectedEdge ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyStateIcon}>
                  <MousePointer size={48} strokeWidth={1.5} />
                </div>
                <div className={styles.emptyStateText}>
                  Select a node or edge to edit
                </div>
                <div style={{ marginTop: '16px', fontSize: '12px', color: 'var(--ifm-color-content-secondary)' }}>
                  <strong>Tips:</strong>
                  <ul style={{ paddingLeft: '16px', margin: '8px 0' }}>
                    <li>Hover to preview connections</li>
                    <li>Click to lock selection</li>
                    <li>Drag nodes to reposition</li>
                    <li>Use "Create" tab to add new elements</li>
                  </ul>
                </div>
              </div>
            ) : (
              <>
                <div className={styles.sectionHeader}>
                  {selectedNode ? 'Node' : 'Connection'}
                </div>

                {selectedNode && (
                  <>
                    <div className={styles.propertyRow}>
                      <label className={styles.propertyLabelSmall}>ID</label>
                      <input
                        type="text"
                        className={styles.propertyInputSmall}
                        value={selectedNode.id}
                        disabled
                      />
                    </div>

                    <div className={styles.propertyRow}>
                      <label className={styles.propertyLabelSmall}>Label</label>
                      <input
                        type="text"
                        className={styles.propertyInputSmall}
                        value={nodeLabel}
                        onChange={(e) => handleUpdateNodeLabel(e.target.value)}
                      />
                    </div>

                    <div className={styles.propertyRowInline}>
                      <div className={styles.propertyHalf}>
                        <label className={styles.propertyLabelSmall}>Width</label>
                        <input
                          type="number"
                          className={styles.propertyInputSmall}
                          value={nodeWidth}
                          onChange={(e) => handleUpdateNodeSize(parseInt(e.target.value) || 200, nodeHeight)}
                          min={80}
                          max={500}
                          step={10}
                        />
                      </div>
                      <div className={styles.propertyHalf}>
                        <label className={styles.propertyLabelSmall}>Height</label>
                        <input
                          type="number"
                          className={styles.propertyInputSmall}
                          value={nodeHeight}
                          onChange={(e) => handleUpdateNodeSize(nodeWidth, parseInt(e.target.value) || 90)}
                          min={40}
                          max={300}
                          step={10}
                        />
                      </div>
                    </div>

                    {selectedNode.parentId && (
                      <div className={styles.propertyRow}>
                        <label className={styles.propertyLabelSmall}>Group</label>
                        <input
                          type="text"
                          className={styles.propertyInputSmall}
                          value={selectedNode.parentId}
                          disabled
                        />
                      </div>
                    )}

                    <div className={styles.sectionHeader} style={{ marginTop: '12px' }}>
                      Connections ({incomingEdges.length + outgoingEdges.length})
                    </div>

                    <div className={styles.connectionSection}>
                      <div className={styles.connectionSectionTitle}>Incoming ({incomingEdges.length})</div>
                      {incomingEdges.map((edge) => (
                        <div key={edge.id} className={styles.connectionItemCompact}>
                          <button
                            className={styles.connectionNodeName}
                            onClick={() => handleSelectEdge(edge.id)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', flex: 1, padding: 0 }}
                          >
                            {getNodeLabel(edge.source)}
                          </button>
                          {edge.label && <span className={styles.connectionEdgeLabel}>{edge.label as string}</span>}
                          <button
                            className={styles.connectionDeleteBtn}
                            onClick={(e) => handleDeleteConnection(edge.id, e)}
                            title="Delete connection"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                      {getAvailableSourceNodes().length > 0 && (
                        <select
                          className={styles.connectionAddSelect}
                          value=""
                          onChange={(e) => e.target.value && handleAddIncomingConnection(e.target.value)}
                        >
                          <option value="">+ Add incoming...</option>
                          {getAvailableSourceNodes().map((node) => (
                            <option key={node.id} value={node.id}>
                              {getNodeLabel(node.id)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className={styles.connectionSection}>
                      <div className={styles.connectionSectionTitle}>Outgoing ({outgoingEdges.length})</div>
                      {outgoingEdges.map((edge) => (
                        <div key={edge.id} className={styles.connectionItemCompact}>
                          <button
                            className={styles.connectionNodeName}
                            onClick={() => handleSelectEdge(edge.id)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', flex: 1, padding: 0 }}
                          >
                            {getNodeLabel(edge.target)}
                          </button>
                          {edge.label && <span className={styles.connectionEdgeLabel}>{edge.label as string}</span>}
                          <button
                            className={styles.connectionDeleteBtn}
                            onClick={(e) => handleDeleteConnection(edge.id, e)}
                            title="Delete connection"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                      {getAvailableTargetNodes().length > 0 && (
                        <select
                          className={styles.connectionAddSelect}
                          value=""
                          onChange={(e) => e.target.value && handleAddOutgoingConnection(e.target.value)}
                        >
                          <option value="">+ Add outgoing...</option>
                          {getAvailableTargetNodes().map((node) => (
                            <option key={node.id} value={node.id}>
                              {getNodeLabel(node.id)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </>
                )}

                {selectedEdge && (
                  <>
                    <div className={styles.propertyRow}>
                      <label className={styles.propertyLabelSmall}>ID</label>
                      <input
                        type="text"
                        className={styles.propertyInputSmall}
                        value={selectedEdge.id}
                        disabled
                      />
                    </div>

                    <div className={styles.propertyRow}>
                      <label className={styles.propertyLabelSmall}>Source</label>
                      <select
                        className={styles.propertyInputSmall}
                        value={edgeSource}
                        onChange={(e) => handleUpdateEdgeSource(e.target.value)}
                      >
                        {availableNodes.map((node) => (
                          <option key={node.id} value={node.id}>
                            {(node.data?.label as string) || node.id}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className={styles.propertyRow}>
                      <label className={styles.propertyLabelSmall}>Target</label>
                      <select
                        className={styles.propertyInputSmall}
                        value={edgeTarget}
                        onChange={(e) => handleUpdateEdgeTarget(e.target.value)}
                      >
                        {availableNodes.map((node) => (
                          <option key={node.id} value={node.id}>
                            {(node.data?.label as string) || node.id}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className={styles.propertyRow}>
                      <label className={styles.propertyLabelSmall}>Label</label>
                      <input
                        type="text"
                        className={styles.propertyInputSmall}
                        value={edgeLabel}
                        onChange={(e) => handleUpdateEdgeLabel(e.target.value)}
                        placeholder="e.g., HTTP, gRPC..."
                      />
                    </div>
                  </>
                )}

                <div className={styles.sectionHeader} style={{ marginTop: '12px' }}>
                  Style
                </div>
                <div className={styles.colorPickerCompact}>
                  {COLOR_PALETTE.map((color) => (
                    <button
                      key={color}
                      className={`${styles.colorSwatchSmall} ${selectedColor === color ? styles.colorSwatchSelected : ''}`}
                      style={{ backgroundColor: color }}
                      onClick={() => handleColorSelect(color)}
                    />
                  ))}
                  {selectedColor && (
                    <button
                      className={styles.colorSwatchSmall}
                      style={{ backgroundColor: '#f0f0f0', fontSize: '10px' }}
                      onClick={() => handleColorSelect('')}
                      title="Clear color"
                    >
                      X
                    </button>
                  )}
                </div>

                <div className={styles.propertyRow} style={{ marginTop: '8px' }}>
                  <label className={styles.propertyLabelSmall}>Notes</label>
                  <textarea
                    className={styles.propertyTextareaSmall}
                    value={note}
                    onChange={(e) => handleUpdateNote(e.target.value)}
                    placeholder="Add notes..."
                    rows={2}
                  />
                </div>

                <div className={styles.actionButtons}>
                  {selectedNode && (
                    <button className={styles.actionButton} onClick={() => duplicateNode(selectedNodeId!)}>
                      <Copy size={14} />
                      <span>Duplicate</span>
                    </button>
                  )}
                  <button className={styles.actionButtonDanger} onClick={handleDelete}>
                    <Trash2 size={14} />
                    <span>Delete</span>
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {activeTab === 'create' && (
          <>
            <div className={styles.sectionHeader}>
              <Square size={14} style={{ marginRight: '6px' }} />
              New Node
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>ID *</label>
              <input
                type="text"
                className={styles.propertyInputSmall}
                value={newNodeId}
                onChange={(e) => setNewNodeId(e.target.value)}
                placeholder="unique-node-id"
              />
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>Label *</label>
              <input
                type="text"
                className={styles.propertyInputSmall}
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder="Node Display Name"
              />
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>Group</label>
              <select
                className={styles.propertyInputSmall}
                value={newNodeGroup}
                onChange={(e) => setNewNodeGroup(e.target.value)}
              >
                <option value="">-- No Group --</option>
                {groupNodes.map((group) => (
                  <option key={group.id} value={group.id}>
                    {(group.data?.label as string) || group.id}
                  </option>
                ))}
              </select>
            </div>

            <button className={styles.createButton} onClick={handleCreateNode}>
              <Box size={16} />
              <span>Create Node</span>
            </button>

            <div className={styles.sectionHeader} style={{ marginTop: '20px' }}>
              <Link2 size={14} style={{ marginRight: '6px' }} />
              New Connection
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>Source *</label>
              <select
                className={styles.propertyInputSmall}
                value={newEdgeSource}
                onChange={(e) => setNewEdgeSource(e.target.value)}
              >
                <option value="">-- Select Source --</option>
                {availableNodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {(node.data?.label as string) || node.id}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>Target *</label>
              <select
                className={styles.propertyInputSmall}
                value={newEdgeTarget}
                onChange={(e) => setNewEdgeTarget(e.target.value)}
              >
                <option value="">-- Select Target --</option>
                {availableNodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {(node.data?.label as string) || node.id}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>Label</label>
              <input
                type="text"
                className={styles.propertyInputSmall}
                value={newEdgeLabel}
                onChange={(e) => setNewEdgeLabel(e.target.value)}
                placeholder="e.g., HTTP, gRPC, REST..."
              />
            </div>

            <button className={styles.createButton} onClick={handleCreateEdge}>
              <GitBranch size={16} />
              <span>Create Connection</span>
            </button>

            <div className={styles.sectionHeader} style={{ marginTop: '20px' }}>
              <Layers size={14} style={{ marginRight: '6px' }} />
              New Layer/Group
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>ID *</label>
              <input
                type="text"
                className={styles.propertyInputSmall}
                value={newLayerId}
                onChange={(e) => setNewLayerId(e.target.value)}
                placeholder="unique-layer-id"
              />
            </div>

            <div className={styles.propertyRow}>
              <label className={styles.propertyLabelSmall}>Label *</label>
              <input
                type="text"
                className={styles.propertyInputSmall}
                value={newLayerLabel}
                onChange={(e) => setNewLayerLabel(e.target.value)}
                placeholder="Layer Display Name"
              />
            </div>

            <button className={styles.createButton} onClick={handleCreateLayer}>
              <Layers size={16} />
              <span>Create Layer</span>
            </button>

            <div className={styles.quickStats}>
              <div className={styles.statItem}>
                <span className={styles.statValue}>{availableNodes.length}</span>
                <span className={styles.statLabel}>Nodes</span>
              </div>
              <div className={styles.statItem}>
                <span className={styles.statValue}>{edges.length}</span>
                <span className={styles.statLabel}>Connections</span>
              </div>
              <div className={styles.statItem}>
                <span className={styles.statValue}>{groupNodes.length}</span>
                <span className={styles.statLabel}>Groups</span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default PropertiesPanel;
