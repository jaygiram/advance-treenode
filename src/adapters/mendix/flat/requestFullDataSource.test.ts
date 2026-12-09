import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { ListValue } from "mendix";
import { requestFullDataSource } from "./requestFullDataSource";

function fakeDataSource(limit: number | undefined): {
    source: Pick<ListValue, "limit" | "setLimit">;
    calls: Array<number | undefined>;
} {
    const calls: Array<number | undefined> = [];
    const fake: { limit: number | undefined; setLimit: (value: number | undefined) => void } = {
        limit,
        setLimit(value) {
            calls.push(value);
            fake.limit = value;
        }
    };
    return { source: fake as unknown as Pick<ListValue, "limit" | "setLimit">, calls };
}

describe("requestFullDataSource", () => {
    it("resets finite limits to Mendix's unlimited value", () => {
        const { source, calls } = fakeDataSource(20);

        requestFullDataSource(source);

        assert.deepEqual(calls, [undefined]);
        assert.equal(source.limit, undefined);
    });

    it("does not call setLimit when the limit is already undefined", () => {
        const { source, calls } = fakeDataSource(undefined);

        requestFullDataSource(source);

        assert.deepEqual(calls, []);
    });

    it("does not reset an infinite limit", () => {
        const { source, calls } = fakeDataSource(Number.POSITIVE_INFINITY);

        requestFullDataSource(source);

        assert.deepEqual(calls, []);
    });

    it("resets a zero limit so the datasource is not left empty", () => {
        const { source, calls } = fakeDataSource(0);

        requestFullDataSource(source);

        assert.deepEqual(calls, [undefined]);
        assert.equal(source.limit, undefined);
    });
});
