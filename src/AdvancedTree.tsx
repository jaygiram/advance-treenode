import { ReactElement, useState } from "react";
import type { ObjectItem } from "mendix";
import { TreeView } from "./components/TreeView/TreeView";
import type { TreeGridColumn } from "./components/TreeView/TreeView.types";
import { TreeEngine } from "./core/engine/TreeEngine";
import {
    adaptFlatDatasource,
    type FlatDatasourceAttributeIssue,
    type FlatDatasourceError,
    type FlatDatasourceInput,
    type FlatDatasourceResult,
    type FlatIdentityMapping
} from "./adapters/mendix/flat";
import { AdvancedTreeContainerProps } from "../typings/AdvancedTreeProps";

import "./ui/AdvancedTree.css";

const TREE_GRID_COLUMNS: ReadonlyArray<TreeGridColumn<never, ObjectItem>> = [
    {
        id: "node-id",
        title: "Node ID",
        width: 180,
        minWidth: 140,
        getValue: node => node.id
    },
    {
        id: "parent-id",
        title: "Parent ID",
        width: 180,
        minWidth: 140,
        getValue: node => node.parentId ?? "-"
    },
    {
        id: "label",
        title: "Label",
        width: 360,
        minWidth: 240,
        getValue: node => node.label
    }
];

type SnapshotRecords = NonNullable<FlatDatasourceInput["previousRecords"]>;

interface AcceptedDatasourceSnapshot {
    key: string;
    records: SnapshotRecords;
    engine: TreeEngine<never, ObjectItem>;
}

export function AdvancedTree(props: AdvancedTreeContainerProps): ReactElement {
    const configurationKey = JSON.stringify([
        props.nodeIdStrategy,
        props.nodeIdStrategy === "businessAttribute" ? props.nodeIdAttribute?.id ?? null : null,
        props.parentIdAttribute?.id ?? null,
        props.labelAttribute?.id ?? null
    ]);

    return <FlatDatasourceTree key={configurationKey} props={props} />;
}

function FlatDatasourceTree({ props }: { props: AdvancedTreeContainerProps }): ReactElement {
    if (props.nodeIdStrategy === "businessAttribute") {
        if (props.nodeIdAttribute === undefined) {
            return (
                <div className={props.class} style={props.style} role="alert">
                    Configure a Node ID attribute when using the Business ID attribute strategy.
                </div>
            );
        }

        return (
            <ConfiguredFlatDatasourceTree
                props={props}
                identityMapping={{ strategy: "businessAttribute", nodeIdAttribute: props.nodeIdAttribute }}
            />
        );
    }

    return (
        <ConfiguredFlatDatasourceTree
            props={props}
            identityMapping={{
                strategy: "objectGuid",
                ...(props.nodeIdAttribute === undefined ? {} : { nodeIdAttribute: props.nodeIdAttribute })
            }}
        />
    );
}

function ConfiguredFlatDatasourceTree({
    props,
    identityMapping
}: {
    props: AdvancedTreeContainerProps;
    identityMapping: FlatIdentityMapping;
}): ReactElement {
    const { dataSource, parentIdAttribute, labelAttribute } = props;
    const [acceptedSnapshot, setAcceptedSnapshot] = useState<AcceptedDatasourceSnapshot | null>(null);
    const hasExpandedContent = props.expandedContent !== undefined;
    const customHeader = props.headerType === "custom" ? props.customHeader : undefined;
    const expandedContent = props.expandedContent;

    const hierarchyCoverage: FlatDatasourceInput["hierarchyCoverage"] =
        dataSource.status === "available" && dataSource.offset === 0 && dataSource.hasMoreItems === false
            ? "complete"
            : "partial";
    const commonInput = {
        dataSource,
        parentIdAttribute,
        labelAttribute,
        hierarchyCoverage,
        previousRecords: acceptedSnapshot?.records
    };
    const result =
        identityMapping.strategy === "businessAttribute"
            ? adaptFlatDatasource({
                  ...commonInput,
                  strategy: "businessAttribute",
                  nodeIdAttribute: identityMapping.nodeIdAttribute
              })
            : adaptFlatDatasource({ ...commonInput, ...identityMapping });
    const snapshotKey =
        result.buildStatus === "ready" ? getNormalizedSnapshotKey(result.records, hasExpandedContent) : null;

    if (result.buildStatus === "ready" && snapshotKey !== null && acceptedSnapshot?.key !== snapshotKey) {
        const engine = new TreeEngine<never, ObjectItem>(result.tree, { allowLeafExpansion: hasExpandedContent });
        if (acceptedSnapshot !== null) {
            restoreEngineState(acceptedSnapshot.engine, engine);
        }
        setAcceptedSnapshot({ key: snapshotKey, records: result.records, engine });
    }

    const isCurrentSnapshot = snapshotKey !== null && acceptedSnapshot?.key === snapshotKey;
    const isShowingStaleSnapshot = acceptedSnapshot !== null && !isCurrentSnapshot;
    const statusMessage = getStatusMessage(result, isCurrentSnapshot, isShowingStaleSnapshot);

    return (
        <div className={props.class} style={props.style}>
            {statusMessage !== undefined && (
                <div role={result.buildStatus === "invalid" ? "alert" : "status"}>{statusMessage}</div>
            )}
            {result.errors.length > 0 && (
                <ul role="alert">
                    {result.errors.map((error, index) => (
                        <li key={`${error.kind}-${error.code}-${index}`}>{formatDatasourceError(error)}</li>
                    ))}
                </ul>
            )}
            {result.diagnostics.length > 0 && (
                <ul aria-live="polite">
                    {result.diagnostics.map((issue, index) => (
                        <li key={`${issue.field}-${issue.objectGuid}-${issue.status}-${index}`}>
                            {formatAttributeIssue(issue)}
                        </li>
                    ))}
                </ul>
            )}
            {acceptedSnapshot !== null && (
                <TreeView
                    engine={acceptedSnapshot.engine}
                    layout="grid"
                    hierarchyColumnTitle="Tree / Level"
                    columns={TREE_GRID_COLUMNS}
                    openNodeWhen={props.openNodeWhen}
                    renderNodeHeader={
                        customHeader === undefined
                            ? undefined
                            : node => {
                                  const source = node.source;
                                  return source === undefined ? node.label : customHeader.get(source) ?? node.label;
                              }
                    }
                    renderExpandedContent={
                        expandedContent === undefined
                            ? undefined
                            : node => {
                                  const source = node.source;
                                  return source === undefined ? undefined : expandedContent.get(source);
                              }
                    }
                />
            )}
        </div>
    );
}

function getNormalizedSnapshotKey(records: SnapshotRecords, hasExpandedContent: boolean): string {
    return JSON.stringify([
        hasExpandedContent,
        records.map(record => [record.id, record.parentId, record.label, record.source?.id ?? null])
    ]);
}

function restoreEngineState(
    previousEngine: TreeEngine<never, ObjectItem>,
    nextEngine: TreeEngine<never, ObjectItem>
): void {
    const previousState = previousEngine.getState();
    previousState.expandedNodeIds.forEach(nodeId => {
        if (nextEngine.isExpandable(nodeId)) {
            nextEngine.expandNode(nodeId);
        }
    });

    const selectedNodeId = previousState.selectedNodeIds.values().next().value;
    if (selectedNodeId !== undefined && nextEngine.getNode(selectedNodeId) !== undefined) {
        nextEngine.selectNode(selectedNodeId);
    }
}

function getStatusMessage(
    result: FlatDatasourceResult,
    isCurrentSnapshot: boolean,
    isShowingStaleSnapshot: boolean
): string | undefined {
    let message: string;
    if (result.dataSourceStatus === "loading") {
        message = isShowingStaleSnapshot ? "Refreshing tree data." : "Loading tree data.";
    } else if (result.dataSourceStatus === "unavailable") {
        message = result.reason === "not-configured" ? "No datasource is configured." : "Datasource is unavailable.";
    } else if (result.buildStatus === "ready") {
        if (isCurrentSnapshot) {
            return undefined;
        }
        message = isShowingStaleSnapshot ? "Updating the tree." : "Preparing the tree.";
    } else if (result.completeness === "partial") {
        message = "Datasource results are incomplete; waiting for a complete result.";
    } else if (result.buildStatus === "pending") {
        message = "Mapped attributes are still loading.";
    } else {
        message = "Datasource data is invalid.";
    }

    return isShowingStaleSnapshot ? `${message} Showing the last complete tree as stale.` : message;
}

function formatAttributeIssue(issue: FlatDatasourceAttributeIssue): string {
    return `${issue.field} attribute is ${issue.status} for object ${issue.objectGuid}.`;
}

function formatDatasourceError(error: FlatDatasourceError): string {
    switch (error.kind) {
        case "configuration":
            switch (error.code) {
                case "MISSING_DATASOURCE":
                    return "No datasource is configured.";
                case "MISSING_NODE_ID_MAPPING":
                    return "A Node ID mapping is required for the selected identity strategy.";
                case "MISSING_PARENT_MAPPING":
                    return "A Parent ID mapping is required.";
                case "MISSING_LABEL_MAPPING":
                    return "A Label mapping is required.";
            }
            break;
        case "datasource":
            return "The datasource is available but did not provide its item list.";
        case "attribute":
            return `${error.field} attribute is ${
                error.code === "ATTRIBUTE_UNAVAILABLE" ? "unavailable" : "missing a value"
            } for object ${error.objectGuid}.`;
        case "identity":
            return `Object ${error.objectGuid} has an empty Node ID.`;
        case "hierarchy":
            switch (error.code) {
                case "DUPLICATE_NODE_ID":
                    return `Duplicate node IDs: ${error.ids.join(", ")}.`;
                case "MISSING_PARENT":
                    return `Missing parent references: ${error.references
                        .map(reference => `${reference.nodeId} -> ${reference.parentId}`)
                        .join(", ")}.`;
                case "SELF_PARENT":
                    return `Node ${error.nodeId} is its own parent.`;
                case "CYCLE":
                    return `Circular hierarchy: ${error.cycles.map(cycle => cycle.join(" -> ")).join("; ")}.`;
            }
    }
    return "Datasource configuration or hierarchy is invalid.";
}
