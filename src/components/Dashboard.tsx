'use client';

import { Order, PeaValue } from '@/lib/db';
import { formatCurrency } from '@/lib/utils';
import { addOrder, addPeaValue, deleteOrder, deletePeaValue, updateOrder } from '@/app/actions';
import { useRef, useEffect, useState } from 'react';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

export default function Dashboard({
  orders,
  peaValues
}: {
  orders: Order[];
  peaValues: PeaValue[];
}) {
  const chartRef = useRef<HTMLCanvasElement>(null);
  const chartInstance = useRef<Chart | null>(null);

  const today = new Date().toISOString().split('T')[0];

  const [selectedAsset, setSelectedAsset] = useState<string>('S&P 500');
  const [customAsset, setCustomAsset] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'orders' | 'pea'>('orders');

  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [orderDate, setOrderDate] = useState<string>(today);
  const [orderQty, setOrderQty] = useState<string>('');
  const [orderPrice, setOrderPrice] = useState<string>('');

  const defaultAssets = ['MSCI World', 'S&P 500', 'CAC 40', 'NASDAQ 100'];
  const allAssets = Array.from(new Set([...defaultAssets, ...orders.map(o => o.asset)]));

  // --- KPIs Calculation ---
  const totalInvesti = orders.reduce((acc, o) => acc + o.total, 0);
  
  const sortedPeaValues = [...peaValues].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const valeurActuelle = sortedPeaValues.length > 0 ? sortedPeaValues[sortedPeaValues.length - 1].value : totalInvesti;
  
  const pvGlobale = valeurActuelle - totalInvesti;

  const currentYear = new Date().getFullYear();
  const previousYearValues = sortedPeaValues.filter(p => new Date(p.date).getFullYear() < currentYear);
  const startOfYearVal = previousYearValues.length > 0 ? previousYearValues[previousYearValues.length - 1].value : 0;
  
  const investedThisYear = orders.filter(o => new Date(o.date).getFullYear() === currentYear).reduce((acc, o) => acc + o.total, 0);
  
  let pvYTD = 0;
  if (sortedPeaValues.length > 0) {
      pvYTD = valeurActuelle - (startOfYearVal + investedThisYear);
  }
  const pvGlobalePercent = totalInvesti === 0 ? 0 : (pvGlobale / totalInvesti) * 100;
  const pvYTDPercent = (startOfYearVal + investedThisYear) === 0 ? 0 : (pvYTD / (startOfYearVal + investedThisYear)) * 100;

  // --- Chart Setup ---
  useEffect(() => {
    if (orders.length === 0 && peaValues.length === 0) return;

    const allDatesSet = new Set([
      ...orders.map(o => o.date),
      ...peaValues.map(p => p.date)
    ]);
    const allDates = Array.from(allDatesSet).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    let currentInvested = 0;
    const investedData: number[] = [];
    const peaData: number[] = [];
    let lastKnownPeaValue = 0;

    allDates.forEach((date, index) => {
      const ordersOnDate = orders.filter(o => o.date === date);
      const sumOnDate = ordersOnDate.reduce((acc, o) => acc + o.total, 0);
      currentInvested += sumOnDate;
      investedData.push(currentInvested);

      const peaValOnDate = peaValues.find(p => p.date === date);
      if (peaValOnDate) {
          lastKnownPeaValue = peaValOnDate.value;
      } else if (index === 0 && currentInvested > 0) {
          lastKnownPeaValue = currentInvested;
      }
      peaData.push(lastKnownPeaValue);
    });

    const labels = allDates.map(d => new Date(d).toLocaleDateString('fr-FR'));

    if (chartRef.current) {
        if (chartInstance.current) {
            chartInstance.current.destroy();
        }

        const rootStyles = getComputedStyle(document.documentElement);
        const primaryColor = rootStyles.getPropertyValue('--primary').trim() || '#4F46E5';
        const successColor = rootStyles.getPropertyValue('--success').trim() || '#10B981';
        
        const ctx = chartRef.current.getContext('2d');
        if (ctx) {
            // Create gradient
            const gradient = ctx.createLinearGradient(0, 0, 0, 400);
            gradient.addColorStop(0, 'rgba(16, 185, 129, 0.4)');
            gradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

            chartInstance.current = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: 'Valeur du PEA',
                            data: peaData,
                            borderColor: successColor,
                            backgroundColor: gradient,
                            borderWidth: 3,
                            tension: 0.4,
                            fill: true,
                            pointBackgroundColor: successColor,
                            pointRadius: 4,
                            pointHoverRadius: 6
                        },
                        {
                            label: 'Apports Cumulés',
                            data: investedData,
                            borderColor: primaryColor,
                            backgroundColor: 'transparent',
                            borderWidth: 2,
                            stepped: 'middle',
                            fill: false,
                            pointRadius: 0,
                            pointHoverRadius: 4
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: {
                        intersect: false,
                        mode: 'index',
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                callback: function(value) {
                                    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value as number);
                                }
                            },
                            grid: {
                                color: 'rgba(100, 116, 139, 0.1)'
                            }
                        },
                        x: {
                            grid: {
                                display: false
                            }
                        }
                    },
                    plugins: {
                        tooltip: {
                            backgroundColor: 'rgba(15, 23, 42, 0.9)',
                            padding: 12,
                            titleFont: { size: 14, family: 'Inter' },
                            bodyFont: { size: 13, family: 'Inter' },
                            callbacks: {
                                label: function(context) {
                                    let label = context.dataset.label || '';
                                    if (label) { label += ' : '; }
                                    if (context.parsed.y !== null) {
                                        label += new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(context.parsed.y);
                                    }
                                    return label;
                                }
                            }
                        },
                        legend: {
                            position: 'top',
                            labels: {
                                usePointStyle: true,
                                padding: 20,
                                font: {
                                    family: "'Inter', sans-serif",
                                    size: 13
                                }
                            }
                        }
                    }
                }
            });
        }
    }
    
    return () => {
        if (chartInstance.current) {
            chartInstance.current.destroy();
        }
    };
  }, [orders, peaValues]);

  const startEditOrder = (o: Order) => {
    setEditingOrderId(o.id);
    setOrderDate(o.date);
    if (!allAssets.includes(o.asset)) {
        setSelectedAsset('NEW');
        setCustomAsset(o.asset);
    } else {
        setSelectedAsset(o.asset);
        setCustomAsset('');
    }
    setOrderQty(o.qty.toString());
    setOrderPrice(o.price.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingOrderId(null);
    setOrderDate(today);
    setSelectedAsset('S&P 500');
    setCustomAsset('');
    setOrderQty('');
    setOrderPrice('');
  };

  return (
    <>
      <div className="dashboard-grid">
        <div className="glass-card">
            <div className="metric-title">Valeur Actuelle (PEA)</div>
            <div className="metric-value">{formatCurrency(valeurActuelle)}</div>
        </div>
        <div className="glass-card">
            <div className="metric-title">Total Investi (Apports)</div>
            <div className="metric-value">{formatCurrency(totalInvesti)}</div>
        </div>
        <div className="glass-card">
            <div className="metric-title">Plus-Value Globale</div>
            <div className={`metric-value ${pvGlobale >= 0 ? 'positive' : 'negative'}`}>
                {pvGlobale > 0 ? '+' : ''}{formatCurrency(pvGlobale)}
                <span style={{ fontSize: '1rem', fontWeight: 500, marginLeft: '8px', opacity: 0.8 }}>({pvGlobale > 0 ? '+' : ''}{pvGlobalePercent.toFixed(2)}%)</span>
            </div>
        </div>
        <div className="glass-card">
            <div className="metric-title">Plus-Value (YTD)</div>
            <div className={`metric-value ${pvYTD >= 0 ? 'positive' : 'negative'}`}>
                {pvYTD > 0 ? '+' : ''}{formatCurrency(pvYTD)}
                <span style={{ fontSize: '1rem', fontWeight: 500, marginLeft: '8px', opacity: 0.8 }}>({pvYTD > 0 ? '+' : ''}{pvYTDPercent.toFixed(2)}%)</span>
            </div>
        </div>
      </div>

      <div className="glass-card chart-container">
        <canvas ref={chartRef}></canvas>
      </div>

      <div className="forms-grid">
        <div className="glass-card">
            <h2>{editingOrderId ? '✏️ Modifier l\'Ordre' : '➕ Ajouter un Ordre'}</h2>
            <p className="form-help">{editingOrderId ? 'Modifiez les valeurs de votre ordre.' : 'Enregistrez chaque nouvel achat d\'ETF ou d\'action.'}</p>
            <form action={async (formData) => {
                if (editingOrderId) {
                     await updateOrder(formData);
                     cancelEdit();
                } else {
                     await addOrder(formData);
                }
            }}>
                {editingOrderId && <input type="hidden" name="id" value={editingOrderId} />}
                <label htmlFor="orderDate">Date d'ordre</label>
                <input type="date" id="orderDate" name="date" required value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
                
                <label htmlFor="orderAsset">ETF / Libellé</label>
                <select 
                    id="orderAssetSelect" 
                    value={selectedAsset} 
                    onChange={(e) => setSelectedAsset(e.target.value)} 
                    required 
                >
                    <option value="" disabled>Sélectionner un actif</option>
                    {allAssets.map(a => <option key={a} value={a}>{a}</option>)}
                    <option value="NEW">+ Ajouter un nouveau libellé...</option>
                </select>

                {selectedAsset === 'NEW' && (
                    <input 
                        type="text" 
                        id="orderAssetCustom"
                        placeholder="Entrez le nom du nouvel ETF/Actif" 
                        value={customAsset} 
                        onChange={(e) => setCustomAsset(e.target.value)} 
                        required 
                        autoFocus
                    />
                )}
                {/* Hidden input to submit the actual value chosen */}
                <input type="hidden" name="asset" value={selectedAsset === 'NEW' ? customAsset : selectedAsset} />
                
                <label htmlFor="orderQty">Quantité</label>
                <input type="number" id="orderQty" name="qty" placeholder="ex: 1" step="0.0001" required value={orderQty} onChange={(e) => setOrderQty(e.target.value)} />
                
                <label htmlFor="orderPrice">Prix d'achat unitaire (€)</label>
                <input type="number" id="orderPrice" name="price" placeholder="ex: 28.61" step="0.01" required value={orderPrice} onChange={(e) => setOrderPrice(e.target.value)} />
                
                <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                    <button type="submit" style={{ flex: 1 }}>{editingOrderId ? 'Enregistrer' : 'Ajouter l\'ordre'}</button>
                    {editingOrderId && (
                        <button type="button" onClick={cancelEdit} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)' }}>Annuler</button>
                    )}
                </div>
            </form>
        </div>

        <div className="glass-card">
            <h2>📝 Relever la valeur du PEA</h2>
            <p className="form-help">Mettez à jour régulièrement la valeur totale de votre portefeuille.</p>
            <form action={addPeaValue}>
                <label htmlFor="valueDate">Date du relevé</label>
                <input type="date" id="valueDate" name="date" required defaultValue={today} />
                
                <label htmlFor="peaValue">Valeur Totale (€)</label>
                <input type="number" id="peaValue" name="value" placeholder="ex: 89.53" step="0.01" required />
                
                <button type="submit">Enregistrer la valeur</button>
            </form>
        </div>
      </div>

      <div className="tabs-container">
          <button 
              className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
              onClick={() => setActiveTab('orders')}
          >Historique des Ordres</button>
          <button 
              className={`tab-btn ${activeTab === 'pea' ? 'active' : ''}`}
              onClick={() => setActiveTab('pea')}
          >Historique des Relevés PEA</button>
      </div>

      <div className="glass-card table-container">
        {activeTab === 'orders' ? (
        <table>
            <thead>
                <tr>
                    <th>Date d'ordre</th>
                    <th>ETF / Libellé</th>
                    <th>Quantité</th>
                    <th>Prix unitaire</th>
                    <th>Valeur Investie</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
                {orders.length === 0 ? (
                    <tr><td colSpan={6} style={{textAlign: 'center', color: 'var(--text-muted)'}}>Aucun ordre enregistré pour le moment.</td></tr>
                ) : (
                    orders.map(o => (
                        <tr key={o.id}>
                            <td>{new Date(o.date).toLocaleDateString('fr-FR')}</td>
                            <td><strong>{o.asset}</strong></td>
                            <td>{o.qty}</td>
                            <td>{formatCurrency(o.price)}</td>
                            <td>{formatCurrency(o.total)}</td>
                            <td>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button type="button" className="delete-btn" style={{color: 'var(--text)', borderColor: 'var(--border)'}} onClick={() => startEditOrder(o)}>Éditer</button>
                                    <form action={deleteOrder.bind(null, o.id)}>
                                        <button type="submit" className="delete-btn" onClick={(e) => { 
                                            if(!confirm('Voulez-vous vraiment supprimer cet ordre ?')) e.preventDefault(); 
                                        }}>Suppr</button>
                                    </form>
                                </div>
                            </td>
                        </tr>
                    ))
                )}
            </tbody>
        </table>
        ) : (
            <table>
                <thead>
                    <tr>
                        <th>Date du relevé</th>
                        <th>Valeur Totale</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    {peaValues.length === 0 ? (
                        <tr><td colSpan={3} style={{textAlign: 'center', color: 'var(--text-muted)'}}>Aucun relevé PEA enregistré.</td></tr>
                    ) : (
                        [...peaValues].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(p => (
                            <tr key={p.id}>
                                <td>{new Date(p.date).toLocaleDateString('fr-FR')}</td>
                                <td><strong>{formatCurrency(p.value)}</strong></td>
                                <td>
                                    <form action={deletePeaValue.bind(null, p.id)}>
                                        <button type="submit" className="delete-btn" onClick={(e) => { 
                                            if(!confirm('Voulez-vous vraiment supprimer ce relevé ?')) e.preventDefault(); 
                                        }}>Supprimer</button>
                                    </form>
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        )}
      </div>

    </>
  );
}
