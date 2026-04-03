'use server';

import db, { Order, PeaValue, AssetMapping } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import YahooFinance from 'yahoo-finance2';

const yahooFinance = new (YahooFinance as any)();

// --- Orders ---

export async function getOrders(): Promise<Order[]> {
  const stmt = db.prepare('SELECT * FROM orders ORDER BY date DESC');
  return stmt.all() as Order[];
}

export async function addOrder(formData: FormData) {
  const date = formData.get('date') as string;
  const asset = formData.get('asset') as string;
  const qty = parseFloat(formData.get('qty') as string);
  const price = parseFloat(formData.get('price') as string);
  const total = qty * price;

  const stmt = db.prepare('INSERT INTO orders (date, asset, qty, price, total) VALUES (?, ?, ?, ?, ?)');
  stmt.run(date, asset, qty, price, total);
  
  revalidatePath('/');
}

export async function updateOrder(formData: FormData) {
  const id = parseInt(formData.get('id') as string, 10);
  const date = formData.get('date') as string;
  const asset = formData.get('asset') as string;
  const qty = parseFloat(formData.get('qty') as string);
  const price = parseFloat(formData.get('price') as string);
  const total = qty * price;

  const stmt = db.prepare('UPDATE orders SET date = ?, asset = ?, qty = ?, price = ?, total = ? WHERE id = ?');
  stmt.run(date, asset, qty, price, total, id);
  
  revalidatePath('/');
}

export async function deleteOrder(id: number) {
  const stmt = db.prepare('DELETE FROM orders WHERE id = ?');
  stmt.run(id);
  revalidatePath('/');
}

// --- PEA Values ---

export async function getPeaValues(): Promise<PeaValue[]> {
  const stmt = db.prepare('SELECT * FROM pea_values ORDER BY date ASC');
  return stmt.all() as PeaValue[];
}

export async function addPeaValue(formData: FormData) {
  const date = formData.get('date') as string;
  const value = parseFloat(formData.get('value') as string);

  const stmt = db.prepare(`
    INSERT INTO pea_values (date, value) VALUES (?, ?)
    ON CONFLICT(date) DO UPDATE SET value = excluded.value
  `);
  stmt.run(date, value);
  revalidatePath('/');
}

export async function deletePeaValue(id: number) {
  const stmt = db.prepare('DELETE FROM pea_values WHERE id = ?');
  stmt.run(id);
  revalidatePath('/');
}

// --- Market Data & Mappings ---

export async function getAssetMappings(): Promise<AssetMapping[]> {
  const stmt = db.prepare('SELECT * FROM asset_mapping');
  return stmt.all() as AssetMapping[];
}

export async function saveAssetMapping(asset: string, ticker: string) {
  const stmt = db.prepare(`
    INSERT INTO asset_mapping (asset, ticker) VALUES (?, ?)
    ON CONFLICT(asset) DO UPDATE SET ticker = excluded.ticker
  `);
  stmt.run(asset, ticker);
  revalidatePath('/'); // or globally
}

export async function searchTicker(query: string) {
  try {
    const results: any = await yahooFinance.search(query);
    return results.quotes.slice(0, 10).map((q: any) => ({
        symbol: q.symbol,
        shortname: q.shortname || '',
        exchange: q.exchange || ''
    }));
  } catch (err) {
    return [];
  }
}

export async function getMarketData(ticker: string, period: '1D' | '1W' | '1M' | '6M' | '1Y' | '5Y' | 'MAX') {
  try {
    const periodMap = {
        '1D': 1,
        '1W': 7,
        '1M': 30,
        '6M': 180,
        '1Y': 365,
        '5Y': 1825,
        'MAX': 1 // placeholder
    };
    
    let period1 = new Date();
    if (period === 'MAX') {
        period1 = new Date('1980-01-01');
    } else {
        period1.setDate(period1.getDate() - periodMap[period]);
    }
    
    const intervalMapper: Record<string, string> = {
        '1D': '5m',
        '1W': '15m',
        '1M': '60m',
        '6M': '1d',
        '1Y': '1d',
        '5Y': '1wk',
        'MAX': '1mo'
    };
    
    // Use target string format for period1
    const period1Str = period1.toISOString().split('T')[0];
    const chartData: any = await yahooFinance.chart(ticker, { period1: period1Str, interval: intervalMapper[period] as any });
    const historical = chartData.quotes || [];
    
    let quote: any = null;
    try {
        quote = await yahooFinance.quote(ticker);
    } catch(e) {}
    
    return {
        success: true,
        historical: historical.filter((h: any) => h.close !== null).map((h: any) => ({ date: h.date.toISOString(), close: h.close })),
        quote: quote ? {
            price: quote.regularMarketPrice,
            changePercent: quote.regularMarketChangePercent
        } : null
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
