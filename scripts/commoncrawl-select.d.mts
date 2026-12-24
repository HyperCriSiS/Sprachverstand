export interface IndexRecord {
  readonly domain: string;
  readonly digest: string;
  readonly filename: string;
  readonly offset: number;
  readonly length: number;
  readonly skip?: undefined;
}

export declare const defaultRounds: number;
export declare function domainKey(urlkey: string): string;
export declare function parseIndexLine(line: string): IndexRecord | {readonly skip: string};
export declare function rankDomain<T extends {readonly digest: string}>(records: T[]): T[];
