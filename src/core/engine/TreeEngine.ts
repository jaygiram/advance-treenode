import { buildNodeLookupMap, findAncestorPath, findDescendantNodes } from "../utils/treeUtils";
import { validateFlatTreeRecords } from "../utils/treeValidation";
import { TreeNode } from "../types/TreeNode";
import { TreeState } from "../types/TreeState";
import {
    CircularTreeHierarchyError,
    DuplicateTreeNodeIdError,
    InvalidTreeHierarchyError,
    MissingTreeParentError,
    UnknownTreeNodeError
} from "./TreeEngine.errors";
import { TreeStateListener } from "./TreeEngine.types";

interface TraversalEntry<TMetadata, TSource> {
    node: TreeNode<TMetadata, TSource>;
    expectedParentId: string | null;
    parent: TreeNode<TMetadata, TSource> | undefined;
    level: number;
}

interface SnapshotForest<TMetadata, TSource> {
    roots: Array<TreeNode<TMetadata, TSource>>;
    nodesById: Map<string, TreeNode<TMetadata, TSource>>;
}

export class TreeEngine<TMetadata = unknown, TSource = unknown> {
    private readonly rootNodes: Array<TreeNode<TMetadata, TSource>>;
    private readonly nodesById: Map<string, TreeNode<TMetadata, TSource>>;
    private readonly stateListeners = new Set<TreeStateListener>();
    private readonly pendingStateNotifications: TreeState[] = [];
    private stateValue: TreeState;
    private isNotifyingStateListeners = false;

    constructor(
        roots: ReadonlyArray<TreeNode<TMetadata, TSource>> = [],
        options: { allowLeafExpansion?: boolean } = {}
    ) {
        this.rootNodes = this.cloneAndValidateHierarchy(roots, options.allowLeafExpansion ?? false);
        this.nodesById = buildNodeLookupMap(this.rootNodes);

        const expandedNodeIds = new Set<string>();
        const selectedNodeIds = new Set<string>();
        const loadingNodeIds = new Set<string>();
        this.nodesById.forEach(node => {
            if (node.expandable && node.expanded) {
                expandedNodeIds.add(node.id);
            }
            if (node.selected) {
                selectedNodeIds.add(node.id);
            }
            if (node.loading) {
                loadingNodeIds.add(node.id);
            }
        });

        this.stateValue = {
            expandedNodeIds,
            selectedNodeIds,
            activeNodeId: null,
            focusedNodeId: null,
            searchQuery: "",
            loadingNodeIds
        };
    }

    getState(): TreeState {
        return cloneState(this.stateValue);
    }

    subscribe(listener: TreeStateListener): () => void {
        this.stateListeners.add(listener);
        return () => this.stateListeners.delete(listener);
    }

    expandNode(nodeId: string): void {
        const node = this.requireNode(nodeId);
        if (!node.expandable || this.stateValue.expandedNodeIds.has(nodeId)) {
            return;
        }

        const expandedNodeIds = new Set(this.stateValue.expandedNodeIds);
        expandedNodeIds.add(nodeId);
        this.updateState({ expandedNodeIds });
    }

    collapseNode(nodeId: string): void {
        this.requireNode(nodeId);
        if (!this.stateValue.expandedNodeIds.has(nodeId)) {
            return;
        }

        const expandedNodeIds = new Set(this.stateValue.expandedNodeIds);
        expandedNodeIds.delete(nodeId);
        this.updateState({ expandedNodeIds });
    }

    toggleNode(nodeId: string): void {
        const node = this.requireNode(nodeId);
        if (!node.expandable) {
            return;
        }
        if (this.stateValue.expandedNodeIds.has(nodeId)) {
            this.collapseNode(nodeId);
        } else {
            this.expandNode(nodeId);
        }
    }

    expandAll(): void {
        const expandedNodeIds = new Set<string>();
        this.nodesById.forEach(node => {
            if (node.expandable) {
                expandedNodeIds.add(node.id);
            }
        });
        if (!setsEqual(this.stateValue.expandedNodeIds, expandedNodeIds)) {
            this.updateState({ expandedNodeIds });
        }
    }

    /** Expands expandable nodes above the requested zero-based depth. Depth 1 expands roots. */
    expandToDepth(depth: number): void {
        const normalizedDepth = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
        const expandedNodeIds = new Set<string>();
        this.nodesById.forEach(node => {
            if (node.expandable && node.level < normalizedDepth) {
                expandedNodeIds.add(node.id);
            }
        });
        if (!setsEqual(this.stateValue.expandedNodeIds, expandedNodeIds)) {
            this.updateState({ expandedNodeIds });
        }
    }

    collapseAll(): void {
        if (this.stateValue.expandedNodeIds.size > 0) {
            this.updateState({ expandedNodeIds: new Set<string>() });
        }
    }

    expandToNode(nodeId: string): void {
        const node = this.requireNode(nodeId);
        const expandedNodeIds = new Set(this.stateValue.expandedNodeIds);
        let parentId = node.parentId;
        let changed = false;

        while (parentId !== null) {
            const parent = this.nodesById.get(parentId);
            if (parent === undefined) {
                break;
            }
            if (parent.expandable && !expandedNodeIds.has(parent.id)) {
                expandedNodeIds.add(parent.id);
                changed = true;
            }
            parentId = parent.parentId;
        }

        if (changed) {
            this.updateState({ expandedNodeIds });
        }
    }

    isExpanded(nodeId: string): boolean {
        return this.stateValue.expandedNodeIds.has(nodeId);
    }

    isExpandable(nodeId: string): boolean {
        return this.nodesById.get(nodeId)?.expandable ?? false;
    }

    hasChildren(nodeId: string): boolean {
        return (this.nodesById.get(nodeId)?.children.length ?? 0) > 0;
    }

    setSearchQuery(query: string): void {
        const searchQuery = query.trim();
        if (searchQuery !== this.stateValue.searchQuery) {
            this.updateState({ searchQuery });
        }
    }

    canExpandAll(): boolean {
        for (const node of this.nodesById.values()) {
            if (node.expandable && !this.stateValue.expandedNodeIds.has(node.id)) {
                return true;
            }
        }
        return false;
    }

    canCollapseAll(): boolean {
        return this.stateValue.expandedNodeIds.size > 0;
    }

    selectNode(nodeId: string): void {
        this.requireNode(nodeId);
        if (this.stateValue.selectedNodeIds.has(nodeId)) {
            return;
        }

        const selectedNodeIds = new Set(this.stateValue.selectedNodeIds);
        selectedNodeIds.add(nodeId);
        this.updateState({ selectedNodeIds });
    }

    deselectNode(nodeId: string): void {
        this.requireNode(nodeId);
        if (!this.stateValue.selectedNodeIds.has(nodeId)) {
            return;
        }

        const selectedNodeIds = new Set(this.stateValue.selectedNodeIds);
        selectedNodeIds.delete(nodeId);
        this.updateState({ selectedNodeIds });
    }

    toggleSelection(nodeId: string): void {
        if (this.isSelected(nodeId)) {
            this.deselectNode(nodeId);
        } else {
            this.selectNode(nodeId);
        }
    }

    clearSelection(): void {
        if (this.stateValue.selectedNodeIds.size > 0) {
            this.updateState({ selectedNodeIds: new Set<string>() });
        }
    }

    isSelected(nodeId: string): boolean {
        return this.stateValue.selectedNodeIds.has(nodeId);
    }

    getSelectedNodes(): Array<TreeNode<TMetadata, TSource>> {
        const selectedNodes = Array.from(this.nodesById.values()).filter(node =>
            this.stateValue.selectedNodeIds.has(node.id)
        );
        if (selectedNodes.length === 0) {
            return [];
        }

        const selectedRoots = selectedNodes.filter(
            node => node.parentId === null || !this.stateValue.selectedNodeIds.has(node.parentId)
        );
        const snapshots = this.createSnapshotForest(selectedRoots);
        return selectedNodes.flatMap(node => {
            const snapshot = snapshots.nodesById.get(node.id);
            return snapshot === undefined ? [] : [snapshot];
        });
    }

    getNode(nodeId: string): TreeNode<TMetadata, TSource> | undefined {
        const node = this.nodesById.get(nodeId);
        if (node === undefined) {
            return undefined;
        }
        return this.createSnapshotForest([node]).roots[0];
    }

    getParent(nodeId: string): TreeNode<TMetadata, TSource> | undefined {
        const node = this.nodesById.get(nodeId);
        if (node === undefined || node.parentId === null) {
            return undefined;
        }
        const parent = this.nodesById.get(node.parentId);
        return parent === undefined ? undefined : this.createSnapshotForest([parent]).roots[0];
    }

    getChildren(nodeId: string): Array<TreeNode<TMetadata, TSource>> {
        const node = this.nodesById.get(nodeId);
        if (node === undefined) {
            return [];
        }
        return this.createSnapshotForest([node]).roots[0]?.children ?? [];
    }

    getAncestors(nodeId: string): Array<TreeNode<TMetadata, TSource>> {
        const node = this.nodesById.get(nodeId);
        if (node === undefined) {
            return [];
        }
        const path = findAncestorPath(node, this.nodesById);
        if (path.length <= 1) {
            return [];
        }

        const snapshots = this.createSnapshotForest([path[0]]);
        return path.slice(0, -1).flatMap(ancestor => {
            const snapshot = snapshots.nodesById.get(ancestor.id);
            return snapshot === undefined ? [] : [snapshot];
        });
    }

    getDescendants(nodeId: string): Array<TreeNode<TMetadata, TSource>> {
        const node = this.nodesById.get(nodeId);
        if (node === undefined) {
            return [];
        }

        const snapshots = this.createSnapshotForest([node]);
        const descendants = findDescendantNodes(node);
        return descendants.flatMap(descendant => {
            const snapshot = snapshots.nodesById.get(descendant.id);
            return snapshot === undefined ? [] : [snapshot];
        });
    }

    getRootNodes(): Array<TreeNode<TMetadata, TSource>> {
        return this.createSnapshotForest(this.rootNodes).roots;
    }

    getNodeCount(): number {
        return this.nodesById.size;
    }

    getVisibleNodes(): Array<TreeNode<TMetadata, TSource>> {
        const visibleSources: Array<TreeNode<TMetadata, TSource>> = [];
        const pending = this.rootNodes.slice().reverse();

        while (pending.length > 0) {
            const node = pending.pop();
            if (node === undefined) {
                continue;
            }
            visibleSources.push(node);
            if (this.stateValue.expandedNodeIds.has(node.id)) {
                for (let index = node.children.length - 1; index >= 0; index--) {
                    pending.push(node.children[index]);
                }
            }
        }

        const snapshotsById = new Map<string, TreeNode<TMetadata, TSource>>();
        visibleSources.forEach(node => snapshotsById.set(node.id, this.createNodeSnapshot(node)));

        visibleSources.forEach(node => {
            if (!this.stateValue.expandedNodeIds.has(node.id)) {
                return;
            }
            const snapshot = snapshotsById.get(node.id);
            if (snapshot !== undefined) {
                node.children.forEach(child => {
                    const childSnapshot = snapshotsById.get(child.id);
                    if (childSnapshot !== undefined) {
                        snapshot.children.push(childSnapshot);
                    }
                });
            }
        });

        return visibleSources.flatMap(node => {
            const snapshot = snapshotsById.get(node.id);
            return snapshot === undefined ? [] : [snapshot];
        });
    }

    private requireNode(nodeId: string): TreeNode<TMetadata, TSource> {
        const node = this.nodesById.get(nodeId);
        if (node === undefined) {
            throw new UnknownTreeNodeError(nodeId);
        }
        return node;
    }

    private updateState(changes: Partial<TreeState>): void {
        this.stateValue = { ...this.stateValue, ...changes };
        this.pendingStateNotifications.push(this.getState());
        if (this.isNotifyingStateListeners) {
            return;
        }

        this.isNotifyingStateListeners = true;
        let listenerError: unknown;
        let hasListenerError = false;
        try {
            while (this.pendingStateNotifications.length > 0) {
                const state = this.pendingStateNotifications.shift();
                if (state === undefined) {
                    continue;
                }
                for (const listener of Array.from(this.stateListeners)) {
                    try {
                        listener(cloneState(state));
                    } catch (error) {
                        if (!hasListenerError) {
                            listenerError = error;
                            hasListenerError = true;
                        }
                    }
                }
            }
        } finally {
            this.isNotifyingStateListeners = false;
        }
        // Finish queued notifications before surfacing the first subscriber error.
        if (hasListenerError) {
            throw listenerError;
        }
    }

    private cloneAndValidateHierarchy(
        roots: ReadonlyArray<TreeNode<TMetadata, TSource>>,
        allowLeafExpansion: boolean
    ): Array<TreeNode<TMetadata, TSource>> {
        const clonedRoots: Array<TreeNode<TMetadata, TSource>> = [];
        const flatRecords: Array<{ id: string; parentId: string | null; label: string }> = [];
        const hierarchyMismatches: Array<{ id: string; expectedParentId: string | null }> = [];
        const activeNodeIndexes = new WeakMap<TreeNode<TMetadata, TSource>, number>();
        const activeNodePath: Array<TreeNode<TMetadata, TSource>> = [];
        const seenNodes = new WeakSet<TreeNode<TMetadata, TSource>>();
        const pending: Array<
            | { type: "enter"; entry: TraversalEntry<TMetadata, TSource> }
            | { type: "exit"; node: TreeNode<TMetadata, TSource> }
        > = [];

        for (let index = roots.length - 1; index >= 0; index--) {
            pending.push({
                type: "enter",
                entry: { node: roots[index], expectedParentId: null, parent: undefined, level: 0 }
            });
        }

        while (pending.length > 0) {
            const item = pending.pop();
            if (item === undefined) {
                continue;
            }
            if (item.type === "exit") {
                activeNodeIndexes.delete(item.node);
                activeNodePath.pop();
                continue;
            }

            const { node, expectedParentId, parent, level } = item.entry;
            const cycleStart = activeNodeIndexes.get(node);
            if (cycleStart !== undefined) {
                throw new CircularTreeHierarchyError([
                    activeNodePath.slice(cycleStart).map(activeNode => activeNode.id)
                ]);
            }
            if (seenNodes.has(node)) {
                throw new InvalidTreeHierarchyError(
                    `Node object "${node.id}" appears more than once in the tree.`,
                    node.id
                );
            }
            if (!Array.isArray(node.children)) {
                throw new InvalidTreeHierarchyError(`Children for node "${node.id}" must be an array.`, node.id);
            }

            activeNodeIndexes.set(node, activeNodePath.length);
            activeNodePath.push(node);
            seenNodes.add(node);
            if (node.parentId !== expectedParentId) {
                hierarchyMismatches.push({ id: node.id, expectedParentId });
            }
            flatRecords.push({ id: node.id, parentId: node.parentId, label: node.label });

            const clone: TreeNode<TMetadata, TSource> = {
                ...node,
                parentId: expectedParentId,
                level,
                children: [],
                expandable: node.expandable || (allowLeafExpansion && node.children.length === 0)
            };
            if (parent === undefined) {
                clonedRoots.push(clone);
            } else {
                parent.children.push(clone);
                parent.expandable = true;
            }

            pending.push({ type: "exit", node });
            for (let index = node.children.length - 1; index >= 0; index--) {
                pending.push({
                    type: "enter",
                    entry: {
                        node: node.children[index],
                        expectedParentId: node.id,
                        parent: clone,
                        level: level + 1
                    }
                });
            }
        }

        const validation = validateFlatTreeRecords(flatRecords);
        if (validation.duplicateIds.length > 0) {
            throw new DuplicateTreeNodeIdError(validation.duplicateIds);
        }
        if (validation.missingParentReferences.length > 0) {
            throw new MissingTreeParentError(validation.missingParentReferences);
        }
        if (validation.circularRelationships.length > 0) {
            throw new CircularTreeHierarchyError(validation.circularRelationships);
        }
        if (hierarchyMismatches.length > 0) {
            const mismatch = hierarchyMismatches[0];
            throw new InvalidTreeHierarchyError(
                `Node "${mismatch.id}" is nested under a parent other than "${mismatch.expectedParentId ?? "a root"}".`,
                mismatch.id
            );
        }

        return clonedRoots;
    }

    private createSnapshotForest(
        roots: ReadonlyArray<TreeNode<TMetadata, TSource>>
    ): SnapshotForest<TMetadata, TSource> {
        const snapshots: SnapshotForest<TMetadata, TSource> = { roots: [], nodesById: new Map() };
        const pending: Array<{
            source: TreeNode<TMetadata, TSource>;
            target: TreeNode<TMetadata, TSource>;
        }> = [];
        const rootPairs: Array<{ source: TreeNode<TMetadata, TSource>; target: TreeNode<TMetadata, TSource> }> = [];

        roots.forEach(source => {
            const target = this.createNodeSnapshot(source);
            snapshots.roots.push(target);
            rootPairs.push({ source, target });
        });
        for (let index = rootPairs.length - 1; index >= 0; index--) {
            pending.push(rootPairs[index]);
        }

        while (pending.length > 0) {
            const item = pending.pop();
            if (item === undefined) {
                continue;
            }
            snapshots.nodesById.set(item.source.id, item.target);

            const childPairs: Array<{
                source: TreeNode<TMetadata, TSource>;
                target: TreeNode<TMetadata, TSource>;
            }> = [];
            item.source.children.forEach(sourceChild => {
                const targetChild = this.createNodeSnapshot(sourceChild);
                item.target.children.push(targetChild);
                childPairs.push({ source: sourceChild, target: targetChild });
            });
            for (let index = childPairs.length - 1; index >= 0; index--) {
                pending.push(childPairs[index]);
            }
        }

        return snapshots;
    }

    private createNodeSnapshot(node: TreeNode<TMetadata, TSource>): TreeNode<TMetadata, TSource> {
        return {
            ...node,
            children: [],
            expanded: this.stateValue.expandedNodeIds.has(node.id),
            selected: this.stateValue.selectedNodeIds.has(node.id)
        };
    }
}

function setsEqual(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
    if (left.size !== right.size) {
        return false;
    }
    for (const value of left) {
        if (!right.has(value)) {
            return false;
        }
    }
    return true;
}

function cloneState(state: TreeState): TreeState {
    return {
        ...state,
        expandedNodeIds: new Set(state.expandedNodeIds),
        selectedNodeIds: new Set(state.selectedNodeIds),
        loadingNodeIds: new Set(state.loadingNodeIds)
    };
}
