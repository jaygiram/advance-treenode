import { CSSProperties, FocusEventHandler, KeyboardEventHandler, RefCallback } from "react";
import { TreeEngine } from "../../core/engine/TreeEngine";
import { TreeNode } from "../../core/types/TreeNode";

export type TreeNodeEventCallback<TMetadata = unknown, TSource = unknown> = (
    node: TreeNode<TMetadata, TSource>
) => void;

export interface TreeViewProps<TMetadata = unknown, TSource = unknown> {
    engine: TreeEngine<TMetadata, TSource>;
    className?: string;
    onNodeClick?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeCollapse?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeDoubleClick?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeExpand?: TreeNodeEventCallback<TMetadata, TSource>;
    onNodeSelect?: TreeNodeEventCallback<TMetadata, TSource>;
    style?: CSSProperties;
}

export interface TreeNodeRowProps<TMetadata = unknown, TSource = unknown> {
    node: TreeNode<TMetadata, TSource>;
    onFocus: FocusEventHandler<HTMLDivElement>;
    onKeyDown: KeyboardEventHandler<HTMLDivElement>;
    onRowClick: () => void;
    onRowDoubleClick: () => void;
    onToggle: () => void;
    positionInSet: number;
    rowRef: RefCallback<HTMLDivElement>;
    selected?: boolean;
    setSize: number;
    tabIndex: number;
}
