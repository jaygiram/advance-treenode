import { ReactElement, useEffect, useMemo, useState } from "react";
import type { ListActionValue, ObjectItem } from "mendix";
import { TreeView } from "./components/TreeView/TreeView";
import type { TreeGridColumn } from "./components/TreeView/TreeView.types";
import { formatNumericValue, getCellPresentation } from "./components/TreeView/columnPresentation";
import { TreeEngine } from "./core/engine/TreeEngine";
import type { TreeNode } from "./core/types/TreeNode";
import {
    adaptFlatDatasource,
    requestFullDataSource,
    type FlatDatasourceAttributeIssue,
    type FlatDatasourceError,
    type FlatDatasourceInput,
    type FlatDatasourceResult,
    type FlatIdentityMapping
} from "./adapters/mendix/flat";
import { AdvancedTreeContainerProps, ColumnsType } from "../typings/AdvancedTreeProps";

import "./ui/AdvancedTree.css";

const DEFAULT_HIERARCHY_CAPTION = "Tree / Level";
const AUTO_FILL_MIN_WIDTH = 120;
const MIN_MANUAL_WIDTH = 40;

type SnapshotRecords = NonNullable<FlatDatasourceInput["previousRecords"]>;

interface AcceptedDatasourceSnapshot {
    key: string;
    records: SnapshotRecords;
    engine: TreeEngine<never, ObjectItem>;
}

export function AdvancedTree(props: AdvancedTreeContainerProps): ReactElement {
    const configurationKey = JSON.stringify([
        props.hierarchyMode,
        props.hierarchyMode === "association" ? props.parentAssociation?.id ?? null : null,
        props.hierarchyMode === "attribute" ? props.nodeIdStrategy : null,
        props.hierarchyMode === "attribute" && props.nodeIdStrategy === "businessAttribute"
            ? props.nodeIdAttribute?.id ?? null
            : null,
        props.hierarchyMode === "attribute" ? props.parentIdAttribute?.id ?? null : null,
        props.hierarchyMode === "attribute" ? props.rootParentId : null,
        props.orphanHandling,
        props.labelAttribute?.id ?? null,
        props.startExpanded,
        props.initialExpandDepth
    ]);

    return <FlatDatasourceTree key={configurationKey} props={props} />;
}

function FlatDatasourceTree({ props }: { props: AdvancedTreeContainerProps }): ReactElement {
    // The parent association resolves to Mendix object GUIDs, so nodes are always identified by GUID in that mode.
    if (props.hierarchyMode === "association") {
        return <ConfiguredFlatDatasourceTree props={props} identityMapping={{ strategy: "objectGuid" }} />;
    }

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

    useEffect(() => {
        requestFullDataSource(dataSource);
    }, [dataSource]);

    const hasExpandedContent = props.expandedContent !== undefined;
    const customHeader = props.headerType === "custom" ? props.customHeader : undefined;
    const expandedContent = props.expandedContent;

    const hierarchyCoverage: FlatDatasourceInput["hierarchyCoverage"] =
        dataSource.status === "available" && dataSource.offset === 0 && dataSource.hasMoreItems === false
            ? "complete"
            : "partial";
    const commonInput = {
        dataSource,
        hierarchyMode: props.hierarchyMode,
        parentIdAttribute,
        parentAssociation: props.parentAssociation,
        rootParentId: props.rootParentId,
        orphanHandling: props.orphanHandling,
        labelAttribute,
        hierarchyCoverage,
        previousRecords: acceptedSnapshot?.records
    };
    const gridColumns = useMemo(() => toGridColumns(props.columns), [props.columns]);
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
        } else {
            const initialDepth = Math.max(0, Math.floor(props.initialExpandDepth ?? 0));
            engine.expandToDepth(props.startExpanded ? Math.max(1, initialDepth) : initialDepth);
        }
        setAcceptedSnapshot({ key: snapshotKey, records: result.records, engine });
    }

    useEffect(() => {
        if (acceptedSnapshot === null || props.selectedNodes === undefined) {
            return;
        }

        const mode = props.selectionMode === "multiple" ? "multiple" : "single";
        const selectedItems =
            props.selectedNodes.type === "Multi"
                ? props.selectedNodes.selection
                : props.selectedNodes.selection === undefined
                ? []
                : [props.selectedNodes.selection];
        const nodesBySourceId = getNodeIdsBySourceId(acceptedSnapshot.engine);
        const availableSelectedItems = selectedItems.filter(item => nodesBySourceId.has(item.id));
        const selectedNodeIds = availableSelectedItems.flatMap(item => {
            const nodeId = nodesBySourceId.get(item.id);
            return nodeId === undefined ? [] : [nodeId];
        });
        const wanted = new Set(mode === "single" ? selectedNodeIds.slice(0, 1) : selectedNodeIds);
        if (snapshotKey === acceptedSnapshot.key && availableSelectedItems.length !== selectedItems.length) {
            setSelectedObjects(props.selectedNodes, availableSelectedItems);
        }
        const current = acceptedSnapshot.engine.getState().selectedNodeIds;
        current.forEach(nodeId => {
            if (!wanted.has(nodeId)) {
                acceptedSnapshot.engine.deselectNode(nodeId);
            }
        });
        wanted.forEach(nodeId => {
            if (!current.has(nodeId)) {
                acceptedSnapshot.engine.selectNode(nodeId);
            }
        });
        const selectedId = acceptedSnapshot.engine.getSelectedNodes()[0]?.id;
        if (
            props.selectedNodeId?.status === "available" &&
            !props.selectedNodeId.readOnly &&
            props.selectedNodeId.value !== selectedId
        ) {
            props.selectedNodeId.setValue(selectedId);
        }
    }, [acceptedSnapshot, props.selectedNodeId, props.selectedNodes, props.selectionMode, snapshotKey]);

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
            {result.warnings && result.warnings.length > 0 && (
                <ul className="advanced-tree__warnings" role="status" aria-live="polite">
                    {result.warnings.map(warning => (
                        <li key={warning}>{warning}</li>
                    ))}
                </ul>
            )}
            {acceptedSnapshot !== null && (
                <TreeView
                    engine={acceptedSnapshot.engine}
                    layout="grid"
                    hierarchyColumnTitle={props.hierarchyCaption?.value ?? DEFAULT_HIERARCHY_CAPTION}
                    hierarchyTextWrapping={props.hierarchyTextWrapping === "noWrap" ? "noWrap" : "wrap"}
                    columns={gridColumns}
                    openNodeWhen={props.showIcons && props.iconPlacement !== "none" ? props.openNodeWhen : "header"}
                    animate={props.animate}
                    showIcons={props.showIcons}
                    iconPlacement={props.iconPlacement}
                    parentNodeIcon={props.parentNodeIcon?.value}
                    leafNodeIcon={props.leafNodeIcon?.value}
                    expandedIcon={props.expandedIcon?.value}
                    collapsedIcon={props.collapsedIcon?.value}
                    iconSize={props.iconSize}
                    iconColor={props.iconColor}
                    iconSpacing={props.iconSpacing}
                    showToolbar={props.showToolbar}
                    showSearch={props.showSearch}
                    showExpandAll={props.showExpandAll}
                    showCollapseAll={props.showCollapseAll}
                    searchPlaceholder={props.searchPlaceholder}
                    selectionMode={props.selectionMode}
                    allowDeselection={props.allowDeselection}
                    onNodeClick={node => runListAction(props.onClick, node.source)}
                    onNodeDoubleClick={node => runListAction(props.onDoubleClick, node.source)}
                    onNodeExpand={node => runListAction(props.onExpand, node.source)}
                    onNodeCollapse={node => runListAction(props.onCollapse, node.source)}
                    onNodeSelect={node => {
                        const engine = acceptedSnapshot.engine;
                        const selected = engine.getSelectedNodes();
                        const selectedObjects = selected.flatMap(item =>
                            item.source === undefined ? [] : [item.source]
                        );
                        if (props.selectedNodes !== undefined) {
                            setSelectedObjects(props.selectedNodes, selectedObjects);
                        }
                        const outputNode = selected[0];
                        if (
                            props.selectedNodeId?.status === "available" &&
                            !props.selectedNodeId.readOnly &&
                            props.selectedNodeId.value !== outputNode?.id
                        ) {
                            props.selectedNodeId.setValue(outputNode?.id);
                        }
                        runListAction(props.onSelection, node.source);
                    }}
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

function toGridColumns(columns: ColumnsType[]): ReadonlyArray<TreeGridColumn<never, ObjectItem>> {
    return columns.map((column, index): TreeGridColumn<never, ObjectItem> => {
        const isManualWidth = column.width === "manual";
        const common = {
            id: `column-${index}`,
            title: column.header?.value?.trim() || `Column ${index + 1}`,
            width: isManualWidth ? Math.max(MIN_MANUAL_WIDTH, column.size) : AUTO_FILL_MIN_WIDTH,
            flexible: !isManualWidth,
            align: toGridAlignment(column.alignment),
            textWrapping: column.textWrapping === "noWrap" ? "noWrap" : "wrap"
        } as const;

        switch (column.showContentAs) {
            case "dynamicText":
                return {
                    ...common,
                    getValue: node =>
                        node.source === undefined ? "" : column.dynamicText?.get(node.source).value ?? ""
                };
            case "customContent":
                return {
                    ...common,
                    getValue: () => "",
                    renderCell: node => (node.source === undefined ? undefined : column.content?.get(node.source))
                };
            default: {
                const numericAttribute =
                    column.attribute?.type === "Integer" ||
                    column.attribute?.type === "Long" ||
                    column.attribute?.type === "Decimal";
                const getAttribute = (
                    node: TreeNode<never, ObjectItem>
                ): ReturnType<NonNullable<ColumnsType["attribute"]>["get"]> | undefined =>
                    node.source === undefined || column.attribute === undefined
                        ? undefined
                        : column.attribute.get(node.source);
                return {
                    ...common,
                    getValue: node => getAttribute(node)?.displayValue ?? "",
                    formatValue: node => {
                        const attributeValue = getAttribute(node);
                        if (attributeValue === undefined || !numericAttribute || column.formatType === "none") {
                            return attributeValue?.displayValue ?? "";
                        }
                        if (attributeValue.status !== "available") {
                            return attributeValue.displayValue ?? "";
                        }
                        const formatted = formatNumericValue(attributeValue.value, column);
                        return (
                            formatted ?? (attributeValue.value === undefined ? "" : attributeValue.displayValue ?? "")
                        );
                    },
                    getCellPresentation: node => {
                        const attributeValue = getAttribute(node);
                        if (attributeValue?.status !== "available") {
                            return undefined;
                        }
                        const rawValue = attributeValue.value;
                        return getCellPresentation(rawValue, {
                            enabled: column.conditionalStyling,
                            operator: column.conditionOperator,
                            comparisonValue: column.comparisonValue,
                            textColor: column.conditionalTextColor,
                            backgroundColor: column.conditionalBackgroundColor,
                            fontWeight: column.conditionalFontWeight,
                            showStatusIndicator: column.showStatusIndicator,
                            varianceEnabled: column.varianceStyling,
                            positiveTextColor: column.positiveTextColor,
                            positiveBackgroundColor: column.positiveBackgroundColor,
                            negativeTextColor: column.negativeTextColor,
                            negativeBackgroundColor: column.negativeBackgroundColor,
                            zeroTextColor: column.zeroTextColor,
                            zeroBackgroundColor: column.zeroBackgroundColor
                        });
                    }
                };
            }
        }
    });
}

function toGridAlignment(alignment: ColumnsType["alignment"]): "start" | "center" | "end" {
    return alignment === "right" ? "end" : alignment === "center" ? "center" : "start";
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

function getNodeIdsBySourceId(engine: TreeEngine<never, ObjectItem>): Map<string, string> {
    const result = new Map<string, string>();
    const pending = engine.getRootNodes().slice().reverse();
    while (pending.length > 0) {
        const node = pending.pop();
        if (node === undefined) {
            continue;
        }
        if (node.source !== undefined) {
            result.set(node.source.id, node.id);
        }
        for (let index = node.children.length - 1; index >= 0; index--) {
            pending.push(node.children[index]);
        }
    }
    return result;
}

function runListAction(action: ListActionValue | undefined, item: ObjectItem | undefined): void {
    if (action === undefined || item === undefined) {
        return;
    }
    try {
        const actionValue = action.get(item);
        if (!actionValue.canExecute || actionValue.isExecuting) {
            return;
        }
        actionValue.execute();
    } catch (error) {
        // Mendix ActionValue.execute returns void; asynchronous action failures are handled by the Mendix runtime.
        console.error("Advanced Tree action failed to start.", error);
    }
}

function setSelectedObjects(selection: AdvancedTreeContainerProps["selectedNodes"], items: ObjectItem[]): void {
    try {
        if (selection.type === "Multi") {
            selection.setSelection(items);
        } else {
            selection.setSelection(items[0]);
        }
    } catch (error) {
        // A selected object can become unavailable during a datasource refresh.
        console.error("Advanced Tree could not update the Mendix selection.", error);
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
        message =
            "Still loading the complete data set needed to build the tree. Check for a datasource row limit or a surrounding widget that paginates the list.";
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
                case "MISSING_PARENT_ASSOCIATION_MAPPING":
                    return "A Parent association is required.";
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
