import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { EditableValue, GUID, ListAttributeValue, ListReferenceValue, ListValue, ObjectItem } from "mendix";
import { adaptFlatDatasource } from "./FlatDatasourceAdapter";
import type { FlatDatasourceInput, FlatDatasourceResult } from "./FlatDatasource.types";

type MockAttributeState = {
    status: "available" | "loading" | "unavailable";
    value?: string;
};

type MockDatasourceOverrides = {
    status?: "available" | "loading" | "unavailable";
    offset?: number;
    limit?: number;
    hasMoreItems?: boolean;
    totalCount?: number;
};

function objectItem(id: string): ObjectItem {
    return { id: id as GUID };
}

function datasource(items: ObjectItem[] | undefined, overrides: MockDatasourceOverrides = {}): ListValue {
    return {
        status: "available",
        items,
        offset: 0,
        limit: Number.POSITIVE_INFINITY,
        hasMoreItems: false,
        totalCount: items?.length,
        ...overrides
    } as unknown as ListValue;
}

function attribute(values: ReadonlyMap<string, MockAttributeState>): ListAttributeValue<string> {
    return {
        get: (item: ObjectItem) =>
            (values.get(item.id) ?? { status: "unavailable" }) as unknown as EditableValue<string>
    } as unknown as ListAttributeValue<string>;
}

function input(
    items: ObjectItem[],
    options: {
        strategy?: "objectGuid" | "businessAttribute";
        nodeIds?: ReadonlyMap<string, MockAttributeState>;
        parentIds?: ReadonlyMap<string, MockAttributeState>;
        labels?: ReadonlyMap<string, MockAttributeState>;
        previousRecords?: FlatDatasourceInput["previousRecords"];
        hierarchyCoverage?: "complete" | "partial";
        dataSource?: ListValue;
    } = {}
): FlatDatasourceInput {
    const base = {
        dataSource: options.dataSource ?? datasource(items),
        parentIdAttribute: attribute(options.parentIds ?? new Map()),
        labelAttribute: attribute(options.labels ?? new Map()),
        hierarchyCoverage: options.hierarchyCoverage ?? "complete",
        previousRecords: options.previousRecords
    };

    return options.strategy === "businessAttribute"
        ? {
              ...base,
              strategy: "businessAttribute",
              nodeIdAttribute: attribute(options.nodeIds ?? new Map())
          }
        : { ...base, strategy: "objectGuid" };
}

function values(
    items: readonly ObjectItem[],
    makeValue: (item: ObjectItem) => string
): Map<string, MockAttributeState> {
    return new Map(items.map(item => [item.id, { status: "available", value: makeValue(item) }]));
}

function expectReady(result: FlatDatasourceResult): Extract<FlatDatasourceResult, { buildStatus: "ready" }> {
    assert.equal(result.buildStatus, "ready");
    if (result.buildStatus !== "ready") {
        throw new Error("Expected an adapter result with a built tree.");
    }
    return result;
}

describe("Mendix flat datasource adapter", () => {
    it("builds a tree with an empty label when no Label attribute is mapped", () => {
        const item = objectItem("without-label");
        const result = expectReady(
            adaptFlatDatasource({
                dataSource: datasource([item]),
                parentIdAttribute: attribute(values([item], () => "")),
                hierarchyCoverage: "complete",
                strategy: "objectGuid"
            })
        );

        assert.equal(result.records[0].label, "");
        assert.deepEqual(result.errors, []);
    });

    it("maps GUID identities, roots, parent-child order, and preserves source objects", () => {
        const root = objectItem("guid-root");
        const second = objectItem("guid-second");
        const first = objectItem("guid-first");
        const result = expectReady(
            adaptFlatDatasource(
                input([root, second, first], {
                    parentIds: values([root, second, first], item => (item === root ? "" : root.id)),
                    labels: values([root, second, first], item => item.id)
                })
            )
        );

        assert.deepEqual(
            result.records.map(record => [record.id, record.parentId]),
            [
                ["guid-root", null],
                ["guid-second", "guid-root"],
                ["guid-first", "guid-root"]
            ]
        );
        assert.deepEqual(
            result.tree.map(node => node.id),
            ["guid-root"]
        );
        assert.deepEqual(
            result.tree[0].children.map(node => node.id),
            ["guid-second", "guid-first"]
        );
        assert.equal(result.records[0].source, root);
        assert.equal(result.tree[0].source, root);
    });

    it("maps business IDs and uses them for parent references", () => {
        const root = objectItem("guid-a");
        const child = objectItem("guid-b");
        const result = expectReady(
            adaptFlatDatasource(
                input([root, child], {
                    strategy: "businessAttribute",
                    nodeIds: new Map([
                        [root.id, { status: "available", value: "business-a" }],
                        [child.id, { status: "available", value: "business-b" }]
                    ]),
                    parentIds: new Map([
                        [root.id, { status: "available", value: "" }],
                        [child.id, { status: "available", value: "business-a" }]
                    ]),
                    labels: values([root, child], item => item.id)
                })
            )
        );

        assert.deepEqual(
            result.records.map(record => record.id),
            ["business-a", "business-b"]
        );
        assert.equal(result.records[1].parentId, "business-a");
        assert.equal(result.tree[0].children[0].id, "business-b");
    });

    it("does not require or read a Node ID attribute in GUID mode", () => {
        const item = objectItem("guid-only");
        const result = expectReady(
            adaptFlatDatasource(
                input([item], {
                    parentIds: values([item], () => ""),
                    labels: values([item], () => "Only GUID")
                })
            )
        );
        assert.equal(result.records[0].id, item.id);
    });

    it("returns valid rows but defers building when another row has a loading attribute", () => {
        const good = objectItem("good");
        const waiting = objectItem("waiting");
        const previous = expectReady(
            adaptFlatDatasource(
                input([waiting], {
                    parentIds: values([waiting], () => ""),
                    labels: values([waiting], () => "Previous")
                })
            )
        );
        const result = adaptFlatDatasource(
            input([good, waiting], {
                parentIds: new Map([
                    [good.id, { status: "available", value: "" }],
                    [waiting.id, { status: "loading" }]
                ]),
                labels: new Map([
                    [good.id, { status: "available", value: "Current" }],
                    [waiting.id, { status: "available", value: "Possibly stale" }]
                ]),
                previousRecords: previous.records
            })
        );

        assert.equal(result.buildStatus, "pending");
        assert.deepEqual(
            result.records.map(record => record.id),
            ["good"]
        );
        assert.deepEqual(
            result.staleRecords.map(record => record.id),
            ["waiting"]
        );
        assert.equal(result.diagnostics[0].status, "loading");
        assert.equal("tree" in result, false);
    });

    it("returns valid rows and an unavailable-attribute error instead of pending", () => {
        const good = objectItem("good-row");
        const unavailable = objectItem("unavailable-row");
        const result = adaptFlatDatasource(
            input([good, unavailable], {
                parentIds: new Map([
                    [good.id, { status: "available", value: "" }],
                    [unavailable.id, { status: "available", value: "" }]
                ]),
                labels: new Map([
                    [good.id, { status: "available", value: "Good" }],
                    [unavailable.id, { status: "unavailable" }]
                ])
            })
        );

        assert.equal(result.buildStatus, "invalid");
        assert.deepEqual(
            result.records.map(record => record.id),
            ["good-row"]
        );
        assert.equal(result.diagnostics[0].status, "unavailable");
        assert.ok(result.errors.some(error => error.kind === "attribute" && error.code === "ATTRIBUTE_UNAVAILABLE"));
        assert.equal("tree" in result, false);
    });

    it("treats an empty or unavailable Parent ID as a root and reports a warning", () => {
        const item = objectItem("missing-value");
        const result = adaptFlatDatasource(
            input([item], {
                parentIds: new Map([[item.id, { status: "unavailable" }]]),
                labels: values([item], () => "Node")
            })
        );

        assert.equal(result.buildStatus, "ready");
        assert.equal(result.tree[0].id, item.id);
        assert.match(result.warnings?.[0] ?? "", /Parent ID value was unavailable/);
    });

    it("waits for loading attributes before reporting other mapped attribute failures", () => {
        const loading = objectItem("loading-label");
        const unavailable = objectItem("unavailable-label");
        const result = adaptFlatDatasource(
            input([loading, unavailable], {
                parentIds: new Map([
                    [loading.id, { status: "unavailable" }],
                    [unavailable.id, { status: "available", value: "" }]
                ]),
                labels: new Map([
                    [loading.id, { status: "loading" }],
                    [unavailable.id, { status: "unavailable" }]
                ])
            })
        );

        assert.equal(result.buildStatus, "pending");
        assert.deepEqual(result.errors, []);
        assert.ok(result.diagnostics.every(issue => issue.status === "loading"));
    });

    it("renders all nodes as roots and warns when Parent ID is not configured", () => {
        const item = objectItem("no-parent-mapping");
        const adapterInput = input([item], {
            labels: values([item], () => "Node")
        });
        adapterInput.parentIdAttribute = undefined;
        const result = adaptFlatDatasource(adapterInput);

        assert.equal(result.buildStatus, "ready");
        assert.equal(result.tree[0].parentId, null);
        assert.match(result.warnings?.[0] ?? "", /No Parent ID attribute is configured/);
    });

    it("defers partial data without reporting a missing parent or building a tree", () => {
        const child = objectItem("partial-child");
        const result = adaptFlatDatasource(
            input([child], {
                parentIds: values([child], () => "not-loaded"),
                labels: values([child], () => "Child"),
                dataSource: datasource([child], { hasMoreItems: true })
            })
        );

        assert.equal(result.dataSourceStatus, "available");
        assert.equal(result.completeness, "partial");
        assert.equal(result.buildStatus, "deferred");
        assert.equal(result.records.length, 1);
        assert.equal(
            result.errors.some(error => error.kind === "hierarchy" && error.code === "MISSING_PARENT"),
            false
        );
        assert.equal("tree" in result, false);
    });

    it("reports duplicate business IDs and prevents tree construction", () => {
        const first = objectItem("guid-one");
        const second = objectItem("guid-two");
        const result = adaptFlatDatasource(
            input([first, second], {
                strategy: "businessAttribute",
                nodeIds: new Map([
                    [first.id, { status: "available", value: "duplicate" }],
                    [second.id, { status: "available", value: "duplicate" }]
                ]),
                parentIds: values([first, second], () => ""),
                labels: values([first, second], item => item.id)
            })
        );

        assert.equal(result.buildStatus, "invalid");
        assert.ok(result.errors.some(error => error.kind === "hierarchy" && error.code === "DUPLICATE_NODE_ID"));
        assert.equal("tree" in result, false);
    });

    it("rejects an empty business ID", () => {
        const item = objectItem("empty-business-id");
        const result = adaptFlatDatasource(
            input([item], {
                strategy: "businessAttribute",
                nodeIds: new Map([[item.id, { status: "available", value: "" }]]),
                parentIds: values([item], () => ""),
                labels: values([item], () => "Node")
            })
        );

        assert.equal(result.buildStatus, "invalid");
        assert.ok(result.errors.some(error => error.kind === "identity" && error.code === "EMPTY_NODE_ID"));
        assert.equal("tree" in result, false);
    });

    it("reports missing parents for complete data", () => {
        const child = objectItem("orphan");
        const result = adaptFlatDatasource(
            input([child], {
                parentIds: values([child], () => "missing-parent"),
                labels: values([child], () => "Orphan")
            })
        );

        assert.equal(result.buildStatus, "invalid");
        assert.ok(result.errors.some(error => error.kind === "hierarchy" && error.code === "MISSING_PARENT"));
        assert.equal("tree" in result, false);
    });

    it("normalizes self-parent roots and breaks multi-node cycles safely", () => {
        const self = objectItem("self");
        const selfResult = adaptFlatDatasource(
            input([self], {
                parentIds: values([self], () => self.id),
                labels: values([self], () => "Self")
            })
        );
        assert.equal(selfResult.buildStatus, "ready");
        assert.equal(selfResult.tree[0].parentId, null);
        assert.match(selfResult.warnings?.[0] ?? "", /referenced itself/);

        const a = objectItem("cycle-a");
        const b = objectItem("cycle-b");
        const cycleResult = adaptFlatDatasource(
            input([a, b], {
                parentIds: new Map([
                    [a.id, { status: "available", value: b.id }],
                    [b.id, { status: "available", value: a.id }]
                ]),
                labels: values([a, b], item => item.id)
            })
        );
        assert.equal(cycleResult.buildStatus, "ready");
        assert.equal(cycleResult.tree.length, 1);
        assert.equal(cycleResult.tree[0].id, a.id);
        assert.match(cycleResult.warnings?.[0] ?? "", /cycle .* was broken/i);
    });

    it("retains prior records only as stale while the datasource is loading", () => {
        const item = objectItem("refreshing");
        const previous = expectReady(
            adaptFlatDatasource(
                input([item], {
                    parentIds: values([item], () => ""),
                    labels: values([item], () => "Last available")
                })
            )
        );
        const result = adaptFlatDatasource(
            input([], {
                previousRecords: previous.records,
                dataSource: datasource(undefined, { status: "loading", hasMoreItems: undefined })
            })
        );

        assert.equal(result.dataSourceStatus, "loading");
        assert.equal(result.buildStatus, "deferred");
        assert.equal(result.records.length, 0);
        assert.equal(result.staleRecords[0], previous.records[0]);
        assert.equal("tree" in result, false);
    });

    it("clears current and stale records when the datasource is unavailable", () => {
        const item = objectItem("unavailable-source");
        const previous = expectReady(
            adaptFlatDatasource(
                input([item], {
                    parentIds: values([item], () => ""),
                    labels: values([item], () => "Previously available")
                })
            )
        );
        const result = adaptFlatDatasource(
            input([], {
                previousRecords: previous.records,
                dataSource: datasource(undefined, { status: "unavailable" })
            })
        );

        assert.equal(result.dataSourceStatus, "unavailable");
        assert.equal(result.records.length, 0);
        assert.equal(result.staleRecords.length, 0);
        assert.equal(result.buildStatus, "deferred");
    });

    it("requires the business Node ID mapping and treats only the exact empty parent string as root", () => {
        const item = objectItem("business-no-map");
        const missingMapping = adaptFlatDatasource({
            strategy: "businessAttribute",
            dataSource: datasource([item]),
            parentIdAttribute: attribute(values([item], () => "")),
            labelAttribute: attribute(values([item], () => "Label")),
            hierarchyCoverage: "complete"
        } as unknown as FlatDatasourceInput);
        assert.ok(
            missingMapping.errors.some(
                error => error.kind === "configuration" && error.code === "MISSING_NODE_ID_MAPPING"
            )
        );

        const root = objectItem("whitespace-parent");
        const whitespace = adaptFlatDatasource(
            input([root], {
                parentIds: values([root], () => " "),
                labels: values([root], () => "Not a root")
            })
        );
        assert.equal(whitespace.buildStatus, "invalid");
        assert.equal(whitespace.records[0].parentId, " ");
        assert.ok(whitespace.errors.some(error => error.kind === "hierarchy" && error.code === "MISSING_PARENT"));
    });
});

function association(
    parents: ReadonlyMap<string, { status: "available" | "loading" | "unavailable"; value?: ObjectItem }>
): ListReferenceValue {
    return {
        get: (item: ObjectItem) => parents.get(item.id) ?? { status: "available", value: undefined }
    } as unknown as ListReferenceValue;
}

function businessInput(
    ids: readonly string[],
    parentOf: Record<string, string>,
    extra: Partial<FlatDatasourceInput> = {}
): { items: ObjectItem[]; input: FlatDatasourceInput } {
    const items = ids.map(id => objectItem(`guid-${id}`));
    const byGuid = (makeValue: (id: string) => string): Map<string, MockAttributeState> =>
        new Map(ids.map(id => [`guid-${id}`, { status: "available", value: makeValue(id) }]));
    return {
        items,
        input: {
            dataSource: datasource(items),
            strategy: "businessAttribute",
            nodeIdAttribute: attribute(byGuid(id => id)),
            parentIdAttribute: attribute(byGuid(id => parentOf[id] ?? "")),
            labelAttribute: attribute(byGuid(id => id)),
            hierarchyCoverage: "complete",
            ...extra
        } as FlatDatasourceInput
    };
}

describe("orphan handling and root parent ID", () => {
    // Mirrors a BOM where L1 parts point at a virtual top node "KON-HR" that is not part of the data source.
    const parentOf = { "K-L1-BAT": "KON-HR", "K-L1-MOT": "KON-HR", "SA-K03": "K-L1-MOT" };
    const ids = ["K-L1-BAT", "K-L1-MOT", "SA-K03"];

    it("keeps reporting missing parents by default", () => {
        const { input: adapterInput } = businessInput(ids, parentOf);
        const result = adaptFlatDatasource(adapterInput);

        assert.equal(result.buildStatus, "invalid");
        assert.ok(result.errors.some(error => error.kind === "hierarchy" && error.code === "MISSING_PARENT"));
    });

    it("promotes nodes with a missing parent to roots with treatAsRoot", () => {
        const { input: adapterInput } = businessInput(ids, parentOf, { orphanHandling: "treatAsRoot" });
        const result = expectReady(adaptFlatDatasource(adapterInput));

        assert.deepEqual(
            result.tree.map(node => node.id),
            ["K-L1-BAT", "K-L1-MOT"]
        );
        assert.deepEqual(
            result.tree[1].children.map(node => node.id),
            ["SA-K03"]
        );
        assert.equal(result.tree[1].level, 0);
        assert.equal(result.tree[1].children[0].level, 1);
    });

    it("treats only the configured root parent ID as root and still reports other missing parents", () => {
        const { input: adapterInput } = businessInput(
            ids,
            { ...parentOf, "SA-K03": "GHOST" },
            { rootParentId: " KON-HR " }
        );
        const result = adaptFlatDatasource(adapterInput);

        assert.equal(result.buildStatus, "invalid");
        const missing = result.errors.find(error => error.kind === "hierarchy" && error.code === "MISSING_PARENT");
        assert.deepEqual(missing?.kind === "hierarchy" && missing.code === "MISSING_PARENT" && missing.references, [
            { nodeId: "SA-K03", parentId: "GHOST" }
        ]);
    });

    it("builds the tree when the configured root parent ID covers every missing parent", () => {
        const { input: adapterInput } = businessInput(ids, parentOf, { rootParentId: "KON-HR" });
        const result = expectReady(adaptFlatDatasource(adapterInput));

        assert.deepEqual(
            result.tree.map(node => node.id),
            ["K-L1-BAT", "K-L1-MOT"]
        );
    });

    it("nests under the root parent ID when a record with that ID exists", () => {
        const { input: adapterInput } = businessInput(["KON-HR", ...ids], parentOf, { rootParentId: "KON-HR" });
        const result = expectReady(adaptFlatDatasource(adapterInput));

        assert.deepEqual(
            result.tree.map(node => node.id),
            ["KON-HR"]
        );
        assert.deepEqual(
            result.tree[0].children.map(node => node.id),
            ["K-L1-BAT", "K-L1-MOT"]
        );
    });

    it("breaks cycles safely while still reporting duplicate IDs", () => {
        const cycle = businessInput(["A", "B"], { A: "B", B: "A" }, { orphanHandling: "treatAsRoot" });
        const cycleResult = adaptFlatDatasource(cycle.input);
        assert.equal(cycleResult.buildStatus, "ready");
        assert.equal(cycleResult.tree.length, 1);
        assert.ok(cycleResult.warnings?.some(warning => /cycle/i.test(warning)));

        const duplicate = businessInput(["A", "A"], {}, { orphanHandling: "treatAsRoot" });
        const duplicateResult = adaptFlatDatasource(duplicate.input);
        assert.equal(duplicateResult.buildStatus, "invalid");
        assert.ok(
            duplicateResult.errors.some(error => error.kind === "hierarchy" && error.code === "DUPLICATE_NODE_ID")
        );
    });
});

describe("parent association mode", () => {
    function associationInput(
        items: ObjectItem[],
        parents: ReadonlyMap<string, { status: "available" | "loading" | "unavailable"; value?: ObjectItem }>,
        extra: Partial<FlatDatasourceInput> = {}
    ): FlatDatasourceInput {
        return {
            dataSource: datasource(items),
            hierarchyMode: "association",
            strategy: "objectGuid",
            parentAssociation: association(parents),
            labelAttribute: attribute(values(items, item => item.id)),
            hierarchyCoverage: "complete",
            ...extra
        } as FlatDatasourceInput;
    }

    it("uses the referenced object GUID as the parent and treats an empty reference as root", () => {
        const root = objectItem("guid-root");
        const child = objectItem("guid-child");
        const result = expectReady(
            adaptFlatDatasource(
                associationInput(
                    [root, child],
                    new Map([
                        [root.id, { status: "available" }],
                        [child.id, { status: "available", value: root }]
                    ])
                )
            )
        );

        assert.deepEqual(
            result.records.map(record => [record.id, record.parentId]),
            [
                ["guid-root", null],
                ["guid-child", "guid-root"]
            ]
        );
        assert.deepEqual(
            result.tree[0].children.map(node => node.id),
            ["guid-child"]
        );
    });

    it("does not need Node ID or Parent ID attributes", () => {
        const root = objectItem("guid-root");
        const result = adaptFlatDatasource(associationInput([root], new Map()));

        assert.equal(result.buildStatus, "ready");
    });

    it("reports a parent outside the data source unless orphans are promoted", () => {
        const child = objectItem("guid-child");
        const outside = objectItem("guid-outside");
        const parents = new Map([[child.id, { status: "available" as const, value: outside }]]);

        const strict = adaptFlatDatasource(associationInput([child], parents));
        assert.equal(strict.buildStatus, "invalid");
        assert.ok(strict.errors.some(error => error.kind === "hierarchy" && error.code === "MISSING_PARENT"));

        const lenient = expectReady(
            adaptFlatDatasource(associationInput([child], parents, { orphanHandling: "treatAsRoot" }))
        );
        assert.deepEqual(
            lenient.tree.map(node => node.id),
            ["guid-child"]
        );
    });

    it("waits while a parent reference is still loading", () => {
        const child = objectItem("guid-child");
        const result = adaptFlatDatasource(associationInput([child], new Map([[child.id, { status: "loading" }]])));

        assert.equal(result.buildStatus, "pending");
    });

    it("reports a missing association mapping", () => {
        const root = objectItem("guid-root");
        const result = adaptFlatDatasource(associationInput([root], new Map(), { parentAssociation: undefined }));

        assert.equal(result.buildStatus, "invalid");
        assert.deepEqual(
            result.errors.filter(error => error.kind === "configuration").map(error => error.code),
            ["MISSING_PARENT_ASSOCIATION_MAPPING"]
        );
    });
});
