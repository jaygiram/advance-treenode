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
import type { CellPresentation } from "./columnPresentation";

export type TreeIconKind = "folder" | "file" | "expanded" | "collapsed";
export type TreeIconPlacement = "left" | "right" | "none";
export type TreeSelectionMode = "single" | "multiple";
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

export interface TreeGridColumn<TMetadata = unknown, TSource = unknown> {
    id: string;
    title: string;
    width: number;
    minWidth?: number;
    align?: "start" | "center" | "end";
    textWrapping?: TreeTextWrapping;
    /** Share the remaining horizontal space instead of using a fixed width. `width` then acts as the minimum. */
    flexible?: boolean;
    /** Plain-text value, used for the cell title and accessible name. */
    getValue: (node: TreeNode<TMetadata, TSource>) => string;
    /** Optional display value for formatting while getValue remains the source text used by existing callers. */
    formatValue?: (node: TreeNode<TMetadata, TSource>) => string;
    getCellPresentation?: (node: TreeNode<TMetadata, TSource>) => CellPresentation | undefined;
    /** Optional custom cell content. When set, it replaces the text from `getValue`. */
    renderCell?: (node: TreeNode<TMetadata, TSource>) => ReactNode;
}

export interface TreeViewProps<TMetadata = unknown, TSource = unknown> {
    engine: TreeEngine<TMetadata, TSource>;
    className?: string;
    layout?: "tree" | "grid";
    columns?: ReadonlyArray<TreeGridColumn<TMetadata, TSource>>;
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
    selectionMode?: TreeSelectionMode;
    allowDeselection?: boolean;
    renderNodeHeader?: (node: TreeNode<TMetadata, TSource>) => ReactNode;
    renderExpandedContent?: (node: TreeNode<TMetadata, TSource>) => ReactNode;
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
    setSize: number;
    tabIndex: number;
    searchQuery?: string;
}
