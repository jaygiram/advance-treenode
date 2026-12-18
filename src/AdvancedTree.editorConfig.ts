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

const CHECKBOX_PROPERTIES = [
    "checkedAttribute",
    "onCheckboxChange",
    "onCheckboxEnter",
    "onCheckboxLeave",
    "checkboxEditable",
    "checkboxEditableExpression",
    "checkboxReadOnlyStyle",
    "checkboxVisible"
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
    if (values.heightMode === "auto" || values.heightMode === "fill") {
        hidden.add("heightValue");
        hidden.add("heightUnit");
    }
    if (!values.showToolbar) {
        hidden.add("toolbarTitle");
        hidden.add("showSearch");
        hidden.add("showExpandAll");
        hidden.add("showCollapseAll");
        hidden.add("searchPlaceholder");
        hidden.add("toolbarActionsPosition");
    } else {
        if (!values.showSearch) {
            hidden.add("searchPlaceholder");
        }
        if (!values.showExpandAll && !values.showCollapseAll) {
            hidden.add("toolbarActionsPosition");
        }
    }

    if (!values.showCheckboxes) {
        CHECKBOX_PROPERTIES.forEach(key => hidden.add(key));
    } else if (values.checkboxEditable !== "conditionally") {
        hidden.add("checkboxEditableExpression");
    }

    const filterGroup = (group: PropertyGroup): PropertyGroup => ({
        ...group,
        properties: group.properties?.filter(property => !hidden.has(property.key)),
        propertyGroups: group.propertyGroups?.map(filterGroup)
    });

    return defaultProperties.filter(group => values.showIcons || group.caption !== "Icon Appearance").map(filterGroup);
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

    if ((values.heightMode === "maxHeight" || values.heightMode === "fixed") && !((values.heightValue ?? 0) > 0)) {
        problems.push({
            property: "heightValue",
            severity: "error",
            message: "The height value must be greater than 0."
        });
    }

    if (values.showCheckboxes && values.checkboxEditable === "conditionally" && !values.checkboxEditableExpression) {
        problems.push({
            property: "checkboxEditableExpression",
            severity: "error",
            message: "Configure the Editable expression, or set Editable to Default or Never."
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

    if (values.showToolbar && values.showSearch && !values.labelAttribute) {
        problems.push({
            property: "labelAttribute",
            severity: "warning",
            message:
                "The search field matches only the Label attribute. With no Label attribute configured, search will never find anything, even if a Custom Node Header or a Label's Cell Content shows other data."
        });
    }

    return problems;
}

export function getPreview(values: AdvancedTreePreviewProps, _isDarkMode: boolean, _version: number[]): PreviewProps {
    const labels = Array.isArray(values.labels) ? values.labels : [];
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

    const labelsPreview: PreviewProps = {
        type: "RowLayout",
        columnSize: "grow",
        children: [
            {
                type: "Container",
                borders: true,
                padding: 4,
                grow: 2,
                children: [{ type: "Text", content: "TREE / LEVEL", bold: true, fontSize: 11 }]
            },
            ...(labels.length === 0
                ? [
                      {
                          type: "Container" as const,
                          borders: true,
                          padding: 4,
                          grow: 1,
                          children: [{ type: "Text" as const, content: "No labels configured.", fontSize: 11 }]
                      }
                  ]
                : labels.map((label, index) => ({
                      type: "Container" as const,
                      borders: true,
                      padding: 4,
                      grow: label.labelWidth === "manual" ? 0 : 1,
                      children: [
                          {
                              type: "Text" as const,
                              content: label.caption.trim() || `Label ${index + 1}`,
                              bold: true,
                              fontSize: 11
                          },
                          {
                              type: "Text" as const,
                              content: label.labelWidth === "manual" ? `Manual · ${label.size ?? 150}px` : "Auto fill",
                              fontSize: 10
                          }
                      ]
                  })))
        ]
    };

    return {
        type: "Datasource",
        property: values.dataSource,
        child: {
            type: "Container",
            borders: true,
            padding: 8,
            children: [
                { type: "Text", content: "Labels", bold: true },
                labelsPreview,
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
