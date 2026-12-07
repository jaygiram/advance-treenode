import { FlatTreeRecord, NestedTreeRecord, TreeNodeLookup } from "../types/TreeData";
import { TreeNode } from "../types/TreeNode";
import { validateFlatTreeRecords } from "./treeValidation";

export function buildNodeLookupMap<TMetadata, TSource>(
    roots: ReadonlyArray<TreeNode<TMetadata, TSource>>
): Map<string, TreeNode<TMetadata, TSource>> {
    const lookup = new Map<string, TreeNode<TMetadata, TSource>>();
    const visited = new Set<TreeNode<TMetadata, TSource>>();
    const pending = roots.slice().reverse();

    while (pending.length > 0) {
        const node = pending.pop();
        if (node === undefined || visited.has(node)) {
            continue;
        }

        visited.add(node);
        lookup.set(node.id, node);
        for (let index = node.children.length - 1; index >= 0; index--) {
            pending.push(node.children[index]);
        }
    }

    return lookup;
}

export function findNodeById<TMetadata, TSource>(
    nodes: ReadonlyArray<TreeNode<TMetadata, TSource>> | TreeNodeLookup<TMetadata, TSource>,
    id: string
): TreeNode<TMetadata, TSource> | undefined {
    if (isTreeNodeLookup(nodes)) {
        return nodes.get(id);
    }
    return buildNodeLookupMap(nodes).get(id);
}

export function findParentNode<TMetadata, TSource>(
    node: TreeNode<TMetadata, TSource>,
    lookup: TreeNodeLookup<TMetadata, TSource>
): TreeNode<TMetadata, TSource> | undefined {
    return node.parentId === null ? undefined : lookup.get(node.parentId);
}

export function findDescendantNodes<TMetadata, TSource>(
    node: TreeNode<TMetadata, TSource>
): Array<TreeNode<TMetadata, TSource>> {
    const descendants: Array<TreeNode<TMetadata, TSource>> = [];
    const visited = new Set<TreeNode<TMetadata, TSource>>([node]);
    const pending = node.children.slice().reverse();

    while (pending.length > 0) {
        const descendant = pending.pop();
        if (descendant === undefined || visited.has(descendant)) {
            continue;
        }

        visited.add(descendant);
        descendants.push(descendant);
        for (let index = descendant.children.length - 1; index >= 0; index--) {
            pending.push(descendant.children[index]);
        }
    }

    return descendants;
}

export function findAncestorPath<TMetadata, TSource>(
    node: TreeNode<TMetadata, TSource>,
    lookup: TreeNodeLookup<TMetadata, TSource>
): Array<TreeNode<TMetadata, TSource>> {
    const path: Array<TreeNode<TMetadata, TSource>> = [];
    const visitedIds = new Set<string>();
    let current: TreeNode<TMetadata, TSource> | undefined = node;

    while (current !== undefined && !visitedIds.has(current.id)) {
        visitedIds.add(current.id);
        path.push(current);
        current = findParentNode(current, lookup);
    }

    return path.reverse();
}

export function calculateNodeDepth<TMetadata, TSource>(
    node: TreeNode<TMetadata, TSource>,
    lookup: TreeNodeLookup<TMetadata, TSource>
): number {
    let depth = 0;
    let current: TreeNode<TMetadata, TSource> | undefined = node;
    const visitedIds = new Set<string>();

    while (current !== undefined && current.parentId !== null) {
        if (visitedIds.has(current.id)) {
            throw new Error(`Cannot calculate depth for node "${node.id}": circular parent relationship.`);
        }
        visitedIds.add(current.id);
        current = findParentNode(current, lookup);
        if (current !== undefined) {
            depth++;
        }
    }

    return depth;
}

export function hasChildren<TMetadata, TSource>(node: TreeNode<TMetadata, TSource>): boolean {
    return node.children.length > 0;
}

export function buildTreeFromFlatRecords<TMetadata = unknown, TSource = unknown>(
    records: ReadonlyArray<FlatTreeRecord<TMetadata, TSource>>
): Array<TreeNode<TMetadata, TSource>> {
    const validation = validateFlatTreeRecords(records);
    if (!validation.isValid) {
        const errors: string[] = [];
        if (validation.duplicateIds.length > 0) {
            errors.push(`duplicate IDs: ${validation.duplicateIds.join(", ")}`);
        }
        if (validation.missingParentReferences.length > 0) {
            errors.push(
                `missing parents: ${validation.missingParentReferences
                    .map(reference => `${reference.nodeId} -> ${reference.parentId}`)
                    .join(", ")}`
            );
        }
        if (validation.circularRelationships.length > 0) {
            errors.push(
                `circular relationships: ${validation.circularRelationships
                    .map(cycle => cycle.join(" -> "))
                    .join("; ")}`
            );
        }
        throw new Error(`Cannot build tree from invalid flat records (${errors.join("; ")}).`);
    }

    const nodes = new Map<string, TreeNode<TMetadata, TSource>>();
    records.forEach(record => {
        nodes.set(record.id, createNode(record, record.parentId, 0));
    });

    const roots: Array<TreeNode<TMetadata, TSource>> = [];
    records.forEach(record => {
        const node = nodes.get(record.id);
        if (node === undefined) {
            return;
        }

        if (record.parentId === null) {
            roots.push(node);
        } else {
            const parent = nodes.get(record.parentId);
            if (parent !== undefined) {
                parent.children.push(node);
                parent.expandable = true;
            }
        }
    });

    setNodeLevels(roots);
    return roots;
}

export function buildTreeFromNestedRecords<TMetadata = unknown, TSource = unknown>(
    records: ReadonlyArray<NestedTreeRecord<TMetadata, TSource>>
): Array<TreeNode<TMetadata, TSource>> {
    const activeRecords = new Set<NestedTreeRecord<TMetadata, TSource>>();
    const seenIds = new Set<string>();
    const roots: Array<TreeNode<TMetadata, TSource>> = [];
    type TraversalFrame =
        | {
              type: "enter";
              record: NestedTreeRecord<TMetadata, TSource>;
              parentId: string | null;
              parent: TreeNode<TMetadata, TSource> | undefined;
              level: number;
          }
        | { type: "exit"; record: NestedTreeRecord<TMetadata, TSource> };
    const pending: TraversalFrame[] = [];

    for (let index = records.length - 1; index >= 0; index--) {
        pending.push({
            type: "enter",
            record: records[index],
            parentId: null,
            parent: undefined,
            level: 0
        });
    }

    while (pending.length > 0) {
        const frame = pending.pop();
        if (frame === undefined) {
            continue;
        }
        if (frame.type === "exit") {
            activeRecords.delete(frame.record);
            continue;
        }

        const { record, parentId, parent, level } = frame;
        if (activeRecords.has(record)) {
            throw new Error(`Cannot build nested tree: circular object reference at node "${record.id}".`);
        }
        if (seenIds.has(record.id)) {
            throw new Error(`Cannot build nested tree: duplicate node ID "${record.id}".`);
        }

        activeRecords.add(record);
        seenIds.add(record.id);
        const node = createNode(record, parentId, level);
        const children = record.children ?? [];
        node.expandable = children.length > 0;
        if (parent === undefined) {
            roots.push(node);
        } else {
            parent.children.push(node);
        }

        pending.push({ type: "exit", record });
        for (let index = children.length - 1; index >= 0; index--) {
            pending.push({
                type: "enter",
                record: children[index],
                parentId: record.id,
                parent: node,
                level: level + 1
            });
        }
    }

    return roots;
}

function createNode<TMetadata, TSource>(
    record: FlatTreeRecord<TMetadata, TSource> | NestedTreeRecord<TMetadata, TSource>,
    parentId: string | null,
    level: number
): TreeNode<TMetadata, TSource> {
    return {
        id: record.id,
        parentId,
        label: record.label,
        level,
        children: [],
        expandable: false,
        expanded: record.expanded ?? false,
        selected: record.selected ?? false,
        disabled: record.disabled ?? false,
        loading: record.loading ?? false,
        ...(record.metadata === undefined ? {} : { metadata: record.metadata }),
        ...(record.source === undefined ? {} : { source: record.source })
    };
}

function isTreeNodeLookup<TMetadata, TSource>(
    nodes: ReadonlyArray<TreeNode<TMetadata, TSource>> | TreeNodeLookup<TMetadata, TSource>
): nodes is TreeNodeLookup<TMetadata, TSource> {
    return !Array.isArray(nodes);
}

function setNodeLevels<TMetadata, TSource>(roots: Array<TreeNode<TMetadata, TSource>>): void {
    const pending = roots.map(node => ({ node, level: 0 })).reverse();
    while (pending.length > 0) {
        const item = pending.pop();
        if (item === undefined) {
            continue;
        }
        item.node.level = item.level;
        for (let index = item.node.children.length - 1; index >= 0; index--) {
            pending.push({ node: item.node.children[index], level: item.level + 1 });
        }
    }
}
