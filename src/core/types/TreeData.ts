import { TreeNode } from "./TreeNode";

export interface TreeRecord<TMetadata = unknown, TSource = unknown> {
    id: string;
    label: string;
    metadata?: TMetadata;
    source?: TSource;
    expanded?: boolean;
    selected?: boolean;
    disabled?: boolean;
    loading?: boolean;
}

export interface FlatTreeRecord<TMetadata = unknown, TSource = unknown> extends TreeRecord<TMetadata, TSource> {
    parentId: string | null;
}

export interface NestedTreeRecord<TMetadata = unknown, TSource = unknown> extends TreeRecord<TMetadata, TSource> {
    children?: ReadonlyArray<NestedTreeRecord<TMetadata, TSource>>;
}

export type TreeNodeLookup<TMetadata = unknown, TSource = unknown> = ReadonlyMap<string, TreeNode<TMetadata, TSource>>;

export interface MissingParentReference {
    nodeId: string;
    parentId: string;
}

export interface TreeValidationResult {
    duplicateIds: string[];
    missingParentReferences: MissingParentReference[];
    circularRelationships: string[][];
    isValid: boolean;
}
