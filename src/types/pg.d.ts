declare module "pg" {
  export type QueryResult<T> = {
    rows: T[];
    rowCount: number | null;
  };

  export type QueryConfig = {
    text: string;
    values?: unknown[];
  };

  export type PoolConfig = {
    connectionString?: string;
    ssl?: unknown;
  };

  export class Pool {
    constructor(config?: PoolConfig);

    connect(): Promise<{
      query<T extends Record<string, unknown> = Record<string, unknown>>(
        text: string,
        params?: unknown[],
      ): Promise<QueryResult<T>>;
      release(): void;
    }>;

    query<T extends Record<string, unknown> = Record<string, unknown>>(
      text: string,
      params?: unknown[],
    ): Promise<QueryResult<T>>;

    end(): Promise<void>;
  }
}
