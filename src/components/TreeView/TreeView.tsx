import {
    KeyboardEvent as ReactKeyboardEvent,
    ReactElement,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState
} from "react";
import { useTreeEngine } from "../../hooks/useTreeEngine";
import { TreeNode } from "../../core/types/TreeNode";
import { TreeNodeRow } from "./TreeNodeRow";
import { TreeViewProps } from "./TreeView.types";

import "./TreeView.css";

export function TreeView<TMetadata, TSource>({
    engine,
    className,
    style,
    onNodeClick,
    onNodeDoubleClick,
    onNodeSelect,
    onNodeExpand,
    onNodeCollapse
}: TreeViewProps<TMetadata, TSource>): ReactElement {
    const state = useTreeEngine(engine);
    const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
    const rowRefs = useRef(new Map<string, HTMLDivElement>());
    const visibleNodes = useMemo(
        () =>
            engine.getVisibleNodes().map(node => {
                const expanded = state.expandedNodeIds.has(node.id);
                const selected = state.selectedNodeIds.has(node.id);
                return expanded === node.expanded && selected === node.selected
                    ? node
                    : { ...node, expanded, selected };
            }),
        [engine, state]
    );

    useLayoutEffect(() => {
        const selectedNodeIds = engine.getState().selectedNodeIds;
        if (selectedNodeIds.size <= 1) {
            return;
        }

        const firstSelectedNode = engine.getSelectedNodes()[0];
        selectedNodeIds.forEach(nodeId => {
            if (nodeId !== firstSelectedNode?.id) {
                engine.deselectNode(nodeId);
            }
        });
    }, [engine]);

    const visibleNodeById = useMemo(() => new Map(visibleNodes.map(node => [node.id, node])), [visibleNodes]);
    const containerClassName = ["advanced-tree-view", className].filter(Boolean).join(" ");
    const rootNodes = visibleNodes.filter(node => node.parentId === null);
    const effectiveFocusedNodeId = useMemo(() => {
        if (focusedNodeId !== null && visibleNodeById.has(focusedNodeId)) {
            return focusedNodeId;
        }

        let currentNode: TreeNode<TMetadata, TSource> | undefined =
            focusedNodeId === null ? undefined : engine.getNode(focusedNodeId);
        while (currentNode !== undefined && !visibleNodeById.has(currentNode.id)) {
            currentNode = currentNode.parentId === null ? undefined : engine.getNode(currentNode.parentId);
        }
        return currentNode?.id ?? visibleNodes[0]?.id ?? null;
    }, [engine, focusedNodeId, visibleNodeById, visibleNodes]);

    const focusNode = useCallback((nodeId: string): void => {
        setFocusedNodeId(nodeId);
        rowRefs.current.get(nodeId)?.focus();
    }, []);

    useEffect(() => {
        if (focusedNodeId !== null && effectiveFocusedNodeId !== null && focusedNodeId !== effectiveFocusedNodeId) {
            rowRefs.current.get(effectiveFocusedNodeId)?.focus();
        }
    }, [effectiveFocusedNodeId, focusedNodeId]);

    const selectNode = useCallback(
        (nodeId: string): void => {
            const node = engine.getNode(nodeId);
            if (node === undefined || node.disabled) {
                return;
            }

            const selectedNodeIds = engine.getState().selectedNodeIds;
            if (selectedNodeIds.size === 1 && selectedNodeIds.has(nodeId)) {
                return;
            }

            engine.clearSelection();
            engine.selectNode(nodeId);
            const selectedNode = engine.getNode(nodeId);
            if (selectedNode !== undefined) {
                onNodeSelect?.(selectedNode);
            }
        },
        [engine, onNodeSelect]
    );

    const expandNode = useCallback(
        (nodeId: string): void => {
            const node = engine.getNode(nodeId);
            if (node === undefined || node.disabled || !node.expandable || node.expanded) {
                return;
            }

            engine.expandNode(nodeId);
            const expandedNode = engine.getNode(nodeId);
            if (expandedNode !== undefined && expandedNode.expanded) {
                onNodeExpand?.(expandedNode);
            }
        },
        [engine, onNodeExpand]
    );

    const collapseNode = useCallback(
        (nodeId: string): void => {
            const node = engine.getNode(nodeId);
            if (node === undefined || !node.expandable || !node.expanded) {
                return;
            }

            engine.collapseNode(nodeId);
            const collapsedNode = engine.getNode(nodeId);
            if (collapsedNode !== undefined && !collapsedNode.expanded) {
                onNodeCollapse?.(collapsedNode);
            }
        },
        [engine, onNodeCollapse]
    );

    const toggleNode = useCallback(
        (nodeId: string): void => {
            if (engine.isExpanded(nodeId)) {
                collapseNode(nodeId);
            } else {
                expandNode(nodeId);
            }
        },
        [collapseNode, engine, expandNode]
    );

    const handleKeyDown = useCallback(
        (event: ReactKeyboardEvent<HTMLDivElement>): void => {
            const currentNode =
                (event.currentTarget.dataset.treeNodeId === undefined
                    ? undefined
                    : visibleNodeById.get(event.currentTarget.dataset.treeNodeId)) ??
                (effectiveFocusedNodeId === null ? undefined : visibleNodeById.get(effectiveFocusedNodeId)) ??
                visibleNodes[0];
            const currentIndex =
                currentNode === undefined ? -1 : visibleNodes.findIndex(node => node.id === currentNode.id);

            switch (event.key) {
                case "ArrowDown":
                    event.preventDefault();
                    if (currentIndex >= 0 && currentIndex < visibleNodes.length - 1) {
                        focusNode(visibleNodes[currentIndex + 1].id);
                    }
                    break;
                case "ArrowUp":
                    event.preventDefault();
                    if (currentIndex > 0) {
                        focusNode(visibleNodes[currentIndex - 1].id);
                    }
                    break;
                case "ArrowRight":
                    event.preventDefault();
                    if (currentNode === undefined) {
                        break;
                    }
                    if (currentNode.expandable && !currentNode.expanded) {
                        expandNode(currentNode.id);
                    } else if (currentNode.expanded && currentNode.children.length > 0) {
                        focusNode(currentNode.children[0].id);
                    }
                    break;
                case "ArrowLeft":
                    event.preventDefault();
                    if (currentNode === undefined) {
                        break;
                    }
                    if (currentNode.expandable && currentNode.expanded) {
                        collapseNode(currentNode.id);
                        focusNode(currentNode.id);
                    } else if (currentNode.parentId !== null && visibleNodeById.has(currentNode.parentId)) {
                        focusNode(currentNode.parentId);
                    }
                    break;
                case "Home":
                    event.preventDefault();
                    if (visibleNodes.length > 0) {
                        focusNode(visibleNodes[0].id);
                    }
                    break;
                case "End":
                    event.preventDefault();
                    if (visibleNodes.length > 0) {
                        focusNode(visibleNodes[visibleNodes.length - 1].id);
                    }
                    break;
                case "Enter":
                case " ":
                    event.preventDefault();
                    if (currentNode !== undefined) {
                        selectNode(currentNode.id);
                    }
                    break;
                default:
                    break;
            }
        },
        [collapseNode, effectiveFocusedNodeId, expandNode, focusNode, selectNode, visibleNodeById, visibleNodes]
    );

    if (rootNodes.length === 0) {
        return (
            <div className={containerClassName} style={style}>
                <div className="advanced-tree-view__empty" role="status">
                    No tree items to display.
                </div>
            </div>
        );
    }

    const siblingPositions = new Map<string, { position: number; setSize: number }>();
    rootNodes.forEach((node, index) => {
        siblingPositions.set(node.id, { position: index + 1, setSize: rootNodes.length });
    });
    visibleNodes.forEach(parent => {
        parent.children.forEach((node, index) => {
            siblingPositions.set(node.id, { position: index + 1, setSize: parent.children.length });
        });
    });

    return (
        <div className={containerClassName} style={style}>
            <div className="advanced-tree-view__tree" role="tree" aria-label="Tree view" aria-multiselectable="false">
                {visibleNodes.map(node => (
                    <TreeNodeRow
                        key={node.id}
                        node={node}
                        onFocus={() => setFocusedNodeId(node.id)}
                        onKeyDown={handleKeyDown}
                        onRowClick={() => {
                            focusNode(node.id);
                            onNodeClick?.(engine.getNode(node.id) ?? node);
                            selectNode(node.id);
                        }}
                        onRowDoubleClick={() => onNodeDoubleClick?.(engine.getNode(node.id) ?? node)}
                        onToggle={() => toggleNode(node.id)}
                        positionInSet={siblingPositions.get(node.id)?.position ?? 1}
                        rowRef={element => {
                            if (element === null) {
                                rowRefs.current.delete(node.id);
                            } else {
                                rowRefs.current.set(node.id, element);
                            }
                        }}
                        selected={state.selectedNodeIds.has(node.id)}
                        setSize={siblingPositions.get(node.id)?.setSize ?? 1}
                        tabIndex={effectiveFocusedNodeId === node.id ? 0 : -1}
                    />
                ))}
            </div>
        </div>
    );
}
