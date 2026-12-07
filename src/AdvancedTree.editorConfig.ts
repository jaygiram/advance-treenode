import { AdvancedTreePreviewProps } from "../typings/AdvancedTreeProps";

export type Platform = "web" | "desktop";

export type Properties = PropertyGroup[];

type PropertyGroup = {
    caption: string;
    propertyGroups?: PropertyGroup[];
    properties?: Property[];
};

type Property = {
    key: string;
    caption: string;
    description?: string;
    objectHeaders?: string[]; // used for customizing object grids
    objects?: ObjectProperties[];
    properties?: Properties[];
};

type ObjectProperties = {
    properties: PropertyGroup[];
    captions?: string[]; // used for customizing object grids
};

export type Problem = {
    property?: string; // key of the property, at which the problem exists
    severity?: "error" | "warning" | "deprecation"; // default = "error"
    message: string; // description of the problem
    studioMessage?: string; // studio-specific message, defaults to message
    url?: string; // link with more information about the problem
    studioUrl?: string; // studio-specific link
};

type BaseProps = {
    type: "Image" | "Container" | "RowLayout" | "Text" | "DropZone" | "Selectable" | "Datasource";
    grow?: number; // optionally sets a growth factor if used in a layout (default = 1)
};

type ImageProps = BaseProps & {
    type: "Image";
    document?: string; // svg image
    data?: string; // base64 image
    property?: object; // widget image property object from Values API
    width?: number; // sets a fixed maximum width
    height?: number; // sets a fixed maximum height
};

type ContainerProps = BaseProps & {
    type: "Container" | "RowLayout";
    children: PreviewProps[]; // any other preview element
    borders?: boolean; // sets borders around the layout to visually group its children
    borderRadius?: number; // integer. Can be used to create rounded borders
    backgroundColor?: string; // HTML color, formatted #RRGGBB
    borderWidth?: number; // sets the border width
    padding?: number; // integer. adds padding around the container
};

type RowLayoutProps = ContainerProps & {
    type: "RowLayout";
    columnSize?: "fixed" | "grow"; // default is fixed
};

type TextProps = BaseProps & {
    type: "Text";
    content: string; // text that should be shown
    fontSize?: number; // sets the font size
    fontColor?: string; // HTML color, formatted #RRGGBB
    bold?: boolean;
    italic?: boolean;
};

type DropZoneProps = BaseProps & {
    type: "DropZone";
    property: object; // widgets property object from Values API
    placeholder: string; // text to be shown inside the dropzone when empty
    showDataSourceHeader?: boolean; // true by default. Toggles whether to show a header containing information about the datasource
};

type SelectableProps = BaseProps & {
    type: "Selectable";
    object: object; // object property instance from the Value API
    child: PreviewProps; // any type of preview property to visualize the object instance
};

type DatasourceProps = BaseProps & {
    type: "Datasource";
    property: object | null; // datasource property object from Values API
    child?: PreviewProps; // any type of preview property component (optional)
};

export type PreviewProps =
    | ImageProps
    | ContainerProps
    | RowLayoutProps
    | TextProps
    | DropZoneProps
    | SelectableProps
    | DatasourceProps;

export function getProperties(
    values: AdvancedTreePreviewProps,
    defaultProperties: Properties /* , target: Platform*/
): Properties {
    return defaultProperties.map(group => ({
        ...group,
        properties: group.properties?.filter(
            property => property.key !== "customHeader" || values.headerType === "custom"
        )
    }));
}

export function check(values: AdvancedTreePreviewProps): Problem[] {
    if (values.nodeIdStrategy === "businessAttribute" && !values.nodeIdAttribute) {
        return [
            {
                property: "nodeIdAttribute",
                severity: "error",
                message: "Configure a Node ID attribute when using the Business ID attribute strategy."
            }
        ];
    }
    return [];
}

export function getPreview(values: AdvancedTreePreviewProps, _isDarkMode: boolean, _version: number[]): PreviewProps {
    const headerPreview: PreviewProps =
        values.headerType === "custom"
            ? {
                  type: "DropZone",
                  property: values.customHeader,
                  placeholder: "Drop one or more widgets in the node header",
                  showDataSourceHeader: false
              }
            : {
                  type: "Text",
                  content: "Text header uses the Label attribute",
                  fontSize: 12
              };

    return {
        type: "Datasource",
        property: values.dataSource,
        child: {
            type: "Container",
            borders: true,
            padding: 8,
            children: [
                { type: "Text", content: "Custom node header", bold: true },
                headerPreview,
                { type: "Text", content: "Expanded node content", bold: true },
                {
                    type: "DropZone",
                    property: values.expandedContent,
                    placeholder: "Place widgets here",
                    showDataSourceHeader: false
                }
            ]
        }
    };
}

// export function getCustomCaption(values: AdvancedTreePreviewProps, platform: Platform): string {
//     return "AdvancedTree";
// }
