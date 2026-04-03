import Database from 'better-sqlite3';
import path from 'path';

// Define the database path (in the root of the project or custom from env)
const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'pea.db');

// Initialize the database connection
const db = new Database(dbPath, { verbose: console.log });
db.pragma('journal_mode = WAL');

// Initialize the tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    asset TEXT NOT NULL,
    qty REAL NOT NULL,
    price REAL NOT NULL,
    total REAL NOT NULL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS pea_values (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,
    value REAL NOT NULL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS asset_mapping (
    asset TEXT PRIMARY KEY,
    ticker TEXT NOT NULL
  );
`);

export default db;

export interface Order {
  id: number;
  date: string;
  asset: string;
  qty: number;
  price: number;
  total: number;
  createdAt: string;
}

export interface PeaValue {
  id: number;
  date: string;
  value: number;
  createdAt: string;
}

export interface AssetMapping {
  asset: string;
  ticker: string;
}
