import { ReactElement, useEffect, useMemo, useRef, useState } from "react";
import type { ListActionValue, ListAttributeValue, ObjectItem } from "mendix";
import { TreeView } from "./components/TreeView/TreeView";
import type { TreeCheckboxState, TreeGridLabel } from "./components/TreeView/TreeView.types";
import { TreeEngine } from "./core/engine/TreeEngine";
import {
    adaptFlatDatasource,
    requestFullDataSource,
    type FlatDatasourceAttributeIssue,
    type FlatDatasourceError,
    type FlatDatasourceInput,
    type FlatDatasourceResult,
    type FlatIdentityMapping
} from "./adapters/mendix/flat";

import { AdvancedTreeContainerProps, LabelsType } from "../typings/AdvancedTreeProps";

import "./ui/AdvancedTree.css";

type AdvancedTreePropsWithCheckbox = AdvancedTreeContainerProps & {
    checkedAttribute?: ListAttributeValue<boolean>;
    showCheckboxes?: boolean;
};
const DEFAULT_HIERARCHY_CAPTION = "Tree / Level";
const AUTO_FILL_MIN_WIDTH = 120;
const MIN_MANUAL_WIDTH = 40;

type SnapshotRecords = NonNullable<FlatDatasourceInput["previousRecords"]>;

interface AcceptedDatasourceSnapshot {
    key: string;
    records: SnapshotRecords;
    engine: TreeEngine<never, ObjectItem>;
}

export function AdvancedTree(props: AdvancedTreePropsWithCheckbox): ReactElement {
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

function FlatDatasourceTree({ props }: { props: AdvancedTreePropsWithCheckbox }): ReactElement {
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
    props: AdvancedTreePropsWithCheckbox;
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
    const gridLabels = useMemo(() => toGridLabels(props.labels ?? []), [props.labels]);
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

    const nodeIdsBySourceId = useMemo(
        () => (acceptedSnapshot === null ? null : getNodeIdsBySourceId(acceptedSnapshot.engine)),
        [acceptedSnapshot]
    );
    // Mendix owns the selection: what is highlighted is always derived from it, never from a second copy.
    const controlledSelectedNodeIds = useMemo(() => {
        if (props.selectedNodes === undefined || nodeIdsBySourceId === null) {
            return undefined;
        }
        const items =
            props.selectedNodes.type === "Multi"
                ? props.selectedNodes.selection
                : props.selectedNodes.selection === undefined
                ? []
                : [props.selectedNodes.selection];
        const ids = items.flatMap(item => {
            const nodeId = nodeIdsBySourceId.get(item.id);
            return nodeId === undefined ? [] : [nodeId];
        });
        return new Set(props.selectionMode === "multiple" ? ids : ids.slice(0, 1));
    }, [nodeIdsBySourceId, props.selectedNodes, props.selectionMode]);

    const controlledCheckedNodeIds = useMemo(() => {
        if (props.checkedAttribute === undefined || acceptedSnapshot === null) {
            return undefined;
        }

        const checkedIds = new Set<string>();
        const pending = acceptedSnapshot.engine.getRootNodes().slice();

        while (pending.length > 0) {
            const node = pending.pop();
            if (node === undefined) {
                continue;
            }

            if (node.source !== undefined) {
                const value = props.checkedAttribute.get(node.source);
                if (value.status === "available" && value.value === true) {
                    checkedIds.add(node.id);
                }
            }

            pending.push(...node.children);
        }

        return checkedIds;
    }, [acceptedSnapshot, props.checkedAttribute]);

    // A selection action can be requested while the previous one is still running. Dropping it would leave the
    // data (e.g. a helper object created by the action) out of step with the selected row, so keep the latest.
    const pendingSelectionAction = useRef<{ kind: "select" | "deselect"; item: ObjectItem } | null>(null);
    // Runs after every render: Mendix re-renders when an action finishes, which is when the queued one can start.
    useEffect(() => {
        const pending = pendingSelectionAction.current;
        if (pending === null) {
            return;
        }
        const action = pending.kind === "select" ? props.onSelection : props.onDeselection;
        if (tryRunListAction(action, pending.item) !== "busy") {
            pendingSelectionAction.current = null;
        }
    });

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
                    labels={gridLabels}
                    hierarchyColumnTitle={props.hierarchyCaption?.value ?? DEFAULT_HIERARCHY_CAPTION}
                    renderHierarchyLevel={
                        props.levelAttribute === undefined
                            ? undefined
                            : node => {
                                  const source = node.source;
                                  if (source === undefined) {
                                      return undefined;
                                  }
                                  const value = props.levelAttribute?.get(source);
                                  return value?.status === "available" && typeof value.value === "string"
                                      ? value.value
                                      : undefined;
                              }
                    }
                    hierarchyTextWrapping={props.hierarchyTextWrapping === "noWrap" ? "noWrap" : "wrap"}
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
                    toolbarTitle={props.toolbarTitle?.status === "available" ? props.toolbarTitle.value : undefined}
                    heightMode={props.heightMode}
                    height={`${props.heightValue}${props.heightUnit === "viewport" ? "vh" : "px"}`}
                    showSearch={props.showSearch}
                    showExpandAll={props.showExpandAll}
                    showCollapseAll={props.showCollapseAll}
                    searchPlaceholder={props.searchPlaceholder}
                    toolbarActionsPosition={props.toolbarActionsPosition}
                    selectionMode={props.selectionMode}
                    allowDeselection={props.allowDeselection}
                    onNodeClick={node => runListAction(props.onClick, node.source)}
                    onNodeDoubleClick={node => runListAction(props.onDoubleClick, node.source)}
                    onNodeExpand={node => runListAction(props.onExpand, node.source)}
                    onNodeCollapse={node => runListAction(props.onCollapse, node.source)}
                    selectedNodeIds={controlledSelectedNodeIds}
                    showCheckboxes={props.showCheckboxes ?? true}
                    getCheckboxState={node => resolveCheckboxState(props, node.source)}
                    onCheckboxFocus={node => runListAction(props.onCheckboxEnter, node.source)}
                    onCheckboxBlur={node => runListAction(props.onCheckboxLeave, node.source)}
                    checkedNodeIds={controlledCheckedNodeIds}
                    onCheckedChange={change => {
                        if (props.checkedAttribute === undefined) {
                            return;
                        }

                        const nextCheckedIds = new Set(change.nodeIds);
                        const pending = acceptedSnapshot.engine.getRootNodes().slice();

                        while (pending.length > 0) {
                            const node = pending.pop();
                            if (node === undefined) {
                                continue;
                            }

                            if (node.source !== undefined) {
                                const attribute = props.checkedAttribute.get(node.source);
                                const shouldBeChecked = nextCheckedIds.has(node.id);

                                if (
                                    attribute.status === "available" &&
                                    !attribute.readOnly &&
                                    attribute.value !== shouldBeChecked
                                ) {
                                    attribute.setValue(shouldBeChecked);
                                }
                            }

                            pending.push(...node.children);
                        }

                        runListAction(props.onCheckboxChange, change.node.source);
                    }}
                    enableHierarchyColumnResize={props.enableHierarchyColumnResize}
                    hierarchyColumnDefaultWidth={props.hierarchyColumnDefaultWidth}
                    hierarchyColumnMinWidth={props.hierarchyColumnMinWidth}
                    hierarchyColumnMaxWidth={props.hierarchyColumnMaxWidth}
                    persistHierarchyColumnWidth={props.persistHierarchyColumnWidth}
                    hierarchyColumnStorageKey={`advanced-tree:${props.name || "unnamed"}:hierarchy-width`}
                    onSelectionChange={change => {
                        const engine = acceptedSnapshot.engine;
                        const selectedObjects = change.nodeIds.flatMap(nodeId => {
                            const source = engine.getNode(nodeId)?.source;
                            return source === undefined ? [] : [source];
                        });
                        if (props.selectedNodes !== undefined) {
                            setSelectedObjects(props.selectedNodes, selectedObjects);
                        }
                        const outputNodeId = change.nodeIds[0];
                        if (
                            props.selectedNodeId?.status === "available" &&
                            !props.selectedNodeId.readOnly &&
                            props.selectedNodeId.value !== outputNodeId
                        ) {
                            props.selectedNodeId.setValue(outputNodeId);
                        }
                        const changedItem = change.node.source;
                        if (changedItem !== undefined) {
                            const action = change.type === "select" ? props.onSelection : props.onDeselection;
                            pendingSelectionAction.current =
                                tryRunListAction(action, changedItem) === "busy"
                                    ? { kind: change.type, item: changedItem }
                                    : null;
                        }
                    }}
                    renderLabelContent={(label, node) => {
                        const source = node.source;
                        const index = gridLabels.findIndex(item => item.id === label.id);
                        const content = index >= 0 ? props.labels?.[index]?.content : undefined;
                        return source === undefined || content === undefined ? undefined : content.get(source);
                    }}
                    renderNodeHeader={
                        customHeader === undefined
                            ? undefined
                            : node => {
                                  const source = node.source;
                                  return source === undefined ? undefined : customHeader.get(source);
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

function toGridLabels(labels: readonly LabelsType[]): readonly TreeGridLabel[] {
    return labels.map((label, index) => {
        const flexible = label.labelWidth !== "manual";
        const configuredWidth = Number.isFinite(label.size) ? label.size : 150;
        return {
            id: `label-${index}`,
            caption: label.caption?.trim() || `Label ${index + 1}`,
            width: flexible ? AUTO_FILL_MIN_WIDTH : Math.min(1200, Math.max(MIN_MANUAL_WIDTH, configuredWidth)),
            flexible,
            hasContent: label.content !== undefined && typeof label.content.get === "function"
        };
    });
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

/**
 * Resolves, for one node, whether its checkbox is shown, whether it can be edited and how a read-only
 * checkbox is drawn. Mirrors the Visible / Editable / Read-only style options of the Mendix check box.
 */
function resolveCheckboxState(props: AdvancedTreePropsWithCheckbox, source: ObjectItem | undefined): TreeCheckboxState {
    let visible = true;
    if (props.checkboxVisible !== undefined && source !== undefined) {
        const value = props.checkboxVisible.get(source);
        visible = value.status === "available" && value.value === true;
    }

    let editable = props.checkboxEditable !== "never";
    if (props.checkboxEditable === "conditionally") {
        const value = source === undefined ? undefined : props.checkboxEditableExpression?.get(source);
        editable = value?.status === "available" && value.value === true;
    }
    if (editable && props.checkedAttribute !== undefined && source !== undefined) {
        // Default editability also follows the attribute's own access rules.
        const attribute = props.checkedAttribute.get(source);
        if (attribute.status === "available" && attribute.readOnly) {
            editable = false;
        }
    }

    return { visible, editable, readOnlyStyle: props.checkboxReadOnlyStyle === "text" ? "text" : "control" };
}

function runListAction(action: ListActionValue | undefined, item: ObjectItem | undefined): void {
    tryRunListAction(action, item);
}

type ListActionOutcome = "executed" | "skipped" | "busy";

function tryRunListAction(action: ListActionValue | undefined, item: ObjectItem | undefined): ListActionOutcome {
    if (action === undefined || item === undefined) {
        return "skipped";
    }
    try {
        const actionValue = action.get(item);
        if (actionValue.isExecuting) {
            return "busy";
        }
        if (!actionValue.canExecute) {
            return "skipped";
        }
        actionValue.execute();
        return "executed";
    } catch (error) {
        // Mendix ActionValue.execute returns void; asynchronous action failures are handled by the Mendix runtime.
        console.error("Advanced Tree action failed to start.", error);
        return "skipped";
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
