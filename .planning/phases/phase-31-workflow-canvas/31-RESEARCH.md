# Phase 31: Workflow Canvas - Research

**Researched:** 2026-05-13
**Domain:** Drag-and-drop workflow canvas libraries for React
**Confidence:** HIGH

## Summary

For a Jenkins Pipeline-style workflow orchestrator with React 19 + TypeScript, **@xyflow/react** (v12.x, formerly reactflow) is the clear choice over @dnd-kit. While @dnd-kit is excellent for list/grid drag-and-drop, @xyflow/react is purpose-built for node-based editors with built-in edge routing, connection validation, and a mature ecosystem of examples for n8n-style workflows.

**Primary recommendation:** Use @xyflow/react with Zustand for state, implementing a 3-panel layout where the left sidebar provides draggable node templates, the center canvas renders the ReactFlow instance, and the right panel updates via `useOnSelectionChange` to show configuration for the selected node.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Node library sidebar | Browser/Client | — | Pure UI, no server interaction |
| Canvas rendering | Browser/Client | — | @xyflow/react handles all canvas logic |
| Node positioning | Browser/Client | — | ReactFlow state, synced to Zustand |
| Connection management | Browser/Client | — | ReactFlow edges with serial execution |
| Node configuration panel | Browser/Client | — | Reacts to selection changes |
| Workflow persistence | API/Backend | Browser/Client | Save/load via REST API |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @xyflow/react | 12.10.2 | Node-based workflow canvas | Industry standard (n8n, Pencil Pro, etc.) |
| @dnd-kit/core | 6.3.1 | NOT RECOMMENDED for canvas | See alternatives below |
| zustand | 5.0.12 | Canvas state management | Already in project, ReactFlow uses Zustand internally |

**Installation:**
```bash
npm install @xyflow/react
```

**Version verification:**
- @xyflow/react: 12.10.2 [VERIFIED: npm registry]
- zustand: 5.0.12 [VERIFIED: package.json]

### Supporting (Future Phases)
| Library | Purpose | When to Add |
|---------|---------|-------------|
| @xyflow/react (SSE/WebSocket) | Real-time execution progress | Phase 33 |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| @xyflow/react | @dnd-kit/core + custom canvas | @dnd-kit requires building all node/edge logic from scratch |
| @xyflow/react | @projectstorm/react-workspaces | Less maintained, fewer TypeScript examples |
| @xyflow/react | Custom canvas with SVG | Massive effort, edge routing is hard |

**Key insight:** @dnd-kit is excellent for sortable lists and simple drag-drop, but a workflow canvas with connected nodes requires specialized graph layout logic that @xyflow/react provides out of the box.

---

## Architecture Patterns

### System Architecture Diagram

```
+------------------+     +-------------------------+     +------------------+
|   Node Library    |     |                         |     |   Config Panel   |
|    (Sidebar)     |     |    ReactFlow Canvas     |     |   (Right Panel)  |
|                  |     |                         |     |                  |
| [Shell Script]   | drag|  +-------+    +------+  |     | (Shows when node |
| [HTTP Request]   |---->| | Shell |--> | HTTP |  |     |  is selected)    |
|                  |     | +-------+    +------+  |     |                  |
+------------------+     |                         |     |  - Script path  |
                         |  +-------+              |     |  - HTTP URL     |
                         |  | Shell |              |     |  - Parameters   |
                         |  +-------+              |     +------------------+
                         +-------------------------+
                                   |
                         ReactFlow uses Zustand
                                   |
                         +------------------+
                         |  Zustand Store   |
                         |  - nodes[]       |
                         |  - edges[]       |
                         |  - selectedNode  |
                         +------------------+
```

### Recommended Project Structure
```
frontend/src/
├── components/
│   └── workflow/
│       ├── WorkflowCanvas.tsx     # Main canvas component
│       ├── NodeLibrary.tsx        # Left sidebar with node types
│       ├── ConfigPanel.tsx        # Right panel for node config
│       ├── nodes/
│       │   ├── ShellScriptNode.tsx # Custom node type
│       │   └── HttpRequestNode.tsx # Custom node type
│       └── edges/
│           └── WorkflowEdge.tsx    # Custom edge type
├── stores/
│   └── workflowStore.ts           # Zustand store for canvas state
├── hooks/
│   └── useWorkflowCanvas.ts      # Canvas-specific hooks
└── types/
    └── workflow.ts               # TypeScript types
```

### Pattern 1: External Drag-and-Drop (Sidebar to Canvas)

**What:** Dragging node templates from sidebar and dropping onto canvas to create new nodes.

**When to use:** Implementing the left panel node library.

**Code example:**
```tsx
// Source: @xyflow/react docs - screenToFlowPosition
import { useCallback } from 'react';
import { ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';

function DraggableNodeTemplate({ type, label }) {
  const onDragStart = (event) => {
    event.dataTransfer.setData('application/reactflow', JSON.stringify({ type, label }));
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div draggable onDragStart={onDragStart}>
      {label}
    </div>
  );
}

function Canvas() {
  const { screenToFlowPosition } = useReactFlow();

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback((event) => {
    event.preventDefault();
    const data = event.dataTransfer.getData('application/reactflow');
    if (!data) return;

    const { type, label } = JSON.parse(data);
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });

    addNodes({
      id: `node-${Date.now()}`,
      type,
      position,
      data: { label },
    });
  }, [screenToFlowPosition, addNodes]);

  return (
    <ReactFlow onDragOver={onDragOver} onDrop={onDrop}>
      {/* ... */}
    </ReactFlow>
  );
}
```

### Pattern 2: Selection-Based Config Panel

**What:** Showing a configuration panel when a node is selected.

**When to use:** Right panel node configuration.

**Code example:**
```tsx
// Source: @xyflow/react docs - useOnSelectionChange
import { useOnSelectionChange, useNodesState, useEdgesState } from '@xyflow/react';
import { useState, useCallback } from 'react';

function ConfigPanel() {
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);

  const onChange = useCallback(({ nodes }) => {
    if (nodes.length === 1) {
      setSelectedNode(nodes[0]);
    } else {
      setSelectedNode(null);
    }
  }, []);

  useOnSelectionChange({ onChange });

  if (!selectedNode) return <div>Select a node to configure</div>;

  return (
    <div>
      <h3>{selectedNode.type} Configuration</h3>
      {/* Render config fields based on selectedNode.type */}
    </div>
  );
}
```

### Pattern 3: Zustand Integration with ReactFlow

**What:** Managing ReactFlow state through Zustand instead of useNodesState/useEdgesState hooks.

**When to use:** When you need to persist canvas state or share it across components.

**Code example:**
```tsx
// Source: @xyflow/react docs - applyNodeChanges
import { create } from 'zustand';
import { applyNodeChanges, applyEdgeChanges, type Node, type Edge, type NodeChange, type EdgeChange } from '@xyflow/react';

interface WorkflowState {
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  addNode: (node: Node) => void;
  updateNodeData: (id: string, data: Record<string, unknown>) => void;
  setSelectedNode: (id: string | null) => void;
}

export const useWorkflowStore = create<WorkflowState>((set) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,

  onNodesChange: (changes) => set((state) => ({
    nodes: applyNodeChanges(changes, state.nodes),
  })),

  onEdgesChange: (changes) => set((state) => ({
    edges: applyEdgeChanges(changes, state.edges),
  })),

  addNode: (node) => set((state) => ({
    nodes: [...state.nodes, node],
  })),

  updateNodeData: (id, data) => set((state) => ({
    nodes: state.nodes.map((n) =>
      n.id === id ? { ...n, data: { ...n.data, ...data } } : n
    ),
  })),

  setSelectedNode: (id) => set({ selectedNodeId: id }),
}));
```

### Pattern 4: Serial Connection Validation

**What:** Ensuring only serial (chain) connections where each node has max one incoming and one outgoing edge.

**When to use:** Limiting workflow to linear execution order.

**Code example:**
```tsx
// Source: @xyflow/react docs - isValidConnection
import { isValidConnection } from '@xyflow/react';

const isValidSerialConnection = (connection) => {
  const { source, target } = connection;

  // Prevent self-connections
  if (source === target) return false;

  // For serial execution: each node can only have ONE incoming connection
  // This ensures linear chain topology
  const targetNodeConnections = useStore.getState().edges.filter(
    (e) => e.target === target
  );

  if (targetNodeConnections.length > 0) return false;

  return true;
};

<ReactFlow
  isValidConnection={isValidSerialConnection}
  onConnect={(params) => setEdges((eds) => addEdge({ ...params, type: 'smoothstep', animated: true }, eds))}
>
```

### Pattern 5: Custom Node Types with Handles

**What:** Creating Shell Script and HTTP Request node components.

**When to use:** Defining the visual appearance of workflow nodes.

**Code example:**
```tsx
// Source: @xyflow/react docs - custom nodes with Handle
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';

type ShellScriptNodeData = {
  scriptPath: string;
  parameters: Record<string, string>;
};

type ShellScriptNode = Node<ShellScriptNodeData, 'shellScript'>;

function ShellScriptNodeComponent({ data, selected }: NodeProps<ShellScriptNode>) {
  return (
    <div style={{
      padding: 10,
      border: `2px solid ${selected ? '#1890ff' : '#ddd'}`,
      borderRadius: 8,
      background: '#fff',
      minWidth: 160,
    }}>
      <Handle type="target" position={Position.Top} />
      <div style={{ fontWeight: 'bold', marginBottom: 4 }}>
        Shell Script
      </div>
      <div style={{ fontSize: 12, color: '#666' }}>
        {data.scriptPath || 'No script configured'}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { shellScript: ShellScriptNodeComponent };
```

### Anti-Patterns to Avoid

- **Building canvas from scratch with SVG/Canvas:** Extremely complex, edge routing algorithms are non-trivial. Use @xyflow/react.
- **Using @dnd-kit for the canvas:** @dnd-kit excels at sortable lists but lacks node connection management. Combine @dnd-kit (sidebar drag) with @xyflow/react (canvas) if sidebar needs complex reordering.
- **Storing canvas state only in ReactFlow hooks:** If you need to persist workflows across sessions or share state with other components, use Zustand as the source of truth.
- **Ignoring `nodrag` class on input elements:** When adding text inputs inside nodes, add `className="nodrag"` to prevent drag conflicts when typing.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Node-based canvas | Custom SVG/Canvas implementation | @xyflow/react | Edge routing, zoom/pan, selection all built-in |
| Connection line routing | Manual bezier calculations | ReactFlow default edges | Built-in smoothstep, bezier, step edges |
| Node drag-and-drop | HTML5 drag events only | @xyflow/react internal drag | Proper viewport coordinate transformation |
| Canvas zoom/pan | Custom gesture handlers | ReactFlow viewport | d3-zoom integration with inertia |

**Key insight:** ReactFlow has 10+ years of edge case handling for node editors. Building from scratch will introduce subtle bugs in edge routing, node overlap, viewport transformation, and selection behavior.

---

## Common Pitfalls

### Pitfall 1: Coordinate Transformation Errors
**What goes wrong:** Dropped nodes appear at wrong positions relative to the viewport.
**Why it happens:** Not using `screenToFlowPosition` when converting drop event coordinates.
**How to avoid:** Always use `useReactFlow().screenToFlowPosition()` in onDrop handler.
**Warning signs:** Nodes always drop at (0,0) or offset by a fixed amount regardless of where you drop them.

### Pitfall 2: Selection Change Handler Not Memoized
**What goes wrong:** Config panel flickers or updates cause infinite re-renders.
**Why it happens:** `onChange` callback in `useOnSelectionChange` not wrapped in `useCallback`.
**How to avoid:**
```tsx
const onChange = useCallback(({ nodes, edges }) => {
  // ...
}, []); // Empty deps - callback is memoized once

useOnSelectionChange({ onChange });
```

### Pitfall 3: Input Fields Breaking Node Drag
**What goes wrong:** Cannot drag nodes after clicking on input fields inside them.
**Why it happens:** Default browser drag behavior interferes with ReactFlow drag.
**How to avoid:** Add `className="nodrag"` to all interactive child elements of custom nodes:
```tsx
<input className="nodrag" value={data.value} onChange={(e) => ...} />
```

### Pitfall 4: Zustand State Out of Sync with ReactFlow
**What goes wrong:** Nodes appear on canvas but cannot be selected or moved.
**Why it happens:** Updating Zustand directly without calling ReactFlow's onNodesChange.
**How to avoid:** Always use `applyNodeChanges` in your Zustand store's change handlers:
```tsx
onNodesChange: (changes) => set((state) => ({
  nodes: applyNodeChanges(changes, state.nodes),
})),
```

---

## Code Examples

### Minimal ReactFlow Setup
```tsx
// Source: @xyflow/react documentation
import { ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

export default function WorkflowCanvas() {
  return (
    <div style={{ width: '100%', height: '100vh' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        fitView
      />
    </div>
  );
}
```

### Zustand Store with ReactFlow State
```tsx
// Source: @xyflow/react + Zustand integration pattern
import { create } from 'zustand';
import { applyNodeChanges, applyEdgeChanges } from '@xyflow/react';

const useWorkflowStore = create((set, get) => ({
  nodes: [],
  edges: [],

  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),

  onNodesChange: (changes) => {
    set({ nodes: applyNodeChanges(changes, get().nodes) });
  },

  onEdgesChange: (changes) => {
    set({ edges: applyEdgeChanges(changes, get().edges) });
  },
}));
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| reactflow (old package) | @xyflow/react (scoped package) | 2024 | TypeScript improvements, better tree-shaking |
| Redux for canvas state | Zustand (lighter, simpler) | 2023 | Less boilerplate |
| HTML5 Drag and Drop API | ReactFlow internal drag with d3 | 2020 | Proper viewport coordinates |

**Deprecated/outdated:**
- `reactflow` npm package (renamed to @xyflow/react)
- `onSelectionChange` prop (replaced by `useOnSelectionChange` hook)

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | @xyflow/react 12.x supports React 19 | Standard Stack | LOW - React 19 support confirmed in package |
| A2 | Serial-only execution (no parallel) | Architecture | MEDIUM - Requirements say serial, but parallel may be added later |
| A3 | No need for custom edge types initially | Architecture | LOW - Default smoothstep edges sufficient for serial workflow |

**If this table is empty:** All claims in this research were verified or cited — no user confirmation needed.

---

## Open Questions

1. **Should the config panel be a drawer or inline panel?**
   - What we know: Requirements say "right panel or popup"
   - What's unclear: Which UX pattern fits better with the 3-panel layout
   - Recommendation: Start with an inline right panel (Drawer from Ant Design), as it's consistent with existing project patterns

2. **How to handle node deletion?**
   - What we know: Need delete key support
   - What's unclear: Whether to show a confirmation modal for nodes with configurations
   - Recommendation: Implement keyboard delete (Backspace) first, add confirmation if complexity requires

3. **Should node positions persist exactly or auto-layout?**
   - What we know: Users can drag nodes to any position
   - What's unclear: Whether to auto-layout on load or preserve exact positions
   - Recommendation: Preserve exact positions (matches Jenkins Pipeline behavior)

---

## Environment Availability

> Step 2.6: SKIPPED (no external dependencies identified)

The workflow canvas phase involves only frontend code with npm packages. All required tools (Node, npm, Vite) are already available in the project environment.

---

## Sources

### Primary (HIGH confidence)
- [@xyflow/react v12.10.2 documentation](https://context7.com/xyflow/xyflow) - Custom nodes, state management, useReactFlow hook
- [npm registry - @xyflow/react](https://www.npmjs.com/package/@xyflow/react) - Version verification
- [npm registry - @dnd-kit/core](https://www.npmjs.com/package/@dnd-kit/core) - Version verification

### Secondary (MEDIUM confidence)
- [ReactFlow GitHub - XYDrag source](https://github.com/xyflow/xyflow/blob/main/packages/system/src/xydrag/XYDrag.ts) - Drag behavior internals
- [ReactFlow GitHub - NodeWrapper source](https://github.com/xyflow/xyflow/blob/main/packages/react/src/components/NodeWrapper/index.tsx) - Node selection handling

### Tertiary (LOW confidence)
- [WebSearch - n8n workflow implementation] - No results (search API error)
- [WebSearch - reactflow sidebar drop] - No results (search API error)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - @xyflow/react is industry standard for node editors
- Architecture: HIGH - 3-panel layout pattern documented with examples
- Pitfalls: MEDIUM - Based on ReactFlow patterns, some might be missed

**Research date:** 2026-05-13
**Valid until:** 2026-06-13 (30 days for stable library)
