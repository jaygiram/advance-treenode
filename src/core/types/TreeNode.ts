export interface TreeNode<TMetadata = unknown, TSource = unknown> {
    id: string;
    parentId: string | null;
    label: string;
    level: number;
    children: Array<TreeNode<TMetadata, TSource>>;
    expandable: boolean;
    expanded: boolean;
    selected: boolean;
    disabled: boolean;
    loading: boolean;
    metadata?: TMetadata;
    source?: TSource;
}
