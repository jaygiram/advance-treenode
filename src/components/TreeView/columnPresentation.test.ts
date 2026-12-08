import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import Big from "big.js";
import { formatNumericValue, getCellPresentation, matchesCondition } from "./columnPresentation";

describe("numeric column formatting", () => {
    it("formats integers and decimals with locale grouping and configured precision", () => {
        assert.equal(formatNumericValue(new Big("1234.56"), { formatType: "integer", locale: "en-US" }), "1,235");
        assert.equal(
            formatNumericValue(new Big("-1234.5"), {
                formatType: "decimal",
                locale: "en-US",
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }),
            "-1,234.50"
        );
    });

    it("formats percentages and currency with locale-specific separators", () => {
        assert.equal(
            formatNumericValue(new Big("0.125"), {
                formatType: "percentage",
                locale: "en-US",
                maximumFractionDigits: 1
            }),
            "12.5%"
        );
        assert.equal(
            formatNumericValue(new Big("-1234.5"), {
                formatType: "currency",
                currencyCode: "EUR",
                locale: "de-DE",
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }),
            new Intl.NumberFormat("de-DE", {
                style: "currency",
                currency: "EUR",
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }).format(-1234.5)
        );
    });

    it("keeps large decimal input precise and leaves null, empty, and nonnumeric input alone", () => {
        assert.equal(
            formatNumericValue(new Big("9007199254740993.12"), {
                formatType: "decimal",
                locale: "en-US",
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }),
            "9,007,199,254,740,993.12"
        );
        assert.equal(formatNumericValue(undefined, { formatType: "currency" }), undefined);
        assert.equal(formatNumericValue(null, { formatType: "decimal" }), undefined);
        assert.equal(formatNumericValue("1234", { formatType: "integer" }), undefined);
        assert.equal(formatNumericValue(new Big("1234"), { formatType: "decimal", useGrouping: false }), "1234");
    });
});

describe("conditional column styling", () => {
    it("evaluates comparisons and sign/empty operators using decimal arithmetic", () => {
        const value = new Big("0.3");
        assert.equal(matchesCondition(value, "greaterThan", "0.2"), true);
        assert.equal(matchesCondition(value, "lessThan", "0.4"), true);
        assert.equal(matchesCondition(value, "equal", "0.30"), true);
        assert.equal(matchesCondition(value, "notEqual", "0.31"), true);
        assert.equal(matchesCondition(value, "greaterThanOrEqual", "0.3"), true);
        assert.equal(matchesCondition(value, "lessThanOrEqual", "0.3"), true);
        assert.equal(matchesCondition(new Big("1"), "positive", ""), true);
        assert.equal(matchesCondition(new Big("-1"), "negative", ""), true);
        assert.equal(matchesCondition(new Big("0"), "zero", ""), true);
        assert.equal(matchesCondition(undefined, "empty", ""), true);
        assert.equal(matchesCondition("", "empty", ""), true);
        assert.equal(matchesCondition("not numeric", "greaterThan", "0"), false);
    });

    it("uses developer-configured positive, negative, and neutral variance colors", () => {
        const options = {
            varianceEnabled: true,
            positiveTextColor: "#123456",
            positiveBackgroundColor: "#eeeeee",
            negativeTextColor: "#654321",
            zeroBackgroundColor: "#dddddd",
            showStatusIndicator: true
        };
        assert.deepEqual(getCellPresentation(new Big("2"), options), {
            color: "#123456",
            backgroundColor: "#eeeeee",
            statusColor: "#123456"
        });
        assert.deepEqual(getCellPresentation(new Big("-2"), options), {
            color: "#654321",
            statusColor: "#654321"
        });
        assert.deepEqual(getCellPresentation(new Big("0"), options), {
            backgroundColor: "#dddddd",
            statusColor: "#dddddd"
        });
    });

    it("applies conditional text, background, weight, and status styling only on a match", () => {
        assert.deepEqual(
            getCellPresentation(new Big("12"), {
                enabled: true,
                operator: "greaterThanOrEqual",
                comparisonValue: "10",
                textColor: "#123456",
                backgroundColor: "#eeeeee",
                fontWeight: "bold",
                showStatusIndicator: true
            }),
            { color: "#123456", backgroundColor: "#eeeeee", fontWeight: "700", statusColor: "#123456" }
        );
        assert.equal(
            getCellPresentation(new Big("2"), {
                enabled: true,
                operator: "greaterThan",
                comparisonValue: "10",
                textColor: "red"
            }),
            undefined
        );
    });
});
