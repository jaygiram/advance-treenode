import {
    KeyboardEvent as ReactKeyboardEvent,
    CSSProperties,
    ReactElement,
    MouseEvent as ReactMouseEvent,
    ReactNode,
    UIEvent as ReactUIEvent,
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
import { TreeHeightMode, TreeViewProps } from "./TreeView.types";

import "./TreeView.css";
import "./TreeGrid.css";

type TreeGridStyle = CSSProperties & { "--advanced-tree-grid-columns": string };
function resolveHeightVariables(mode: TreeHeightMode, height: string | undefined): Record<string, string> {
    switch (mode) {
        case "auto":
            return { "--advanced-tree-grid-max-height": "none", "--advanced-tree-max-height": "none" };
        case "fixed":
            return height === undefined
                ? {}
                : {
                      "--advanced-tree-grid-height": height,
                      "--advanced-tree-height": height,
                      "--advanced-tree-grid-max-height": "none",
                      "--advanced-tree-max-height": "none"
                  };
        case "fill":
            return {
                "--advanced-tree-height": "100%",
                "--advanced-tree-grid-max-height": "none",
                "--advanced-tree-max-height": "none"
            };
        default:
            return height === undefined
                ? {}
                : { "--advanced-tree-grid-max-height": height, "--advanced-tree-max-height": height };
    }
}

type TreeViewStyle = CSSProperties & {
    "--advanced-tree-node-icon-size": string;
    "--advanced-tree-icon-spacing": string;
    "--advanced-tree-icon-color"?: string;
};

const GRID_VIRTUALIZATION_THRESHOLD = 300;
const GRID_VIRTUALIZATION_OVERSCAN = 8;
const DEFAULT_GRID_ROW_HEIGHT = 36;
const DEFAULT_GRID_VIEWPORT_HEIGHT = 544;

export function TreeView<TMetadata, TSource>({
    engine,
    className,
    style,
    layout = "tree",
    labels = [],
    hierarchyColumnTitle,
    hierarchyTextWrapping = "wrap",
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
    toolbarActionsPosition = "right",
    toolbarTitle,
    heightMode = "maxHeight",
    height,
    selectionMode = "single",
    allowDeselection = false,
    selectedNodeIds: controlledSelectedNodeIds,
    onSelectionChange,
    showCheckboxes = true,
    getCheckboxState,
    onCheckboxFocus,
    onCheckboxBlur,
    checkedNodeIds: controlledCheckedNodeIds,
    onCheckedChange,
    enableHierarchyColumnResize = true,
    hierarchyColumnDefaultWidth = 280,
    hierarchyColumnMinWidth = 180,
    hierarchyColumnMaxWidth = 600,
    persistHierarchyColumnWidth = true,
    hierarchyColumnStorageKey,
    renderNodeHeader,
    renderLabelContent,
    renderExpandedContent,
    renderHierarchyLevel,
    onNodeClick,
    onNodeDoubleClick,
    onNodeSelect,
    onNodeExpand,
    onNodeCollapse
}: TreeViewProps<TMetadata, TSource>): ReactElement {
    const state = useTreeEngine(engine);
    const isSelectionControlled = controlledSelectedNodeIds !== undefined;
    // Selection we asked the owner for but whose prop has not arrived yet. Rapid clicks build on it instead of on
    // the stale prop, so two quick clicks cannot overwrite each other.
    const requestedSelection = useRef<{ base: ReadonlySet<string>; ids: ReadonlySet<string> } | null>(null);
    const effectiveSelectedNodeIds = controlledSelectedNodeIds ?? state.selectedNodeIds;
    const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
    const [collapsingNodeIds, setCollapsingNodeIds] = useState<ReadonlySet<string>>(() => new Set());
    const [uncontrolledCheckedNodeIds, setUncontrolledCheckedNodeIds] = useState<ReadonlySet<string>>(() => new Set());
    const requestedCheckedNodeIds = useRef<{ base: ReadonlySet<string>; ids: ReadonlySet<string> } | null>(null);
    const effectiveCheckedNodeIds = controlledCheckedNodeIds ?? uncontrolledCheckedNodeIds;
    const normalizedResizeBounds = useMemo(() => {
        const fallbackDefault = 280;
        const fallbackMin = 180;
        const fallbackMax = 600;
        const min = Number.isFinite(hierarchyColumnMinWidth)
            ? Math.max(1, Math.floor(hierarchyColumnMinWidth))
            : fallbackMin;
        const maxCandidate = Number.isFinite(hierarchyColumnMaxWidth)
            ? Math.max(min, Math.floor(hierarchyColumnMaxWidth))
            : Math.max(min, fallbackMax);
        const max = Math.max(min, maxCandidate);
        const defaultWidth = Number.isFinite(hierarchyColumnDefaultWidth)
            ? Math.floor(hierarchyColumnDefaultWidth)
            : fallbackDefault;
        return {
            min,
            max,
            defaultWidth: Math.min(max, Math.max(min, defaultWidth))
        };
    }, [hierarchyColumnDefaultWidth, hierarchyColumnMaxWidth, hierarchyColumnMinWidth]);
    const [hierarchyColumnWidth, setHierarchyColumnWidth] = useState(() =>
        readPersistedHierarchyWidth(
            persistHierarchyColumnWidth ? hierarchyColumnStorageKey : undefined,
            normalizedResizeBounds.defaultWidth,
            normalizedResizeBounds.min,
            normalizedResizeBounds.max
        )
    );
    const hierarchyWidthRef = useRef(hierarchyColumnWidth);
    const activeResizeCleanup = useRef<(() => void) | null>(null);

    useEffect(() => {
        hierarchyWidthRef.current = hierarchyColumnWidth;
    }, [hierarchyColumnWidth]);
    const rowRefs = useRef(new Map<string, HTMLDivElement>());
    const pendingFocusedNodeId = useRef<string | null>(null);
    const viewportRef = useRef<HTMLDivElement>(null);
    const [viewportMetrics, setViewportMetrics] = useState({ scrollTop: 0, height: DEFAULT_GRID_VIEWPORT_HEIGHT });
    const [virtualRowHeight, setVirtualRowHeight] = useState(DEFAULT_GRID_ROW_HEIGHT);
    const collapseTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
    const collapseNodeGroups = useRef(new Map<string, ReadonlySet<string>>());
    const collapseAllTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const query = state.searchQuery.trim();
    const filteredNodes = useMemo(() => (query ? filterTree(engine.getRootNodes(), query) : null), [engine, query]);
    const visibleNodes = useMemo(
        () =>
            (filteredNodes ?? engine.getVisibleNodes()).map(node => {
                const expanded = state.expandedNodeIds.has(node.id);
                const selected = effectiveSelectedNodeIds.has(node.id);
                if (query !== "") {
                    return { ...node, expanded: node.children.length > 0 || expanded, selected };
                }
                return expanded === node.expanded && selected === node.selected
                    ? node
                    : { ...node, expanded, selected };
            }),
        [effectiveSelectedNodeIds, engine, filteredNodes, query, state]
    );

    useLayoutEffect(() => {
        if (selectionMode === "multiple" || isSelectionControlled) {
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
    }, [engine, isSelectionControlled, selectionMode]);

    const visibleNodeById = useMemo(() => new Map(visibleNodes.map(node => [node.id, node])), [visibleNodes]);
    const visibleIndexById = useMemo(
        () => new Map(visibleNodes.map((node, index) => [node.id, index])),
        [visibleNodes]
    );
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
    const hasLabelContent = labels.some(label => label.hasContent);
    const treeViewStyle: TreeViewStyle = {
        ...style,
        "--advanced-tree-node-icon-size": `${normalizedIconSize}px`,
        "--advanced-tree-icon-spacing": `${normalizedIconSpacing}px`,
        ...(iconColor === undefined || iconColor.trim() === "" ? {} : { "--advanced-tree-icon-color": iconColor }),
        ...resolveHeightVariables(heightMode, height)
    };
    const toolbarTitleText = toolbarTitle?.trim() ?? "";
    const hasToolbar = showToolbar && (toolbarTitleText !== "" || showSearch || showExpandAll || showCollapseAll);
    // Custom node headers and expanded widgets may have variable heights, so keep those layouts fully rendered.
    const virtualizeRows =
        layout === "grid" &&
        // Fit content shows every row, so there is nothing to window.
        heightMode !== "auto" &&
        visibleNodes.length > GRID_VIRTUALIZATION_THRESHOLD &&
        !animate &&
        normalizedIconSize <= 36 &&
        renderNodeHeader === undefined &&
        renderExpandedContent === undefined &&
        !hasLabelContent;
    const canUseFixedHeightVirtualization = hierarchyTextWrapping === "noWrap";
    const useVirtualRows = virtualizeRows && canUseFixedHeightVirtualization;
    const virtualScrollTop = useVirtualRows
        ? Math.min(
              viewportMetrics.scrollTop,
              Math.max(0, visibleNodes.length * virtualRowHeight - viewportMetrics.height)
          )
        : 0;
    const virtualStartIndex = useVirtualRows
        ? Math.max(0, Math.floor(virtualScrollTop / virtualRowHeight) - GRID_VIRTUALIZATION_OVERSCAN)
        : 0;
    const virtualEndIndex = useVirtualRows
        ? Math.min(
              visibleNodes.length,
              Math.ceil((virtualScrollTop + viewportMetrics.height) / virtualRowHeight) + GRID_VIRTUALIZATION_OVERSCAN
          )
        : visibleNodes.length;
    const renderedNodes = useMemo(
        () => visibleNodes.slice(virtualStartIndex, virtualEndIndex),
        [visibleNodes, virtualEndIndex, virtualStartIndex]
    );
    const handleViewportScroll = useCallback((event: ReactUIEvent<HTMLDivElement>): void => {
        const element = event.currentTarget;
        setViewportMetrics(current =>
            current.scrollTop === element.scrollTop && current.height === element.clientHeight
                ? current
                : { scrollTop: element.scrollTop, height: element.clientHeight || current.height }
        );
    }, []);

    useLayoutEffect(() => {
        if (!useVirtualRows) {
            return;
        }
        const viewport = viewportRef.current;
        if (viewport === null) {
            return;
        }
        const measure = (): void => {
            const row = viewport.querySelector<HTMLElement>(".advanced-tree__row");
            const measuredRowHeight = row?.getBoundingClientRect().height ?? 0;
            setVirtualRowHeight(current =>
                measuredRowHeight > 0 && Math.abs(current - measuredRowHeight) > 0.5 ? measuredRowHeight : current
            );
            setViewportMetrics(current => {
                const height = viewport.clientHeight || current.height;
                return height === current.height ? current : { ...current, height };
            });
        };
        measure();
        if (typeof ResizeObserver === "undefined") {
            return;
        }
        const observer = new ResizeObserver(measure);
        observer.observe(viewport);
        return () => observer.disconnect();
    }, [useVirtualRows]);

    useLayoutEffect(() => {
        const pendingNodeId = pendingFocusedNodeId.current;
        if (pendingNodeId !== null && renderedNodes.some(node => node.id === pendingNodeId)) {
            rowRefs.current.get(pendingNodeId)?.focus();
            pendingFocusedNodeId.current = null;
        }
    }, [renderedNodes]);

    const persistHierarchyWidth = useCallback(
        (width: number): void => {
            if (!persistHierarchyColumnWidth) {
                return;
            }
            writePersistedHierarchyWidth(hierarchyColumnStorageKey, width);
        },
        [hierarchyColumnStorageKey, persistHierarchyColumnWidth]
    );

    const startHierarchyResize = useCallback(
        (event: ReactMouseEvent<HTMLButtonElement>): void => {
            if (!enableHierarchyColumnResize) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const startX = event.clientX;
            const startWidth = hierarchyWidthRef.current;
            const ownerDocument = event.currentTarget.ownerDocument;
            const previousUserSelect = ownerDocument.body.style.userSelect;
            const previousCursor = ownerDocument.body.style.cursor;
            ownerDocument.body.style.userSelect = "none";
            ownerDocument.body.style.cursor = "col-resize";

            const handleMove = (moveEvent: PointerEvent): void => {
                const width = Math.min(
                    normalizedResizeBounds.max,
                    Math.max(normalizedResizeBounds.min, startWidth + moveEvent.clientX - startX)
                );
                hierarchyWidthRef.current = width;
                setHierarchyColumnWidth(width);
            };
            const handleEnd = (): void => {
                ownerDocument.body.style.userSelect = previousUserSelect;
                ownerDocument.body.style.cursor = previousCursor;
                ownerDocument.defaultView?.removeEventListener("pointermove", handleMove);
                ownerDocument.defaultView?.removeEventListener("pointerup", handleEnd);
                ownerDocument.defaultView?.removeEventListener("pointercancel", handleEnd);
                persistHierarchyWidth(hierarchyWidthRef.current);
                activeResizeCleanup.current = null;
            };

            activeResizeCleanup.current = () => {
                ownerDocument.body.style.userSelect = previousUserSelect;
                ownerDocument.body.style.cursor = previousCursor;
                ownerDocument.defaultView?.removeEventListener("pointermove", handleMove);
                ownerDocument.defaultView?.removeEventListener("pointerup", handleEnd);
                ownerDocument.defaultView?.removeEventListener("pointercancel", handleEnd);
            };
            ownerDocument.defaultView?.addEventListener("pointermove", handleMove);
            ownerDocument.defaultView?.addEventListener("pointerup", handleEnd);
            ownerDocument.defaultView?.addEventListener("pointercancel", handleEnd);
        },
        [enableHierarchyColumnResize, normalizedResizeBounds, persistHierarchyWidth]
    );

    useEffect(
        () => () => {
            activeResizeCleanup.current?.();
            activeResizeCleanup.current = null;
        },
        []
    );

    const handleHierarchyResizeKeyDown = useCallback(
        (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
            if (!enableHierarchyColumnResize) {
                return;
            }
            const step = event.shiftKey ? 20 : 10;
            let nextWidth = hierarchyWidthRef.current;
            if (event.key === "ArrowLeft") {
                nextWidth -= step;
            } else if (event.key === "ArrowRight") {
                nextWidth += step;
            } else if (event.key === "Home") {
                nextWidth = normalizedResizeBounds.min;
            } else if (event.key === "End") {
                nextWidth = normalizedResizeBounds.max;
            } else {
                return;
            }
            event.preventDefault();
            nextWidth = Math.min(normalizedResizeBounds.max, Math.max(normalizedResizeBounds.min, nextWidth));
            hierarchyWidthRef.current = nextWidth;
            setHierarchyColumnWidth(nextWidth);
            persistHierarchyWidth(nextWidth);
        },
        [enableHierarchyColumnResize, normalizedResizeBounds, persistHierarchyWidth]
    );

    const changeCheckedNode = useCallback(
        (nodeId: string, checked: boolean): void => {
            const node = engine.getNode(nodeId);
            if (node === undefined || node.disabled || getCheckboxState?.(node).editable === false) {
                return;
            }
            const pendingChecked = requestedCheckedNodeIds.current;
            const base =
                pendingChecked !== null &&
                controlledCheckedNodeIds !== undefined &&
                pendingChecked.base === controlledCheckedNodeIds
                    ? pendingChecked.ids
                    : controlledCheckedNodeIds ?? uncontrolledCheckedNodeIds;
            const nextIds = new Set(base);
            if (checked) {
                nextIds.add(nodeId);
            } else {
                nextIds.delete(nodeId);
            }
            if (controlledCheckedNodeIds !== undefined) {
                requestedCheckedNodeIds.current = { base: controlledCheckedNodeIds, ids: nextIds };
            } else {
                setUncontrolledCheckedNodeIds(nextIds);
            }
            onCheckedChange?.({ nodeIds: Array.from(nextIds), node, checked });
        },
        [controlledCheckedNodeIds, engine, getCheckboxState, onCheckedChange, uncontrolledCheckedNodeIds]
    );
    // Labels are independent tracks. With no labels, the hierarchy track fills the viewport. With labels,
    // it keeps a stable width while manual tracks remain fixed and Auto Fill tracks share the remainder.
    const customHeaderTrackCount = renderNodeHeader !== undefined && labels.length === 0 ? 1 : 0;
    const customHeaderSpan = renderNodeHeader === undefined ? 0 : Math.max(1, labels.length);
    const gridTemplateColumns = [
        `${hierarchyColumnWidth}px`,
        ...labels.map(label =>
            label.flexible
                ? `minmax(${Math.max(120, label.width)}px, 1fr)`
                : `${Math.min(1200, Math.max(40, Number.isFinite(label.width) ? label.width : 150))}px`
        ),
        ...(customHeaderTrackCount > 0 ? ["minmax(180px, 1fr)"] : [])
    ].join(" ");
    const gridStyle: TreeGridStyle = { "--advanced-tree-grid-columns": gridTemplateColumns };
    const renderGrid = (body: ReactNode): ReactElement => (
        <div
            className={[
                "advanced-tree__grid",
                animate && "advanced-tree__grid--animated",
                heightMode === "fill" && "advanced-tree__grid--fill",
                className
            ]
                .filter(Boolean)
                .join(" ")}
            style={treeViewStyle}
        >
            {hasToolbar && (
                <div className="advanced-tree__toolbar" role="toolbar" aria-label="Tree controls">
                    {toolbarTitleText !== "" && (
                        <div className="advanced-tree__toolbar-title" title={toolbarTitleText}>
                            {toolbarTitleText}
                        </div>
                    )}
                    {toolbarActionsPosition === "left" && (
                        <div className="advanced-tree__toolbar-actions">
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
                    {toolbarActionsPosition === "right" && (
                        <div className="advanced-tree__toolbar-actions">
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
                </div>
            )}
            <div
                ref={viewportRef}
                className="advanced-tree__viewport"
                role="treegrid"
                aria-label="Tree grid"
                aria-multiselectable={selectionMode === "multiple"}
                aria-rowcount={visibleNodes.length + 1}
                onScroll={handleViewportScroll}
            >
                <div
                    className={`advanced-tree__content${
                        labels.length === 0 && customHeaderTrackCount === 0
                            ? " advanced-tree__content--single-column"
                            : ""
                    }`}
                    style={gridStyle}
                >
                    <div className="advanced-tree__header-group" role="rowgroup">
                        <div className="advanced-tree__header-row" role="row" aria-rowindex={1}>
                            <div
                                className="advanced-tree__header-cell advanced-tree__hierarchy-header"
                                role="columnheader"
                                aria-colindex={1}
                            >
                                <span>{hierarchyColumnTitle?.trim() || "Level"}</span>
                                {enableHierarchyColumnResize && (
                                    <button
                                        type="button"
                                        className="advanced-tree__hierarchy-resize"
                                        role="separator"
                                        aria-label="Resize hierarchy column"
                                        aria-orientation="vertical"
                                        aria-valuemin={normalizedResizeBounds.min}
                                        aria-valuemax={normalizedResizeBounds.max}
                                        aria-valuenow={hierarchyColumnWidth}
                                        tabIndex={0}
                                        onMouseDown={startHierarchyResize}
                                        onKeyDown={handleHierarchyResizeKeyDown}
                                        onDoubleClick={event => event.stopPropagation()}
                                    />
                                )}
                            </div>
                            {labels.map((label, index) => (
                                <div
                                    key={label.id}
                                    className="advanced-tree__header-cell advanced-tree__label-header"
                                    role="columnheader"
                                    aria-colindex={index + 2}
                                    title={label.caption}
                                    style={{ gridColumn: `${index + 2}` }}
                                >
                                    {label.caption}
                                </div>
                            ))}
                            {customHeaderTrackCount > 0 && (
                                <div className="advanced-tree__header-cell" aria-hidden="true" />
                            )}
                        </div>
                    </div>
                    <div
                        className={`advanced-tree__body${useVirtualRows ? " advanced-tree__body--virtual" : ""}`}
                        role="rowgroup"
                        style={useVirtualRows ? { height: visibleNodes.length * virtualRowHeight } : undefined}
                    >
                        {visibleNodes.length === 0 && query ? (
                            <div className="advanced-tree__empty" role="status">
                                No matching tree items.
                            </div>
                        ) : (
                            <>
                                {useVirtualRows && (
                                    <div
                                        className="advanced-tree__virtual-spacer"
                                        aria-hidden="true"
                                        style={{ height: visibleNodes.length * virtualRowHeight }}
                                    />
                                )}
                                {body}
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );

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

    const focusNode = useCallback(
        (nodeId: string): void => {
            setFocusedNodeId(nodeId);
            const row = rowRefs.current.get(nodeId);
            if (row !== undefined) {
                pendingFocusedNodeId.current = null;
                row.focus();
                return;
            }
            const index = visibleIndexById.get(nodeId);
            const viewport = viewportRef.current;
            if (useVirtualRows && index !== undefined && viewport !== null) {
                pendingFocusedNodeId.current = nodeId;
                const nextTop = Math.max(
                    0,
                    index * virtualRowHeight - Math.max(0, viewport.clientHeight - virtualRowHeight)
                );
                viewport.scrollTop = nextTop;
                setViewportMetrics(current => ({ ...current, scrollTop: nextTop }));
            }
        },
        [useVirtualRows, virtualRowHeight, visibleIndexById]
    );

    useEffect(() => {
        if (focusedNodeId !== null && effectiveFocusedNodeId !== null && focusedNodeId !== effectiveFocusedNodeId) {
            rowRefs.current.get(effectiveFocusedNodeId)?.focus();
        }
    }, [effectiveFocusedNodeId, focusedNodeId]);

    const selectNode = useCallback(
        (nodeId: string, options: { toggle?: boolean } = {}): void => {
            const node = engine.getNode(nodeId);
            if (node === undefined || node.disabled) {
                return;
            }

            const pendingRequest = requestedSelection.current;
            const currentIds =
                controlledSelectedNodeIds === undefined
                    ? engine.getState().selectedNodeIds
                    : pendingRequest !== null && pendingRequest.base === controlledSelectedNodeIds
                    ? pendingRequest.ids
                    : controlledSelectedNodeIds;
            const isSelected = currentIds.has(nodeId);
            if (isSelected && !allowDeselection && options.toggle !== true) {
                return;
            }

            const nextIds = new Set(isSelected || selectionMode === "multiple" ? currentIds : []);
            if (isSelected) {
                nextIds.delete(nodeId);
            } else {
                nextIds.add(nodeId);
            }
            const type = isSelected ? "deselect" : "select";

            if (controlledSelectedNodeIds !== undefined) {
                // Controlled: the owner (Mendix selection) applies the change; we never mutate our own copy.
                requestedSelection.current = { base: controlledSelectedNodeIds, ids: nextIds };
                onSelectionChange?.({ nodeIds: Array.from(nextIds), node, type });
                return;
            }

            if (selectionMode === "single" && !isSelected) {
                engine.clearSelection();
            }
            if (isSelected) {
                engine.deselectNode(nodeId);
            } else {
                engine.selectNode(nodeId);
            }
            const updatedNode = engine.getNode(nodeId) ?? node;
            onSelectionChange?.({ nodeIds: Array.from(nextIds), node: updatedNode, type });
            onNodeSelect?.(updatedNode);
        },
        [allowDeselection, controlledSelectedNodeIds, engine, onNodeSelect, onSelectionChange, selectionMode]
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
            if (previous.length === 0 || onNodeCollapse === undefined) {
                return;
            }
            const nodesById = new Map<string, TreeNode<TMetadata, TSource>>();
            forEachTreeNode(engine.getRootNodes(), node => nodesById.set(node.id, node));
            previous.forEach(nodeId => {
                const node = nodesById.get(nodeId);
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

            // The 2nd click of a double-click must not toggle selection/expansion a second time.
            const isRepeatedClick = event.detail > 1;
            focusNode(node.id);
            onNodeClick?.(engine.getNode(node.id) ?? node);
            if (isRepeatedClick) {
                return;
            }
            selectNode(node.id, { toggle: event.ctrlKey || event.metaKey });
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
            const currentIndex = currentNode === undefined ? -1 : visibleIndexById.get(currentNode.id) ?? -1;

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
            visibleIndexById,
            visibleNodeById,
            visibleNodes
        ]
    );

    if (visibleNodes.length === 0) {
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
    if (layout !== "grid") {
        const rootNodes = visibleNodes.filter(node => node.parentId === null);
        rootNodes.forEach((node, index) => {
            siblingPositions.set(node.id, { position: index + 1, setSize: rootNodes.length });
        });
        visibleNodes.forEach(parent => {
            parent.children.forEach((node, index) => {
                siblingPositions.set(node.id, { position: index + 1, setSize: parent.children.length });
            });
        });
    }

    if (layout === "grid") {
        return renderGrid(
            renderedNodes.map((node, renderedIndex) => {
                const index = virtualStartIndex + renderedIndex;
                return (
                    <TreeGridRow
                        key={node.id}
                        node={node}
                        labelCount={labels.length}
                        labels={labels}
                        renderLabelContent={renderLabelContent}
                        legacyHeaderMode={renderNodeHeader !== undefined && !hasLabelContent}
                        customHeaderTrackCount={customHeaderTrackCount}
                        customHeaderSpan={customHeaderSpan}
                        hierarchyWrapping={hierarchyTextWrapping}
                        searchQuery={query}
                        rowStyle={
                            useVirtualRows
                                ? { top: index * virtualRowHeight, height: virtualRowHeight, minHeight: 0 }
                                : undefined
                        }
                        ariaRowIndex={index + 2}
                        headerContent={renderNodeHeader?.(node)}
                        hierarchyLevelContent={renderHierarchyLevel?.(node)}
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
                        selected={effectiveSelectedNodeIds.has(node.id)}
                        showCheckbox={showCheckboxes}
                        checkboxState={getCheckboxState?.(node)}
                        onCheckboxFocus={() => onCheckboxFocus?.(node)}
                        onCheckboxBlur={() => onCheckboxBlur?.(node)}
                        checked={effectiveCheckedNodeIds.has(node.id)}
                        onCheckedChange={checked => changeCheckedNode(node.id, checked)}
                        tabIndex={effectiveFocusedNodeId === node.id ? 0 : -1}
                    />
                );
            })
        );
    }

    return (
        <div className={containerClassName} style={treeViewStyle}>
            {hasToolbar && (
                <div className="advanced-tree-view__toolbar" role="toolbar" aria-label="Tree controls">
                    {toolbarTitleText !== "" && (
                        <div className="advanced-tree__toolbar-title" title={toolbarTitleText}>
                            {toolbarTitleText}
                        </div>
                    )}
                    {toolbarActionsPosition === "left" && (
                        <div className="advanced-tree__toolbar-actions">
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
                    {toolbarActionsPosition === "right" && (
                        <div className="advanced-tree__toolbar-actions">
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
                            selected={effectiveSelectedNodeIds.has(node.id)}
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
            // Native controls keep their own click. A div/span with role="button" is how Mendix renders a container
            // with an On click action; it is part of the row, so the click still selects the row (and the container's
            // own action still runs, because the event keeps bubbling).
            "button, a, input, select, textarea, [role='link'], [contenteditable='true'], .advanced-tree-ignore-click"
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

function readPersistedHierarchyWidth(
    storageKey: string | undefined,
    defaultWidth: number,
    minWidth: number,
    maxWidth: number
): number {
    if (storageKey === undefined || typeof window === "undefined") {
        return defaultWidth;
    }
    try {
        const rawWidth = window.localStorage?.getItem(storageKey);
        if (rawWidth === null) {
            return defaultWidth;
        }
        const width = Number(rawWidth);
        if (!Number.isFinite(width)) {
            return defaultWidth;
        }
        return Math.min(maxWidth, Math.max(minWidth, Math.floor(width)));
    } catch {
        return defaultWidth;
    }
}

function writePersistedHierarchyWidth(storageKey: string | undefined, width: number): void {
    if (storageKey === undefined || typeof window === "undefined") {
        return;
    }
    try {
        window.localStorage?.setItem(storageKey, String(Math.floor(width)));
    } catch {
        // Storage can be unavailable in privacy modes or unsupported browser environments.
    }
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
    query: string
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
        const ownMatch = node.label.toLocaleLowerCase().includes(normalized);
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
