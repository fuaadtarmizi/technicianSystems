'use client';

import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

// ─────────────────────────────────────────────
//  CONSTANTS
// ─────────────────────────────────────────────
const TECHNICIANS = ['Ali', 'John', 'Bala', 'Yusoff'];

const SUGGESTIONS = [
  'Which technician is overloaded this week?',
  'Flag issues in completed jobs',
  'Who is the top technician this week?',
  'Show workload distribution',
  'Who is underperforming?',
  'Which technician is most efficient?',
  'Analyze team performance',
  'Total revenue this month',
];

// Flag thresholds
const PRICE_DIFF_PERCENT = 20;   // alert if final > quoted by more than 20%
const PRICE_DIFF_FIXED   = 50;   // alert if final > quoted by more than RM 50

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
function getCutoff(period) {
  if (period === 'all') return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (period === 'last7')  d.setDate(d.getDate() - 6);
  if (period === 'last30') d.setDate(d.getDate() - 29);
  if (period === 'today')  return d;
  return d;
}

function periodLabel(period) {
  if (period === 'last7')  return 'in the last 7 days';
  if (period === 'last30') return 'in the last 30 days';
  if (period === 'today')  return 'today';
  return 'overall (all time)';
}

function fmtRM(n)  { return `RM ${Number(n || 0).toFixed(2)}`; }
function fmtJobs(n){ return `${n} job${n !== 1 ? 's' : ''}`; }

// ─────────────────────────────────────────────
//  INTENT DETECTION
// ─────────────────────────────────────────────
function detectIntent(raw) {
  const q = raw.toLowerCase().trim();

  // ── Period ──
  let period = 'all';
  if (/last\s*7\s*days?|this\s*week|past\s*week|\bweekly\b/.test(q))        period = 'last7';
  else if (/last\s*(30\s*days?|month)|past\s*month|\bmonthly\b/.test(q))    period = 'last30';
  else if (/\btoday\b/.test(q))                                              period = 'today';

  // ── Named technician ──
  const techName = TECHNICIANS.find(t => q.includes(t.toLowerCase())) ?? null;

  // ── Intents ──
  if (/\b(top|best|rank|leader|highest|most|winner|#1|number\s*1|no\.?\s*1)\b/.test(q)) {
    if (/\b(revenue|amount|money|earn|rm|income|cash)\b/.test(q)) return { intent: 'TOP_REVENUE', period };
    return { intent: 'TOP_JOBS', period };
  }
  if (/\b(postpone|postponed|delay|delayed)\b/.test(q))                     return { intent: 'POSTPONED',  period, techName };
  if (/\b(pending|not\s*done|not\s*complet|outstanding|waiting|unfinish)\b/.test(q)) return { intent: 'PENDING', period, techName };
  if (/\b(revenue|amount|money|earn|rm|income|earning|payment|paid)\b/.test(q))       return { intent: 'REVENUE',   period, techName };
  if (/\b(complet|finish|done|job\s*done|submitted)\b/.test(q))             return { intent: 'COMPLETED',  period, techName };
  if (/\b(performance|stat|kpi|overview|summary|report|leaderboard|breakdown.*tech|tech.*breakdown)\b/.test(q)) return { intent: 'STATS', period, techName };
  if (/\b(service|type|breakdown|phone|laptop|tablet|desktop|screen|battery|data\s*recov|software|network)\b/.test(q)) return { intent: 'SERVICES', period };
  if (/\b(recent|latest|new|last.*order|order.*list|show.*order)\b/.test(q)) return { intent: 'RECENT',    period };
  if (/\b(flag|issue|alert|problem|anomal|warn|irregular|unusual|check|audit|no\s*photo|missing\s*photo|overcharg|price\s*diff)\b/.test(q)) return { intent: 'FLAG_ISSUES',    period, techName };
  if (/\b(overload|too\s*many\s*job|too\s*busy|overwhelm|burn\s*out|who.*busy|busy.*who)\b/.test(q))   return { intent: 'OVERLOAD',       period };
  if (/\b(underperform|under\s*perform|slow|least\s*job|fewest\s*job|low\s*output|not\s*produc)\b/.test(q)) return { intent: 'UNDERPERFORM',   period };
  if (/\b(workload|work\s*load|distribut|spread|balance|assign\s*distribut)\b/.test(q))               return { intent: 'WORKLOAD',        period };
  if (/\b(efficien|revenue\s*per\s*job|earn\s*per\s*job|value\s*per|output\s*per|best\s*value)\b/.test(q)) return { intent: 'EFFICIENCY',     period };
  if (/\b(complet.*rate|rate.*complet|how\s*fast|success\s*rate|finish\s*rate|close\s*rate)\b/.test(q)) return { intent: 'COMPLETION_RATE', period, techName };
  if (/\b(analyz|analys|insight|trend|pattern|what.*happen|tell\s*me\s*about|deep\s*dive|overall)\b/.test(q)) return { intent: 'ANALYZE',      period };
  if (/\b(how\s*many|total|count|number\s*of|how\s*much)\b/.test(q))                                  return { intent: 'COUNT',           period, techName };
  if (techName)                                                                                         return { intent: 'STATS',           period, techName };
  return { intent: 'HELP' };
}

// ─────────────────────────────────────────────
//  QUERY ENGINE
// ─────────────────────────────────────────────
async function processQuery(question) {
  const { intent, period, techName } = detectIntent(question);
  const cutoff = getCutoff(period);
  const pLabel = periodLabel(period);

  // Build base queries
  let ordQ  = supabase.from('service_orders').select('*').order('created_at',  { ascending: false });
  let repQ  = supabase.from('job_reports').select('*').order('submitted_at', { ascending: false });

  if (cutoff) {
    ordQ = ordQ.gte('created_at',   cutoff.toISOString());
    repQ = repQ.gte('submitted_at', cutoff.toISOString());
  }
  if (techName) {
    ordQ = ordQ.eq('assigned_technician', techName);
  }

  const [{ data: orders }, { data: reports }] = await Promise.all([ordQ, repQ]);
  const O = orders  || [];
  const R = reports || [];

  // ── Helper: per-tech stats from a given O + R ──
  function buildTechStats(techOrders, techReports) {
    return TECHNICIANS.map(name => {
      const tO  = techOrders.filter(o => o.assigned_technician === name);
      const tR  = techReports.filter(r => r.technician_name    === name);
      return {
        name,
        assigned:  tO.length,
        completed: tO.filter(o => o.status === 'Completed').length,
        pending:   tO.filter(o => o.status !== 'Completed').length,
        revenue:   tR.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0),
        jobs:      tR.length,
      };
    });
  }

  switch (intent) {

    // ── Top by jobs completed ──────────────────
    case 'TOP_JOBS': {
      const stats = buildTechStats(O, R).sort((a, b) => b.jobs - a.jobs || b.revenue - a.revenue);
      if (!stats[0].jobs) return `No completed jobs found ${pLabel}.`;

      const lines = stats.map((t, i) => {
        const medal = ['🥇','🥈','🥉'][i] ?? `${i + 1}.`;
        return `${medal} ${t.name}  —  ${fmtJobs(t.jobs)} completed  ·  ${fmtRM(t.revenue)}`;
      });
      return `Top technicians by completed jobs ${pLabel}:\n\n${lines.join('\n')}`;
    }

    // ── Top by revenue ─────────────────────────
    case 'TOP_REVENUE': {
      const stats = buildTechStats(O, R).sort((a, b) => b.revenue - a.revenue || b.jobs - a.jobs);
      if (!stats[0].revenue) return `No revenue data found ${pLabel}.`;

      const lines = stats.map((t, i) => {
        const medal = ['🥇','🥈','🥉'][i] ?? `${i + 1}.`;
        return `${medal} ${t.name}  —  ${fmtRM(t.revenue)}  ·  ${fmtJobs(t.jobs)}`;
      });
      return `Top technicians by revenue ${pLabel}:\n\n${lines.join('\n')}`;
    }

    // ── Pending jobs ───────────────────────────
    case 'PENDING': {
      const pending = O.filter(o => o.status !== 'Completed');
      if (!pending.length) return `✅ No pending jobs${techName ? ` for ${techName}` : ''} ${pLabel}.`;

      const header = `Pending jobs${techName ? ` for ${techName}` : ''} ${pLabel}: ${pending.length} total\n\n`;
      const list   = pending.slice(0, 10).map(o =>
        `• [${o.order_no}]  ${o.customer_name}  —  ${o.service_type}  (${o.assigned_technician})`
      ).join('\n');
      const more = pending.length > 10 ? `\n…and ${pending.length - 10} more` : '';
      return header + list + more;
    }

    // ── Postponed jobs ─────────────────────────
    case 'POSTPONED': {
      // Postponed = assigned but not completed (fetch all, not period-filtered)
      const { data: allOrd } = await supabase.from('service_orders').select('assigned_technician, status, order_no, customer_name, service_type');
      const postponed = (allOrd || []).filter(o => o.status !== 'Completed');

      if (techName) {
        const mine = postponed.filter(o => o.assigned_technician === techName);
        if (!mine.length) return `✅ ${techName} has no postponed jobs.`;
        const list = mine.slice(0, 8).map(o => `• [${o.order_no}]  ${o.customer_name}  —  ${o.service_type}`).join('\n');
        return `${techName} has ${mine.length} postponed job${mine.length !== 1 ? 's' : ''}:\n\n${list}`;
      }

      const byTech = TECHNICIANS.map(name => ({
        name,
        count: postponed.filter(o => o.assigned_technician === name).length,
      })).sort((a, b) => b.count - a.count);

      const lines = byTech.map(t => `• ${t.name}:  ${t.count} postponed`).join('\n');
      return `Postponed jobs by technician (all time):\n\n${lines}\n\nTotal: ${postponed.length}`;
    }

    // ── Revenue ────────────────────────────────
    case 'REVENUE': {
      const total = R.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0);

      if (techName) {
        const tR  = R.filter(r => r.technician_name === techName);
        const rev = tR.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0);
        return `${techName}'s revenue ${pLabel}:\n\n${fmtRM(rev)}  from  ${fmtJobs(tR.length)} completed`;
      }

      const stats = buildTechStats(O, R).sort((a, b) => b.revenue - a.revenue);
      const lines = stats.map(t => `• ${t.name}:  ${fmtRM(t.revenue)}  (${fmtJobs(t.jobs)})`).join('\n');
      return `Total revenue ${pLabel}:  ${fmtRM(total)}\n\nBreakdown:\n${lines}`;
    }

    // ── Completed jobs ─────────────────────────
    case 'COMPLETED': {
      if (techName) {
        const tR  = R.filter(r => r.technician_name === techName);
        const rev = tR.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0);
        return `${techName} completed ${fmtJobs(tR.length)} ${pLabel}.\nRevenue collected:  ${fmtRM(rev)}`;
      }

      const stats = buildTechStats(O, R).sort((a, b) => b.jobs - a.jobs);
      const total = stats.reduce((s, t) => s + t.jobs, 0);
      const lines = stats.map(t => `• ${t.name}:  ${fmtJobs(t.jobs)}`).join('\n');
      return `Completed jobs ${pLabel}:  ${total} total\n\n${lines}`;
    }

    // ── Technician stats ───────────────────────
    case 'STATS': {
      if (techName) {
        const tO  = O.filter(o => o.assigned_technician === techName);
        const tR  = R.filter(r => r.technician_name    === techName);
        const rev = tR.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0);
        return (
          `Performance summary — ${techName}  (${pLabel})\n\n` +
          `• Assigned jobs:    ${tO.length}\n` +
          `• Completed:        ${tO.filter(o => o.status === 'Completed').length}\n` +
          `• Pending:          ${tO.filter(o => o.status !== 'Completed').length}\n` +
          `• Revenue:          ${fmtRM(rev)}`
        );
      }

      // All technicians — use unfiltered data for a full picture
      const { data: allOrd } = await supabase.from('service_orders').select('assigned_technician, status');
      const { data: allRep } = await supabase.from('job_reports').select('technician_name, final_amount');
      const stats = buildTechStats(allOrd || [], allRep || []).sort((a, b) => b.completed - a.completed);

      const lines = stats.map((t, i) => {
        const medal = ['🥇','🥈','🥉'][i] ?? `#${i + 1}`;
        return (
          `${medal}  ${t.name}\n` +
          `    Completed: ${t.completed}  |  Pending: ${t.pending}  |  Revenue: ${fmtRM(t.revenue)}`
        );
      }).join('\n\n');

      return `Technician performance overview (all time):\n\n${lines}`;
    }

    // ── Service type breakdown ─────────────────
    case 'SERVICES': {
      const { data: allOrd } = await supabase
        .from('service_orders')
        .select('service_type, status, created_at');

      const src = cutoff
        ? (allOrd || []).filter(o => new Date(o.created_at) >= cutoff)
        : (allOrd || []);

      if (!src.length) return `No service data found ${pLabel}.`;

      const map = {};
      src.forEach(o => {
        if (!map[o.service_type]) map[o.service_type] = { total: 0, completed: 0 };
        map[o.service_type].total++;
        if (o.status === 'Completed') map[o.service_type].completed++;
      });

      const sorted = Object.entries(map).sort((a, b) => b[1].total - a[1].total);
      const lines  = sorted.map(([type, d]) =>
        `• ${type}:  ${d.total} order${d.total !== 1 ? 's' : ''}  (${d.completed} completed)`
      ).join('\n');
      return `Service type breakdown ${pLabel}:\n\n${lines}`;
    }

    // ── Recent orders ──────────────────────────
    case 'RECENT': {
      const { data: recent } = await supabase
        .from('service_orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(8);

      if (!recent?.length) return 'No orders found.';

      const lines = recent.map(o => {
        const date   = new Date(o.created_at).toLocaleDateString('en-MY', { day: '2-digit', month: 'short' });
        const status = o.status === 'Completed' ? '✅' : '⏳';
        return `${status} [${o.order_no}]  ${o.customer_name}\n   ${o.service_type}  ·  ${o.assigned_technician}  ·  ${date}  ·  ${o.quoted_price != null ? fmtRM(o.quoted_price) : 'TBD'}`;
      }).join('\n\n');

      return `Latest ${recent.length} orders:\n\n${lines}`;
    }

    // ── Count / totals ─────────────────────────
    case 'COUNT': {
      const completed = O.filter(o => o.status === 'Completed').length;
      const pending   = O.filter(o => o.status !== 'Completed').length;
      const revenue   = R.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0);
      const suffix    = techName ? ` for ${techName}` : '';
      return (
        `Order summary${suffix} ${pLabel}:\n\n` +
        `• Total orders:   ${O.length}\n` +
        `• Completed:      ${completed}\n` +
        `• Pending:        ${pending}\n` +
        `• Revenue:        ${fmtRM(revenue)}`
      );
    }

    // ── Flag issues in completed jobs ──────────
    case 'FLAG_ISSUES': {
      // Fetch completed job_reports joined with their service_order quoted price
      const { data: reps } = await supabase
        .from('job_reports')
        .select('*')
        .order('submitted_at', { ascending: false });

      const { data: ords } = await supabase
        .from('service_orders')
        .select('order_no, quoted_price, customer_name')
        .eq('status', 'Completed');

      const reports  = (reps  || []).filter(r => techName ? r.technician_name === techName : true);
      const ordMap   = Object.fromEntries((ords || []).map(o => [o.order_no, o]));

      const flags = [];

      reports.forEach(r => {
        const issues  = [];
        const final   = parseFloat(r.final_amount)  || 0;
        const extra   = parseFloat(r.extra_charges) || 0;
        const quoted  = parseFloat(ordMap[r.order_no]?.quoted_price ?? r.quoted_price) || 0;

        // ── Check 1: Final amount significantly higher than quoted ──
        if (quoted > 0) {
          const diff    = final - quoted;
          const pct     = (diff / quoted) * 100;
          if (diff > PRICE_DIFF_FIXED && pct > PRICE_DIFF_PERCENT) {
            issues.push(
              `💸 Overcharge: quoted ${fmtRM(quoted)} → final ${fmtRM(final)} (+${fmtRM(diff)}, +${pct.toFixed(0)}%)`
            );
          }
        }

        // ── Check 2: No photos uploaded ──
        const hasPhotos = Array.isArray(r.file_urls) && r.file_urls.length > 0;
        if (!hasPhotos) {
          issues.push('📷 No photos uploaded for this job');
        }

        // ── Check 3: Extra charges with no remarks explaining them ──
        if (extra > 0 && (!r.remarks || r.remarks.trim().length < 5)) {
          issues.push(`📝 Extra charges of ${fmtRM(extra)} added but no remarks provided`);
        }

        // ── Check 4: Suspiciously high final amount (> RM 1000 extra) ──
        if (final - quoted > 1000) {
          issues.push(`⚠️ Large price gap: ${fmtRM(final - quoted)} above quoted price`);
        }

        if (issues.length > 0) {
          flags.push({ r, issues });
        }
      });

      if (!flags.length) {
        return `✅ No issues found in completed jobs${techName ? ` for ${techName}` : ''}.`;
      }

      const header = `🚨 Found ${flags.length} flagged job${flags.length !== 1 ? 's' : ''}${techName ? ` for ${techName}` : ''}:\n`;
      const lines  = flags.map(({ r, issues }) => {
        const date = new Date(r.submitted_at).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' });
        return (
          `─────────────────────\n` +
          `[${r.order_no}]  ${r.customer_name}  ·  ${r.technician_name}  ·  ${date}\n` +
          issues.map(i => `  ${i}`).join('\n')
        );
      }).join('\n\n');

      return `${header}\n${lines}`;
    }

    // ── Overload detection ────────────────────
    case 'OVERLOAD': {
      const { data: allOrd } = await supabase
        .from('service_orders')
        .select('assigned_technician, status, created_at');

      const src = cutoff
        ? (allOrd || []).filter(o => new Date(o.created_at) >= cutoff)
        : (allOrd || []);

      const stats = TECHNICIANS.map(name => ({
        name,
        completed: src.filter(o => o.assigned_technician === name && o.status === 'Completed').length,
        assigned:  src.filter(o => o.assigned_technician === name).length,
      }));

      const totalCompleted = stats.reduce((s, t) => s + t.completed, 0);
      const avg = totalCompleted / TECHNICIANS.length;

      const overloaded = stats.filter(t => t.completed > avg * 1.5);
      const lines = stats
        .sort((a, b) => b.completed - a.completed)
        .map(t => {
          const diff = t.completed - avg;
          const tag  = t.completed > avg * 1.5 ? ' ⚠️ Overloaded' : t.completed < avg * 0.5 ? ' 💤 Low activity' : '';
          return `• ${t.name}:  ${t.completed} completed  (avg: ${avg.toFixed(1)})${tag}`;
        }).join('\n');

      const label = overloaded.length
        ? `⚠️ ${overloaded.map(t => t.name).join(', ')} ${overloaded.length === 1 ? 'appears' : 'appear'} overloaded ${pLabel}.\n\n`
        : `✅ Workload looks balanced ${pLabel}.\n\n`;

      return `${label}Job completion breakdown:\n${lines}\n\nTeam average: ${avg.toFixed(1)} jobs`;
    }

    // ── Underperforming technician ─────────────
    case 'UNDERPERFORM': {
      const { data: allOrd } = await supabase
        .from('service_orders')
        .select('assigned_technician, status, created_at');

      const src = cutoff
        ? (allOrd || []).filter(o => new Date(o.created_at) >= cutoff)
        : (allOrd || []);

      const stats = TECHNICIANS.map(name => ({
        name,
        completed: src.filter(o => o.assigned_technician === name && o.status === 'Completed').length,
        assigned:  src.filter(o => o.assigned_technician === name).length,
      }));

      const avg = stats.reduce((s, t) => s + t.completed, 0) / TECHNICIANS.length;
      const under = stats.filter(t => t.completed < avg * 0.5);

      const lines = stats
        .sort((a, b) => a.completed - b.completed)
        .map(t => {
          const tag = t.completed < avg * 0.5 ? ' ⚠️ Below average' : '';
          return `• ${t.name}:  ${t.completed} completed  /  ${t.assigned} assigned${tag}`;
        }).join('\n');

      const label = under.length
        ? `⚠️ ${under.map(t => t.name).join(', ')} ${under.length === 1 ? 'is' : 'are'} underperforming ${pLabel}.\n\n`
        : `✅ No technicians are significantly underperforming ${pLabel}.\n\n`;

      return `${label}Performance breakdown:\n${lines}\n\nTeam average: ${avg.toFixed(1)} jobs`;
    }

    // ── Workload distribution ──────────────────
    case 'WORKLOAD': {
      const { data: allOrd } = await supabase
        .from('service_orders')
        .select('assigned_technician, status, created_at');

      const src = cutoff
        ? (allOrd || []).filter(o => new Date(o.created_at) >= cutoff)
        : (allOrd || []);

      const total = src.length;
      if (!total) return `No orders found ${pLabel}.`;

      const stats = TECHNICIANS.map(name => {
        const assigned  = src.filter(o => o.assigned_technician === name).length;
        const completed = src.filter(o => o.assigned_technician === name && o.status === 'Completed').length;
        const share     = total > 0 ? ((assigned / total) * 100).toFixed(1) : '0.0';
        const bar       = '█'.repeat(Math.round(assigned / total * 20)) + '░'.repeat(20 - Math.round(assigned / total * 20));
        return { name, assigned, completed, share, bar };
      }).sort((a, b) => b.assigned - a.assigned);

      const lines = stats.map(t =>
        `• ${t.name.padEnd(8)}  ${t.bar}  ${t.share}%  (${t.assigned} assigned, ${t.completed} done)`
      ).join('\n');

      return `Workload distribution ${pLabel}  (${total} total orders):\n\n${lines}`;
    }

    // ── Efficiency (revenue per job) ───────────
    case 'EFFICIENCY': {
      const { data: allRep } = await supabase
        .from('job_reports')
        .select('technician_name, final_amount, submitted_at');

      const src = cutoff
        ? (allRep || []).filter(r => new Date(r.submitted_at) >= cutoff)
        : (allRep || []);

      const stats = TECHNICIANS.map(name => {
        const tR  = src.filter(r => r.technician_name === name);
        const rev = tR.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0);
        const rph = tR.length > 0 ? rev / tR.length : 0;
        return { name, jobs: tR.length, revenue: rev, revenuePerJob: rph };
      }).sort((a, b) => b.revenuePerJob - a.revenuePerJob);

      if (!stats[0].jobs) return `No completed job data found ${pLabel}.`;

      const lines = stats.map((t, i) => {
        const medal = ['🥇','🥈','🥉'][i] ?? `${i + 1}.`;
        const rph   = t.jobs > 0 ? fmtRM(t.revenuePerJob) + '/job' : 'N/A';
        return `${medal} ${t.name}  —  ${rph}  ·  ${fmtRM(t.revenue)} from ${fmtJobs(t.jobs)}`;
      }).join('\n');

      return `Technician efficiency (revenue per job) ${pLabel}:\n\n${lines}`;
    }

    // ── Completion rate ────────────────────────
    case 'COMPLETION_RATE': {
      const { data: allOrd } = await supabase
        .from('service_orders')
        .select('assigned_technician, status, created_at');

      const src = cutoff
        ? (allOrd || []).filter(o => new Date(o.created_at) >= cutoff)
        : (allOrd || []);

      if (!src.length) return `No orders found ${pLabel}.`;

      if (techName) {
        const tO   = src.filter(o => o.assigned_technician === techName);
        const done = tO.filter(o => o.status === 'Completed').length;
        const rate = tO.length > 0 ? ((done / tO.length) * 100).toFixed(1) : 0;
        return `${techName}'s completion rate ${pLabel}:\n\n${done} / ${tO.length} jobs completed  →  ${rate}%`;
      }

      const stats = TECHNICIANS.map(name => {
        const tO   = src.filter(o => o.assigned_technician === name);
        const done = tO.filter(o => o.status === 'Completed').length;
        const rate = tO.length > 0 ? ((done / tO.length) * 100).toFixed(1) : '—';
        return { name, assigned: tO.length, done, rate };
      }).sort((a, b) => parseFloat(b.rate) - parseFloat(a.rate));

      const lines = stats.map(t =>
        `• ${t.name}:  ${t.done}/${t.assigned}  →  ${t.rate}%`
      ).join('\n');

      return `Completion rates ${pLabel}:\n\n${lines}`;
    }

    // ── Full team analysis ─────────────────────
    case 'ANALYZE': {
      const { data: allOrd } = await supabase
        .from('service_orders')
        .select('assigned_technician, status, created_at, service_type');
      const { data: allRep } = await supabase
        .from('job_reports')
        .select('technician_name, final_amount, submitted_at');

      const src  = cutoff ? (allOrd || []).filter(o => new Date(o.created_at)   >= cutoff) : (allOrd || []);
      const rSrc = cutoff ? (allRep || []).filter(r => new Date(r.submitted_at) >= cutoff) : (allRep || []);

      if (!src.length) return `No data found ${pLabel}.`;

      const stats = TECHNICIANS.map(name => {
        const tO  = src.filter(o => o.assigned_technician === name);
        const tR  = rSrc.filter(r => r.technician_name === name);
        const rev = tR.reduce((s, r) => s + (parseFloat(r.final_amount) || 0), 0);
        const done = tO.filter(o => o.status === 'Completed').length;
        const rate = tO.length > 0 ? (done / tO.length) * 100 : 0;
        const rph  = done > 0 ? rev / done : 0;
        return { name, assigned: tO.length, done, pending: tO.length - done, rev, rate, rph };
      });

      const avgDone = stats.reduce((s, t) => s + t.done, 0) / TECHNICIANS.length;
      const totalRev = stats.reduce((s, t) => s + t.rev, 0);

      const sorted = [...stats].sort((a, b) => b.done - a.done);
      const leader = sorted[0];
      const lagging = stats.filter(t => t.done < avgDone * 0.5);
      const overloaded = stats.filter(t => t.done > avgDone * 1.5);

      const lines = sorted.map((t, i) => {
        const medal = ['🥇','🥈','🥉'][i] ?? `#${i + 1}`;
        const rate  = t.rate.toFixed(0);
        return `${medal} ${t.name}:  ${t.done} done  ·  ${rate}% rate  ·  ${fmtRM(t.rph)}/job  ·  ${fmtRM(t.rev)} total`;
      }).join('\n');

      let insights = [];
      if (leader.done > 0) insights.push(`🏆 Top performer: ${leader.name} with ${leader.done} completed jobs`);
      if (overloaded.length) insights.push(`⚠️ Possibly overloaded: ${overloaded.map(t => t.name).join(', ')}`);
      if (lagging.length)    insights.push(`💤 Low output: ${lagging.map(t => t.name).join(', ')}`);
      const bestRph = [...stats].sort((a, b) => b.rph - a.rph)[0];
      if (bestRph.done > 0)  insights.push(`💰 Highest revenue/job: ${bestRph.name} at ${fmtRM(bestRph.rph)}`);

      return (
        `Team analysis ${pLabel}:\n\n${lines}\n\n` +
        `Total revenue: ${fmtRM(totalRev)}  ·  Team avg: ${avgDone.toFixed(1)} jobs\n\n` +
        `Key insights:\n${insights.map(i => `  ${i}`).join('\n')}`
      );
    }

    // ── Help / fallback ────────────────────────
    default: {
      return (
        `I didn't understand that. Here are things you can ask:\n\n` +
        `• "Flag issues in completed jobs"\n` +
        `• "Flag issues for Ali"\n` +
        `• "Who is the top technician this week?"\n` +
        `• "How many pending jobs?"\n` +
        `• "What is Ali's performance this month?"\n` +
        `• "Total revenue last 7 days"\n` +
        `• "How many jobs did John complete?"\n` +
        `• "Which technician has the most postponed jobs?"\n` +
        `• "Show service type breakdown"\n` +
        `• "Latest orders"\n` +
        `• "Show all technician stats"`
      );
    }
  }
}

// ─────────────────────────────────────────────
//  DOCUMENT EXTRACTION ENGINE
// ─────────────────────────────────────────────
const SERVICE_TYPES = [
  'Phone Repair','Laptop Repair','Tablet Repair','Desktop Repair',
  'Screen Replacement','Battery Replacement','Data Recovery',
  'Software Installation','Network Setup','Other',
];

function extractDocumentData(text) {
  const t = text.replace(/\r\n/g, '\n');

  function first(patterns) {
    for (const p of patterns) {
      const m = t.match(p);
      if (m?.[1]) return m[1].trim().replace(/\s+/g, ' ').substring(0, 120);
    }
    return null;
  }

  // ── Customer name ──
  const customerName = first([
    /(?:customer|client|name|bill\s*to|prepared\s*for|attention|attn)\s*[:\-]\s*([A-Za-z][A-Za-z\s\.]{2,40})/i,
    /(?:dear|hi|hello)[,\s]+([A-Za-z][A-Za-z\s\.]{2,30})/i,
    /(?:customer\s*name)\s*[:\-]?\s*([A-Za-z][A-Za-z\s\.]{2,40})/i,
  ]);

  // ── Service type (exact match first, then pattern) ──
  let serviceType = null;
  for (const st of SERVICE_TYPES) {
    if (t.toLowerCase().includes(st.toLowerCase())) { serviceType = st; break; }
  }
  if (!serviceType) {
    serviceType = first([
      /(?:service\s*type|type\s*of\s*(?:service|repair)|job\s*type|repair\s*type)\s*[:\-]\s*([^\n]{3,60})/i,
      /(?:service)\s*[:\-]\s*([^\n]{3,60})/i,
    ]);
  }

  // ── Service details ──
  const serviceDetails = first([
    /(?:work\s*done|work\s*performed|work\s*completed)\s*[:\-]\s*([^\n]{5,200})/i,
    /(?:service\s*details?|job\s*details?|description|problem\s*description)\s*[:\-]\s*([^\n]{5,200})/i,
    /(?:details?|issue|fault|complaint)\s*[:\-]\s*([^\n]{5,200})/i,
    /(?:remarks?|notes?)\s*[:\-]\s*([^\n]{5,200})/i,
  ]);

  // ── Amount ──
  const rawAmount = first([
    /(?:final\s*amount|total\s*amount|grand\s*total|amount\s*due|total\s*(?:payable|paid))\s*[:\-]?\s*(?:RM\s*)?([0-9,]+\.?[0-9]{0,2})/i,
    /(?:RM|MYR)\s*([0-9,]+\.?[0-9]{0,2})/i,
    /(?:amount|price|cost|fee|charge|total)\s*[:\-]?\s*(?:RM\s*)?([0-9,]+\.?[0-9]{0,2})/i,
  ]);
  const amount = rawAmount
    ? `RM ${parseFloat(rawAmount.replace(/,/g, '')).toFixed(2)}`
    : null;

  // ── Date ──
  const date = first([
    /(?:date|dated|service\s*date|order\s*date|submitted)\s*[:\-]\s*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i,
    /(?:date|dated)\s*[:\-]\s*(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)[a-z]*\s+\d{2,4})/i,
    /(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})/i,
    /(\d{4}[\/\-]\d{2}[\/\-]\d{2})/,
    /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/,
  ]);

  const confidence = [customerName, serviceType, serviceDetails, amount, date]
    .filter(Boolean).length;

  return { customerName, serviceType, serviceDetails, amount, date, confidence };
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

// ─────────────────────────────────────────────
//  UI SUB-COMPONENTS
// ─────────────────────────────────────────────
function UserBubble({ text }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] sm:max-w-[65%] bg-indigo-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed shadow-sm">
        {text}
      </div>
    </div>
  );
}

function BotBubble({ text, isTyping }) {
  return (
    <div className="flex items-start gap-3">
      <div className="shrink-0 w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-600 mt-0.5">
        AI
      </div>
      <div className="max-w-[80%] sm:max-w-[70%] bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-gray-800 shadow-sm whitespace-pre-wrap">
        {isTyping ? (
          <span className="flex items-center gap-1.5 py-0.5">
            <span className="w-2 h-2 bg-gray-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-2 h-2 bg-gray-300 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-2 h-2 bg-gray-300 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
          </span>
        ) : text}
      </div>
    </div>
  );
}

function DocCard({ fileName, data }) {
  const fields = [
    { label: 'Customer Name',    icon: '👤', value: data.customerName   },
    { label: 'Service Type',     icon: '🔧', value: data.serviceType    },
    { label: 'Service Details',  icon: '📝', value: data.serviceDetails },
    { label: 'Amount',           icon: '💰', value: data.amount         },
    { label: 'Date',             icon: '📅', value: data.date           },
  ];
  const found  = fields.filter(f => f.value).length;
  const pct    = Math.round((data.confidence / 5) * 100);
  const barColor = pct >= 80 ? 'bg-green-500' : pct >= 40 ? 'bg-yellow-400' : 'bg-red-400';

  return (
    <div className="flex items-start gap-3">
      <div className="shrink-0 w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-600 mt-0.5">
        AI
      </div>
      <div className="flex-1 max-w-[85%] bg-white border border-gray-100 rounded-2xl rounded-tl-sm shadow-sm overflow-hidden">
        {/* Doc header */}
        <div className="bg-indigo-50 border-b border-indigo-100 px-4 py-2.5 flex items-center gap-2">
          <svg className="w-4 h-4 text-indigo-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span className="text-xs font-semibold text-indigo-700 truncate flex-1">{fileName}</span>
          <span className="text-xs text-indigo-500 shrink-0">{found}/5 fields</span>
        </div>

        {/* Confidence bar */}
        <div className="px-4 pt-3 pb-1">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-gray-400">Extraction confidence</span>
            <span className="text-xs font-semibold text-gray-600">{pct}%</span>
          </div>
          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Extracted fields */}
        <div className="px-4 py-3 space-y-2.5">
          {fields.map(({ label, icon, value }) => (
            <div key={label} className="flex gap-2">
              <span className="text-sm shrink-0">{icon}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-gray-400 font-medium leading-none mb-0.5">{label}</p>
                {value
                  ? <p className="text-sm text-gray-800 leading-snug break-words">{value}</p>
                  : <p className="text-xs text-gray-300 italic">Not found</p>
                }
              </div>
            </div>
          ))}
        </div>

        {found === 0 && (
          <div className="px-4 pb-3 text-xs text-orange-500">
            ⚠️ Could not extract any fields. Try a .txt file with clear labels like "Customer: John".
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
//  MAIN COMPONENT
// ─────────────────────────────────────────────
export default function Ai() {
  const [messages, setMessages] = useState([]);
  const [input, setInput]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [expanded, setExpanded] = useState(false);
  const bottomRef = useRef(null);
  const inputRef  = useRef(null);
  const fileRef   = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const allowed = ['text/plain', 'text/csv', 'application/json', 'text/html'];
    if (!allowed.includes(file.type) && !file.name.endsWith('.txt') && !file.name.endsWith('.csv')) {
      setMessages(prev => [...prev,
        { role: 'user', text: `📎 ${file.name}` },
        { role: 'bot',  text: '⚠️ Only .txt and .csv files are supported. Please upload a plain text document.' },
      ]);
      return;
    }

    setLoading(true);
    setMessages(prev => [...prev, { role: 'user', text: `📎 ${file.name}` }]);

    try {
      const text = await readFileAsText(file);
      const data = extractDocumentData(text);
      setMessages(prev => [...prev, { role: 'doc', fileName: file.name, data }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'bot', text: `Error reading file: ${err.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  const send = async (text) => {
    const q = (text || input).trim();
    if (!q || loading) return;

    setInput('');
    setLoading(true);
    setMessages(prev => [...prev, { role: 'user', text: q }]);

    try {
      const answer = await processQuery(q);
      setMessages(prev => [...prev, { role: 'bot', text: answer }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'bot', text: `Error fetching data: ${err.message}` }]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const isEmpty = !messages.length && !loading;

  const expandedClass = expanded
    ? 'fixed bottom-24 right-6 z-[60] w-[min(90vw,860px)] h-[80vh] rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col bg-gray-50'
    : 'flex flex-col h-full bg-gray-50';

  return (
    <div className={expandedClass}>

      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-4 flex items-center gap-3 shadow-sm shrink-0">
        <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center shrink-0">
          <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
        </div>
        <div className="flex-1">
          <h1 className="text-base font-bold text-gray-900 leading-tight">Operations Assistant</h1>
          <p className="text-xs text-gray-400">Ask anything about your service data</p>
        </div>
        {/* Expand / collapse button */}
        <button
          onClick={() => setExpanded(prev => !prev)}
          title={expanded ? 'Collapse' : 'Expand'}
          className="text-gray-400 hover:text-indigo-600 border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 w-8 h-8 rounded-lg flex items-center justify-center transition shrink-0"
        >
          {expanded ? (
            /* Collapse icon */
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 9L4 4m0 0l5 0M4 4l0 5M15 9l5-5m0 0l-5 0m5 0l0 5M9 15l-5 5m0 0l5 0m-5 0l0-5M15 15l5 5m0 0l-5 0m5 0l0-5" />
            </svg>
          ) : (
            /* Expand icon */
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 8V4m0 0h4M4 4l5 5M20 8V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5M20 16v4m0 0h-4m4 0l-5-5" />
            </svg>
          )}
        </button>

        {messages.length > 0 && (
          <button
            onClick={() => setMessages([])}
            className="text-xs text-gray-400 hover:text-gray-600 border border-gray-200 px-3 py-1.5 rounded-lg transition"
          >
            Clear
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-2xl mx-auto space-y-4">

          {/* Empty state */}
          {isEmpty && (
            <div className="text-center pt-6 pb-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center mx-auto mb-4">
                <svg className="w-7 h-7 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              <h2 className="text-base font-semibold text-gray-800 mb-1">Ask about your operations</h2>
              <p className="text-sm text-gray-400 mb-6">Get instant answers from your live service data.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map(s => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="text-xs bg-white border border-gray-200 text-gray-600 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50 px-3 py-2 rounded-xl transition shadow-sm"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message list */}
          {messages.map((msg, i) =>
            msg.role === 'user' ? <UserBubble key={i} text={msg.text} /> :
            msg.role === 'doc'  ? <DocCard    key={i} fileName={msg.fileName} data={msg.data} /> :
                                  <BotBubble  key={i} text={msg.text} />
          )}
          {loading && <BotBubble isTyping />}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-100 px-4 py-4 shrink-0">
        <div className="max-w-2xl mx-auto">

          {/* Quick suggestions when chat active */}
          {messages.length > 0 && !loading && (
            <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
              {SUGGESTIONS.slice(0, 4).map(s => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="shrink-0 text-xs bg-gray-50 border border-gray-200 text-gray-500 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50 px-3 py-1.5 rounded-xl transition"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            {/* Hidden file input */}
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              className="hidden"
              onChange={handleUpload}
            />

            {/* Upload button */}
            <button
              onClick={() => fileRef.current?.click()}
              disabled={loading}
              title="Upload document (.txt, .csv)"
              className="shrink-0 w-10 h-10 rounded-xl border border-gray-200 bg-gray-50 hover:bg-indigo-50 hover:border-indigo-300 text-gray-400 hover:text-indigo-500 flex items-center justify-center transition disabled:opacity-40"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
            </button>

            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              disabled={loading}
              rows={1}
              placeholder="Ask about jobs, or upload a document…"
              className="flex-1 resize-none border border-gray-200 bg-gray-50 rounded-2xl px-4 py-3 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition disabled:opacity-50"
              style={{ maxHeight: '120px', overflowY: 'auto' }}
              onInput={e => {
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
              }}
            />
            <button
              onClick={() => send()}
              disabled={!input.trim() || loading}
              className="shrink-0 w-10 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>

          <p className="text-xs text-gray-400 text-center mt-2">
            Logic-based · Reads live data from Supabase on every query
          </p>
        </div>
      </div>

    </div>
  );
}
