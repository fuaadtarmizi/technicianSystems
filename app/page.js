'use client';
//asdasd
import { useRouter } from 'next/navigation';

const ROLES = [
  {
    key: 'admin',
    label: 'Admin',
    description: 'Manage service orders and technician assignments',
    href: '/admin',
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    color: 'indigo',
  },
  {
    key: 'tech',
    label: 'Technician',
    description: 'View assigned jobs and submit job reports',
    href: '/tech',
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
          d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
      </svg>
    ),
    color: 'emerald',
  },
  {
    key: 'manager',
    label: 'Manager',
    description: 'View KPI leaderboard and AI operations assistant',
    href: '/manager',
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
          d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
    ),
    color: 'violet',
  },
];

const COLOR = {
  indigo:  { card: 'hover:border-indigo-300 hover:shadow-indigo-100',  icon: 'bg-indigo-50 text-indigo-600',  btn: 'bg-indigo-600 hover:bg-indigo-700', badge: 'bg-indigo-100 text-indigo-700' },
  emerald: { card: 'hover:border-emerald-300 hover:shadow-emerald-100', icon: 'bg-emerald-50 text-emerald-600', btn: 'bg-emerald-600 hover:bg-emerald-700', badge: 'bg-emerald-100 text-emerald-700' },
  violet:  { card: 'hover:border-violet-300 hover:shadow-violet-100',  icon: 'bg-violet-50 text-violet-600',  btn: 'bg-violet-600 hover:bg-violet-700',  badge: 'bg-violet-100 text-violet-700' },
};

export default function LoginPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-12">

      {/* Logo / branding */}
      <div className="mb-10 text-center">
        <div className="w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center mx-auto mb-4 shadow-lg">
          <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Utopia Service Portal</h1>
        <p className="text-sm text-gray-500 mt-1">Select your role to continue</p>
      </div>

      {/* Role cards */}
      <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-4">
        {ROLES.map(role => {
          const c = COLOR[role.color];
          return (
            <button
              key={role.key}
              onClick={() => router.push(role.href)}
              className={`group bg-white border border-gray-200 rounded-2xl p-6 text-left shadow-sm hover:shadow-md transition-all duration-200 ${c.card}`}
            >
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors ${c.icon}`}>
                {role.icon}
              </div>
              <span className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full mb-3 ${c.badge}`}>
                {role.label}
              </span>
              <p className="text-sm text-gray-500 leading-snug">{role.description}</p>
              {/* button role assign */}
              <div className={`mt-5 w-full py-2.5 rounded-xl text-sm font-semibold text-white text-center transition ${c.btn}`}>
                Enter as {role.label}
              </div>
            </button>
          );
        })}
      </div>

      <p className="mt-8 text-xs text-gray-400">Demo portal · No password required</p>
    </div>
  );
}
