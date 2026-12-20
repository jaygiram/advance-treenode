/**
 * This file was generated from AdvancedTree.xml
 * WARNING: All changes made to this file will be overwritten
 * @author Mendix Widgets Framework Team
 */
import {
    DynamicValue,
    EditableValue,
    ListActionValue,
    ListAttributeValue,
    ListExpressionValue,
    ListReferenceValue,
    ListValue,
    ListWidgetValue,
    SelectionMultiValue,
    SelectionSingleValue,
    WebIcon
} from "mendix";
import { ComponentType, CSSProperties, ReactNode } from "react";

export type HierarchyTextWrappingEnum = "wrap" | "noWrap";

export type HierarchyModeEnum = "association" | "attribute";

export type NodeIdStrategyEnum = "businessAttribute" | "objectGuid";

export type OrphanHandlingEnum = "treatAsRoot" | "error";

export type LabelWidthEnum = "autoFill" | "manual";

export interface LabelsType {
    caption: string;
    labelWidth: LabelWidthEnum;
    size: number;
    content?: ListWidgetValue;
}

export type HeaderTypeEnum = "text" | "custom";

export type OpenNodeWhenEnum = "header" | "icon";

export type IconPlacementEnum = "left" | "right" | "none";

export type ToolbarActionsPositionEnum = "left" | "right";

export type HeightModeEnum = "maxHeight" | "auto" | "fixed" | "fill";

export type HeightUnitEnum = "pixels" | "viewport";

export type CheckboxEditableEnum = "default" | "never" | "conditionally";

export type CheckboxReadOnlyStyleEnum = "dataView" | "control" | "text";

export type SelectionModeEnum = "single" | "multiple";

export interface LabelsPreviewType {
    caption: string;
    labelWidth: LabelWidthEnum;
    size: number | null;
    content: { widgetCount: number; renderer: ComponentType<{ children: ReactNode; caption?: string }> };
}

export interface AdvancedTreeContainerProps {
    name: string;
    class: string;
    style?: CSSProperties;
    tabIndex?: number;
    dataSource: ListValue;
    labelAttribute?: ListAttributeValue<string>;
    levelAttribute?: ListAttributeValue<string>;
    hierarchyCaption?: DynamicValue<string>;
    hierarchyTextWrapping: HierarchyTextWrappingEnum;
    hierarchyMode: HierarchyModeEnum;
    parentAssociation?: ListReferenceValue;
    nodeIdStrategy: NodeIdStrategyEnum;
    nodeIdAttribute?: ListAttributeValue<string>;
    parentIdAttribute?: ListAttributeValue<string>;
    orphanHandling: OrphanHandlingEnum;
    rootParentId: string;
    labels: LabelsType[];
    headerType: HeaderTypeEnum;
    customHeader?: ListWidgetValue;
    expandedContent?: ListWidgetValue;
    openNodeWhen: OpenNodeWhenEnum;
    startExpanded: boolean;
    initialExpandDepth: number;
    animate: boolean;
    showIcons: boolean;
    iconPlacement: IconPlacementEnum;
    parentNodeIcon?: DynamicValue<WebIcon>;
    leafNodeIcon?: DynamicValue<WebIcon>;
    expandedIcon?: DynamicValue<WebIcon>;
    collapsedIcon?: DynamicValue<WebIcon>;
    iconSize: number;
    iconColor: string;
    iconSpacing: number;
    showToolbar: boolean;
    toolbarTitle?: DynamicValue<string>;
    showSearch: boolean;
    showExpandAll: boolean;
    showCollapseAll: boolean;
    searchPlaceholder: string;
    toolbarActionsPosition: ToolbarActionsPositionEnum;
    heightMode: HeightModeEnum;
    heightValue: number;
    heightUnit: HeightUnitEnum;
    showCheckboxes: boolean;
    checkedAttribute?: ListAttributeValue<boolean>;
    onCheckboxChange?: ListActionValue;
    onCheckboxEnter?: ListActionValue;
    onCheckboxLeave?: ListActionValue;
    checkboxEditable: CheckboxEditableEnum;
    checkboxEditableExpression?: ListExpressionValue<boolean>;
    checkboxReadOnlyStyle: CheckboxReadOnlyStyleEnum;
    checkboxVisible?: ListExpressionValue<boolean>;
    onClick?: ListActionValue;
    onDoubleClick?: ListActionValue;
    onSelection?: ListActionValue;
    onDeselection?: ListActionValue;
    onExpand?: ListActionValue;
    onCollapse?: ListActionValue;
    selectionMode: SelectionModeEnum;
    allowDeselection: boolean;
    selectedNodes: SelectionSingleValue | SelectionMultiValue;
    selectedNodeId?: EditableValue<string>;
    enableHierarchyColumnResize: boolean;
    hierarchyColumnDefaultWidth: number;
    hierarchyColumnMinWidth: number;
    hierarchyColumnMaxWidth: number;
    persistHierarchyColumnWidth: boolean;
}

export interface AdvancedTreePreviewProps {
    /**
     * @deprecated Deprecated since version 9.18.0. Please use class property instead.
     */
    className: string;
    class: string;
    style: string;
    styleObject?: CSSProperties;
    readOnly: boolean;
    renderMode: "design" | "xray" | "structure";
    translate: (text: string) => string;
    dataSource: {} | { caption: string } | { type: string } | null;
    labelAttribute: string;
    levelAttribute: string;
    hierarchyCaption: string;
    hierarchyTextWrapping: HierarchyTextWrappingEnum;
    hierarchyMode: HierarchyModeEnum;
    parentAssociation: string;
    nodeIdStrategy: NodeIdStrategyEnum;
    nodeIdAttribute: string;
    parentIdAttribute: string;
    orphanHandling: OrphanHandlingEnum;
    rootParentId: string;
    labels: LabelsPreviewType[];
    headerType: HeaderTypeEnum;
    customHeader: { widgetCount: number; renderer: ComponentType<{ children: ReactNode; caption?: string }> };
    expandedContent: { widgetCount: number; renderer: ComponentType<{ children: ReactNode; caption?: string }> };
    openNodeWhen: OpenNodeWhenEnum;
    startExpanded: boolean;
    initialExpandDepth: number | null;
    animate: boolean;
    showIcons: boolean;
    iconPlacement: IconPlacementEnum;
    parentNodeIcon:
        | { type: "glyph"; iconClass: string }
        | { type: "image"; imageUrl: string; iconUrl: string }
        | { type: "icon"; iconClass: string }
        | undefined;
    leafNodeIcon:
        | { type: "glyph"; iconClass: string }
        | { type: "image"; imageUrl: string; iconUrl: string }
        | { type: "icon"; iconClass: string }
        | undefined;
    expandedIcon:
        | { type: "glyph"; iconClass: string }
        | { type: "image"; imageUrl: string; iconUrl: string }
        | { type: "icon"; iconClass: string }
        | undefined;
    collapsedIcon:
        | { type: "glyph"; iconClass: string }
        | { type: "image"; imageUrl: string; iconUrl: string }
        | { type: "icon"; iconClass: string }
        | undefined;
    iconSize: number | null;
    iconColor: string;
    iconSpacing: number | null;
    showToolbar: boolean;
    toolbarTitle: string;
    showSearch: boolean;
    showExpandAll: boolean;
    showCollapseAll: boolean;
    searchPlaceholder: string;
    toolbarActionsPosition: ToolbarActionsPositionEnum;
    heightMode: HeightModeEnum;
    heightValue: number | null;
    heightUnit: HeightUnitEnum;
    showCheckboxes: boolean;
    checkedAttribute: string;
    onCheckboxChange: {} | null;
    onCheckboxEnter: {} | null;
    onCheckboxLeave: {} | null;
    checkboxEditable: CheckboxEditableEnum;
    checkboxEditableExpression: string;
    checkboxReadOnlyStyle: CheckboxReadOnlyStyleEnum;
    checkboxVisible: string;
    onClick: {} | null;
    onDoubleClick: {} | null;
    onSelection: {} | null;
    onDeselection: {} | null;
    onExpand: {} | null;
    onCollapse: {} | null;
    selectionMode: SelectionModeEnum;
    allowDeselection: boolean;
    selectedNodes: "Single" | "Multi";
    selectedNodeId: string;
    enableHierarchyColumnResize: boolean;
    hierarchyColumnDefaultWidth: number | null;
    hierarchyColumnMinWidth: number | null;
    hierarchyColumnMaxWidth: number | null;
    persistHierarchyColumnWidth: boolean;
}
