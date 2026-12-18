/* global process */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { AdvancedTreePreviewProps } from "../typings/AdvancedTreeProps";
import { check } from "./AdvancedTree.editorConfig";

interface XmlProperty {
    $: Record<string, string>;
    caption?: string[];
    description?: string[];
    properties?: XmlProperty[];
    selectionTypes?: Array<{ selectionType?: Array<{ $: { name: string } }> }>;
    propertyGroup?: XmlProperty[];
    property?: XmlProperty[];
    attributeTypes?: Array<{
        attributeType?: Array<{
            $: {
                name: string;
            };
        }>;
    }>;
}

interface ParsedWidgetXml {
    widget: { properties: Array<{ propertyGroup: XmlProperty[] }> };
}

const localRequire = createRequire(join(process.cwd(), "package.json"));
const parseStringPromise = localRequire("xml2js").parseStringPromise as (source: string) => Promise<ParsedWidgetXml>;
const generateForWidget = localRequire("@mendix/pluggable-widgets-tools/dist/typings-generator/generate")
    .generateForWidget as (widgetXml: unknown, widgetName: string) => string;
const formatTypeScript = localRequire("@mendix/pluggable-widgets-tools/dist/utils/formatting").formatTypeScript as (
    source: string
) => Promise<string>;

function getProperties(properties: XmlProperty[]): XmlProperty[] {
    return properties.flatMap(property => [
        ...(property.property ?? []),
        ...(property.propertyGroup ?? []).flatMap(group => getProperties([group])),
        ...(property.properties ?? []).flatMap(group => getProperties([group]))
    ]);
}

describe("Advanced Tree Mendix widget XML", () => {
    it("declares the selectedNodes binding required with the supported cardinalities", async () => {
        const xml = await parseStringPromise(readFileSync(join(process.cwd(), "src/AdvancedTree.xml"), "utf8"));
        const widgetProperties = xml.widget.properties[0].propertyGroup as XmlProperty[];
        const selectedNodes = getProperties(widgetProperties).find(property => property.$.key === "selectedNodes");

        assert.ok(selectedNodes);
        assert.equal(selectedNodes.$.type, "selection");
        assert.equal(selectedNodes.$.dataSource, "dataSource");
        assert.equal(selectedNodes.$.required, "true");
        assert.deepEqual(
            selectedNodes.selectionTypes?.[0].selectionType?.map(selectionType => selectionType.$.name),
            ["Single", "Multi"]
        );

        const typings = readFileSync(join(process.cwd(), "typings/AdvancedTreeProps.d.ts"), "utf8");
        assert.match(typings, /^\s*selectedNodes: SelectionSingleValue \| SelectionMultiValue;/m);
        assert.equal(typings.trim(), (await formatTypeScript(generateForWidget(xml, "AdvancedTree"))).trim());
    });

    it("declares independent checkbox selection and hierarchy resize properties", async () => {
        const xml = await parseStringPromise(readFileSync(join(process.cwd(), "src/AdvancedTree.xml"), "utf8"));
        const widgetProperties = xml.widget.properties[0].propertyGroup as XmlProperty[];
        const properties = getProperties(widgetProperties);
        const checkedAttribute = properties.find(property => property.$.key === "checkedAttribute");

        assert.ok(checkedAttribute);
        assert.equal(checkedAttribute.$.type, "attribute");
        assert.equal(checkedAttribute.$.dataSource, "dataSource");
        assert.equal(checkedAttribute.$.required, "false");

        assert.deepEqual(
            checkedAttribute.attributeTypes?.[0].attributeType?.map(attributeType => attributeType.$.name),
            ["Boolean"]
        );

        const resizeDefaults: Record<string, string> = {
            enableHierarchyColumnResize: "true",
            hierarchyColumnDefaultWidth: "280",
            hierarchyColumnMinWidth: "180",
            hierarchyColumnMaxWidth: "600",
            persistHierarchyColumnWidth: "true"
        };
        Object.entries(resizeDefaults).forEach(([key, defaultValue]) => {
            const property = properties.find(item => item.$.key === key);
            assert.ok(property);
            assert.equal(property.$.defaultValue, defaultValue);
        });
    });

    it("contains unique top-level property keys and complete editor labels", async () => {
        const xml = await parseStringPromise(readFileSync(join(process.cwd(), "src/AdvancedTree.xml"), "utf8"));
        const widgetProperties = xml.widget.properties[0].propertyGroup as XmlProperty[];
        const propertyGroups = widgetProperties.flatMap(group => group.property ?? []);
        const keys = propertyGroups.map(property => property.$.key);

        assert.ok(keys.every(key => key.length > 0));
        assert.equal(new Set(keys).size, keys.length);
        assert.ok(propertyGroups.every(property => property.$.type && property.caption?.[0] && property.description));
    });

    it("allows an optional Parent ID mapping and explains the root fallback", () => {
        const problems = check({
            hierarchyMode: "attribute",
            nodeIdStrategy: "objectGuid",
            parentIdAttribute: undefined,
            nodeIdAttribute: undefined,
            selectionMode: "single",
            selectedNodes: "Single"
        } as unknown as AdvancedTreePreviewProps);

        const parentProblem = problems.find(problem => problem.property === "parentIdAttribute");
        assert.equal(parentProblem?.severity, "warning");
        assert.match(parentProblem?.message ?? "", /shown as roots/);
    });

    it("warns that search will never find anything without a Label attribute configured", () => {
        const base = {
            hierarchyMode: "association",
            parentAssociation: "Module.Entity_Entity",
            selectionMode: "single",
            selectedNodes: "Single",
            openNodeWhen: "header",
            showToolbar: true,
            showSearch: true
        };

        const unmapped = check({ ...base, labelAttribute: undefined } as unknown as AdvancedTreePreviewProps);
        const problem = unmapped.find(p => p.property === "labelAttribute");
        assert.equal(problem?.severity, "warning");
        assert.match(problem?.message ?? "", /search will never find anything/);

        const mapped = check({
            ...base,
            labelAttribute: "Module.Entity.PartID"
        } as unknown as AdvancedTreePreviewProps);
        assert.equal(
            mapped.some(p => p.property === "labelAttribute"),
            false
        );

        const searchOff = check({
            ...base,
            showSearch: false,
            labelAttribute: undefined
        } as unknown as AdvancedTreePreviewProps);
        assert.equal(
            searchOff.some(p => p.property === "labelAttribute"),
            false
        );
    });

    it("defines static header labels and removes only the Advanced Data Columns group", async () => {
        const xml = await parseStringPromise(readFileSync(join(process.cwd(), "src/AdvancedTree.xml"), "utf8"));
        const widgetProperties = xml.widget.properties[0].propertyGroup as XmlProperty[];
        const groupCaptions = widgetProperties.map(group => group.$.caption);
        const labelsIndex = widgetProperties.findIndex(group => group.$.caption === "Labels");
        const hierarchyIndex = widgetProperties.findIndex(group => group.$.caption === "Hierarchy");

        assert.deepEqual(groupCaptions, [
            "Data",
            "Hierarchy",
            "Labels",
            "Tree Node configuration",
            "Icons",
            "Icon Appearance",
            "Toolbar",
            "Size",
            "Checkboxes",
            "Events & Actions",
            "Selection",
            "Hierarchy Column"
        ]);
        assert.ok(labelsIndex > hierarchyIndex);
        const labels = widgetProperties[labelsIndex];
        const labelList = getProperties([labels]).find(property => property.$.key === "labels");
        assert.ok(labelList);
        const caption = getProperties([labelList]).find(property => property.$.key === "caption");
        assert.equal(caption?.$.type, "string");
        const width = getProperties([labelList]).find(property => property.$.key === "labelWidth");
        assert.equal(width?.$.type, "enumeration");
        const content = getProperties([labelList]).find(property => property.$.key === "content");
        assert.equal(content?.$.type, "widgets");
        assert.equal(content?.$.dataSource, "../dataSource");
        assert.equal(groupCaptions.includes("Advanced Data Columns"), false);
        assert.equal(
            getProperties(widgetProperties).some(property => property.$.key === "columns"),
            false
        );

        const xsd = readFileSync(join(process.cwd(), "node_modules/mendix/custom_widget.xsd"), "utf8");
        const typings = readFileSync(join(process.cwd(), "typings/AdvancedTreeProps.d.ts"), "utf8");
        assert.match(xsd, /<xs:enumeration value="string"\s*\/>/);
        assert.match(typings, /content\?: ListWidgetValue;/);
    });
});
