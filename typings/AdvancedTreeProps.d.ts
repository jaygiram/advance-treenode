/**
 * This file was generated from AdvancedTree.xml
 * WARNING: All changes made to this file will be overwritten
 * @author Mendix Widgets Framework Team
 */
import { ListAttributeValue, ListReferenceValue, ListValue, ListWidgetValue } from "mendix";
import { ComponentType, CSSProperties, ReactNode } from "react";

export type NodeIdStrategyEnum = "objectGuid" | "businessAttribute";

export type HeaderTypeEnum = "text" | "custom";

export type OpenNodeWhenEnum = "header" | "icon";

export interface AdvancedTreeContainerProps {
    name: string;
    class: string;
    style?: CSSProperties;
    tabIndex?: number;
    sampleText: string;
    dataSource: ListValue;
    nodeIdStrategy: NodeIdStrategyEnum;
    nodeIdAttribute?: ListAttributeValue<string>;
    parentIdAttribute: ListAttributeValue<string>;
    labelAttribute: ListAttributeValue<string>;
    parentAssociation?: ListReferenceValue;
    headerType: HeaderTypeEnum;
    customHeader?: ListWidgetValue;
    expandedContent?: ListWidgetValue;
    openNodeWhen: OpenNodeWhenEnum;
    startExpanded: boolean;
    animate: boolean;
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
    sampleText: string;
    dataSource: {} | { caption: string } | { type: string } | null;
    nodeIdStrategy: NodeIdStrategyEnum;
    nodeIdAttribute: string;
    parentIdAttribute: string;
    labelAttribute: string;
    parentAssociation: string;
    headerType: HeaderTypeEnum;
    customHeader: { widgetCount: number; renderer: ComponentType<{ children: ReactNode; caption?: string }> };
    expandedContent: { widgetCount: number; renderer: ComponentType<{ children: ReactNode; caption?: string }> };
    openNodeWhen: OpenNodeWhenEnum;
    startExpanded: boolean;
    animate: boolean;
}
