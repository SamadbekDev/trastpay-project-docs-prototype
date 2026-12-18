import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Node, Edge } from '@xyflow/react';
import {
  type DiagramData,
  saveDiagram as saveDiagramToStorage,
  getDiagram as getDiagramFromStorage,
  cleanMermaidCode,
} from '../services/diagramStorage';

const STORAGE_KEY = 'diagram-editor-state';

export interface NodeMetadata {
  note?: string;
  color?: string;
}

export interface EdgeMetadata {
  note?: string;
  color?: string;
  label?: string;
}

export interface DiagramState {
  currentDiagramId: string | null;
  currentDiagramName: string;
  hasUnsavedChanges: boolean;

  mermaidCode: string;
  nodes: Node[];
  edges: Edge[];

  nodeMetadata: Record<string, NodeMetadata>;
  edgeMetadata: Record<string, EdgeMetadata>;

  nodePositions: Record<string, { x: number; y: number; width?: number; height?: number }>;

  selectedNodeId: string | null;
  selectedEdgeId: string | null;

  isSyncing: boolean;
  parseError: string | null;

  setMermaidCode: (code: string) => void;
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  updateNodePosition: (id: string, x: number, y: number) => void;
  setSelectedNodeId: (id: string | null) => void;
  setSelectedEdgeId: (id: string | null) => void;
  setNodeMetadata: (id: string, metadata: Partial<NodeMetadata>) => void;
  setEdgeMetadata: (id: string, metadata: Partial<EdgeMetadata>) => void;
  setParseError: (error: string | null) => void;
  setSyncing: (syncing: boolean) => void;
  addNode: (node: Node) => void;
  removeNode: (id: string) => void;
  addEdge: (edge: Edge) => void;
  removeEdge: (id: string) => void;
  resetDiagram: () => void;
  updateNodeLabel: (id: string, label: string) => void;
  updateNodeSize: (id: string, width: number, height: number) => void;
  updateEdge: (id: string, updates: { source?: string; target?: string; label?: string }) => void;
  duplicateNode: (id: string) => void;
  saveDiagram: (name: string, description?: string) => Promise<DiagramData>;
  loadDiagram: (id: string) => Promise<boolean>;
  newDiagram: () => void;
  setDiagramName: (name: string) => void;
  setCurrentDiagram: (id: string, name: string) => void;
  restoreLastDiagram: () => Promise<void>;
  addLayer: (layer: { id: string; label: string }) => void;
}

const DEFAULT_MERMAID_CODE = `flowchart TB
    subgraph Clients["Client Layer"]
        MobileApp["Mobile App"]
        WebApp["Web App"]
    end

    subgraph Gateway["Gateway Layer"]
        Kong["API Gateway"]
    end

    subgraph Services["Services"]
        API["API Service"]
        DB[("Database")]
    end

    MobileApp --> Kong
    WebApp --> Kong
    Kong --> API
    API --> DB
`;

export const useDiagramStore = create<DiagramState>((set, get) => ({
  currentDiagramId: null,
  currentDiagramName: 'Untitled Diagram',
  hasUnsavedChanges: false,
  mermaidCode: DEFAULT_MERMAID_CODE,
  nodes: [],
  edges: [],
  nodeMetadata: {},
  edgeMetadata: {},
  nodePositions: {},
  selectedNodeId: null,
  selectedEdgeId: null,
  isSyncing: false,
  parseError: null,

  setMermaidCode: (code) => set({ mermaidCode: code, parseError: null, hasUnsavedChanges: true }),

  setNodes: (nodes) => set({ nodes }),

  setEdges: (edges) => set({ edges }),

  updateNodePosition: (id, x, y) =>
    set((state) => {
      const roundedX = Math.round(x);
      const roundedY = Math.round(y);
      const existingData = state.nodePositions[id] || {};
      return {
        nodePositions: {
          ...state.nodePositions,
          [id]: {
            x: roundedX,
            y: roundedY,
            width: existingData.width,
            height: existingData.height,
          },
        },
        nodes: state.nodes.map((node) =>
          node.id === id ? { ...node, position: { x: roundedX, y: roundedY } } : node
        ),
        hasUnsavedChanges: true,
      };
    }),

  setSelectedNodeId: (id) =>
    set({ selectedNodeId: id, selectedEdgeId: id ? null : get().selectedEdgeId }),

  setSelectedEdgeId: (id) =>
    set({ selectedEdgeId: id, selectedNodeId: id ? null : get().selectedNodeId }),

  setNodeMetadata: (id, metadata) =>
    set((state) => ({
      nodeMetadata: {
        ...state.nodeMetadata,
        [id]: { ...state.nodeMetadata[id], ...metadata },
      },
      hasUnsavedChanges: true,
    })),

  setEdgeMetadata: (id, metadata) =>
    set((state) => ({
      edgeMetadata: {
        ...state.edgeMetadata,
        [id]: { ...state.edgeMetadata[id], ...metadata },
      },
      hasUnsavedChanges: true,
    })),

  setParseError: (error) => set({ parseError: error }),

  setSyncing: (syncing) => set({ isSyncing: syncing }),

  addNode: (node) =>
    set((state) => ({
      nodes: [...state.nodes, node],
      hasUnsavedChanges: true,
    })),

  removeNode: (id) =>
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== id),
      edges: state.edges.filter((e) => e.source !== id && e.target !== id),
      nodeMetadata: Object.fromEntries(
        Object.entries(state.nodeMetadata).filter(([key]) => key !== id)
      ),
      nodePositions: Object.fromEntries(
        Object.entries(state.nodePositions).filter(([key]) => key !== id)
      ),
      selectedNodeId: state.selectedNodeId === id ? null : state.selectedNodeId,
      hasUnsavedChanges: true,
    })),

  addEdge: (edge) =>
    set((state) => ({
      edges: [...state.edges, edge],
      hasUnsavedChanges: true,
    })),

  removeEdge: (id) =>
    set((state) => ({
      edges: state.edges.filter((e) => e.id !== id),
      edgeMetadata: Object.fromEntries(
        Object.entries(state.edgeMetadata).filter(([key]) => key !== id)
      ),
      selectedEdgeId: state.selectedEdgeId === id ? null : state.selectedEdgeId,
      hasUnsavedChanges: true,
    })),

  resetDiagram: () =>
    set({
      currentDiagramId: null,
      currentDiagramName: 'Untitled Diagram',
      hasUnsavedChanges: false,
      mermaidCode: DEFAULT_MERMAID_CODE,
      nodes: [],
      edges: [],
      nodeMetadata: {},
      edgeMetadata: {},
      nodePositions: {},
      selectedNodeId: null,
      selectedEdgeId: null,
      parseError: null,
    }),

  updateNodeLabel: (id, label) =>
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === id
          ? { ...node, data: { ...node.data, label } }
          : node
      ),
      hasUnsavedChanges: true,
    })),

  updateNodeSize: (id, width, height) =>
    set((state) => {
      const existingData = state.nodePositions[id] || { x: 0, y: 0 };
      return {
        nodePositions: {
          ...state.nodePositions,
          [id]: {
            ...existingData,
            width,
            height,
          },
        },
        nodes: state.nodes.map((node) =>
          node.id === id
            ? { ...node, style: { ...node.style, width, height } }
            : node
        ),
        hasUnsavedChanges: true,
      };
    }),

  updateEdge: (id, updates) =>
    set((state) => ({
      edges: state.edges.map((edge) =>
        edge.id === id
          ? {
              ...edge,
              source: updates.source ?? edge.source,
              target: updates.target ?? edge.target,
              label: updates.label ?? edge.label,
            }
          : edge
      ),
      hasUnsavedChanges: true,
    })),

  duplicateNode: (id) =>
    set((state) => {
      const node = state.nodes.find((n) => n.id === id);
      if (!node) return state;

      const newId = `${node.id}_copy_${Date.now()}`;
      const newNode: Node = {
        ...node,
        id: newId,
        position: {
          x: node.position.x + 50,
          y: node.position.y + 50,
        },
        data: {
          ...node.data,
          label: `${node.data?.label || node.id} (copy)`,
        },
      };

      return {
        nodes: [...state.nodes, newNode],
        selectedNodeId: newId,
        hasUnsavedChanges: true,
      };
    }),

  saveDiagram: async (name, description) => {
    const state = get();

    const allNodePositions: Record<string, { x: number; y: number; width?: number; height?: number }> = {};
    state.nodes.forEach((node) => {
      allNodePositions[node.id] = {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
        width: (node.style?.width as number) || undefined,
        height: (node.style?.height as number) || undefined,
      };
    });

    const mergedPositions = { ...state.nodePositions, ...allNodePositions };

    const saved = await saveDiagramToStorage({
      id: state.currentDiagramId || undefined,
      name,
      description,
      mermaidCode: cleanMermaidCode(state.mermaidCode),
      nodePositions: mergedPositions,
      nodeMetadata: state.nodeMetadata,
      edgeMetadata: state.edgeMetadata,
    });

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ diagramId: saved.id, diagramName: saved.name }));

    set({
      currentDiagramId: saved.id,
      currentDiagramName: saved.name,
      hasUnsavedChanges: false,
    });

    return saved;
  },

  loadDiagram: async (id) => {
    const diagram = await getDiagramFromStorage(id);
    if (!diagram) return false;

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ diagramId: diagram.id, diagramName: diagram.name }));

    set({
      currentDiagramId: diagram.id,
      currentDiagramName: diagram.name,
      hasUnsavedChanges: false,
      mermaidCode: cleanMermaidCode(diagram.mermaidCode),
      nodePositions: diagram.nodePositions || {},
      nodeMetadata: diagram.nodeMetadata || {},
      edgeMetadata: diagram.edgeMetadata || {},
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedEdgeId: null,
      parseError: null,
    });

    return true;
  },

  newDiagram: () => {
    localStorage.removeItem(STORAGE_KEY);

    set({
      currentDiagramId: null,
      currentDiagramName: 'Untitled Diagram',
      hasUnsavedChanges: false,
      mermaidCode: DEFAULT_MERMAID_CODE,
      nodePositions: {},
      nodeMetadata: {},
      edgeMetadata: {},
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedEdgeId: null,
      parseError: null,
    });
  },

  setDiagramName: (name) => set({ currentDiagramName: name, hasUnsavedChanges: true }),

  setCurrentDiagram: (id, name) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ diagramId: id, diagramName: name }));
    set({
      currentDiagramId: id,
      currentDiagramName: name,
      hasUnsavedChanges: false,
    });
  },

  restoreLastDiagram: async () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return;

      const { diagramId, diagramName } = JSON.parse(stored);
      if (!diagramId) return;

      const diagram = await getDiagramFromStorage(diagramId);
      if (!diagram) {
        localStorage.removeItem(STORAGE_KEY);
        return;
      }

      set({
        currentDiagramId: diagram.id,
        currentDiagramName: diagram.name,
        hasUnsavedChanges: false,
        mermaidCode: cleanMermaidCode(diagram.mermaidCode),
        nodePositions: diagram.nodePositions || {},
        nodeMetadata: diagram.nodeMetadata || {},
        edgeMetadata: diagram.edgeMetadata || {},
        nodes: [],
        edges: [],
        selectedNodeId: null,
        selectedEdgeId: null,
        parseError: null,
      });
    } catch (error) {
      console.error('Failed to restore last diagram:', error);
    }
  },

  addLayer: ({ id, label }) => {
    const state = get();

    if (state.nodes.find(n => n.id === id)) {
      console.warn('Layer with this ID already exists');
      return;
    }

    const newLayer = {
      id,
      type: 'group',
      position: { x: 50, y: 50 },
      data: { label },
      style: {
        width: 400,
        height: 300,
        backgroundColor: 'rgba(66, 133, 244, 0.1)',
      },
    };

    set({
      nodes: [...state.nodes, newLayer],
      hasUnsavedChanges: true,
    });
  },
}));
