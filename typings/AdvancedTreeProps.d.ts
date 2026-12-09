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
import { Big } from "big.js";

export type HierarchyModeEnum = "association" | "attribute";

export type NodeIdStrategyEnum = "businessAttribute" | "objectGuid";

export type OrphanHandlingEnum = "treatAsRoot" | "error";

export type HeaderTypeEnum = "text" | "custom";

export type OpenNodeWhenEnum = "header" | "icon";

export type IconPlacementEnum = "left" | "right" | "none";

export type SelectionModeEnum = "single" | "multiple";

export type HierarchyTextWrappingEnum = "wrap" | "noWrap";

export type ShowContentAsEnum = "attribute" | "dynamicText" | "customContent";

export type WidthEnum = "autoFill" | "manual";

export type AlignmentEnum = "left" | "center" | "right";

export type TextWrappingEnum = "wrap" | "noWrap";

export type FormatTypeEnum = "none" | "integer" | "decimal" | "percentage" | "currency";

export type ConditionOperatorEnum =
    | "greaterThan"
    | "lessThan"
    | "equal"
    | "notEqual"
    | "greaterThanOrEqual"
    | "lessThanOrEqual"
    | "positive"
    | "negative"
    | "zero"
    | "empty";

export type ConditionalFontWeightEnum = "normal" | "medium" | "bold";

export interface ColumnsType {
    header?: DynamicValue<string>;
    showContentAs: ShowContentAsEnum;
    attribute?: ListAttributeValue<Big | boolean | Date | string>;
    dynamicText?: ListExpressionValue<string>;
    content?: ListWidgetValue;
    width: WidthEnum;
    size: number;
    alignment: AlignmentEnum;
    textWrapping: TextWrappingEnum;
    formatType: FormatTypeEnum;
    locale: string;
    minimumFractionDigits: number;
    maximumFractionDigits: number;
    currencyCode: string;
    useGrouping: boolean;
    conditionalStyling: boolean;
    conditionOperator: ConditionOperatorEnum;
    comparisonValue: string;
    conditionalTextColor: string;
    conditionalBackgroundColor: string;
    conditionalFontWeight: ConditionalFontWeightEnum;
    showStatusIndicator: boolean;
    varianceStyling: boolean;
    positiveTextColor: string;
    positiveBackgroundColor: string;
    negativeTextColor: string;
    negativeBackgroundColor: string;
    zeroTextColor: string;
    zeroBackgroundColor: string;
}

export interface ColumnsPreviewType {
    header: string;
    showContentAs: ShowContentAsEnum;
    attribute: string;
    dynamicText: string;
    content: { widgetCount: number; renderer: ComponentType<{ children: ReactNode; caption?: string }> };
    width: WidthEnum;
    size: number | null;
    alignment: AlignmentEnum;
    textWrapping: TextWrappingEnum;
    formatType: FormatTypeEnum;
    locale: string;
    minimumFractionDigits: number | null;
    maximumFractionDigits: number | null;
    currencyCode: string;
    useGrouping: boolean;
    conditionalStyling: boolean;
    conditionOperator: ConditionOperatorEnum;
    comparisonValue: string;
    conditionalTextColor: string;
    conditionalBackgroundColor: string;
    conditionalFontWeight: ConditionalFontWeightEnum;
    showStatusIndicator: boolean;
    varianceStyling: boolean;
    positiveTextColor: string;
    positiveBackgroundColor: string;
    negativeTextColor: string;
    negativeBackgroundColor: string;
    zeroTextColor: string;
    zeroBackgroundColor: string;
}

export interface AdvancedTreeContainerProps {
    name: string;
    class: string;
    style?: CSSProperties;
    tabIndex?: number;
    dataSource: ListValue;
    labelAttribute?: ListAttributeValue<string>;
    hierarchyMode: HierarchyModeEnum;
    parentAssociation?: ListReferenceValue;
    nodeIdStrategy: NodeIdStrategyEnum;
    nodeIdAttribute?: ListAttributeValue<string>;
    parentIdAttribute?: ListAttributeValue<string>;
    orphanHandling: OrphanHandlingEnum;
    rootParentId: string;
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
    showSearch: boolean;
    showExpandAll: boolean;
    showCollapseAll: boolean;
    searchPlaceholder: string;
    onClick?: ListActionValue;
    onDoubleClick?: ListActionValue;
    onSelection?: ListActionValue;
    onExpand?: ListActionValue;
    onCollapse?: ListActionValue;
    selectionMode: SelectionModeEnum;
    allowDeselection: boolean;
    selectedNodes: SelectionSingleValue | SelectionMultiValue;
    selectedNodeId?: EditableValue<string>;
    hierarchyCaption?: DynamicValue<string>;
    hierarchyTextWrapping: HierarchyTextWrappingEnum;
    columns: ColumnsType[];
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
    hierarchyMode: HierarchyModeEnum;
    parentAssociation: string;
    nodeIdStrategy: NodeIdStrategyEnum;
    nodeIdAttribute: string;
    parentIdAttribute: string;
    orphanHandling: OrphanHandlingEnum;
    rootParentId: string;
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
    showSearch: boolean;
    showExpandAll: boolean;
    showCollapseAll: boolean;
    searchPlaceholder: string;
    onClick: {} | null;
    onDoubleClick: {} | null;
    onSelection: {} | null;
    onExpand: {} | null;
    onCollapse: {} | null;
    selectionMode: SelectionModeEnum;
    allowDeselection: boolean;
    selectedNodes: "Single" | "Multi";
    selectedNodeId: string;
    hierarchyCaption: string;
    hierarchyTextWrapping: HierarchyTextWrappingEnum;
    columns: ColumnsPreviewType[];
}
