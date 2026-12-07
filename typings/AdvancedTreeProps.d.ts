/**
 * This file was generated from AdvancedTree.xml
 * WARNING: All changes made to this file will be overwritten
 * @author Mendix Widgets Framework Team
 */
import { ListAttributeValue, ListValue } from "mendix";
import { CSSProperties } from "react";

export type NodeIdStrategyEnum = "objectGuid" | "businessAttribute";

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
}
