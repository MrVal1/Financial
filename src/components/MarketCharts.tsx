'use client';

import { useState, useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import { AssetMapping } from '@/lib/db';
import { searchTicker, getMarketData, saveAssetMapping } from '@/app/actions';
import { formatCurrency } from '@/lib/utils';

Chart.register(...registerables);

type Period = '1D' | '1W' | '1M' | '6M' | '1Y' | '5Y' | 'MAX';
const PERIODS: Period[] = ['1D', '1W', '1M', '6M', '1Y', '5Y', 'MAX'];

export default function MarketCharts({ assets, mappings }: { assets: string[], mappings: AssetMapping[] }) {
    const [globalPeriod, setGlobalPeriod] = useState<Period>('6M');
    
    if (assets.length === 0) {
        return (
            <div className="glass-card" style={{textAlign: 'center', marginTop: '40px'}}>
                Aucun actif trouvé dans votre portefeuille. Ajoutez d'abord un ordre !
            </div>
        );
    }

    return (
        <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '32px', justifyContent: 'center' }}>
                {PERIODS.map(p => (
                    <button 
                        key={p} 
                        className={`tab-btn ${globalPeriod === p ? 'active' : ''}`}
                        onClick={() => setGlobalPeriod(p)}
                        style={{ padding: '6px 16px', minWidth: '60px' }}
                    >
                        {p}
                    </button>
                ))}
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                {assets.map(asset => (
                    <AssetChart 
                        key={asset} 
                        asset={asset} 
                        initialTicker={mappings.find(m => m.asset === asset)?.ticker || null} 
                        period={globalPeriod} 
                    />
                ))}
            </div>
        </div>
    );
}

function AssetChart({ asset, initialTicker, period }: { asset: string, initialTicker: string | null, period: Period }) {
    const chartRef = useRef<HTMLCanvasElement>(null);
    const chartInstance = useRef<Chart | null>(null);
    
    const [ticker, setTicker] = useState<string | null>(initialTicker);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [quote, setQuote] = useState<{price: number, changePercent: number} | null>(null);
    const [dynamicPercent, setDynamicPercent] = useState<number>(0);
    const [historicalData, setHistoricalData] = useState<any[] | null>(null);
    const [resolvedTicker, setResolvedTicker] = useState<string | null>(null);
    
    const [isEditingTicker, setIsEditingTicker] = useState(false);
    const [searchInput, setSearchInput] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [searching, setSearching] = useState(false);

    useEffect(() => {
        let isActive = true;
        
        async function loadData() {
            setLoading(true);
            setError(null);
            setQuote(null);
            
            let targetTicker = ticker;
            
            if (!targetTicker) {
                const hardcoded: Record<string, string> = {
                    's&p 500': 'ESE.PA',  // BNP Paribas S&P 500 UCITS ETF EUR
                    'sp500': 'ESE.PA',
                    'cac 40': 'CAC.PA',   // Amundi CAC 40
                    'cac40': 'CAC.PA',
                    'nasdaq': 'PUST.PA',  // Amundi PEA NASDAQ-100
                    'nasdaq 100': 'PUST.PA',
                    'nasdaq100': 'PUST.PA',
                    'msci world': 'WPEA.PA', // Amundi MSCI World UCITS ETF (EUR) Acc at ~5€
                    'cw8': 'CW8.PA',
                    'ewld': 'EWLD.PA',
                    'wpea': 'WPEA.PA',
                    'bnp': 'BNP.PA',
                    'total': 'TTE.PA',
                    'loreal': 'OR.PA',
                    'l\'oreal': 'OR.PA',
                    'lvmh': 'MC.PA',
                    'air liquide': 'AI.PA'
                };
                
                const queryLower = asset.toLowerCase();
                let foundTicker = null;
                for (const key in hardcoded) {
                    if (queryLower === key || queryLower.includes(key)) {
                        foundTicker = hardcoded[key];
                        break;
                    }
                }
                
                if (foundTicker) {
                    targetTicker = foundTicker;
                } else {
                    const results = await searchTicker(asset);
                    if (results && results.length > 0 && isActive) {
                        targetTicker = results[0].symbol;
                    } else {
                        if (isActive) {
                            setError(`Automatch impossible pour "${asset}". Veuillez forcer un Ticker Yahoo.`);
                            setLoading(false);
                        }
                        return;
                    }
                }
            }
            
            if (targetTicker) {
                const data = await getMarketData(targetTicker, period);
                if (!isActive) return;
                
                if (!data.success) {
                    setError(`Erreur : ${data.error}`);
                } else if (!data.historical || data.historical.length === 0) {
                    setError(`Aucune donnée historique trouvée pour ${targetTicker} sur cette période.`);
                } else {
                    setQuote(data.quote || null);
                    
                    let calcPercent = data.quote?.changePercent || 0;
                    if (data.historical.length > 0) {
                        const firstP = data.historical[0].close;
                        const lastP = data.historical[data.historical.length - 1].close;
                        calcPercent = ((lastP - firstP) / firstP) * 100;
                    }
                    setDynamicPercent(calcPercent);
                    
                    setHistoricalData(data.historical);
                    setResolvedTicker(targetTicker);
                }
            }
            if (isActive) setLoading(false);
        }
        
        loadData();
        return () => { isActive = false; };
    }, [asset, ticker, period]);

    useEffect(() => {
        if (!loading && !error && historicalData && resolvedTicker) {
            renderChart(historicalData, resolvedTicker);
        }
    }, [loading, error, historicalData, resolvedTicker]);
    
    function renderChart(data: any[], usedTicker: string) {
        if (!chartRef.current) return;
        if (chartInstance.current) chartInstance.current.destroy();
        
        const ctx = chartRef.current.getContext('2d');
        if (!ctx) return;
        
        const rootStyles = getComputedStyle(document.documentElement);
        const isPositive = data[0].close <= data[data.length - 1].close;
        const colorStyle = isPositive ? rootStyles.getPropertyValue('--success').trim() || '#10B981' : rootStyles.getPropertyValue('--danger').trim() || '#EF4444';
        
        const gradient = ctx.createLinearGradient(0, 0, 0, 250);
        gradient.addColorStop(0, isPositive ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)');
        gradient.addColorStop(1, isPositive ? 'rgba(16, 185, 129, 0.0)' : 'rgba(239, 68, 68, 0.0)');

        chartInstance.current = new Chart(ctx, {
            type: 'line',
            data: {
                labels: data.map(d => {
                    const dateObj = new Date(d.date);
                    if (period === '1D' || period === '1W') {
                        return dateObj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                    }
                    return dateObj.toLocaleDateString();
                }),
                datasets: [{
                    label: usedTicker,
                    data: data.map(d => d.close),
                    borderColor: colorStyle,
                    backgroundColor: gradient,
                    borderWidth: 2,
                    tension: 0.1,
                    fill: true,
                    pointRadius: 0,
                    pointHitRadius: 10
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { intersect: false, mode: 'index' },
                scales: {
                    x: {
                        display: true,
                        grid: { display: false },
                        ticks: {
                            maxTicksLimit: 6,
                            font: { family: 'Inter', size: 10 },
                            color: 'rgba(100, 116, 139, 0.7)'
                        }
                    },
                    y: { position: 'right', grid: { color: 'rgba(100, 116, 139, 0.1)' } }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                             backgroundColor: 'rgba(15, 23, 42, 0.9)',
                             titleFont: { family: 'Inter' },
                             bodyFont: { family: 'Inter' }
                    }
                }
            }
        });
    }

    async function handleSearch(e: React.FormEvent) {
        e.preventDefault();
        setSearching(true);
        const res = await searchTicker(searchInput);
        setSearchResults(res);
        setSearching(false);
    }
    
    async function bindTicker(newTicker: string) {
        setTicker(newTicker);
        setIsEditingTicker(false);
        await saveAssetMapping(asset, newTicker);
    }

    return (
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', minHeight: '50px' }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: '1.25rem' }}>{asset}</h3>
                </div>
                
                {quote && (
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{formatCurrency(quote.price)}</div>
                        <div className={dynamicPercent >= 0 ? 'positive' : 'negative'} style={{ fontSize: '0.9rem' }}>
                            {dynamicPercent > 0 ? '+' : ''}{dynamicPercent.toFixed(2)}%
                        </div>
                    </div>
                )}
            </div>
            
            {loading ? (
                <div style={{ height: '300px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                    Chargement du marché...
                </div>
            ) : error ? (
                <div style={{ height: '300px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--danger)', textAlign: 'center', padding: '20px' }}>
                    {error}
                </div>
            ) : (
                <div style={{ height: '300px', width: '100%', position: 'relative' }}>
                    <canvas ref={chartRef}></canvas>
                </div>
            )}
        </div>
    );
}
