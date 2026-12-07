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

export type TreeNodeEventCallback<TMetadata = unknown, TSource = unknown> = (
    node: TreeNode<TMetadata, TSource>
) => void;

export interface TreeGridColumn<TMetadata = unknown, TSource = unknown> {
    id: string;
    title: string;
    width: number;
    minWidth?: number;
    align?: "start" | "center" | "end";
    /** Share the remaining horizontal space instead of using a fixed width. `width` then acts as the minimum. */
    flexible?: boolean;
    /** Plain-text value, used for the cell title and accessible name. */
    getValue: (node: TreeNode<TMetadata, TSource>) => string;
    /** Optional custom cell content. When set, it replaces the text from `getValue`. */
    renderCell?: (node: TreeNode<TMetadata, TSource>) => ReactNode;
}

export interface TreeViewProps<TMetadata = unknown, TSource = unknown> {
    engine: TreeEngine<TMetadata, TSource>;
    className?: string;
    layout?: "tree" | "grid";
    columns?: ReadonlyArray<TreeGridColumn<TMetadata, TSource>>;
    hierarchyColumnTitle?: string;
    openNodeWhen?: "header" | "icon";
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
    positionInSet: number;
    rowRef: RefCallback<HTMLDivElement>;
    selected?: boolean;
    setSize: number;
    tabIndex: number;
}
