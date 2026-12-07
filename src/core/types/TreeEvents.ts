import { TreeNode } from "./TreeNode";

export type TreeEvent<TMetadata = unknown, TSource = unknown> =
    | { type: "node-expanded"; node: TreeNode<TMetadata, TSource> }
    | { type: "node-collapsed"; node: TreeNode<TMetadata, TSource> }
    | { type: "node-selected"; node: TreeNode<TMetadata, TSource> }
    | { type: "node-activated"; node: TreeNode<TMetadata, TSource> }
    | { type: "node-loading"; nodeId: string; loading: boolean };

export type TreeEventHandler<TMetadata = unknown, TSource = unknown> = (event: TreeEvent<TMetadata, TSource>) => void;
