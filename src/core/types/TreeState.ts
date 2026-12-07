export type ExpandedNodeIds = ReadonlySet<string>;
export type SelectedNodeIds = ReadonlySet<string>;
export type LoadingNodeIds = ReadonlySet<string>;

export interface TreeState {
    expandedNodeIds: ExpandedNodeIds;
    selectedNodeIds: SelectedNodeIds;
    activeNodeId: string | null;
    focusedNodeId: string | null;
    searchQuery: string;
    loadingNodeIds: LoadingNodeIds;
}
