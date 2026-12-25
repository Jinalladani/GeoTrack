import React from 'react';
import { CreditCard, Sparkles, CheckCircle2 } from 'lucide-react';
import { ListPageHero, LIST_CARD_CLASS } from '../../components/ui/ListPageShell';

export const SuperAdminSubscriptionsPage = () => {
  const upcomingCapabilities = [
    'Monthly & Yearly SaaS subscription plans (Starter, Professional, Enterprise)',
    '14-day free trial lifecycle management & automated expiry reminders',
    'Payment gateway checkout (Razorpay / Stripe) & webhook auto-renewal',
    'Invoice generation, payment history & dunning grace periods',
    'Per-company quota enforcement (users, projects, boreholes, storage)'
  ];

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={CreditCard}
        title="Subscriptions & Billing"
        subtitle="Platform monetization, plans, invoices, and customer subscription lifecycle."
      />

      <div className={`${LIST_CARD_CLASS} p-8 sm:p-12 max-w-2xl mx-auto text-center space-y-5`}>
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mx-auto">
          <Sparkles className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold text-xs uppercase tracking-wider">
            Coming Soon
          </span>
          <h2 className="text-lg font-extrabold text-slate-900">
            Subscription &amp; Billing Module Not Yet Active
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
            This section is reserved for the upcoming SaaS subscription and payment engine once multi-company isolation and Super Admin controls are finalized.
          </p>
        </div>

        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-left space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Planned Capabilities
          </p>
          {upcomingCapabilities.map((item) => (
            <div key={item} className="flex items-start gap-2 text-xs text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SuperAdminSubscriptionsPage;
