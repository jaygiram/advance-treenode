import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { FlatTreeRecord, NestedTreeRecord } from "../types/TreeData";
import {
    buildNodeLookupMap,
    buildTreeFromFlatRecords,
    buildTreeFromNestedRecords,
    calculateNodeDepth,
    findAncestorPath,
    findDescendantNodes
} from "./treeUtils";
import {
    findCircularRelationships,
    findDuplicateIds,
    findMissingParentReferences,
    validateFlatTreeRecords
} from "./treeValidation";

describe("tree data builders", () => {
    it("builds flat records in root and sibling order with their node properties", () => {
        const source = { externalId: "source-1" };
        const metadata = { kind: "folder" };
        const records: Array<FlatTreeRecord<typeof metadata, typeof source>> = [
            {
                id: "second",
                parentId: "root",
                label: "Second",
                metadata,
                source,
                expanded: true,
                selected: true,
                disabled: true,
                loading: true
            },
            { id: "root", parentId: null, label: "Root" },
            { id: "first", parentId: "root", label: "First" },
            { id: "other-root", parentId: null, label: "Other" }
        ];

        const roots = buildTreeFromFlatRecords(records);

        assert.deepEqual(
            roots.map(node => node.id),
            ["root", "other-root"]
        );
        assert.deepEqual(
            roots[0].children.map(node => node.id),
            ["second", "first"]
        );
        assert.equal(roots[0].children[0].level, 1);
        assert.equal(roots[0].children[0].metadata, metadata);
        assert.equal(roots[0].children[0].source, source);
        assert.equal(roots[0].children[0].expanded, true);
        assert.equal(roots[0].children[0].selected, true);
        assert.equal(roots[0].children[0].disabled, true);
        assert.equal(roots[0].children[0].loading, true);
    });

    it("builds nested records iteratively while preserving hierarchy, order, and node properties", () => {
        const metadata = { kind: "document" };
        const source = { externalId: "nested-source" };
        const records: Array<NestedTreeRecord<typeof metadata, typeof source>> = [
            {
                id: "root",
                label: "Root",
                expanded: true,
                children: [
                    {
                        id: "first",
                        label: "First",
                        children: [{ id: "leaf", label: "Leaf", metadata, source, selected: true }]
                    },
                    { id: "second", label: "Second", disabled: true, loading: true }
                ]
            },
            { id: "other-root", label: "Other" }
        ];

        const roots = buildTreeFromNestedRecords(records);

        assert.deepEqual(
            roots.map(node => node.id),
            ["root", "other-root"]
        );
        assert.deepEqual(
            roots[0].children.map(node => node.id),
            ["first", "second"]
        );
        assert.equal(roots[0].children[0].parentId, "root");
        assert.equal(roots[0].children[0].children[0].parentId, "first");
        assert.equal(roots[0].children[0].children[0].level, 2);
        assert.equal(roots[0].children[0].children[0].metadata, metadata);
        assert.equal(roots[0].children[0].children[0].source, source);
        assert.equal(roots[0].children[0].children[0].selected, true);
        assert.equal(roots[0].children[1].disabled, true);
        assert.equal(roots[0].children[1].loading, true);
        assert.equal(roots[0].expanded, true);
    });

    it("detects duplicate IDs and missing parent references", () => {
        const duplicateRecords = [
            { id: "duplicate", parentId: null, label: "One" },
            { id: "duplicate", parentId: null, label: "Two" }
        ];
        assert.deepEqual(findDuplicateIds(duplicateRecords), ["duplicate"]);
        assert.equal(validateFlatTreeRecords(duplicateRecords).isValid, false);
        assert.throws(() => buildTreeFromFlatRecords(duplicateRecords), /duplicate IDs/);

        const records = [{ id: "orphan", parentId: "missing", label: "Orphan" }];
        assert.deepEqual(findMissingParentReferences(records), [{ nodeId: "orphan", parentId: "missing" }]);
        assert.throws(() => buildTreeFromFlatRecords(records), /missing parents/);
    });

    it("detects self-referencing parent relationships and multiple independent cycles", () => {
        assert.deepEqual(findCircularRelationships([{ id: "self", parentId: "self" }]), [["self"]]);
        assert.deepEqual(
            findCircularRelationships([
                { id: "a", parentId: "b" },
                { id: "b", parentId: "a" },
                { id: "c", parentId: "d" },
                { id: "d", parentId: "c" }
            ]),
            [
                ["a", "b"],
                ["c", "d"]
            ]
        );
    });

    it("detects circular object references in nested records", () => {
        const rootChildren: NestedTreeRecord[] = [];
        const childChildren: NestedTreeRecord[] = [];
        const root: NestedTreeRecord = { id: "root", label: "Root", children: rootChildren };
        const child: NestedTreeRecord = { id: "child", label: "Child", children: childChildren };
        rootChildren.push(child);
        childChildren.push(root);

        assert.throws(() => buildTreeFromNestedRecords([root]), /circular object reference/);
    });

    it("builds deeply nested records without recursive call-stack growth", () => {
        const depth = 20_000;
        let nested: NestedTreeRecord = { id: String(depth - 1), label: String(depth - 1) };
        for (let level = depth - 2; level >= 0; level--) {
            nested = { id: String(level), label: String(level), children: [nested] };
        }

        const roots = buildTreeFromNestedRecords([nested]);
        let node = roots[0];
        while (node.children.length > 0) {
            node = node.children[0];
        }

        assert.equal(node.id, String(depth - 1));
        assert.equal(node.level, depth - 1);
    });
});

describe("tree hierarchy utilities", () => {
    it("returns ancestors and descendants in hierarchy order and calculates depth", () => {
        const roots = buildTreeFromFlatRecords([
            { id: "root", parentId: null, label: "Root" },
            { id: "first", parentId: "root", label: "First" },
            { id: "leaf", parentId: "first", label: "Leaf" },
            { id: "second", parentId: "root", label: "Second" }
        ]);
        const lookup = buildNodeLookupMap(roots);
        const leaf = lookup.get("leaf");
        const root = lookup.get("root");

        assert.ok(leaf);
        assert.ok(root);
        assert.deepEqual(
            findAncestorPath(leaf, lookup).map(node => node.id),
            ["root", "first", "leaf"]
        );
        assert.deepEqual(
            findDescendantNodes(root).map(node => node.id),
            ["first", "leaf", "second"]
        );
        assert.equal(calculateNodeDepth(root, lookup), 0);
        assert.equal(calculateNodeDepth(leaf, lookup), 2);
    });
});
