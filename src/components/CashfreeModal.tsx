import React, { useState } from 'react';
import { StudentProfile } from '../types';
import { getTrialStatus } from '../utils/securityStorage';
import { CurrencyCode, formatPlanPrice } from '../utils/currency';
import { FujiLogo } from './FujiLogo';

interface CashfreeModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: StudentProfile;
  currency?: CurrencyCode;
  onUpdateSubscription: (plan: 'monthly' | 'annual' | 'lifetime', customLink?: string) => void;
}

export const CashfreeModal: React.FC<CashfreeModalProps> = ({
  isOpen,
  onClose,
  profile,
  currency = 'INR',
  onUpdateSubscription,
}) => {
  const trial = getTrialStatus(profile);

  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual' | 'lifetime'>('annual');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState<string>('student@okhdfcbank');
  const [customLink, setCustomLink] = useState<string>(profile.customCashfreeLink || '');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'paid' | 'pending'>('idle');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [orderSummary, setOrderSummary] = useState<any>(null);

  if (!isOpen) return null;

  const plans = [
    {
      id: 'monthly' as const,
      name: 'Monthly Pro',
      price: formatPlanPrice('monthly', currency),
      billing: 'Billed monthly',
      features: ['All N5–N1 Mock Exams', 'Unlimited SM-2 Spaced Repetition', 'Basic AI Diagnostic Reports'],
    },
    {
      id: 'annual' as const,
      name: 'Annual Master (Recommended)',
      price: formatPlanPrice('annual', currency),
      billing: 'Billed annually (Save 33%)',
      isPopular: true,
      features: [
        'Complete N5–N1 Authentic Exams',
        'Real-time Gemini AI Detailed Tutor',
        'Unlimited Audio Pronunciation & Pitch',
        'Priority JLPT Test Readiness Radar',
        'Offline Encrypted Data Sync',
      ],
    },
    {
      id: 'lifetime' as const,
      name: 'Lifetime Scholar',
      price: formatPlanPrice('lifetime', currency),
      billing: 'One-time payment forever',
      features: [
        'Lifetime access to all JLPT tiers',
        'All future N-level question updates',
        'VIP AI Writing Critique Engine',
        '1-on-1 Grammar Consultation support',
      ],
    },
  ];

  const currentPlanObj = plans.find((p) => p.id === selectedPlan)!;

  const verifyOrderStatus = async (orderId: string) => {
    setIsProcessing(true);
    setPaymentError(null);
    try {
      const verifyRes = await fetch('/api/cashfree/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(verifyData?.error || 'Payment verification failed. Please contact support if charged.');
      }

      const statusUpper = String(verifyData?.status || '').toUpperCase();
      if (verifyData?.verified === true || statusUpper === 'PAID') {
        setIsProcessing(false);
        setPaymentStatus('paid');
        onUpdateSubscription(selectedPlan, customLink);
        return;
      }

      if (statusUpper === 'PENDING' || statusUpper === 'ACTIVE' || statusUpper === 'CREATED') {
        setIsProcessing(false);
        setPaymentStatus('pending');
        return;
      }

      throw new Error(
        verifyData?.message || `Payment status is ${statusUpper || 'FAILED'}. Your subscription was not activated.`
      );
    } catch (err: any) {
      setIsProcessing(false);
      setPaymentStatus('idle');
      setPaymentError(err?.message || 'Payment could not be verified. Your subscription was not activated.');
    }
  };

  const handleSimulatePayment = async () => {
    setIsProcessing(true);
    setPaymentError(null);
    setPaymentStatus('idle');

    try {
      // 1. Create order on server (authoritative price is computed server-side from planId + currency)
      const orderRes = await fetch('/api/cashfree/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlan,
          currency,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData?.orderId) {
        throw new Error(orderData?.error || 'Failed to initialize payment order.');
      }
      setOrderSummary(orderData);

      // 2. Verify order status with server (never trust client-asserted success)
      await verifyOrderStatus(orderData.orderId);
    } catch (err: any) {
      console.error('Payment processing error:', err);
      setIsProcessing(false);
      setPaymentError(err?.message || 'Payment could not be verified. Your subscription was not activated.');
    }
  };

  const handleCustomLinkRedirect = () => {
    const trimmed = customLink.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setPaymentError('Custom payment link must use HTTPS.');
        return;
      }
      window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
    } catch {
      setPaymentError('Please enter a valid HTTPS payment link.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-stone-200 flex items-center justify-between bg-stone-50/50">
          <div className="flex items-center gap-3">
            <FujiLogo className="w-9 h-9 shrink-0 drop-shadow-xs" />
            <div>
              <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
                <span>Secure Gateway Integration</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-stone-900">Cashfree Payments</span>
                <span aria-hidden="true">·</span>
                <span>256-bit TLS Encrypted</span>
              </div>
              <h2 className="text-xl font-bold text-stone-900 mt-0.5">
                Fuji Academy Pro Membership
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Error Banner */}
          {paymentError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
              {paymentError}
            </div>
          )}

          {/* Trial Status Box */}
          <div className="p-4 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-between text-xs">
            <div>
              <div className="font-semibold text-stone-900">
                {trial.isPro
                  ? 'Active Subscription: Pro Membership Activated'
                  : trial.isExpired
                  ? 'Trial Expired: 14-day free period ended'
                  : `Free Trial: ${trial.daysRemaining} days remaining`}
              </div>
              <div className="text-stone-500 mt-0.5">
                {trial.isPro
                  ? 'Unlimited access to all N5–N1 mock exams and real-time AI tutor diagnostics.'
                  : 'Start now risk-free. No auto-charges until you explicitly confirm.'}
              </div>
            </div>
            <span className="font-mono tabular-nums font-semibold text-indigo-950 px-2.5 py-1 bg-white rounded border border-stone-200">
              {trial.isPro ? 'PRO' : `${trial.daysRemaining}d left`}
            </span>
          </div>

          {paymentStatus === 'paid' ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-3xl font-bold">
                ✓
              </div>
              <h3 className="text-xl font-bold text-stone-900">Payment Successfully Verified!</h3>
              <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
                Your Fuji Japanese Academy account has been upgraded to{' '}
                <strong className="text-stone-900">{currentPlanObj.name}</strong>. Order ID:{' '}
                <span className="font-mono text-stone-700">{orderSummary?.orderId}</span>.
              </p>
              <div className="pt-2">
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer"
                >
                  Continue Studying
                </button>
              </div>
            </div>
          ) : paymentStatus === 'pending' ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto text-2xl font-bold">
                ⏳
              </div>
              <h3 className="text-xl font-bold text-stone-900">Awaiting Payment Confirmation</h3>
              <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
                Order <span className="font-mono text-stone-800">{orderSummary?.orderId}</span> has been created and is currently{' '}
                <strong>PENDING</strong> with Cashfree. Complete the payment in your gateway window, then check status below.
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                <button
                  onClick={() => orderSummary?.orderId && verifyOrderStatus(orderSummary.orderId)}
                  disabled={isProcessing}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? 'Checking...' : 'Check Payment Status'}
                </button>
                <button
                  onClick={() => setPaymentStatus('idle')}
                  className="px-4 py-2.5 text-xs font-semibold text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 cursor-pointer"
                >
                  Back
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Plan Selection Tiers */}
              <div className="space-y-3">
                <label className="text-xs font-semibold text-stone-700 block">
                  Select Subscription Plan:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {plans.map((p) => {
                    const isSelected = selectedPlan === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPlan(p.id)}
                        className={`p-4 rounded-xl border transition-all cursor-pointer relative ${
                          isSelected
                            ? 'bg-indigo-50/40 border-indigo-900 shadow-xs ring-1 ring-indigo-900'
                            : 'bg-white border-stone-200 hover:border-stone-300'
                        }`}
                      >
                        {p.isPopular && (
                          <div className="text-[10px] font-bold text-red-600 uppercase tracking-wider mb-1">
                            Popular Choice
                          </div>
                        )}
                        <div className="font-bold text-sm text-stone-900">{p.name}</div>
                        <div className="text-lg font-extrabold text-stone-900 mt-1 font-mono">
                          {p.price}
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{p.billing}</div>

                        <ul className="mt-3 text-[11px] text-stone-600 space-y-1">
                          {p.features.slice(0, 3).map((f, i) => (
                            <li key={i} className="flex items-center gap-1.5">
                              <span className="text-emerald-600">✓</span>
                              <span className="truncate">{f}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom Cashfree Gateway Link Input (per user instruction) */}
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                <label className="text-xs font-semibold text-stone-800 block">
                  Custom Cashfree Payment Gateway URL (Optional):
                </label>
                <p className="text-[11px] text-stone-500">
                  Provide your direct Cashfree production payment gateway link or sandbox link here:
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={customLink}
                    onChange={(e) => setCustomLink(e.target.value)}
                    placeholder="https://payments.cashfree.com/links/your_link_id"
                    className="flex-1 p-2.5 text-xs bg-white rounded-lg border border-stone-300 focus:outline-none focus:border-stone-600 text-stone-900 placeholder:text-stone-400 font-mono"
                  />
                  {customLink.trim() && (
                    <button
                      onClick={handleCustomLinkRedirect}
                      className="px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 cursor-pointer whitespace-nowrap"
                    >
                      Open Link ↗
                    </button>
                  )}
                </div>
              </div>

              {/* Payment Methods Simulation */}
              <div className="space-y-3 pt-2">
                <label className="text-xs font-semibold text-stone-700 block">
                  Payment Method (Cashfree Sandbox Simulation):
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setPaymentMethod('upi')}
                    className={`p-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      paymentMethod === 'upi'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    UPI / QR
                  </button>
                  <button
                    onClick={() => setPaymentMethod('card')}
                    className={`p-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      paymentMethod === 'card'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    Credit / Debit Card
                  </button>
                  <button
                    onClick={() => setPaymentMethod('netbanking')}
                    className={`p-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      paymentMethod === 'netbanking'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    NetBanking
                  </button>
                </div>

                {paymentMethod === 'upi' && (
                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-2">
                    <label className="text-xs text-stone-600 block">Enter UPI ID (VPA):</label>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      className="w-full p-2 text-xs bg-white rounded border border-stone-300 focus:outline-none text-stone-900 font-mono"
                      placeholder="username@bank"
                    />
                    <div className="text-[11px] text-stone-400">
                      Supports Google Pay, PhonePe, Paytm, BHIM UPI.
                    </div>
                  </div>
                )}

                {paymentMethod === 'card' && (
                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-2 text-xs text-stone-600">
                    <div>Card Number: <span className="font-mono text-stone-900">•••• •••• •••• 4242</span></div>
                    <div>Expiry: <span className="font-mono text-stone-900">12/28</span> · CVV: <span className="font-mono text-stone-900">•••</span></div>
                    <div className="text-[11px] text-stone-400">Card tokenized with Cashfree SecureVault PCI-DSS.</div>
                  </div>
                )}

                {paymentMethod === 'netbanking' && (
                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 text-xs text-stone-600">
                    Supported Banks: HDFC, ICICI, SBI, Axis, Kotak, Bank of Baroda.
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        {paymentStatus === 'idle' && (
          <div className="p-5 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
            <div className="text-xs text-stone-600">
              Total Due: <span className="font-bold text-stone-900 text-sm font-mono">{currentPlanObj.price}</span>
            </div>

            <div className="flex gap-3">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSimulatePayment}
                disabled={isProcessing}
                className="px-5 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isProcessing ? 'Verifying with Cashfree...' : `Pay ${currentPlanObj.price} via Cashfree`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
