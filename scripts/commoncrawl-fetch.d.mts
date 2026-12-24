export interface PackagePart {
  readonly from: number;
  readonly to: number;
  readonly bytes: number;
}

export declare function splitPackages(lines: readonly string[], packageBytes: number): PackagePart[];
export declare function parsePlanLine(line: string): {filename: string; offset: number; length: number};
