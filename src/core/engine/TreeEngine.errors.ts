import { MissingParentReference } from "../types/TreeData";

export type TreeEngineErrorCode =
    | "UNKNOWN_NODE"
    | "INVALID_HIERARCHY"
    | "DUPLICATE_NODE_ID"
    | "MISSING_PARENT"
    | "CIRCULAR_HIERARCHY";

export class TreeEngineError extends Error {
    readonly code: TreeEngineErrorCode;
    readonly nodeId: string | undefined;

    constructor(code: TreeEngineErrorCode, message: string, nodeId?: string) {
        super(message);
        this.name = new.target.name;
        this.code = code;
        this.nodeId = nodeId;
    }
}

export class UnknownTreeNodeError extends TreeEngineError {
    constructor(nodeId: string) {
        super("UNKNOWN_NODE", `Tree node with ID "${nodeId}" does not exist.`, nodeId);
    }
}

export class InvalidTreeHierarchyError extends TreeEngineError {
    constructor(message: string, nodeId?: string) {
        super("INVALID_HIERARCHY", message, nodeId);
    }
}

export class DuplicateTreeNodeIdError extends TreeEngineError {
    readonly duplicateIds: readonly string[];

    constructor(duplicateIds: readonly string[]) {
        super("DUPLICATE_NODE_ID", `Tree data contains duplicate node IDs: ${duplicateIds.join(", ")}.`);
        this.duplicateIds = [...duplicateIds];
    }
}

export class MissingTreeParentError extends TreeEngineError {
    readonly missingParents: readonly MissingParentReference[];

    constructor(missingParents: readonly MissingParentReference[]) {
        const details = missingParents.map(reference => `${reference.nodeId} -> ${reference.parentId}`).join(", ");
        super("MISSING_PARENT", `Tree data contains missing parent references: ${details}.`);
        this.missingParents = missingParents.map(reference => ({ ...reference }));
    }
}

export class CircularTreeHierarchyError extends TreeEngineError {
    readonly cycles: ReadonlyArray<readonly string[]>;

    constructor(cycles: ReadonlyArray<readonly string[]>) {
        const details = cycles.map(cycle => cycle.join(" -> ")).join("; ");
        super("CIRCULAR_HIERARCHY", `Tree data contains circular hierarchy relationships: ${details}.`);
        this.cycles = cycles.map(cycle => [...cycle]);
    }
}
