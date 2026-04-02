'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

function buildWhatsAppUrl(phone, message) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '60' + digits.slice(1);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function feedbackWhatsAppUrl(order, techName) {
  const time = new Date().toLocaleString('en-MY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const message =
    `Hi ${order.customer_name},\n` +
    `Job ${order.order_no} has been completed by Technician ${techName} at ${time}.\n` +
    `Please check and leave feedback.\n` +
    `Thank you!`;
  return buildWhatsAppUrl(order.phone, message);
}

function completedWhatsAppUrl(order, techName) {
  const message =
    `Hello ${order.customer_name},\n\n` +
    `Your service order has been completed! ✓\n\n` +
    `Order ID: ${order.order_no}\n` +
    `Service: ${order.service_type}\n` +
    `Technician: ${techName}\n` +
    `Address: ${order.address || '—'}\n` +
    `Status: Completed\n\n` +
    `Thank you for choosing our service!`;
  return buildWhatsAppUrl(order.phone, message);
}

const TECHNICIANS = [
  'Ali',
  'John',
  'Bala',
  'Yusoff',
];

export default function TechPage() {
  const [activeTab, setActiveTab] = useState('orders');

  // Orders list
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [search, setSearch] = useState('');
  const [completedOrderNos, setCompletedOrderNos] = useState(new Set());
  const [sentReportOrders, setSentReportOrders] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('sentReportOrders') || '[]')); }
    catch { return new Set(); }
  });

  const markReportSent = (orderNo) => {
    setSentReportOrders((prev) => {
      const next = new Set(prev);
      next.add(orderNo);
      localStorage.setItem('sentReportOrders', JSON.stringify([...next]));
      return next;
    });
  };

  // View report modal
  const [viewReport, setViewReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  const handleViewReport = async (orderNo) => {
    setReportLoading(true);
    setViewReport({ loading: true });
    const { data, error } = await supabase
      .from('job_reports')
      .select('*')
      .eq('order_no', orderNo)
      .single();
    setReportLoading(false);
    if (error || !data) {
      setViewReport({ error: error?.message || 'Report not found.' });
    } else {
      setViewReport(data);
    }
  };

  // Selected order for job form
  const [selected, setSelected] = useState(null);

  // Job form state
  const [workDone, setWorkDone] = useState('');
  const [extraCharges, setExtraCharges] = useState('');
  const [remarks, setRemarks] = useState('');
  const [techName, setTechName] = useState('');
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const fetchOrders = async () => {
    setOrdersLoading(true);
    setOrdersError('');
    const [{ data: ordersData, error }, { data: reportsData }] = await Promise.all([
      supabase.from('service_orders').select('*').order('created_at', { ascending: false }),
      supabase.from('job_reports').select('order_no'),
    ]);
    setOrdersLoading(false);
    if (error) { setOrdersError(error.message); return; }
    setOrders(ordersData || []);
    setCompletedOrderNos(new Set((reportsData || []).map((r) => r.order_no)));
  };

  useEffect(() => { fetchOrders(); }, []);

  const quotedPrice = selected?.quoted_price ? parseFloat(selected.quoted_price) : 0;
  const extra = parseFloat(extraCharges) || 0;
  const finalAmount = quotedPrice + extra;

  const handleSelectOrder = (order) => {
    setSelected(order);
    setTechName(order.assigned_technician || '');
    setWorkDone('');
    setExtraCharges('');
    setRemarks('');
    setFiles([]);
    setSubmitError('');
    setSubmitted(false);
    setActiveTab('form');
  };

  const handleFileChange = (e) => {
    setFiles(Array.from(e.target.files));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!workDone.trim()) { setSubmitError('Work done is required.'); return; }
    if (!techName) { setSubmitError('Technician name is required.'); return; }

    setSubmitting(true);
    setSubmitError('');

    // Upload files to Supabase Storage
    const uploadedUrls = [];
    for (const file of files) {
      const path = `${selected.order_no}/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('dashboard')
        .upload(path, file, { upsert: true });
      if (uploadError) {
        setSubmitError(`File upload failed: ${uploadError.message}`);
        setSubmitting(false);
        return;
      }
      const { data: urlData } = supabase.storage.from('dashboard').getPublicUrl(path);
      uploadedUrls.push(urlData.publicUrl);
    }

    const { error } = await supabase.from('job_reports').insert([{
      order_id: selected.id,
      order_no: selected.order_no,
      customer_name: selected.customer_name,
      service_type: selected.service_type,
      quoted_price: quotedPrice,
      work_done: workDone,
      extra_charges: extra,
      final_amount: finalAmount,
      remarks,
      technician_name: techName,
      file_urls: uploadedUrls,
      submitted_at: new Date().toISOString(),
    }]);

    setSubmitting(false);
    if (error) { setSubmitError(error.message); return; }

    await supabase
      .from('service_orders')
      .update({ status: 'Completed' })
      .eq('order_no', selected.order_no);

    setCompletedOrderNos((prev) => new Set([...prev, selected.order_no]));
    setSubmitted(true);
  };

  const handleReset = () => {
    setSelected(null);
    setWorkDone('');
    setExtraCharges('');
    setRemarks('');
    setTechName('');
    setFiles([]);
    setSubmitError('');
    setSubmitted(false);
    setActiveTab('orders');
  };

  const filtered = orders.filter((o) =>
    o.order_no.toLowerCase().includes(search.toLowerCase()) ||
    o.customer_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-4xl mx-auto">

        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Technician Panel</h1>
          <p className="text-gray-500 mt-1">View assigned jobs and submit work reports</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit mb-8">
          <button
            onClick={() => setActiveTab('orders')}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'orders' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Job Orders
          </button>
          <button
            onClick={() => setActiveTab('form')}
            disabled={!selected}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'form' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            Job Report {selected ? `· ${selected.order_no}` : ''}
          </button>
        </div>

        {/* ── TAB: ORDERS ── */}
        {activeTab === 'orders' && (
          <div>
            <div className="flex items-center gap-4 mb-4">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by order no. or customer..."
                className="flex-1 border border-gray-200 bg-white rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
              />
              <button onClick={fetchOrders} className="text-sm text-indigo-600 hover:underline font-medium whitespace-nowrap">
                Refresh
              </button>
            </div>

            {ordersLoading && <div className="text-center py-20 text-gray-400 text-sm">Loading orders...</div>}
            {ordersError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                <strong>Error:</strong> {ordersError}
              </div>
            )}
            {!ordersLoading && !ordersError && filtered.length === 0 && (
              <div className="text-center py-20 text-gray-400 text-sm">No orders found.</div>
            )}

            {!ordersLoading && filtered.length > 0 && (
              <div className="space-y-3">
                {filtered.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="font-bold text-indigo-600">{order.order_no}</span>
                        <span className="bg-indigo-50 text-indigo-700 text-xs font-medium px-2.5 py-1 rounded-full">
                          {order.service_type}
                        </span>
                      </div>
                      <p className="text-gray-800 font-semibold">{order.customer_name}</p>
                      <p className="text-sm text-gray-500">{order.phone}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        Assigned to: <span className="text-gray-600 font-medium">{order.assigned_technician}</span>
                        {' · '}
                        {new Date(order.created_at).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                    {completedOrderNos.has(order.order_no) ? (
                      <div className="shrink-0 flex flex-col sm:flex-row gap-2">
                        <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-500 text-white text-sm font-semibold cursor-default">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Order Completed
                        </span>
                        <a
                          href={completedWhatsAppUrl(order, order.assigned_technician)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markReportSent(order.order_no)}
                          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition ${sentReportOrders.has(order.order_no) ? 'bg-green-600 hover:bg-green-700' : 'bg-gray-400 hover:bg-gray-500'}`}
                        >
                          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                          </svg>
                          Send Report
                        </a>
                        <button
                          onClick={() => handleViewReport(order.order_no)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          View Report
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleSelectOrder(order)}
                        className="shrink-0 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                      >
                        Start Report
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB: JOB REPORT FORM ── */}
        {activeTab === 'form' && selected && (
          <>
            {submitted ? (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-10 text-center max-w-md mx-auto">
                <div className="flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mx-auto mb-4">
                  <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Report Submitted</h2>
                <p className="text-gray-500 mb-1">Order: <span className="font-semibold text-gray-800">{selected.order_no}</span></p>
                <p className="text-gray-500 mb-1">Final Amount: <span className="font-semibold text-gray-800">RM {finalAmount.toFixed(2)}</span></p>
                <p className="text-gray-400 text-xs mb-6">{new Date().toLocaleString('en-MY')}</p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <a
                    href={feedbackWhatsAppUrl(selected, techName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-sm font-semibold transition"
                  >
                    <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    Send Feedback
                  </a>
                  <button
                    onClick={handleReset}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                  >
                    Back to Job Orders
                  </button>
                </div>
              </div>
            ) : (
              <>
                {submitError && (
                  <div className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                    <strong>Error:</strong> {submitError}
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate>

                  {/* Order Info (read-only) */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Order Information</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Order ID</label>
                        <input
                          type="text" readOnly value={selected.order_no}
                          className="w-full border border-gray-200 bg-gray-100 rounded-xl px-4 py-2.5 text-sm text-gray-500 cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Service Type</label>
                        <input
                          type="text" readOnly value={selected.service_type}
                          className="w-full border border-gray-200 bg-gray-100 rounded-xl px-4 py-2.5 text-sm text-gray-500 cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Customer</label>
                        <input
                          type="text" readOnly value={selected.customer_name}
                          className="w-full border border-gray-200 bg-gray-100 rounded-xl px-4 py-2.5 text-sm text-gray-500 cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Quoted Price (RM)</label>
                        <input
                          type="text" readOnly value={quotedPrice > 0 ? quotedPrice.toFixed(2) : '—'}
                          className="w-full border border-gray-200 bg-gray-100 rounded-xl px-4 py-2.5 text-sm text-gray-500 cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </section>

                  {/* Work Details */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Work Details</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">

                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Work Done <span className="text-red-500">*</span></label>
                        <textarea
                          value={workDone} onChange={(e) => setWorkDone(e.target.value)} rows={4}
                          placeholder="Describe the work performed..."
                          className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition resize-none"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Extra Charges (RM)</label>
                        <div className="relative">
                          <span className="absolute inset-y-0 left-4 flex items-center text-gray-400 text-sm">RM</span>
                          <input
                            type="number" value={extraCharges} onChange={(e) => setExtraCharges(e.target.value)}
                            min="0" step="0.01" placeholder="0.00"
                            className="w-full border border-gray-200 bg-gray-50 rounded-xl pl-12 pr-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Final Amount (RM)</label>
                        <div className="relative">
                          <span className="absolute inset-y-0 left-4 flex items-center text-gray-400 text-sm">RM</span>
                          <input
                            type="text" readOnly value={finalAmount.toFixed(2)}
                            className="w-full border border-gray-200 bg-indigo-50 rounded-xl pl-12 pr-4 py-2.5 text-sm font-semibold text-indigo-700 cursor-not-allowed"
                          />
                        </div>
                        <p className="text-xs text-gray-400 mt-1">Quoted + Extra charges</p>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                        <textarea
                          value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={3}
                          placeholder="Additional notes, warranty info, follow-up required..."
                          className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition resize-none"
                        />
                      </div>

                    </div>
                  </section>

                  {/* Upload */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Attachments</h2>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Upload Photos / Videos / PDF</label>
                    <div
                      className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:border-indigo-400 transition cursor-pointer"
                      onClick={() => document.getElementById('fileInput').click()}
                    >
                      <svg className="w-8 h-8 text-gray-300 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <p className="text-sm text-gray-400">Click to select files</p>
                      <p className="text-xs text-gray-300 mt-1">Images, videos, PDF supported</p>
                      <input
                        id="fileInput" type="file" multiple
                        accept="image/*,video/*,.pdf"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </div>
                    {files.length > 0 && (
                      <ul className="mt-3 space-y-1">
                        {files.map((f, i) => (
                          <li key={i} className="flex items-center gap-2 text-sm text-gray-600">
                            <svg className="w-4 h-4 text-indigo-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                            </svg>
                            {f.name} <span className="text-gray-400 text-xs">({(f.size / 1024).toFixed(1)} KB)</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Technician & Timestamp */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-8">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Technician Sign-off</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Technician Name</label>
                        <input
                          type="text" readOnly value={techName}
                          className="w-full border border-gray-200 bg-gray-100 rounded-xl px-4 py-2.5 text-sm text-gray-700 font-medium cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Timestamp</label>
                        <input
                          type="text" readOnly value={new Date().toLocaleString('en-MY')}
                          className="w-full border border-gray-200 bg-gray-100 rounded-xl px-4 py-2.5 text-sm text-gray-500 cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </section>

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row gap-3 justify-end">
                    <button
                      type="button" onClick={handleReset}
                      className="px-6 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-100 transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit" disabled={submitting}
                      className="px-8 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition shadow-sm"
                    >
                      {submitting ? 'Submitting...' : 'Submit Report'}
                    </button>
                  </div>

                </form>
              </>
            )}
          </>
        )}

      </div>

      {/* View Report Modal */}
      {viewReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">

            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900">Job Report</h2>
              <button
                onClick={() => setViewReport(null)}
                className="text-gray-400 hover:text-gray-600 transition"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal body */}
            <div className="px-6 py-5">
              {viewReport.loading && (
                <p className="text-center text-gray-400 text-sm py-8">Loading report...</p>
              )}
              {viewReport.error && (
                <p className="text-center text-red-500 text-sm py-8">{viewReport.error}</p>
              )}
              {!viewReport.loading && !viewReport.error && viewReport.order_no && (
                <div className="space-y-4">

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">Order No.</p>
                      <p className="text-sm font-semibold text-indigo-600">{viewReport.order_no}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">Customer</p>
                      <p className="text-sm font-semibold text-gray-800">{viewReport.customer_name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">Service Type</p>
                      <p className="text-sm text-gray-700">{viewReport.service_type}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">Technician</p>
                      <p className="text-sm text-gray-700">{viewReport.technician_name}</p>
                    </div>
                  </div>

                  <div className="border-t border-gray-100 pt-4">
                    <p className="text-xs text-gray-400 mb-1">Work Done</p>
                    <p className="text-sm text-gray-800 whitespace-pre-wrap">{viewReport.work_done}</p>
                  </div>

                  {viewReport.remarks && (
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Remarks</p>
                      <p className="text-sm text-gray-800 whitespace-pre-wrap">{viewReport.remarks}</p>
                    </div>
                  )}

                  <div className="border-t border-gray-100 pt-4 grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">Quoted Price</p>
                      <p className="text-sm font-medium text-gray-700">RM {parseFloat(viewReport.quoted_price || 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">Extra Charges</p>
                      <p className="text-sm font-medium text-gray-700">RM {parseFloat(viewReport.extra_charges || 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">Final Amount</p>
                      <p className="text-sm font-bold text-indigo-600">RM {parseFloat(viewReport.final_amount || 0).toFixed(2)}</p>
                    </div>
                  </div>

                  {viewReport.file_urls && viewReport.file_urls.length > 0 && (
                    <div className="border-t border-gray-100 pt-4">
                      <p className="text-xs text-gray-400 mb-2">Attachments ({viewReport.file_urls.length})</p>
                      <div className="flex flex-wrap gap-2">
                        {viewReport.file_urls.map((url, i) => (
                          <a
                            key={i}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-indigo-600 hover:underline bg-indigo-50 px-3 py-1.5 rounded-lg"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                            </svg>
                            File {i + 1}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-gray-100 pt-3">
                    <p className="text-xs text-gray-400">
                      Submitted: {new Date(viewReport.submitted_at).toLocaleString('en-MY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>

                </div>
              )}
            </div>

            {/* Modal footer */}
            <div className="px-6 py-4 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setViewReport(null)}
                className="px-5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-semibold text-gray-600 transition"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
