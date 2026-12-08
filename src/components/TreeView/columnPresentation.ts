import Big from "big.js";

export type NumberFormatType = "none" | "integer" | "decimal" | "percentage" | "currency";
export type ConditionalOperator =
    | "greaterThan"
    | "lessThan"
    | "equal"
    | "notEqual"
    | "greaterThanOrEqual"
    | "lessThanOrEqual"
    | "positive"
    | "negative"
    | "zero"
    | "empty";
export type ConditionalFontWeight = "normal" | "medium" | "bold";

export interface NumberFormatOptions {
    formatType?: NumberFormatType;
    locale?: string;
    currencyCode?: string;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    useGrouping?: boolean;
}

export interface ConditionalStyleOptions {
    enabled?: boolean;
    operator?: ConditionalOperator;
    comparisonValue?: string;
    textColor?: string;
    backgroundColor?: string;
    fontWeight?: ConditionalFontWeight;
    showStatusIndicator?: boolean;
    varianceEnabled?: boolean;
    positiveTextColor?: string;
    positiveBackgroundColor?: string;
    negativeTextColor?: string;
    negativeBackgroundColor?: string;
    zeroTextColor?: string;
    zeroBackgroundColor?: string;
}

export interface CellPresentation {
    color?: string;
    backgroundColor?: string;
    fontWeight?: string;
    statusColor?: string;
}

export function formatNumericValue(value: unknown, options: NumberFormatOptions): string | undefined {
    if (options.formatType === undefined || options.formatType === "none" || value === undefined || value === null) {
        return undefined;
    }
    const numeric = toBig(value);
    if (numeric === undefined) {
        return undefined;
    }

    let minimumFractionDigits = clampDigits(options.minimumFractionDigits, 0);
    let maximumFractionDigits = clampDigits(options.maximumFractionDigits, options.formatType === "integer" ? 0 : 2);
    if (options.formatType === "integer") {
        minimumFractionDigits = 0;
        maximumFractionDigits = 0;
    } else {
        maximumFractionDigits = Math.max(minimumFractionDigits, maximumFractionDigits);
    }

    try {
        const formatter = new Intl.NumberFormat(options.locale || undefined, {
            style:
                options.formatType === "currency"
                    ? "currency"
                    : options.formatType === "percentage"
                    ? "percent"
                    : "decimal",
            ...(options.formatType === "currency" ? { currency: (options.currencyCode || "USD").toUpperCase() } : {}),
            useGrouping: options.useGrouping ?? true,
            minimumFractionDigits,
            maximumFractionDigits
        });
        // Intl.NumberFormat parses decimal strings without first rounding them through IEEE-754.
        return formatter.format(numeric.toString() as unknown as number);
    } catch {
        return numeric.toString();
    }
}

export function getCellPresentation(value: unknown, options: ConditionalStyleOptions): CellPresentation | undefined {
    if (options.varianceEnabled) {
        const numeric = toBig(value);
        if (numeric !== undefined) {
            const variant = numeric.gt(0) ? "positive" : numeric.lt(0) ? "negative" : "zero";
            const color = options[`${variant}TextColor` as const];
            const backgroundColor = options[`${variant}BackgroundColor` as const];
            const style = compactPresentation({ color, backgroundColor });
            return options.showStatusIndicator
                ? {
                      ...style,
                      statusColor:
                          color ||
                          backgroundColor ||
                          `var(--advanced-tree-${variant === "zero" ? "neutral" : variant}-color)`
                  }
                : style;
        }
    }

    if (
        !options.enabled ||
        !matchesCondition(value, options.operator ?? "greaterThan", options.comparisonValue ?? "")
    ) {
        return undefined;
    }
    const style = compactPresentation({
        color: options.textColor,
        backgroundColor: options.backgroundColor,
        fontWeight: toCssFontWeight(options.fontWeight)
    });
    return options.showStatusIndicator
        ? { ...style, statusColor: options.textColor || options.backgroundColor || "currentColor" }
        : style;
}

export function matchesCondition(value: unknown, operator: ConditionalOperator, comparisonValue: string): boolean {
    if (operator === "empty") {
        return value === undefined || value === null || value === "";
    }
    const numeric = toBig(value);
    if (numeric === undefined) {
        return false;
    }
    switch (operator) {
        case "positive":
            return numeric.gt(0);
        case "negative":
            return numeric.lt(0);
        case "zero":
            return numeric.eq(0);
        default: {
            let comparison: Big;
            try {
                comparison = new Big(comparisonValue.trim());
            } catch {
                return false;
            }
            switch (operator) {
                case "greaterThan":
                    return numeric.gt(comparison);
                case "lessThan":
                    return numeric.lt(comparison);
                case "equal":
                    return numeric.eq(comparison);
                case "notEqual":
                    return !numeric.eq(comparison);
                case "greaterThanOrEqual":
                    return numeric.gte(comparison);
                case "lessThanOrEqual":
                    return numeric.lte(comparison);
            }
        }
    }
}

function toBig(value: unknown): Big | undefined {
    if (value instanceof Big) {
        return value;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return new Big(value);
    }
    if (typeof value === "bigint") {
        return new Big(value.toString());
    }
    return undefined;
}

function compactPresentation(presentation: CellPresentation): CellPresentation {
    return Object.fromEntries(Object.entries(presentation).filter(([, value]) => value !== undefined && value !== ""));
}

function clampDigits(value: number | undefined, fallback: number): number {
    return value === undefined || !Number.isFinite(value) ? fallback : Math.max(0, Math.min(20, Math.floor(value)));
}

function toCssFontWeight(value: ConditionalFontWeight | undefined): string | undefined {
    switch (value) {
        case "medium":
            return "600";
        case "bold":
            return "700";
        case "normal":
            return "400";
        default:
            return undefined;
    }
}
