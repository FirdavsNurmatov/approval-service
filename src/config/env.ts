/**
 * Centralised, typed access to the environment. Kept tiny and dependency-free so
 * both the Nest runtime and the TypeORM CLI DataSource can share it.
 */
export interface DbConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}

export function loadDbConfig(): DbConfig {
  return {
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USER ?? 'approval',
    password: process.env.DB_PASSWORD ?? 'approval',
    database: process.env.DB_NAME ?? 'approval',
  };
}
