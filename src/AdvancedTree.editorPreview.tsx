import { ReactElement } from "react";
import { HelloWorldSample } from "./components/HelloWorldSample";
import { AdvancedTreePreviewProps } from "../typings/AdvancedTreeProps";

export function preview({ sampleText }: AdvancedTreePreviewProps): ReactElement {
    return <HelloWorldSample sampleText={sampleText} />;
}

export function getPreviewCss(): string {
    return require("./ui/AdvancedTree.css");
}
