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

const ATTRIBUTE_MODE_ONLY_PROPERTIES = ["nodeIdStrategy", "nodeIdAttribute", "parentIdAttribute", "rootParentId"];
const ICON_PROPERTIES = [
    "iconPlacement",
    "parentNodeIcon",
    "leafNodeIcon",
    "expandedIcon",
    "collapsedIcon",
    "iconSize",
    "iconColor",
    "iconSpacing"
];

export function getProperties(
    values: AdvancedTreePreviewProps,
    defaultProperties: Properties /* , target: Platform*/
): Properties {
    const hidden = new Set<string>();
    if (values.hierarchyMode === "association") {
        ATTRIBUTE_MODE_ONLY_PROPERTIES.forEach(key => hidden.add(key));
    } else {
        hidden.add("parentAssociation");
        if (values.nodeIdStrategy !== "businessAttribute") {
            hidden.add("nodeIdAttribute");
        }
    }
    if (values.headerType !== "custom") {
        hidden.add("customHeader");
    }
    if (!values.showIcons) {
        ICON_PROPERTIES.forEach(key => hidden.add(key));
    } else if (values.iconPlacement === "none") {
        hidden.add("expandedIcon");
        hidden.add("collapsedIcon");
    }
    if (!values.showToolbar) {
        hidden.add("showSearch");
        hidden.add("showExpandAll");
        hidden.add("showCollapseAll");
        hidden.add("searchPlaceholder");
    } else if (!values.showSearch) {
        hidden.add("searchPlaceholder");
    }

    return defaultProperties
        .filter(group => values.showIcons || group.caption !== "Icon Appearance")
        .map(group => ({
            ...group,
            properties: group.properties
                ?.filter(property => !hidden.has(property.key))
                .map(property =>
                    property.key === "columns"
                        ? {
                              ...property,
                              objects: property.objects?.map((object, index) => ({
                                  ...object,
                                  properties: filterColumnProperties(object.properties, values.columns[index])
                              }))
                          }
                        : property
                )
        }));
}

function filterColumnProperties(
    groups: PropertyGroup[],
    column: AdvancedTreePreviewProps["columns"][number] | undefined
): PropertyGroup[] {
    if (column === undefined) {
        return groups;
    }

    const hidden = new Set<string>(["attribute", "dynamicText", "content"]);
    const isAttributeColumn = column.showContentAs === "attribute" && column.attribute !== "";
    hidden.delete(column.showContentAs === "customContent" ? "content" : column.showContentAs);
    if (column.width !== "manual") {
        hidden.add("size");
    }
    if (!isAttributeColumn) {
        hidden.add("formatType");
        hidden.add("locale");
        hidden.add("minimumFractionDigits");
        hidden.add("maximumFractionDigits");
        hidden.add("currencyCode");
        hidden.add("useGrouping");
        hidden.add("conditionalStyling");
        hidden.add("conditionOperator");
        hidden.add("comparisonValue");
        hidden.add("conditionalTextColor");
        hidden.add("conditionalBackgroundColor");
        hidden.add("conditionalFontWeight");
        hidden.add("showStatusIndicator");
        hidden.add("varianceStyling");
        hidden.add("positiveTextColor");
        hidden.add("positiveBackgroundColor");
        hidden.add("negativeTextColor");
        hidden.add("negativeBackgroundColor");
        hidden.add("zeroTextColor");
        hidden.add("zeroBackgroundColor");
    } else {
        if (column.formatType === "none") {
            ["locale", "minimumFractionDigits", "maximumFractionDigits", "currencyCode", "useGrouping"].forEach(key =>
                hidden.add(key)
            );
        } else if (column.formatType === "integer") {
            hidden.add("minimumFractionDigits");
            hidden.add("maximumFractionDigits");
        } else if (column.formatType !== "currency") {
            hidden.add("currencyCode");
        }
        if (!column.conditionalStyling) {
            [
                "conditionOperator",
                "comparisonValue",
                "conditionalTextColor",
                "conditionalBackgroundColor",
                "conditionalFontWeight"
            ].forEach(key => hidden.add(key));
        }
        if (["positive", "negative", "zero", "empty"].includes(column.conditionOperator)) {
            hidden.add("comparisonValue");
        }
        if (!column.varianceStyling) {
            [
                "positiveTextColor",
                "positiveBackgroundColor",
                "negativeTextColor",
                "negativeBackgroundColor",
                "zeroTextColor",
                "zeroBackgroundColor"
            ].forEach(key => hidden.add(key));
        }
        if (!column.conditionalStyling && !column.varianceStyling) {
            hidden.add("showStatusIndicator");
        }
    }

    return groups
        .filter(group => {
            if (group.caption === "Number Formatting") {
                return isAttributeColumn;
            }
            if (group.caption === "Conditional Styling") {
                return isAttributeColumn;
            }
            return true;
        })
        .map(group => ({
            ...group,
            properties: group.properties?.filter(property => !hidden.has(property.key))
        }));
}

export function check(values: AdvancedTreePreviewProps): Problem[] {
    const problems: Problem[] = [];

    const expectedSelectionType = values.selectionMode === "multiple" ? "Multi" : "Single";
    if (values.selectedNodes !== expectedSelectionType) {
        problems.push({
            property: "selectedNodes",
            severity: "error",
            message: `Configure the Selected node objects binding as ${expectedSelectionType} to match Selection mode.`
        });
    }

    if (values.openNodeWhen === "icon" && (!values.showIcons || values.iconPlacement === "none")) {
        problems.push({
            property: "openNodeWhen",
            severity: "warning",
            message: "The expand/collapse icon is hidden, so the node opens from its header instead."
        });
    }

    if (values.hierarchyMode === "association") {
        if (!values.parentAssociation) {
            problems.push({
                property: "parentAssociation",
                severity: "error",
                message: "Select the Parent association, or switch to the Parent ID attribute mode."
            });
        }
    } else {
        if (!values.parentIdAttribute) {
            problems.push({
                property: "parentIdAttribute",
                severity: "warning",
                message: "No Parent ID attribute is configured; all datasource rows will be shown as roots."
            });
        }
        if (values.nodeIdStrategy === "businessAttribute" && !values.nodeIdAttribute) {
            problems.push({
                property: "nodeIdAttribute",
                severity: "error",
                message: "Configure a Node ID attribute when using the Business ID attribute strategy."
            });
        }
        if (values.nodeIdStrategy === "objectGuid") {
            problems.push({
                property: "nodeIdStrategy",
                severity: "warning",
                message:
                    "With the GUID strategy the Parent ID attribute must contain Mendix object GUIDs. If it holds business IDs such as part numbers, choose the Business ID attribute strategy."
            });
        }
    }

    values.columns.forEach((column, index) => {
        if (column.showContentAs === "attribute" && !column.attribute) {
            problems.push({
                property: `columns/${index}/attribute`,
                severity: "error",
                message: `Column ${index + 1}: select an attribute, or change what the column shows.`
            });
        }
    });

    return problems;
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

    // The Columns property has no drop zone of its own (each column's content is picked from a list, not
    // dropped onto the canvas), so without this it is invisible in the Studio Pro preview: it would look
    // identical whether 14 columns were configured or none at all. Showing their captions here lets the
    // modeler confirm at design time that columns are actually configured, instead of only finding out by
    // running the page.
    const columnsPreview: PreviewProps =
        values.columns.length === 0
            ? {
                  type: "Text",
                  content: "No columns configured — only the tree column will be shown.",
                  fontSize: 12,
                  italic: true
              }
            : {
                  type: "RowLayout",
                  columnSize: "grow",
                  children: values.columns.map((column, index) => ({
                      type: "Container",
                      borders: true,
                      padding: 4,
                      children: [
                          {
                              type: "Text",
                              content: column.header.trim() === "" ? `Column ${index + 1}` : column.header,
                              bold: true,
                              fontSize: 11
                          },
                          { type: "Text", content: describeColumnContent(column), fontSize: 11 }
                      ]
                  }))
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
                { type: "Text", content: "Columns", bold: true },
                columnsPreview,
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

function describeColumnContent(column: AdvancedTreePreviewProps["columns"][number]): string {
    switch (column.showContentAs) {
        case "dynamicText":
            return column.dynamicText.trim() === "" ? "Dynamic text (not set)" : "Dynamic text";
        case "customContent":
            return column.content.widgetCount === 0 ? "Custom content (empty)" : "Custom content";
        default:
            return column.attribute.trim() === "" ? "Attribute (not set)" : column.attribute;
    }
}

// export function getCustomCaption(values: AdvancedTreePreviewProps, platform: Platform): string {
//     return "AdvancedTree";
// }
