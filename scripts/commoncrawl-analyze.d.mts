import type {DomProcessor, DomProcessorOptions} from "../src/core/dom-processor";

export interface TextChange {
  readonly vorher: string | null;
  readonly nachher: string | null;
  readonly gekuerzt?: boolean;
  readonly attribut?: string;
}

export interface ResidualForm {
  readonly form: string;
  readonly kontext: string;
}

export declare function parseWarcResponse(
  record: Buffer
): {url: string; charset: string | undefined; body: Buffer} | undefined;
export declare function domainOf(url: string): string;
export declare function trimPair(before: string, after: string): TextChange;
export declare function analyzeDocument(
  document: Document,
  core: {readonly DomProcessor: typeof DomProcessor},
  processorOptions: DomProcessorOptions
): {changes: TextChange[]; markers: ResidualForm[]; participles: ResidualForm[]; restored: boolean};
