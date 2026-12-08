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
type TreeViewStyle = CSSProperties & {
    "--advanced-tree-node-icon-size": string;
    "--advanced-tree-icon-spacing": string;
    "--advanced-tree-icon-color"?: string;
};

export function TreeView<TMetadata, TSource>({
    engine,
    className,
    style,
    layout = "tree",
    columns,
    hierarchyColumnTitle,
    openNodeWhen = "icon",
    animate = false,
    showIcons = true,
    iconPlacement = "left",
    parentNodeIcon,
    leafNodeIcon,
    expandedIcon,
    collapsedIcon,
    iconSize = 16,
    iconColor,
    iconSpacing = 6,
    showToolbar = true,
    showSearch = true,
    showExpandAll = true,
    showCollapseAll = true,
    searchPlaceholder = "Search nodes...",
    selectionMode = "single",
    allowDeselection = false,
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
    const [collapsingNodeIds, setCollapsingNodeIds] = useState<ReadonlySet<string>>(() => new Set());
    const rowRefs = useRef(new Map<string, HTMLDivElement>());
    const collapseTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
    const collapseNodeGroups = useRef(new Map<string, ReadonlySet<string>>());
    const collapseAllTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const query = state.searchQuery.trim();
    const filteredNodes = useMemo(
        () => (query ? filterTree(engine.getRootNodes(), query, columns ?? []) : null),
        [columns, engine, query]
    );
    const visibleNodes = useMemo(
        () =>
            (filteredNodes ?? engine.getVisibleNodes()).map(node => {
                const expanded = state.expandedNodeIds.has(node.id);
                const selected = state.selectedNodeIds.has(node.id);
                if (query !== "") {
                    return { ...node, expanded: node.children.length > 0 || expanded, selected };
                }
                return expanded === node.expanded && selected === node.selected
                    ? node
                    : { ...node, expanded, selected };
            }),
        [engine, filteredNodes, query, state]
    );

    useLayoutEffect(() => {
        if (selectionMode === "multiple") {
            return;
        }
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
    }, [engine, selectionMode]);

    const visibleNodeById = useMemo(() => new Map(visibleNodes.map(node => [node.id, node])), [visibleNodes]);
    const syncCollapsingNodeIds = useCallback((): void => {
        const ids = new Set<string>();
        collapseNodeGroups.current.forEach(group => group.forEach(id => ids.add(id)));
        setCollapsingNodeIds(ids);
    }, []);
    const cancelPendingCollapses = useCallback((): void => {
        collapseTimers.current.forEach(timer => clearTimeout(timer));
        collapseTimers.current.clear();
        collapseNodeGroups.current.clear();
        if (collapseAllTimer.current !== null) {
            clearTimeout(collapseAllTimer.current);
            collapseAllTimer.current = null;
        }
        setCollapsingNodeIds(current => (current.size === 0 ? current : new Set()));
    }, []);

    useEffect(
        () => () => {
            collapseTimers.current.forEach(timer => clearTimeout(timer));
            collapseTimers.current.clear();
            collapseNodeGroups.current.clear();
            if (collapseAllTimer.current !== null) {
                clearTimeout(collapseAllTimer.current);
            }
        },
        []
    );
    const containerClassName = ["advanced-tree-view", animate && "advanced-tree-view--animated", className]
        .filter(Boolean)
        .join(" ");
    const effectiveOpenNodeWhen = !showIcons || iconPlacement === "none" ? "header" : openNodeWhen;
    const iconOptions = useMemo(
        () => ({
            showIcons,
            placement: iconPlacement,
            parentIcon: parentNodeIcon,
            leafIcon: leafNodeIcon,
            expandedIcon,
            collapsedIcon
        }),
        [collapsedIcon, expandedIcon, iconPlacement, leafNodeIcon, parentNodeIcon, showIcons]
    );
    const normalizedIconSize = normalizeIconPixels(iconSize, 16, 8, 48);
    const normalizedIconSpacing = normalizeIconPixels(iconSpacing, 6, 0, 24);
    const treeViewStyle: TreeViewStyle = {
        ...style,
        "--advanced-tree-node-icon-size": `${normalizedIconSize}px`,
        "--advanced-tree-icon-spacing": `${normalizedIconSpacing}px`,
        ...(iconColor === undefined || iconColor.trim() === "" ? {} : { "--advanced-tree-icon-color": iconColor })
    };
    const gridColumns: ReadonlyArray<TreeGridColumn<TMetadata, TSource>> = columns ?? [];
    const gridTemplateColumns = [
        "minmax(260px, 320px)",
        ...gridColumns.map(column => {
            const width = Math.max(1, column.width);
            return column.flexible === true ? `minmax(${width}px, 1fr)` : `${width}px`;
        })
    ].join(" ");
    const gridStyle: TreeGridStyle = { "--advanced-tree-grid-columns": gridTemplateColumns };
    const renderGrid = (body: ReactNode): ReactElement => (
        <div
            className={["advanced-tree__grid", animate && "advanced-tree__grid--animated", className]
                .filter(Boolean)
                .join(" ")}
            style={treeViewStyle}
        >
            {showToolbar && (showSearch || showExpandAll || showCollapseAll) && (
                <div className="advanced-tree__toolbar" role="toolbar" aria-label="Tree controls">
                    {showSearch && (
                        <label className="advanced-tree__search">
                            <span aria-hidden="true">⌕</span>
                            <input
                                type="search"
                                aria-label="Search tree nodes"
                                placeholder={searchPlaceholder}
                                value={state.searchQuery}
                                onChange={event => engine.setSearchQuery(event.currentTarget.value)}
                            />
                            {state.searchQuery && (
                                <button
                                    type="button"
                                    aria-label="Clear search"
                                    onClick={() => engine.setSearchQuery("")}
                                >
                                    ×
                                </button>
                            )}
                        </label>
                    )}
                    {showExpandAll && (
                        <button type="button" onClick={expandAll} disabled={!engine.canExpandAll()}>
                            Expand all
                        </button>
                    )}
                    {showCollapseAll && (
                        <button type="button" onClick={collapseAll} disabled={!engine.canCollapseAll()}>
                            Collapse all
                        </button>
                    )}
                </div>
            )}
            <div
                className="advanced-tree__viewport"
                role="treegrid"
                aria-label="Tree grid"
                aria-multiselectable={selectionMode === "multiple"}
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
                        {visibleNodes.length === 0 && query ? (
                            <div className="advanced-tree__empty" role="status">
                                No matching tree items.
                            </div>
                        ) : (
                            body
                        )}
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
            const isSelected = selectedNodeIds.has(nodeId);
            if (isSelected && !allowDeselection) {
                return;
            }

            if (isSelected) {
                engine.deselectNode(nodeId);
                onNodeSelect?.(node);
                return;
            }

            if (selectionMode === "single") {
                engine.clearSelection();
            }
            engine.selectNode(nodeId);
            onNodeSelect?.(engine.getNode(nodeId) ?? node);
        },
        [allowDeselection, engine, onNodeSelect, selectionMode]
    );

    const expandNode = useCallback(
        (nodeId: string): void => {
            const node = engine.getNode(nodeId);
            if (node === undefined || node.disabled || !node.expandable || node.expanded) {
                return;
            }

            cancelPendingCollapses();
            engine.expandNode(nodeId);
            const expandedNode = engine.getNode(nodeId);
            if (expandedNode !== undefined && expandedNode.expanded) {
                onNodeExpand?.(expandedNode);
            }
        },
        [cancelPendingCollapses, engine, onNodeExpand]
    );

    const collapseNode = useCallback(
        (nodeId: string): void => {
            const node = engine.getNode(nodeId);
            if (node === undefined || !node.expandable || !node.expanded) {
                return;
            }

            const existingTimer = collapseTimers.current.get(nodeId);
            if (existingTimer !== undefined) {
                clearTimeout(existingTimer);
                collapseTimers.current.delete(nodeId);
                collapseNodeGroups.current.delete(nodeId);
                syncCollapsingNodeIds();
                return;
            }

            const prefersReducedMotion =
                typeof window !== "undefined" &&
                typeof window.matchMedia === "function" &&
                window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            if (animate && !prefersReducedMotion) {
                const descendants = engine
                    .getDescendants(nodeId)
                    .filter(descendant => visibleNodeById.has(descendant.id))
                    .map(descendant => descendant.id);
                if (descendants.length > 0) {
                    collapseNodeGroups.current.set(nodeId, new Set(descendants));
                    syncCollapsingNodeIds();
                    const timer = setTimeout(() => {
                        collapseTimers.current.delete(nodeId);
                        collapseNodeGroups.current.delete(nodeId);
                        syncCollapsingNodeIds();
                        engine.collapseNode(nodeId);
                        const collapsedNode = engine.getNode(nodeId);
                        if (collapsedNode !== undefined && !collapsedNode.expanded) {
                            onNodeCollapse?.(collapsedNode);
                        }
                    }, 160);
                    collapseTimers.current.set(nodeId, timer);
                    return;
                }
            }

            engine.collapseNode(nodeId);
            const collapsedNode = engine.getNode(nodeId);
            if (collapsedNode !== undefined && !collapsedNode.expanded) {
                onNodeCollapse?.(collapsedNode);
            }
        },
        [animate, engine, onNodeCollapse, syncCollapsingNodeIds, visibleNodeById]
    );

    const expandAll = useCallback((): void => {
        cancelPendingCollapses();
        const previous = engine.getState().expandedNodeIds;
        engine.expandAll();
        forEachTreeNode(engine.getRootNodes(), node => {
            if (!previous.has(node.id) && engine.isExpanded(node.id)) {
                onNodeExpand?.(node);
            }
        });
    }, [cancelPendingCollapses, engine, onNodeExpand]);

    const collapseAll = useCallback((): void => {
        cancelPendingCollapses();
        const previous = Array.from(engine.getState().expandedNodeIds);
        const notifyCollapsed = (): void => {
            previous.forEach(nodeId => {
                const node = engine.getNode(nodeId);
                if (node !== undefined && !engine.isExpanded(nodeId)) {
                    onNodeCollapse?.(node);
                }
            });
        };
        const prefersReducedMotion =
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!animate || prefersReducedMotion || engine.getState().expandedNodeIds.size === 0) {
            engine.collapseAll();
            notifyCollapsed();
            return;
        }

        const descendants = visibleNodes.filter(node => node.parentId !== null).map(node => node.id);
        setCollapsingNodeIds(new Set(descendants));
        collapseAllTimer.current = setTimeout(() => {
            collapseAllTimer.current = null;
            setCollapsingNodeIds(new Set());
            engine.collapseAll();
            notifyCollapsed();
        }, 160);
    }, [animate, cancelPendingCollapses, engine, onNodeCollapse, visibleNodes]);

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
            if (effectiveOpenNodeWhen === "header" && isNodeHeaderTarget(event, layout)) {
                toggleNode(node.id);
            }
        },
        [effectiveOpenNodeWhen, engine, focusNode, layout, onNodeClick, selectNode, toggleNode]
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
                        if (effectiveOpenNodeWhen === "header") {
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
            effectiveOpenNodeWhen,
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
                    {query ? "No matching tree items." : "No tree items to display."}
                </div>
            );
        }

        return (
            <div className={containerClassName} style={treeViewStyle}>
                <div className="advanced-tree-view__empty" role="status">
                    {query ? "No matching tree items." : "No tree items to display."}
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
                    searchQuery={query}
                    headerContent={renderNodeHeader?.(node)}
                    expandedContent={node.expanded ? renderExpandedContent?.(node) : undefined}
                    onFocus={() => setFocusedNodeId(node.id)}
                    onKeyDown={handleKeyDown}
                    onRowClick={event => handleNodeClick(event, node)}
                    onRowDoubleClick={event => handleNodeDoubleClick(event, node)}
                    onToggle={() => toggleNode(node.id)}
                    collapsing={collapsingNodeIds.has(node.id)}
                    icons={iconOptions}
                    isParent={engine.hasChildren(node.id)}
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
        <div className={containerClassName} style={treeViewStyle}>
            {showToolbar && (showSearch || showExpandAll || showCollapseAll) && (
                <div className="advanced-tree-view__toolbar" role="toolbar" aria-label="Tree controls">
                    {showSearch && (
                        <label className="advanced-tree__search">
                            <span aria-hidden="true">⌕</span>
                            <input
                                type="search"
                                aria-label="Search tree nodes"
                                placeholder={searchPlaceholder}
                                value={state.searchQuery}
                                onChange={event => engine.setSearchQuery(event.currentTarget.value)}
                            />
                            {state.searchQuery && (
                                <button
                                    type="button"
                                    aria-label="Clear search"
                                    onClick={() => engine.setSearchQuery("")}
                                >
                                    ×
                                </button>
                            )}
                        </label>
                    )}
                    {showExpandAll && (
                        <button type="button" onClick={expandAll} disabled={!engine.canExpandAll()}>
                            Expand all
                        </button>
                    )}
                    {showCollapseAll && (
                        <button type="button" onClick={collapseAll} disabled={!engine.canCollapseAll()}>
                            Collapse all
                        </button>
                    )}
                </div>
            )}
            <div
                className="advanced-tree-view__tree"
                role="tree"
                aria-label="Tree view"
                aria-multiselectable={selectionMode === "multiple"}
            >
                {visibleNodes.length === 0 && query ? (
                    <div className="advanced-tree-view__empty" role="status">
                        No matching tree items.
                    </div>
                ) : (
                    visibleNodes.map(node => (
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
                            collapsing={collapsingNodeIds.has(node.id)}
                            icons={iconOptions}
                            isParent={engine.hasChildren(node.id)}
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
                    ))
                )}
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

function normalizeIconPixels(value: number, fallback: number, min: number, max: number): number {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback;
}

function forEachTreeNode<TMetadata, TSource>(
    roots: ReadonlyArray<TreeNode<TMetadata, TSource>>,
    callback: (node: TreeNode<TMetadata, TSource>) => void
): void {
    const pending = roots.slice().reverse();
    while (pending.length > 0) {
        const node = pending.pop();
        if (node === undefined) {
            continue;
        }
        callback(node);
        for (let index = node.children.length - 1; index >= 0; index--) {
            pending.push(node.children[index]);
        }
    }
}

function filterTree<TMetadata, TSource>(
    roots: ReadonlyArray<TreeNode<TMetadata, TSource>>,
    query: string,
    columns: ReadonlyArray<TreeGridColumn<TMetadata, TSource>>
): Array<TreeNode<TMetadata, TSource>> {
    const normalized = query.toLocaleLowerCase();
    const ordered: Array<TreeNode<TMetadata, TSource>> = [];
    const pending = roots.slice().reverse();
    while (pending.length) {
        const node = pending.pop()!;
        ordered.push(node);
        for (let i = node.children.length - 1; i >= 0; i--) {
            pending.push(node.children[i]);
        }
    }
    const included = new Set<string>();
    const copies = new Map<string, TreeNode<TMetadata, TSource>>();
    for (let i = ordered.length - 1; i >= 0; i--) {
        const node = ordered[i];
        const ownMatch =
            node.label.toLocaleLowerCase().includes(normalized) ||
            columns.some(column => {
                const rawText = column.getValue(node).toLocaleLowerCase();
                const formattedText = column.formatValue?.(node).toLocaleLowerCase();
                return rawText.includes(normalized) || formattedText?.includes(normalized) === true;
            });
        const childIds = node.children.filter(child => included.has(child.id)).map(child => child.id);
        if (!ownMatch && childIds.length === 0) {
            continue;
        }
        included.add(node.id);
        copies.set(node.id, { ...node, children: [], expanded: childIds.length > 0 });
    }
    for (const node of ordered) {
        const copy = copies.get(node.id);
        if (copy) {
            copy.children = node.children.flatMap(child => {
                const childCopy = copies.get(child.id);
                return childCopy ? [childCopy] : [];
            });
        }
    }
    return ordered.flatMap(node => {
        const copy = copies.get(node.id);
        return copy ? [copy] : [];
    });
}
