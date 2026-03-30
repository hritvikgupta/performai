import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  Background,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  Handle,
  Position,
  type Node,
  type Edge,
  type Connection,
  type NodeTypes,
  type NodeProps,
  BackgroundVariant,
  MarkerType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Plus, Trash2, MessageSquare, Wrench, GitBranch, CheckCircle } from 'lucide-react';
import type { WorkflowNode as WorkflowNodeData } from '@/api/client';

// ─── Visual node data ───

type CanvasNodeData = {
  label: string;
  nodeType: 'input' | 'tool' | 'decision' | 'output';
  condition: string;
  onLabelChange: (id: string, label: string) => void;
  onConditionChange: (id: string, condition: string) => void;
  onDelete: (id: string) => void;
};

// ─── Input Node ───

function InputNode({ id, data }: NodeProps<Node<CanvasNodeData>>) {
  return (
    <div className="bg-white border border-slate-200 relative flex min-h-[78px] min-w-[210px] max-w-[240px] flex-col justify-center gap-1.5 rounded-2xl p-4 shadow-[0_1px_3px_rgba(2,6,23,0.06)]">
      <Handle type="target" position={Position.Left} className="!bg-slate-300 !w-2.5 !h-2.5 !border !border-white !opacity-40" />
      <Handle type="source" position={Position.Right} className="!bg-slate-300 !w-2.5 !h-2.5 !border !border-white !opacity-40" />
      <div className="flex items-center gap-2.5">
        <MessageSquare className="w-4 h-4 text-blue-600 shrink-0" />
        <input
          value={data.label}
          onChange={(e) => data.onLabelChange(id, e.target.value)}
          placeholder="User input / message..."
          className="w-full bg-transparent text-[15px] font-medium text-slate-800 outline-none placeholder:text-slate-400"
        />
      </div>
      <p className="pl-7 text-[11px] text-slate-400">Input</p>
      <button type="button" onClick={(e) => { e.stopPropagation(); data.onDelete(id); }}
        className="absolute right-2 top-2 text-slate-300 hover:text-red-500 transition-colors">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ─── Tool Node ───

function ToolNode({ id, data }: NodeProps<Node<CanvasNodeData>>) {
  return (
    <div className="bg-[#fcfcfd] border border-slate-200 relative flex min-h-[78px] min-w-[210px] max-w-[240px] flex-col justify-center gap-1.5 rounded-2xl p-4 shadow-[0_1px_3px_rgba(2,6,23,0.06)]">
      <Handle type="target" position={Position.Left} className="!bg-slate-300 !w-2.5 !h-2.5 !border !border-white !opacity-40" />
      <Handle type="source" position={Position.Right} className="!bg-slate-300 !w-2.5 !h-2.5 !border !border-white !opacity-40" />
      <div className="flex items-center gap-2.5">
        <Wrench className="w-4 h-4 text-emerald-600 shrink-0" />
        <input
          value={data.label}
          onChange={(e) => data.onLabelChange(id, e.target.value)}
          placeholder="tool_name"
          className="w-full bg-transparent text-[15px] font-medium text-slate-800 outline-none placeholder:text-slate-400"
        />
      </div>
      <p className="pl-7 text-[11px] text-slate-400">Tool call</p>
      <button type="button" onClick={(e) => { e.stopPropagation(); data.onDelete(id); }}
        className="absolute right-2 top-2 text-slate-300 hover:text-red-500 transition-colors">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ─── Decision Node (with yes/no handles) ───

function DecisionNode({ id, data }: NodeProps<Node<CanvasNodeData>>) {
  return (
    <div className="bg-amber-50 border-2 border-amber-300 relative flex min-h-[100px] min-w-[220px] max-w-[260px] flex-col justify-center gap-2 rounded-2xl p-4 shadow-[0_1px_3px_rgba(2,6,23,0.06)]">
      <Handle type="target" position={Position.Left} className="!bg-amber-400 !w-2.5 !h-2.5 !border !border-white" />

      {/* YES handle — top right */}
      <Handle type="source" position={Position.Right} id="yes"
        className="!bg-emerald-500 !w-2.5 !h-2.5 !border !border-white"
        style={{ top: '30%' }} />

      {/* NO handle — bottom right */}
      <Handle type="source" position={Position.Right} id="no"
        className="!bg-red-500 !w-2.5 !h-2.5 !border !border-white"
        style={{ top: '70%' }} />

      <div className="flex items-center gap-2.5">
        <GitBranch className="w-4 h-4 text-amber-600 shrink-0" />
        <input
          value={data.label}
          onChange={(e) => data.onLabelChange(id, e.target.value)}
          placeholder="Decision name..."
          className="w-full bg-transparent text-[15px] font-medium text-slate-800 outline-none placeholder:text-slate-400"
        />
      </div>
      <input
        value={data.condition}
        onChange={(e) => data.onConditionChange(id, e.target.value)}
        placeholder="Condition (e.g. results found)"
        className="w-full bg-white/70 border border-amber-200 rounded-lg px-2 py-1 text-[12px] text-slate-700 outline-none placeholder:text-slate-400"
      />
      <div className="flex justify-end gap-3 text-[10px] font-semibold pr-1">
        <span className="text-emerald-600">Yes &rarr;</span>
        <span className="text-red-500">No &rarr;</span>
      </div>
      <button type="button" onClick={(e) => { e.stopPropagation(); data.onDelete(id); }}
        className="absolute right-2 top-2 text-amber-300 hover:text-red-500 transition-colors">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ─── Output Node ───

function OutputNode({ id, data }: NodeProps<Node<CanvasNodeData>>) {
  return (
    <div className="bg-purple-50 border border-purple-300 relative flex min-h-[78px] min-w-[210px] max-w-[240px] flex-col justify-center gap-1.5 rounded-2xl p-4 shadow-[0_1px_3px_rgba(2,6,23,0.06)]">
      <Handle type="target" position={Position.Left} className="!bg-purple-400 !w-2.5 !h-2.5 !border !border-white" />
      <div className="flex items-center gap-2.5">
        <CheckCircle className="w-4 h-4 text-purple-600 shrink-0" />
        <input
          value={data.label}
          onChange={(e) => data.onLabelChange(id, e.target.value)}
          placeholder="Expected output..."
          className="w-full bg-transparent text-[15px] font-medium text-slate-800 outline-none placeholder:text-slate-400"
        />
      </div>
      <p className="pl-7 text-[11px] text-purple-400">Expected output</p>
      <button type="button" onClick={(e) => { e.stopPropagation(); data.onDelete(id); }}
        className="absolute right-2 top-2 text-purple-300 hover:text-red-500 transition-colors">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

const nodeTypes: NodeTypes = {
  inputNode: InputNode,
  toolNode: ToolNode,
  decisionNode: DecisionNode,
  outputNode: OutputNode,
};

const rfNodeType = (t: string) => t === 'tool' ? 'toolNode' : t === 'decision' ? 'decisionNode' : t === 'output' ? 'outputNode' : 'inputNode';

// ─── Main component ───

interface WorkflowCanvasProps {
  value: WorkflowNodeData[];
  onChange: (nodes: WorkflowNodeData[]) => void;
}

function layoutPosition(index: number): { x: number; y: number } {
  return { x: 36 + index * 300, y: 80 };
}

const defaultEdgeStyle = {
  animated: true,
  markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
  style: { stroke: '#94a3b8', strokeWidth: 2 },
};

function WorkflowCanvasInner({ value, onChange }: WorkflowCanvasProps) {
  const idCounter = useRef(1);
  const { fitView } = useReactFlow();

  // Build initial React Flow nodes/edges from the WorkflowNode[] value
  const { initialNodes, initialEdges } = useMemo(() => {
    const nodes: Node<CanvasNodeData>[] = value.map((wn, i) => ({
      id: wn.id,
      type: rfNodeType(wn.type),
      position: layoutPosition(i),
      data: {
        label: wn.label,
        nodeType: wn.type as 'input' | 'tool' | 'decision',
        condition: wn.condition || '',
        onLabelChange: () => {},
        onConditionChange: () => {},
        onDelete: () => {},
      },
    }));

    const edges: Edge[] = [];
    for (const wn of value) {
      if (wn.next) {
        for (const targetId of wn.next) {
          edges.push({ id: `e-${wn.id}-${targetId}`, source: wn.id, target: targetId, ...defaultEdgeStyle });
        }
      }
      if (wn.yes_branch) {
        edges.push({
          id: `e-${wn.id}-yes-${wn.yes_branch}`, source: wn.id, target: wn.yes_branch,
          sourceHandle: 'yes', ...defaultEdgeStyle,
          style: { stroke: '#10b981', strokeWidth: 2 }, label: 'Yes',
        });
      }
      if (wn.no_branch) {
        edges.push({
          id: `e-${wn.id}-no-${wn.no_branch}`, source: wn.id, target: wn.no_branch,
          sourceHandle: 'no', ...defaultEdgeStyle,
          style: { stroke: '#ef4444', strokeWidth: 2 }, label: 'No',
        });
      }
    }

    idCounter.current = value.length + 1;
    return { initialNodes: nodes, initialEdges: edges };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [showAddMenu, setShowAddMenu] = useState(false);

  // Re-fit when node count changes
  const nodeCount = nodes.length;
  useEffect(() => {
    if (nodeCount > 0) {
      const t = setTimeout(() => fitView({ padding: 0.4, duration: 200 }), 50);
      return () => clearTimeout(t);
    }
  }, [nodeCount, fitView]);

  // ─── Sync canvas → parent as WorkflowNode[] ───

  const syncToParent = useCallback((currentNodes: Node<CanvasNodeData>[], currentEdges: Edge[]) => {
    const result: WorkflowNodeData[] = currentNodes.map((n) => {
      const wn: WorkflowNodeData = {
        id: n.id,
        type: n.data.nodeType,
        label: n.data.label,
      };

      if (n.data.nodeType === 'decision') {
        wn.condition = n.data.condition || '';
        // Find yes/no edges from this node
        for (const e of currentEdges) {
          if (e.source === n.id) {
            if (e.sourceHandle === 'yes') wn.yes_branch = e.target;
            else if (e.sourceHandle === 'no') wn.no_branch = e.target;
          }
        }
      } else {
        // input/tool: collect all outgoing edges as next[]
        const nextIds = currentEdges.filter((e) => e.source === n.id).map((e) => e.target);
        if (nextIds.length > 0) wn.next = nextIds;
      }

      return wn;
    });

    onChange(result);
  }, [onChange]);

  // ─── Node callbacks ───

  const handleLabelChange = useCallback((nodeId: string, newLabel: string) => {
    setNodes((nds) => {
      const updated = nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, label: newLabel } } : n,
      );
      setTimeout(() => syncToParent(updated, edges), 0);
      return updated;
    });
  }, [setNodes, edges, syncToParent]);

  const handleConditionChange = useCallback((nodeId: string, condition: string) => {
    setNodes((nds) => {
      const updated = nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, condition } } : n,
      );
      setTimeout(() => syncToParent(updated, edges), 0);
      return updated;
    });
  }, [setNodes, edges, syncToParent]);

  const handleDelete = useCallback((nodeId: string) => {
    setNodes((nds) => {
      const updated = nds.filter((n) => n.id !== nodeId);
      setEdges((eds) => {
        const updatedEdges = eds.filter((e) => e.source !== nodeId && e.target !== nodeId);
        setTimeout(() => syncToParent(updated, updatedEdges), 0);
        return updatedEdges;
      });
      return updated;
    });
  }, [setNodes, setEdges, syncToParent]);

  // Inject live callbacks
  const nodesWithCallbacks = useMemo(
    () => nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        onLabelChange: handleLabelChange,
        onConditionChange: handleConditionChange,
        onDelete: handleDelete,
      },
    })),
    [nodes, handleLabelChange, handleConditionChange, handleDelete],
  );

  // ─── Edge handling ───

  const onConnect = useCallback((params: Connection) => {
    // Style yes/no edges from decision nodes differently
    const sourceNode = nodes.find((n) => n.id === params.source);
    let edgeExtra: Partial<Edge> = { ...defaultEdgeStyle };

    if (sourceNode?.data.nodeType === 'decision') {
      if (params.sourceHandle === 'yes') {
        edgeExtra = { ...defaultEdgeStyle, style: { stroke: '#10b981', strokeWidth: 2 }, label: 'Yes' };
      } else if (params.sourceHandle === 'no') {
        edgeExtra = { ...defaultEdgeStyle, style: { stroke: '#ef4444', strokeWidth: 2 }, label: 'No' };
      }
    }

    setEdges((eds) => {
      const updated = addEdge({ ...params, ...edgeExtra }, eds);
      setTimeout(() => syncToParent(nodes, updated), 0);
      return updated;
    });
  }, [setEdges, nodes, syncToParent]);

  const onEdgeDelete = useCallback((_: React.MouseEvent, edge: Edge) => {
    setEdges((eds) => {
      const updated = eds.filter((e) => e.id !== edge.id);
      setTimeout(() => syncToParent(nodes, updated), 0);
      return updated;
    });
  }, [setEdges, nodes, syncToParent]);

  // ─── Add node ───

  const addNode = useCallback((nodeType: 'input' | 'tool' | 'decision' | 'output') => {
    const newId = `wf-${idCounter.current++}`;
    setNodes((nds) => {
      const newNode: Node<CanvasNodeData> = {
        id: newId,
        type: rfNodeType(nodeType),
        position: layoutPosition(nds.length),
        data: {
          label: '',
          nodeType: nodeType,
          condition: '',
          onLabelChange: handleLabelChange,
          onConditionChange: handleConditionChange,
          onDelete: handleDelete,
        },
      };
      return [...nds, newNode];
    });
    setShowAddMenu(false);
  }, [handleLabelChange, handleConditionChange, handleDelete, setNodes]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider">Expected Workflow</label>
          <p className="text-[11px] text-text-secondary/70">
            Define the flow the agent must follow. Connect nodes to set the order. Decision nodes branch into Yes/No paths.
          </p>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setShowAddMenu((prev) => !prev)}
            className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-indigo-brand text-white rounded-md hover:bg-indigo-brand/90 transition-colors">
            <Plus className="w-3 h-3" /> Add Node
          </button>
          {showAddMenu && (
            <div className="absolute right-0 z-20 mt-1.5 w-44 rounded-md border border-subtle bg-white p-1 shadow-lg">
              <button type="button" onClick={() => addNode('input')}
                className="w-full flex items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] font-medium text-text-primary hover:bg-dark-surface">
                <MessageSquare className="w-3 h-3 text-blue-600" /> Input
              </button>
              <button type="button" onClick={() => addNode('tool')}
                className="w-full flex items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] font-medium text-text-primary hover:bg-dark-surface">
                <Wrench className="w-3 h-3 text-emerald-600" /> Tool
              </button>
              <button type="button" onClick={() => addNode('decision')}
                className="w-full flex items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] font-medium text-text-primary hover:bg-dark-surface">
                <GitBranch className="w-3 h-3 text-amber-600" /> Decision
              </button>
              <button type="button" onClick={() => addNode('output')}
                className="w-full flex items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] font-medium text-text-primary hover:bg-dark-surface">
                <CheckCircle className="w-3 h-3 text-purple-600" /> Output
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="w-full h-[320px] rounded-xl border-2 border-dashed border-subtle bg-white/50 overflow-hidden">
        {nodes.length === 0 ? (
          <button type="button" onClick={() => addNode('input')}
            className="w-full h-full flex flex-col items-center justify-center gap-2 text-text-secondary/50 hover:text-text-secondary/70 transition-colors">
            <Plus className="w-6 h-6" />
            <span className="text-[13px] font-medium">Click to add your first node</span>
          </button>
        ) : (
          <ReactFlow
            nodes={nodesWithCallbacks}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onEdgeClick={onEdgeDelete}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.4 }}
            minZoom={0.25}
            proOptions={{ hideAttribution: true }}
            className="workflow-canvas"
          >
            <Controls showInteractive={false} className="!bg-white !border-subtle !shadow-sm [&_button]:!bg-white [&_button]:!border-subtle" />
            <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#e2e8f0" />
          </ReactFlow>
        )}
      </div>

      {edges.length > 0 && (
        <p className="text-[10px] text-text-secondary/60">Drag between handles to connect. Click an edge to delete it.</p>
      )}
    </div>
  );
}

export default function WorkflowCanvas(props: WorkflowCanvasProps) {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
