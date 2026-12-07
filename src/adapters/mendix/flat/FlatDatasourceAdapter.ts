import { buildTreeFromFlatRecords, validateFlatTreeRecords } from "../../../core/utils";
import type { DynamicValue, EditableValue, ObjectItem } from "mendix";
import type { FlatTreeRecord, TreeValidationResult } from "../../../core/types/TreeData";
import type {
    FlatAttributeField,
    FlatDatasourceAttributeIssue,
    FlatDatasourceError,
    FlatDatasourceInput,
    FlatDatasourcePage,
    FlatDatasourceResult
} from "./FlatDatasource.types";

type AttributeRead =
    | { status: "available"; value: string }
    | { status: "loading" }
    | { status: "unavailable" }
    | { status: "missing-value" };

type AttributeReader = (item: ObjectItem) => EditableValue<string>;

const AVAILABLE_STATUS = "available" as EditableValue<string>["status"];
const LOADING_STATUS = "loading" as EditableValue<string>["status"];

export function adaptFlatDatasource(input: FlatDatasourceInput): FlatDatasourceResult {
    const configurationErrors = getConfigurationErrors(input);
    const dataSource = input.dataSource;

    if (dataSource === undefined) {
        return {
            dataSourceStatus: "unavailable",
            reason: "not-configured",
            records: [],
            staleRecords: [],
            diagnostics: [],
            errors: [...configurationErrors, { kind: "configuration", code: "MISSING_DATASOURCE" }],
            buildStatus: "deferred"
        };
    }

    if (dataSource.status === LOADING_STATUS) {
        return {
            dataSourceStatus: "loading",
            records: [],
            staleRecords: input.previousRecords ?? [],
            diagnostics: [],
            errors: configurationErrors,
            buildStatus: "deferred"
        };
    }

    if (dataSource.status !== AVAILABLE_STATUS) {
        return {
            dataSourceStatus: "unavailable",
            reason: "value-unavailable",
            records: [],
            staleRecords: [],
            diagnostics: [],
            errors: configurationErrors,
            buildStatus: "deferred"
        };
    }

    const page = getPage(dataSource);
    const isComplete =
        input.hierarchyCoverage === "complete" && dataSource.offset === 0 && dataSource.hasMoreItems === false;

    if (dataSource.items === undefined) {
        const error: FlatDatasourceError = { kind: "datasource", code: "AVAILABLE_WITHOUT_ITEMS" };
        return {
            dataSourceStatus: "available",
            completeness: "partial",
            page,
            records: [],
            staleRecords: [],
            diagnostics: [],
            errors: [...configurationErrors, error],
            buildStatus: "invalid"
        };
    }

    if (configurationErrors.length > 0) {
        return configurationResult(isComplete, page, configurationErrors);
    }

    const isAssociationMode = input.hierarchyMode === "association";
    const parentIdAttribute = input.parentIdAttribute;
    const parentAssociation = input.parentAssociation;
    const labelAttribute = input.labelAttribute;
    // Association mode always identifies nodes by Mendix object GUID, because the parent reference resolves to a GUID.
    const nodeIdReader =
        !isAssociationMode && input.strategy === "businessAttribute" ? input.nodeIdAttribute?.get : undefined;
    if (
        labelAttribute === undefined ||
        (isAssociationMode ? parentAssociation === undefined : parentIdAttribute === undefined) ||
        (!isAssociationMode && input.strategy === "businessAttribute" && nodeIdReader === undefined)
    ) {
        return configurationResult(isComplete, page, getConfigurationErrors(input));
    }

    const parentIdReader = parentIdAttribute?.get;
    const parentReferenceReader = parentAssociation?.get;
    const labelReader = labelAttribute.get;
    const records: Array<FlatTreeRecord<never, ObjectItem>> = [];
    const diagnostics: FlatDatasourceAttributeIssue[] = [];
    const errors: FlatDatasourceError[] = [];
    const loadingObjectGuids = new Set<string>();

    dataSource.items.forEach(item => {
        const nodeIdRead =
            nodeIdReader === undefined
                ? ({ status: "available", value: item.id } as const)
                : readAttribute(nodeIdReader, item);
        const parentIdRead = isAssociationMode
            ? readParentReference(parentReferenceReader, item)
            : parentIdReader === undefined
            ? ({ status: "unavailable" } as const)
            : readAttribute(parentIdReader, item);
        const labelRead = readAttribute(labelReader, item);
        const reads: Array<{ field: FlatAttributeField; read: AttributeRead }> = [
            { field: "nodeId", read: nodeIdRead },
            { field: "parentId", read: parentIdRead },
            { field: "label", read: labelRead }
        ];

        reads.forEach(({ field, read }) => {
            if (read.status !== "available") {
                diagnostics.push({ kind: "attribute", field, objectGuid: item.id, status: read.status });
                if (read.status === "loading") {
                    loadingObjectGuids.add(item.id);
                } else {
                    errors.push(toAttributeError(field, item.id, read.status));
                }
            }
        });

        if (
            nodeIdRead.status !== "available" ||
            parentIdRead.status !== "available" ||
            labelRead.status !== "available"
        ) {
            return;
        }

        if (nodeIdRead.value === "") {
            errors.push({ kind: "identity", code: "EMPTY_NODE_ID", objectGuid: item.id });
            return;
        }

        records.push({
            id: nodeIdRead.value,
            parentId: parentIdRead.value === "" ? null : parentIdRead.value,
            label: labelRead.value,
            source: item
        });
    });

    const staleRecords = getStaleRecords(input.previousRecords ?? [], loadingObjectGuids);

    if (!isComplete) {
        return {
            dataSourceStatus: "available",
            completeness: "partial",
            page,
            records,
            staleRecords,
            diagnostics,
            errors,
            buildStatus: errors.length > 0 ? "invalid" : "deferred"
        };
    }

    if (errors.length > 0) {
        return {
            dataSourceStatus: "available",
            completeness: "complete",
            records,
            staleRecords,
            diagnostics,
            errors,
            buildStatus: "invalid"
        };
    }

    if (diagnostics.some(issue => issue.status !== "loading")) {
        return {
            dataSourceStatus: "available",
            completeness: "complete",
            records,
            staleRecords,
            diagnostics,
            errors: [],
            buildStatus: "invalid"
        };
    }

    if (diagnostics.length > 0) {
        const loadingDiagnostics = diagnostics.filter(
            (issue): issue is Extract<FlatDatasourceAttributeIssue, { status: "loading" }> => issue.status === "loading"
        );
        return {
            dataSourceStatus: "available",
            completeness: "complete",
            records,
            staleRecords,
            diagnostics: loadingDiagnostics,
            errors: [],
            buildStatus: "pending"
        };
    }

    const normalizedRecords = normalizeOrphans(records, input.orphanHandling ?? "error", input.rootParentId);
    const validation = validateFlatTreeRecords(normalizedRecords);
    if (!validation.isValid) {
        return {
            dataSourceStatus: "available",
            completeness: "complete",
            records: normalizedRecords,
            staleRecords: [],
            diagnostics: [],
            errors: toHierarchyErrors(validation),
            buildStatus: "invalid",
            validation
        };
    }

    return {
        dataSourceStatus: "available",
        completeness: "complete",
        records: normalizedRecords,
        staleRecords: [],
        diagnostics: [],
        errors: [],
        buildStatus: "ready",
        validation,
        tree: buildTreeFromFlatRecords(normalizedRecords)
    };
}

function getConfigurationErrors(input: FlatDatasourceInput): FlatDatasourceError[] {
    const errors: FlatDatasourceError[] = [];
    if (input.hierarchyMode === "association") {
        if (input.parentAssociation === undefined) {
            errors.push({ kind: "configuration", code: "MISSING_PARENT_ASSOCIATION_MAPPING" });
        }
    } else if (input.parentIdAttribute === undefined) {
        errors.push({ kind: "configuration", code: "MISSING_PARENT_MAPPING" });
    }
    if (input.labelAttribute === undefined) {
        errors.push({ kind: "configuration", code: "MISSING_LABEL_MAPPING" });
    }
    if (
        input.hierarchyMode !== "association" &&
        input.strategy === "businessAttribute" &&
        input.nodeIdAttribute === undefined
    ) {
        errors.push({ kind: "configuration", code: "MISSING_NODE_ID_MAPPING" });
    }
    return errors;
}

function configurationResult(
    isComplete: boolean,
    page: FlatDatasourcePage,
    errors: FlatDatasourceError[]
): FlatDatasourceResult {
    return isComplete
        ? {
              dataSourceStatus: "available",
              completeness: "complete",
              records: [],
              staleRecords: [],
              diagnostics: [],
              errors,
              buildStatus: "invalid"
          }
        : {
              dataSourceStatus: "available",
              completeness: "partial",
              page,
              records: [],
              staleRecords: [],
              diagnostics: [],
              errors,
              buildStatus: "invalid"
          };
}

function readAttribute(attribute: AttributeReader, item: ObjectItem): AttributeRead {
    const value = attribute(item);
    if (value.status === AVAILABLE_STATUS) {
        return value.value === undefined ? { status: "missing-value" } : { status: "available", value: value.value };
    }
    return value.status === LOADING_STATUS ? { status: "loading" } : { status: "unavailable" };
}

/**
 * Reads the parent reference of an item and converts it to the parent's object GUID.
 * An empty reference is a valid root and is reported as an empty string.
 */
function readParentReference(
    reader: ((item: ObjectItem) => DynamicValue<ObjectItem>) | undefined,
    item: ObjectItem
): AttributeRead {
    if (reader === undefined) {
        return { status: "unavailable" };
    }
    const reference = reader(item);
    if (reference.status === AVAILABLE_STATUS) {
        return { status: "available", value: reference.value?.id ?? "" };
    }
    return reference.status === LOADING_STATUS ? { status: "loading" } : { status: "unavailable" };
}

/**
 * Promotes nodes whose parent is not part of the data to root nodes.
 * - A parent value equal to `rootParentId` (and not itself a record) is always treated as the root.
 * - With "treatAsRoot", every other missing parent is promoted as well.
 * Duplicate IDs, self-parents and cycles are never altered, so they are still reported.
 */
function normalizeOrphans(
    records: ReadonlyArray<FlatTreeRecord<never, ObjectItem>>,
    orphanHandling: "error" | "treatAsRoot",
    rootParentId: string | undefined
): ReadonlyArray<FlatTreeRecord<never, ObjectItem>> {
    const trimmedRootParentId = rootParentId?.trim();
    if (orphanHandling === "error" && (trimmedRootParentId === undefined || trimmedRootParentId === "")) {
        return records;
    }

    const knownIds = new Set(records.map(record => record.id));
    return records.map(record => {
        if (record.parentId === null || knownIds.has(record.parentId)) {
            return record;
        }
        const isConfiguredRoot = trimmedRootParentId !== undefined && record.parentId === trimmedRootParentId;
        return isConfiguredRoot || orphanHandling === "treatAsRoot" ? { ...record, parentId: null } : record;
    });
}

function toAttributeError(
    field: FlatAttributeField,
    objectGuid: string,
    status: "unavailable" | "missing-value"
): FlatDatasourceError {
    return status === "unavailable"
        ? { kind: "attribute", code: "ATTRIBUTE_UNAVAILABLE", field, objectGuid }
        : { kind: "attribute", code: "ATTRIBUTE_MISSING_VALUE", field, objectGuid };
}

function getPage(dataSource: NonNullable<FlatDatasourceInput["dataSource"]>): FlatDatasourcePage {
    return {
        offset: dataSource.offset,
        limit: dataSource.limit,
        hasMoreItems: dataSource.hasMoreItems,
        totalCount: dataSource.totalCount
    };
}

function getStaleRecords(
    previousRecords: ReadonlyArray<FlatTreeRecord<never, ObjectItem>>,
    loadingObjectGuids: ReadonlySet<string>
): ReadonlyArray<FlatTreeRecord<never, ObjectItem>> {
    if (loadingObjectGuids.size === 0) {
        return [];
    }

    return previousRecords.filter(record => record.source !== undefined && loadingObjectGuids.has(record.source.id));
}

function toHierarchyErrors(validation: TreeValidationResult): FlatDatasourceError[] {
    const errors: FlatDatasourceError[] = [];

    if (validation.duplicateIds.length > 0) {
        errors.push({ kind: "hierarchy", code: "DUPLICATE_NODE_ID", ids: validation.duplicateIds });
    }
    if (validation.missingParentReferences.length > 0) {
        errors.push({
            kind: "hierarchy",
            code: "MISSING_PARENT",
            references: validation.missingParentReferences
        });
    }

    const selfParents: string[] = [];
    const cycles: string[][] = [];
    validation.circularRelationships.forEach(cycle => {
        if (cycle.length === 1) {
            selfParents.push(cycle[0]);
        } else {
            cycles.push(cycle);
        }
    });
    selfParents.forEach(nodeId => errors.push({ kind: "hierarchy", code: "SELF_PARENT", nodeId }));
    if (cycles.length > 0) {
        errors.push({ kind: "hierarchy", code: "CYCLE", cycles });
    }

    return errors;
}
