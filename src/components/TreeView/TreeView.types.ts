import {
    CSSProperties,
    FocusEventHandler,
    KeyboardEventHandler,
    MouseEventHandler,
    ReactNode,
    RefCallback
} from "react";
import { TreeEngine } from "../../core/engine/TreeEngine";
import { TreeNode } from "../../core/types/TreeNode";
import type { WebIcon } from "mendix";

export type TreeIconKind = "folder" | "file" | "expanded" | "collapsed";
export type TreeIconPlacement = "left" | "right" | "none";
export type TreeSelectionMode = "single" | "multiple";

export interface TreeSelectionChange<TMetadata = unknown, TSource = unknown> {
    /** The complete selection that results from this interaction. */
    nodeIds: string[];
    /** The node whose selected state changed. */
    node: TreeNode<TMetadata, TSource>;
    type: "select" | "deselect";
}

export interface TreeCheckedChange<TMetadata = unknown, TSource = unknown> {
    nodeIds: string[];
    node: TreeNode<TMetadata, TSource>;
    checked: boolean;
}
export type TreeTextWrapping = "wrap" | "noWrap";

export interface TreeIconOptions {
    showIcons: boolean;
    placement: TreeIconPlacement;
    parentIcon?: WebIcon;
    leafIcon?: WebIcon;
    expandedIcon?: WebIcon;
    collapsedIcon?: WebIcon;
}

export type TreeNodeEventCallback<TMetadata = unknown, TSource = unknown> = (
    node: TreeNode<TMetadata, TSource>
) => void;

export interface TreeGridLabel {
    id: string;
    caption: string;
    width: number;
    flexible: boolean;
    hasContent?: boolean;
}

export interface TreeViewProps<TMetadata = unknown, TSource = unknown> {
    engine: TreeEngine<TMetadata, TSource>;
    className?: string;
    layout?: "tree" | "grid";
    labels?: readonly TreeGridLabel[];
    hierarchyColumnTitle?: string;
    hierarchyTextWrapping?: TreeTextWrapping;
    openNodeWhen?: "header" | "icon";
    animate?: boolean;
    showIcons?: boolean;
    iconPlacement?: TreeIconPlacement;
    parentNodeIcon?: WebIcon;
    leafNodeIcon?: WebIcon;
    expandedIcon?: WebIcon;
    collapsedIcon?: WebIcon;
    iconSize?: number;
    iconColor?: string;
    iconSpacing?: number;
    showToolbar?: boolean;
    showSearch?: boolean;
    showExpandAll?: boolean;
    showCollapseAll?: boolean;
    searchPlaceholder?: string;
    /** Which side of the toolbar Expand All / Collapse All are anchored to, even once the toolbar wraps
     *  onto a second line. Defaults to "right". */
    toolbarActionsPosition?: "left" | "right";
    selectionMode?: TreeSelectionMode;
    allowDeselection?: boolean;
    /** When provided, the tree is controlled: these node ids are the selection, the engine's own selection
     *  state is ignored for display and clicks only report the requested change via onSelectionChange. */
    selectedNodeIds?: ReadonlySet<string>;
onSelectionChange?: (change: TreeSelectionChange<TMetadata, TSource>) => void;
showCheckboxes?: boolean;
checkedNodeIds?: ReadonlySet<string>;
onCheckedChange?: (change: TreeCheckedChange<TMetadata, TSource>) => void;
    enableHierarchyColumnResize?: boolean;
    hierarchyColumnDefaultWidth?: number;
    hierarchyColumnMinWidth?: number;
    hierarchyColumnMaxWidth?: number;
    persistHierarchyColumnWidth?: boolean;
    hierarchyColumnStorageKey?: string;
    renderNodeHeader?: (node: TreeNode<TMetadata, TSource>) => ReactNode;
    renderLabelContent?: (label: TreeGridLabel, node: TreeNode<TMetadata, TSource>) => ReactNode;
    renderExpandedContent?: (node: TreeNode<TMetadata, TSource>) => ReactNode;
    renderHierarchyLevel?: (node: TreeNode<TMetadata, TSource>) => ReactNode;
    onNodeClick?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeCollapse?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeDoubleClick?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeExpand?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeSelect?: TreeNodeEventCallback<TMetadata, TSource>;
    style?: CSSProperties;
}

export interface TreeNodeRowProps<TMetadata = unknown, TSource = unknown> {
    node: TreeNode<TMetadata, TSource>;
    headerContent?: ReactNode;
    expandedContent?: ReactNode;
    onFocus: FocusEventHandler<HTMLDivElement>;
    onKeyDown: KeyboardEventHandler<HTMLDivElement>;
    onRowClick: MouseEventHandler<HTMLDivElement>;
    onRowDoubleClick: MouseEventHandler<HTMLDivElement>;
    onToggle: () => void;
    collapsing?: boolean;
    icons: TreeIconOptions;
    isParent: boolean;
    positionInSet: number;
    rowRef: RefCallback<HTMLDivElement>;
    selected?: boolean;
    showCheckbox?: boolean;
    setSize: number;
    tabIndex: number;
    searchQuery?: string;
}
