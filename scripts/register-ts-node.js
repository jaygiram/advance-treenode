// Registers ts-node for the node:test based unit tests (CommonJS output, no type-check for speed).
process.env.TS_NODE_TRANSPILE_ONLY = "1";
process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
    module: "commonjs",
    moduleResolution: "node",
    jsx: "react-jsx",
    esModuleInterop: true
});
require("ts-node/register");
