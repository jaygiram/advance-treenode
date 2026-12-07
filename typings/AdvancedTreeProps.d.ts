/**
 * This file was generated from AdvancedTree.xml
 * WARNING: All changes made to this file will be overwritten
 * @author Mendix Widgets Framework Team
 */
import {
    DynamicValue,
    ListAttributeValue,
    ListExpressionValue,
    ListReferenceValue,
    ListValue,
    ListWidgetValue
} from "mendix";
import { ComponentType, CSSProperties, ReactNode } from "react";
import { Big } from "big.js";

export type HierarchyModeEnum = "association" | "attribute";

export type NodeIdStrategyEnum = "businessAttribute" | "objectGuid";

export type OrphanHandlingEnum = "treatAsRoot" | "error";

export type HeaderTypeEnum = "text" | "custom";

export type OpenNodeWhenEnum = "header" | "icon";

export type ShowContentAsEnum = "attribute" | "dynamicText" | "customContent";

export type WidthEnum = "autoFill" | "manual";

export type AlignmentEnum = "left" | "center" | "right";

export interface ColumnsType {
    header?: DynamicValue<string>;
    showContentAs: ShowContentAsEnum;
    attribute?: ListAttributeValue<Big | boolean | Date | string>;
    dynamicText?: ListExpressionValue<string>;
    content?: ListWidgetValue;
    width: WidthEnum;
    size: number;
    alignment: AlignmentEnum;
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
}

export interface AdvancedTreeContainerProps {
    name: string;
    class: string;
    style?: CSSProperties;
    tabIndex?: number;
    dataSource: ListValue;
    labelAttribute: ListAttributeValue<string>;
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
    animate: boolean;
    hierarchyCaption?: DynamicValue<string>;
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
    animate: boolean;
    hierarchyCaption: string;
    columns: ColumnsPreviewType[];
}
