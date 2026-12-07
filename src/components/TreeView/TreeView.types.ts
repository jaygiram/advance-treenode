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
    getValue: (node: TreeNode<TMetadata, TSource>) => string;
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
