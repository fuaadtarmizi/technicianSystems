'use client';

import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';

const TECHNICIANS = ['Ali', 'John', 'Bala', 'Yusoff'];
const MEDALS = ['🥇', '🥈', '🥉'];
const MEDAL_LABELS = ['1st', '2nd', '3rd'];

const TABS = [
  { key: 'all',    label: 'All Time' },
  { key: 'last30', label: 'Last Month' },
  { key: 'last7',  label: 'Last 7 Days' },
];

const TAB_THEME = {
  all: {
    tabActive:     'bg-blue-100 text-blue-700 shadow-sm',
    tabInactive:   'text-gray-500 hover:text-blue-600',
    tabBar:        'bg-blue-50',
    thead:         'bg-blue-100 border-blue-200',
    theadText:     'text-blue-600',
    tableWrap:     'border-blue-200',
    rowFirst:      'bg-blue-50/60',
    rowHover:      'hover:bg-blue-50/40',
    divider:       'divide-blue-100',
    jobBadge:      'bg-blue-100 text-blue-700',
    cardBg:        'bg-blue-50',
    cardBorder:    'border-blue-200',
    cardRing:      'ring-2 ring-blue-300 border-blue-300',
    cardNumber:    'text-blue-600',
    cardAmount:    'text-blue-500',
    accent:        'text-blue-600',
    mobileCard:    'bg-blue-50 border-blue-200',
    mobileCardTop: 'bg-blue-100',
  },
  last30: {
    tabActive:     'bg-green-100 text-green-700 shadow-sm',
    tabInactive:   'text-gray-500 hover:text-green-600',
    tabBar:        'bg-green-50',
    thead:         'bg-green-100 border-green-200',
    theadText:     'text-green-700',
    tableWrap:     'border-green-200',
    rowFirst:      'bg-green-50/60',
    rowHover:      'hover:bg-green-50/40',
    divider:       'divide-green-100',
    jobBadge:      'bg-green-100 text-green-700',
    cardBg:        'bg-green-50',
    cardBorder:    'border-green-200',
    cardRing:      'ring-2 ring-green-300 border-green-300',
    cardNumber:    'text-green-600',
    cardAmount:    'text-green-500',
    accent:        'text-green-600',
    mobileCard:    'bg-green-50 border-green-200',
    mobileCardTop: 'bg-green-100',
  },
  last7: {
    tabActive:     'bg-indigo-100 text-indigo-700 shadow-sm',
    tabInactive:   'text-gray-500 hover:text-indigo-600',
    tabBar:        'bg-indigo-50',
    thead:         'bg-indigo-100 border-indigo-200',
    theadText:     'text-indigo-600',
    tableWrap:     'border-indigo-200',
    rowFirst:      'bg-indigo-50/60',
    rowHover:      'hover:bg-indigo-50/40',
    divider:       'divide-indigo-100',
    jobBadge:      'bg-indigo-100 text-indigo-700',
    cardBg:        'bg-indigo-50',
    cardBorder:    'border-indigo-200',
    cardRing:      'ring-2 ring-indigo-300 border-indigo-300',
    cardNumber:    'text-indigo-600',
    cardAmount:    'text-indigo-500',
    accent:        'text-indigo-600',
    mobileCard:    'bg-indigo-50 border-indigo-200',
    mobileCardTop: 'bg-indigo-100',
  },
};

function getCutoff(tab) {
  if (tab === 'all') return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (tab === 'last7')  d.setDate(d.getDate() - 6);
  if (tab === 'last30') d.setDate(d.getDate() - 29);
  return d;
}

function buildLeaderboard(allOrders, allReports, tab) {
  const cutoff = getCutoff(tab);
  const orders  = cutoff ? allOrders.filter((o) => new Date(o.created_at)   >= cutoff) : allOrders;
  const reports = cutoff ? allReports.filter((r) => new Date(r.submitted_at) >= cutoff) : allReports;

  const data = TECHNICIANS.map((name) => {
    const techOrders   = orders.filter((o) => o.assigned_technician === name);
    const jobsDone     = techOrders.filter((o) => o.status === 'Completed').length;
    const jobsPostponed = techOrders.filter((o) => o.status !== 'Completed').length;
    const totalAmount  = reports
      .filter((r) => r.technician_name === name)
      .reduce((sum, r) => sum + (parseFloat(r.final_amount) || 0), 0);
    return { name, jobsDone, totalAmount, jobsPostponed };
  });

  data.sort((a, b) => b.jobsDone - a.jobsDone || b.totalAmount - a.totalAmount);
  return data;
}

export default function KpiPage() {
  const [activeTab, setActiveTab]   = useState('all');
  const [allOrders, setAllOrders]   = useState([]);
  const [allReports, setAllReports] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');

  const fetchData = async () => {
    setLoading(true);
    setError('');
    const [{ data: orders, error: ordersErr }, { data: reports, error: reportsErr }] = await Promise.all([
      supabase.from('service_orders').select('assigned_technician, status, created_at'),
      supabase.from('job_reports').select('technician_name, final_amount, submitted_at'),
    ]);
    setLoading(false);
    if (ordersErr || reportsErr) { setError((ordersErr || reportsErr).message); return; }
    setAllOrders(orders || []);
    setAllReports(reports || []);
  };

  useEffect(() => { fetchData(); }, []);

  const leaderboard = useMemo(
    () => buildLeaderboard(allOrders, allReports, activeTab),
    [activeTab, allOrders, allReports]
  );

  const t = TAB_THEME[activeTab];

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-3xl mx-auto">

        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">KPI Leaderboard</h1>
            <p className="text-sm text-gray-500 mt-0.5">Technician performance overview</p>
          </div>
          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
        </div>

        {/* Tabs — full width on mobile */}
        <div className={`flex gap-1 p-1 rounded-xl mb-6 transition-colors ${t.tabBar}`}>
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
                activeTab === tab.key
                  ? TAB_THEME[tab.key].tabActive
                  : TAB_THEME[tab.key].tabInactive
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-24 text-gray-400">
            <svg className="w-8 h-8 animate-spin mb-3" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            <p className="text-sm">Loading leaderboard...</p>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-6">
            <strong>Error:</strong> {error}
          </div>
        )}

        {!loading && !error && (
          <>
            {/* Podium — top 3 */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
              {leaderboard.slice(0, 3).map((tech, i) => (
                <div
                  key={tech.name}
                  className={`rounded-2xl border shadow-sm text-center transition-colors ${t.cardBg} ${
                    i === 0 ? t.cardRing : t.cardBorder
                  } ${i === 0 ? 'py-6 px-3 sm:px-6' : 'py-4 px-2 sm:px-4'}`}
                >
                  <div className={`mb-1 ${i === 0 ? 'text-4xl' : 'text-2xl'}`}>{MEDALS[i]}</div>
                  <p className="text-xs text-gray-400 font-medium mb-1">{MEDAL_LABELS[i]}</p>
                  <h2 className={`font-bold text-gray-900 ${i === 0 ? 'text-base sm:text-lg' : 'text-sm sm:text-base'}`}>{tech.name}</h2>
                  <p className={`font-extrabold mt-1 transition-colors ${t.cardNumber} ${i === 0 ? 'text-3xl' : 'text-xl'}`}>{tech.jobsDone}</p>
                  <p className="text-xs text-gray-400 mb-1">jobs</p>
                  <p className={`text-xs sm:text-sm font-semibold transition-colors ${t.cardAmount}`}>
                    RM {tech.totalAmount.toFixed(2)}
                  </p>
                </div>
              ))}
            </div>

            {/* Mobile cards — shown only on small screens */}
            <div className="sm:hidden space-y-3 mb-6">
              {leaderboard.map((tech, i) => (
                <div
                  key={tech.name}
                  className={`rounded-2xl border shadow-sm overflow-hidden transition-colors ${t.mobileCard}`}
                >
                  <div className={`flex items-center justify-between px-4 py-2 ${t.mobileCardTop}`}>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{i < 3 ? MEDALS[i] : ''}</span>
                      <span className={`text-xs font-semibold ${t.accent}`}>
                        {i < 3 ? MEDAL_LABELS[i] : `#${i + 1}`}
                      </span>
                    </div>
                    <span className="font-bold text-gray-900 text-sm">{tech.name}</span>
                  </div>
                  <div className="grid grid-cols-3 divide-x divide-gray-200 text-center py-3 bg-white">
                    <div className="px-2">
                      <p className={`text-lg font-extrabold ${t.cardNumber}`}>{tech.jobsDone}</p>
                      <p className="text-xs text-gray-400">Completed</p>
                    </div>
                    <div className="px-2">
                      <p className="text-lg font-extrabold text-gray-700">RM {tech.totalAmount > 0 ? tech.totalAmount.toFixed(0) : '0'}</p>
                      <p className="text-xs text-gray-400">Total</p>
                    </div>
                    <div className="px-2">
                      <p className={`text-lg font-extrabold ${tech.jobsPostponed > 0 ? 'text-orange-500' : 'text-gray-300'}`}>{tech.jobsPostponed}</p>
                      <p className="text-xs text-gray-400">Postponed</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table — hidden on small screens */}
            <div className={`hidden sm:block bg-white rounded-2xl border shadow-sm overflow-hidden transition-colors ${t.tableWrap}`}>
              <table className="w-full text-sm">
                <thead className={`border-b transition-colors ${t.thead}`}>
                  <tr>
                    <th className={`text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider w-12 ${t.theadText}`}>Rank</th>
                    <th className={`text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider ${t.theadText}`}>Technician</th>
                    <th className={`text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider ${t.theadText}`}>Completed</th>
                    <th className={`text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider ${t.theadText}`}>Total (RM)</th>
                    <th className={`text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider ${t.theadText}`}>Postponed</th>
                  </tr>
                </thead>
                <tbody className={`divide-y transition-colors ${t.divider}`}>
                  {leaderboard.map((tech, i) => (
                    <tr key={tech.name} className={`transition ${t.rowHover} ${i === 0 ? t.rowFirst : ''}`}>
                      <td className="px-5 py-3.5 text-center">
                        {i < 3
                          ? <span className="text-xl">{MEDALS[i]}</span>
                          : <span className="text-gray-400 font-semibold text-sm">{i + 1}</span>
                        }
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-gray-800">{tech.name}</td>
                      <td className="px-5 py-3.5 text-center">
                        <span className={`inline-flex items-center justify-center min-w-[2rem] px-2.5 py-1 rounded-full text-xs font-bold ${
                          tech.jobsDone > 0 ? t.jobBadge : 'bg-gray-100 text-gray-400'
                        }`}>
                          {tech.jobsDone}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-gray-800">
                        {tech.totalAmount > 0 ? tech.totalAmount.toFixed(2) : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <span className={`inline-flex items-center justify-center min-w-[2rem] px-2.5 py-1 rounded-full text-xs font-bold ${
                          tech.jobsPostponed > 0 ? 'bg-orange-100 text-orange-600' : 'bg-gray-100 text-gray-400'
                        }`}>
                          {tech.jobsPostponed}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-gray-400 mt-4 text-center">
              Ranked by jobs completed · Postponed = assigned but not yet completed
            </p>
          </>
        )}

      </div>
    </div>
  );
}
