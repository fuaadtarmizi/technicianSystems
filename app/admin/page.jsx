'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const SERVICE_TYPES = [
  'Phone Repair',
  'Laptop Repair',
  'Tablet Repair',
  'Desktop Repair',
  'Screen Replacement',
  'Battery Replacement',
  'Data Recovery',
  'Software Installation',
  'Network Setup',
  'Other',
];

const TECHNICIANS = [
  'Ali',
  'John',
  'Bala',
  'Yusoff',
];

// Format Malaysian phone to E.164 and build a wa.me deep-link
function buildWhatsAppUrl(phone, message) {
  // Strip everything except digits
  let digits = phone.replace(/\D/g, '');
  // Malaysian numbers: leading 0 → replace with 60
  if (digits.startsWith('0')) digits = '60' + digits.slice(1);
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${digits}?text=${encoded}`;
}

function orderWhatsAppUrl(order) {
  const price = order.quoted_price != null ? `RM ${Number(order.quoted_price).toFixed(2)}` : 'TBD';
  const message =
    `Hello ${order.customer_name}, your service order has been received.\n\n` +
    `Order No: ${order.order_no}\n` +
    `Service: ${order.service_type}\n` +
    `Technician: ${order.assigned_technician}\n` +
    `Quoted Price: ${price}\n\n` +
    `We will contact you once the repair is in progress. Thank you!`;
  return buildWhatsAppUrl(order.phone, message);
}

function completedOrderWhatsAppUrl(order) {
  const price = order.quoted_price != null ? `RM ${Number(order.quoted_price).toFixed(2)}` : 'TBD';
  const message =
    `Hello ${order.customer_name}, your service job has been completed! ✓\n\n` +
    `Order No: ${order.order_no}\n` +
    `Service: ${order.service_type}\n` +
    `Technician: ${order.assigned_technician}\n` +
    `Final Price: ${price}\n\n` +
    `Thank you for choosing our service!`;
  return buildWhatsAppUrl(order.phone, message);
}

function feedbackWhatsAppUrl(order) {
  const time = new Date().toLocaleString('en-MY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const message =
    `Hi ${order.customer_name},\n` +
    `Job ${order.order_no} has been completed by Technician ${order.assigned_technician} at ${time}.\n` +
    `Please check and leave feedback.\n` +
    `Thank you!`;
  return buildWhatsAppUrl(order.phone, message);
}

const initialForm = {
  orderNo: '',
  customerName: '',
  phone: '',
  address: '',
  problemDescription: '',
  serviceType: '',
  quotedPrice: '',
  assignedTechnician: '',
  adminNotes: '',
};

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('form');

  // Form state
  const [form, setForm] = useState(initialForm);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');

  // Orders list state
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [completedMap, setCompletedMap] = useState({});
  const [sentOrders, setSentOrders] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('sentOrders') || '[]')); }
    catch { return new Set(); }
  });

  const markOrderSent = (orderNo) => {
    setSentOrders((prev) => {
      const next = new Set(prev);
      next.add(orderNo);
      localStorage.setItem('sentOrders', JSON.stringify([...next]));
      return next;
    });
  };

  const [sentFeedback, setSentFeedback] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('sentFeedback') || '[]')); }
    catch { return new Set(); }
  });

  const markFeedbackSent = (orderNo) => {
    setSentFeedback((prev) => {
      const next = new Set(prev);
      next.add(orderNo);
      localStorage.setItem('sentFeedback', JSON.stringify([...next]));
      return next;
    });
  };

  const fetchOrders = async () => {
    setOrdersLoading(true);
    setOrdersError('');
    const [{ data: ordersData, error }, { data: reportsData }] = await Promise.all([
      supabase.from('service_orders').select('*').order('created_at', { ascending: false }),
      supabase.from('job_reports').select('order_no, technician_name'),
    ]);
    setOrdersLoading(false);
    if (error) { setOrdersError(error.message); return; }
    setOrders(ordersData || []);
    const map = {};
    (reportsData || []).forEach((r) => { map[r.order_no] = r.technician_name; });
    setCompletedMap(map);
  };

  useEffect(() => {
    if (activeTab === 'orders') fetchOrders();
  }, [activeTab]);

  const validate = () => {
    const newErrors = {};
    if (!form.orderNo.trim()) newErrors.orderNo = 'Order No. is required.';
    if (!form.customerName.trim()) newErrors.customerName = 'Customer name is required.';
    if (!form.phone.trim()) newErrors.phone = 'Phone number is required.';
    if (!form.serviceType) newErrors.serviceType = 'Please select a service type.';
    if (!form.assignedTechnician) newErrors.assignedTechnician = 'Please assign a technician.';
    return newErrors;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) { setErrors(validationErrors); return; }

    setLoading(true);
    setServerError('');

    const { error } = await supabase.from('service_orders').insert([{
      order_no: form.orderNo,
      customer_name: form.customerName,
      phone: form.phone,
      address: form.address,
      problem_description: form.problemDescription,
      service_type: form.serviceType,
      quoted_price: form.quotedPrice ? parseFloat(form.quotedPrice) : null,
      assigned_technician: form.assignedTechnician,
      admin_notes: form.adminNotes,
    }]);

    setLoading(false);
    if (error) { setServerError(error.message); return; }
    setSubmitted(true);
  };

  const handleReset = () => {
    setForm(initialForm);
    setErrors({});
    setSubmitted(false);
    setServerError('');
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (submitted && tab === 'form') handleReset();
  };

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-6xl mx-auto">

        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Admin Panel</h1>
          <p className="text-gray-500 mt-1">Manage service orders</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit mb-8">
          <button
            onClick={() => handleTabChange('form')}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'form'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            New Order
          </button>
          <button
            onClick={() => handleTabChange('orders')}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'orders'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Order List
          </button>
        </div>

        {/* ── TAB: FORM ── */}
        {activeTab === 'form' && (
          <>
            {submitted ? (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-10 text-center max-w-md mx-auto">
                <div className="flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mx-auto mb-4">
                  <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Order Submitted</h2>
                <p className="text-gray-500 mb-1">Order No: <span className="font-semibold text-gray-800">{form.orderNo}</span></p>
                <p className="text-gray-500 mb-6">Customer: <span className="font-semibold text-gray-800">{form.customerName}</span></p>
                <div className="flex flex-col gap-3 items-center">
                  <a
                    href={buildWhatsAppUrl(form.phone,
                      `Hello ${form.customerName}, your service order has been received.\n\n` +
                      `Order No: ${form.orderNo}\n` +
                      `Service: ${form.serviceType}\n` +
                      `Technician: ${form.assignedTechnician}\n` +
                      `Quoted Price: ${form.quotedPrice ? `RM ${parseFloat(form.quotedPrice).toFixed(2)}` : 'TBD'}\n\n` +
                      `We will contact you once the repair is in progress. Thank you!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-sm font-semibold transition shadow-sm"
                  >
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    Send via WhatsApp
                  </a>
                  <div className="flex gap-3">
                    <button
                      onClick={handleReset}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                    >
                      Create New Order
                    </button>
                    <button
                      onClick={() => handleTabChange('orders')}
                      className="px-5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-100 transition"
                    >
                      View Order List
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {serverError && (
                  <div className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                    <strong>Error:</strong> {serverError}
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate>

                  {/* Order Info */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Order Information</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Order No. <span className="text-red-500">*</span></label>
                        <input
                          type="text" name="orderNo" value={form.orderNo} onChange={handleChange}
                          placeholder="e.g. ORD-20260001"
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition ${errors.orderNo ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`}
                        />
                        {errors.orderNo && <p className="text-xs text-red-500 mt-1">{errors.orderNo}</p>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Service Type <span className="text-red-500">*</span></label>
                        <select
                          name="serviceType" value={form.serviceType} onChange={handleChange}
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition ${errors.serviceType ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`}
                        >
                          <option value="">Select service type...</option>
                          {SERVICE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        {errors.serviceType && <p className="text-xs text-red-500 mt-1">{errors.serviceType}</p>}
                      </div>
                    </div>
                  </section>

                  {/* Customer Info */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Customer Information</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Customer Name <span className="text-red-500">*</span></label>
                        <input
                          type="text" name="customerName" value={form.customerName} onChange={handleChange}
                          placeholder="Full name"
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition ${errors.customerName ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`}
                        />
                        {errors.customerName && <p className="text-xs text-red-500 mt-1">{errors.customerName}</p>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number <span className="text-red-500">*</span></label>
                        <input
                          type="tel" name="phone" value={form.phone} onChange={handleChange}
                          placeholder="e.g. 011-1234 5678"
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition ${errors.phone ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`}
                        />
                        {errors.phone && <p className="text-xs text-red-500 mt-1">{errors.phone}</p>}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                        <textarea
                          name="address" value={form.address} onChange={handleChange} rows={2}
                          placeholder="Street, city, postcode..."
                          className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition resize-none"
                        />
                      </div>
                    </div>
                  </section>

                  {/* Service Details */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Service Details</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Problem Description</label>
                        <textarea
                          name="problemDescription" value={form.problemDescription} onChange={handleChange} rows={3}
                          placeholder="Describe the issue reported by the customer..."
                          className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition resize-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Quoted Price (RM)</label>
                        <div className="relative">
                          <span className="absolute inset-y-0 left-4 flex items-center text-gray-400 text-sm">RM</span>
                          <input
                            type="number" name="quotedPrice" value={form.quotedPrice} onChange={handleChange}
                            min="0" step="0.01" placeholder="0.00"
                            className="w-full border border-gray-200 bg-gray-50 rounded-xl pl-12 pr-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Assigned Technician <span className="text-red-500">*</span></label>
                        <select
                          name="assignedTechnician" value={form.assignedTechnician} onChange={handleChange}
                          className={`w-full border rounded-xl px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition ${errors.assignedTechnician ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`}
                        >
                          <option value="">Select technician...</option>
                          {TECHNICIANS.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                        {errors.assignedTechnician && <p className="text-xs text-red-500 mt-1">{errors.assignedTechnician}</p>}
                      </div>
                    </div>
                  </section>

                  {/* Admin Notes */}
                  <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-8">
                    <h2 className="text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-5">Admin Notes</h2>
                    <textarea
                      name="adminNotes" value={form.adminNotes} onChange={handleChange} rows={3}
                      placeholder="Internal notes (not visible to customer)..."
                      className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition resize-none"
                    />
                  </section>

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row gap-3 justify-end">
                    <button
                      type="button" onClick={handleReset}
                      className="px-6 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-100 transition"
                    >
                      Reset
                    </button>
                    <button
                      type="submit" disabled={loading}
                      className="px-8 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition shadow-sm"
                    >
                      {loading ? 'Submitting...' : 'Submit Order'}
                    </button>
                  </div>

                </form>
              </>
            )}
          </>
        )}

        {/* ── TAB: ORDER LIST ── */}
        {activeTab === 'orders' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-gray-500">{orders.length} order{orders.length !== 1 ? 's' : ''} found</p>
              <button
                onClick={fetchOrders}
                className="text-sm text-indigo-600 hover:underline font-medium"
              >
                Refresh
              </button>
            </div>

            {ordersLoading && (
              <div className="text-center py-20 text-gray-400 text-sm">Loading orders...</div>
            )}

            {ordersError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                <strong>Error:</strong> {ordersError}
              </div>
            )}

            {!ordersLoading && !ordersError && orders.length === 0 && (
              <div className="text-center py-20 text-gray-400 text-sm">No orders yet.</div>
            )}

            {!ordersLoading && orders.length > 0 && (
              <>
                {/* Desktop table */}
                <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                  <div className="overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Order No.</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Customer</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Phone</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Service</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Technician</th>
                        <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Price (RM)</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Date</th>
                        <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Action</th>
                        <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {orders.map((order) => (
                        <tr key={order.id} className="hover:bg-gray-50 transition">
                          <td className="px-5 py-4 font-semibold text-indigo-600 whitespace-nowrap">{order.order_no}</td>
                          <td className="px-5 py-4 text-gray-800">{order.customer_name}</td>
                          <td className="px-5 py-4 text-gray-600 whitespace-nowrap">{order.phone}</td>
                          <td className="px-5 py-4">
                            <span className="bg-indigo-50 text-indigo-700 text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap">
                              {order.service_type}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span className="text-gray-700">{order.assigned_technician}</span>
                          </td>
                          <td className="px-5 py-4 text-right text-gray-800 font-medium whitespace-nowrap">
                            {order.quoted_price != null ? Number(order.quoted_price).toFixed(2) : '—'}
                          </td>
                          <td className="px-5 py-4 text-gray-400 text-xs whitespace-nowrap">
                            {new Date(order.created_at).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex flex-col gap-2">
                            {order.status !== 'Completed' && (
                              <a
                                href={orderWhatsAppUrl(order)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markOrderSent(order.order_no)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold transition whitespace-nowrap ${sentOrders.has(order.order_no) ? 'bg-green-500 hover:bg-green-600' : 'bg-gray-400 hover:bg-gray-500'}`}
                              >
                                <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                                </svg>
                                Send Order
                              </a>
                            )}
                            {order.status === 'Completed' && (
                              <a
                                href={feedbackWhatsAppUrl(order)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markFeedbackSent(order.order_no)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold transition whitespace-nowrap ${sentFeedback.has(order.order_no) ? 'bg-blue-500 hover:bg-blue-600' : 'bg-gray-400 hover:bg-gray-500'}`}
                              >
                                <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                                </svg>
                                Send Feedback
                              </a>
                            )}
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            {order.status === 'Completed' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full whitespace-nowrap">
                                <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                                Job Done
                              </span>
                            ) : (
                              <span className="inline-flex items-center text-xs font-medium text-gray-400 bg-gray-100 px-2.5 py-1 rounded-full whitespace-nowrap">
                                Pending
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>

                {/* Mobile cards */}
                <div className="md:hidden space-y-4">
                  {orders.map((order) => (
                    <div key={order.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-bold text-indigo-600">{order.order_no}</span>
                        <span className="text-xs text-gray-400">
                          {new Date(order.created_at).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                      <p className="font-semibold text-gray-800 mb-0.5">{order.customer_name}</p>
                      <p className="text-sm text-gray-500 mb-3">{order.phone}</p>
                      <div className="flex items-center justify-between mb-2">
                        <span className="bg-indigo-50 text-indigo-700 text-xs font-medium px-2.5 py-1 rounded-full">
                          {order.service_type}
                        </span>
                        <span className="text-sm font-semibold text-gray-800">
                          {order.quoted_price != null ? `RM ${Number(order.quoted_price).toFixed(2)}` : '—'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mb-2">
                        <span className="text-gray-400">Technician:</span> {order.assigned_technician}
                      </p>
                      <div className="mb-3">
                        <span className="text-xs text-gray-400 mr-2">Status:</span>
                        {order.status === 'Completed' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full">
                            <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            Job Done
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-xs font-medium text-gray-400 bg-gray-100 px-2.5 py-1 rounded-full">
                            Pending
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-2 mt-1">
                        {order.status !== 'Completed' && (
                          <a
                            href={orderWhatsAppUrl(order)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markOrderSent(order.order_no)}
                            className={`flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition ${sentOrders.has(order.order_no) ? 'bg-green-500 hover:bg-green-600' : 'bg-gray-400 hover:bg-gray-500'}`}
                          >
                            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                            </svg>
                            Send Order
                          </a>
                        )}
                        {order.status === 'Completed' && (
                          <a
                            href={feedbackWhatsAppUrl(order)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markFeedbackSent(order.order_no)}
                            className={`flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition ${sentFeedback.has(order.order_no) ? 'bg-blue-500 hover:bg-blue-600' : 'bg-gray-400 hover:bg-gray-500'}`}
                          >
                            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                            </svg>
                            Send Feedback
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
