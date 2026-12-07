import {
    KeyboardEvent as ReactKeyboardEvent,
    CSSProperties,
    ReactElement,
    MouseEvent as ReactMouseEvent,
    ReactNode,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState
} from "react";
import { useTreeEngine } from "../../hooks/useTreeEngine";
import { TreeNode } from "../../core/types/TreeNode";
import { TreeGridRow } from "./TreeGridRow";
import { TreeNodeRow } from "./TreeNodeRow";
import { TreeGridColumn, TreeViewProps } from "./TreeView.types";

import "./TreeView.css";
import "./TreeGrid.css";

type TreeGridStyle = CSSProperties & { "--advanced-tree-grid-columns": string };

export function TreeView<TMetadata, TSource>({
    engine,
    className,
    style,
    layout = "tree",
    columns,
    hierarchyColumnTitle,
    openNodeWhen = "icon",
    renderNodeHeader,
    renderExpandedContent,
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
    const gridColumns: ReadonlyArray<TreeGridColumn<TMetadata, TSource>> = columns ?? [];
    const gridTemplateColumns = [
        "minmax(260px, 320px)",
        ...gridColumns.map(column => {
            const width = Math.max(1, column.width);
            const minWidth = Math.min(width, Math.max(1, column.minWidth ?? Math.min(width, 96)));
            return column.flexible === true ? `minmax(${width}px, 1fr)` : `minmax(${minWidth}px, ${width}px)`;
        })
    ].join(" ");
    const gridStyle: TreeGridStyle = { "--advanced-tree-grid-columns": gridTemplateColumns };
    const renderGrid = (body: ReactNode): ReactElement => (
        <div className={["advanced-tree__grid", className].filter(Boolean).join(" ")} style={style}>
            <div
                className="advanced-tree__viewport"
                role="treegrid"
                aria-label="Tree grid"
                aria-multiselectable="false"
            >
                <div className="advanced-tree__content" style={gridStyle}>
                    <div className="advanced-tree__header-group" role="rowgroup">
                        <div className="advanced-tree__header-row" role="row">
                            <div
                                className="advanced-tree__header-cell advanced-tree__hierarchy-header"
                                role="columnheader"
                                aria-colindex={1}
                            >
                                {hierarchyColumnTitle ?? "Tree / Level"}
                            </div>
                            {gridColumns.map((column, index) => (
                                <div
                                    key={column.id}
                                    className={`advanced-tree__header-cell advanced-tree__header-cell--${
                                        column.align ?? "start"
                                    }`}
                                    role="columnheader"
                                    aria-colindex={index + 2}
                                    title={column.title}
                                >
                                    {column.title}
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="advanced-tree__body" role="rowgroup">
                        {body}
                    </div>
                </div>
            </div>
        </div>
    );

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

    const handleNodeClick = useCallback(
        (event: ReactMouseEvent<HTMLDivElement>, node: TreeNode<TMetadata, TSource>): void => {
            if (isInteractiveWidgetTarget(event)) {
                return;
            }

            focusNode(node.id);
            onNodeClick?.(engine.getNode(node.id) ?? node);
            selectNode(node.id);
            if (openNodeWhen === "header" && isNodeHeaderTarget(event, layout)) {
                toggleNode(node.id);
            }
        },
        [engine, focusNode, layout, onNodeClick, openNodeWhen, selectNode, toggleNode]
    );

    const handleNodeDoubleClick = useCallback(
        (event: ReactMouseEvent<HTMLDivElement>, node: TreeNode<TMetadata, TSource>): void => {
            if (!isInteractiveWidgetTarget(event)) {
                onNodeDoubleClick?.(engine.getNode(node.id) ?? node);
            }
        },
        [engine, onNodeDoubleClick]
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
                        if (openNodeWhen === "header") {
                            toggleNode(currentNode.id);
                        }
                    }
                    break;
                default:
                    break;
            }
        },
        [
            collapseNode,
            effectiveFocusedNodeId,
            expandNode,
            focusNode,
            openNodeWhen,
            selectNode,
            toggleNode,
            visibleNodeById,
            visibleNodes
        ]
    );

    if (rootNodes.length === 0) {
        if (layout === "grid") {
            return renderGrid(
                <div className="advanced-tree__empty" role="status">
                    No tree items to display.
                </div>
            );
        }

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

    if (layout === "grid") {
        return renderGrid(
            visibleNodes.map(node => (
                <TreeGridRow
                    key={node.id}
                    node={node}
                    columns={gridColumns}
                    headerContent={renderNodeHeader?.(node)}
                    expandedContent={node.expanded ? renderExpandedContent?.(node) : undefined}
                    onFocus={() => setFocusedNodeId(node.id)}
                    onKeyDown={handleKeyDown}
                    onRowClick={event => handleNodeClick(event, node)}
                    onRowDoubleClick={event => handleNodeDoubleClick(event, node)}
                    onToggle={() => toggleNode(node.id)}
                    rowRef={element => {
                        if (element === null) {
                            rowRefs.current.delete(node.id);
                        } else {
                            rowRefs.current.set(node.id, element);
                        }
                    }}
                    selected={state.selectedNodeIds.has(node.id)}
                    tabIndex={effectiveFocusedNodeId === node.id ? 0 : -1}
                />
            ))
        );
    }

    return (
        <div className={containerClassName} style={style}>
            <div className="advanced-tree-view__tree" role="tree" aria-label="Tree view" aria-multiselectable="false">
                {visibleNodes.map(node => (
                    <TreeNodeRow
                        key={node.id}
                        node={node}
                        headerContent={renderNodeHeader?.(node)}
                        expandedContent={node.expanded ? renderExpandedContent?.(node) : undefined}
                        onFocus={() => setFocusedNodeId(node.id)}
                        onKeyDown={handleKeyDown}
                        onRowClick={event => handleNodeClick(event, node)}
                        onRowDoubleClick={event => handleNodeDoubleClick(event, node)}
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

function getEventTargetElement(event: ReactMouseEvent<HTMLDivElement>): Element | undefined {
    const ElementConstructor = event.currentTarget.ownerDocument.defaultView?.Element;
    return ElementConstructor !== undefined && event.target instanceof ElementConstructor ? event.target : undefined;
}

function isInteractiveWidgetTarget(event: ReactMouseEvent<HTMLDivElement>): boolean {
    const target = getEventTargetElement(event);
    return (
        target !== undefined &&
        target.closest(
            "button, a, input, select, textarea, [role='button'], [role='link'], [contenteditable='true']"
        ) !== null
    );
}

function isNodeHeaderTarget(event: ReactMouseEvent<HTMLDivElement>, layout: "tree" | "grid" | undefined): boolean {
    if (layout !== "grid") {
        return true;
    }

    const target = getEventTargetElement(event);
    return (
        target !== undefined &&
        target.closest(".advanced-tree__hierarchy-cell, [data-advanced-tree-node-header]") !== null
    );
}
