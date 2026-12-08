import { useState, useEffect } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import {
  CheckCircle2,
  Sparkles,
  Phone,
  Mail,
  MessageSquare,
  Building2,
  ArrowRight,
  Loader2,
  AlertCircle,
  ShoppingBag,
  Plus,
  Minus
} from "lucide-react";

interface PromotedProductDto {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  unitPrice: number;
  promoPrice: number | null;
  effectivePrice: number;
  promoBadge: string | null;
}

interface PublicOfferData {
  valid: boolean;
  isPreview?: boolean;
  alreadyConfirmed: boolean;
  campaignId: string | null;
  campaignName: string;
  campaignCode: string;
  currency?: string;
  interestTag: string;
  isExistingCustomer: boolean;
  whatsappBusinessNumber?: string;
  products?: PromotedProductDto[];
  customer: {
    firstName: string;
    lastName: string;
    fullName: string;
    company: string;
    email: string;
    phone: string;
  };
}

export default function PublicOfferConfirm() {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const urlInterest = searchParams.get("interest") || "";

  const [offer, setOffer] = useState<PublicOfferData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [preferredContact, setPreferredContact] = useState<"phone" | "whatsapp" | "email">("phone");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState("");
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    const loadOffer = async () => {
      if (!token) {
        setError("Offer link is missing.");
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/v1/public/offer/${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "This offer link is invalid or has expired.");
        }
        if (active) {
          setOffer(data);
          if (Array.isArray(data.products) && data.products.length > 0 && data.products.length <= 3) {
            const initial: Record<string, number> = {};
            for (const p of data.products) {
              initial[p.id] = 1;
            }
            setSelectedQtyMap(initial);
          }
          if (data.alreadyConfirmed) {
            setConfirmed(true);
            setConfirmMessage("Your interest is already confirmed! Your account representative will reach out shortly.");
          }
        }
      } catch (err: any) {
        if (active) setError(err?.message || "Unable to load this offer.");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadOffer();
    return () => {
      active = false;
    };
  }, [token]);

  const products = offer?.products || [];
  const hasShowcase = products.length > 0;
  const selectedEntries = products
    .filter((p) => (selectedQtyMap[p.id] || 0) > 0)
    .map((p) => ({ product: p, quantity: selectedQtyMap[p.id] }));
  const totalUnits = selectedEntries.reduce((acc, s) => acc + s.quantity, 0);
  const estimatedTotal = selectedEntries.reduce(
    (acc, s) => acc + s.quantity * (Number(s.product.effectivePrice) || 0),
    0
  );
  const currency = offer?.currency || "INR";

  const toggleProduct = (id: string) => {
    setSelectedQtyMap((prev) => {
      const next = { ...prev };
      if ((next[id] || 0) > 0) {
        delete next[id];
      } else {
        next[id] = 1;
      }
      return next;
    });
  };

  const adjustQty = (id: string, delta: number) => {
    setSelectedQtyMap((prev) => {
      const curr = prev[id] || 0;
      const updated = curr + delta;
      const next = { ...prev };
      if (updated <= 0) {
        delete next[id];
      } else {
        next[id] = Math.min(10000, updated);
      }
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!token) return;
    if (hasShowcase && selectedEntries.length === 0) {
      setError("Please select at least one product or service above to request a quote.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/public/offer/${encodeURIComponent(token)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes,
          preferredContact,
          whatsappConsent: preferredContact === "whatsapp",
          selectedItems: selectedEntries.map((s) => ({
            productId: s.product.id,
            quantity: s.quantity
          }))
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to confirm interest.");
      }
      setConfirmed(true);
      setConfirmMessage(
        data?.message || "Interest confirmed! Your dedicated FACE representative has been notified."
      );
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-3" />
        <p className="text-sm font-medium text-slate-600">Loading your personalized offer...</p>
      </div>
    );
  }

  if (error && !offer) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center border border-slate-200">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-slate-900 mb-2">Link Unavailable</h1>
          <p className="text-sm text-slate-600 mb-6">{error}</p>
          <Link
            to="/quote"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
          >
            <span>Open Standard Quote Form</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  const displayTopic = offer?.interestTag || urlInterest || offer?.campaignName || "Special Offer";
  const customer = offer?.customer;
  const greetingName = customer?.firstName || customer?.fullName || "there";

  const quoteFallbackParams = new URLSearchParams();
  if (customer?.firstName) quoteFallbackParams.set("firstName", customer.firstName);
  if (customer?.lastName) quoteFallbackParams.set("lastName", customer.lastName);
  if (customer?.email) quoteFallbackParams.set("email", customer.email);
  if (customer?.phone) quoteFallbackParams.set("phone", customer.phone);
  if (customer?.company) quoteFallbackParams.set("company", customer.company);
  if (offer?.campaignCode || offer?.campaignName) {
    quoteFallbackParams.set("utm_campaign", offer.campaignCode || offer.campaignName);
  }
  quoteFallbackParams.set("utm_source", "email");
  if (displayTopic) quoteFallbackParams.set("interest", displayTopic);

  const selectedSummaryText =
    selectedEntries.length > 0
      ? selectedEntries.map((s) => `${s.quantity}x ${s.product.name}`).join(", ")
      : "";

  const waUrl = offer?.whatsappBusinessNumber
    ? `https://wa.me/${offer.whatsappBusinessNumber}?text=${encodeURIComponent(
        `Hi FACE team, I'm ${customer?.fullName || "a customer"}${
          customer?.company ? ` from ${customer.company}` : ""
        }. ${
          selectedSummaryText
            ? `I'd like a quote for: ${selectedSummaryText}.`
            : `I'd like details on "${displayTopic}".`
        }`
      )}`
    : null;

  if (confirmed) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-3xl shadow-2xl p-8 text-center border border-emerald-100">
          <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-emerald-100 text-emerald-700 mb-5">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider mb-3">
            {displayTopic}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mb-2">
            Thank you, {greetingName}!
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            {confirmMessage}
          </p>
          {offer?.isPreview && (
            <div className="mb-5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
              Test Preview Mode: no CRM deal or rep alert was saved for this preview test.
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Chat on WhatsApp</span>
              </a>
            )}
            <Link
              to={`/quote?${quoteFallbackParams.toString()}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-sm"
            >
              <span>Add Project Specs</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className={`${hasShowcase ? "max-w-2xl" : "max-w-lg"} w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200`}>
        {/* Top Branded Header */}
        <div className="bg-slate-900 px-6 py-7 text-center relative">
          <img
            src="/face-logo-dark.png"
            alt="FACE"
            className="h-7 mx-auto mb-4 object-contain"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold uppercase tracking-wider mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{displayTopic}</span>
          </span>
          <h1 className="text-2xl font-extrabold text-white">
            Welcome back, {greetingName}!
          </h1>
          <p className="text-slate-300 text-sm mt-1.5">
            {hasShowcase
              ? "Select the products and quantities you need below — your details are already filled in."
              : "No forms to re-type — confirm in 1 click and your FACE representative will handle the rest."}
          </p>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Verified Customer Summary Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Your Saved Details
            </div>
            <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {customer?.fullName}
                {customer?.company && customer.company !== customer.fullName
                  ? ` — ${customer.company}`
                  : ""}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                {customer?.email}
              </span>
              {customer?.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {customer.phone}
                </span>
              )}
            </div>
          </div>

          {/* Interactive Campaign Product Showcase */}
          {hasShowcase && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <ShoppingBag className="w-4 h-4 text-emerald-600" />
                  <span>Products in This Offer ({products.length})</span>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {selectedEntries.length} selected
                </span>
              </div>

              <div className="space-y-2.5">
                {products.map((p) => {
                  const qty = selectedQtyMap[p.id] || 0;
                  const isSelected = qty > 0;
                  const hasDiscount = p.promoPrice !== null && p.promoPrice < p.unitPrice;
                  return (
                    <div
                      key={p.id}
                      className={`p-4 rounded-2xl border transition-all ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-50/40 shadow-xs"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div
                          onClick={() => toggleProduct(p.id)}
                          className="flex items-start gap-3 cursor-pointer flex-1 min-w-0"
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-slate-900">{p.name}</span>
                              {p.promoBadge && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">
                                  {p.promoBadge}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {p.sku ? `SKU: ${p.sku}` : ""}
                              {p.category ? ` · ${p.category}` : ""}
                            </div>
                            {p.description && (
                              <p className="text-xs text-slate-600 mt-1 line-clamp-2">{p.description}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-7 sm:pl-0">
                          <div className="text-right">
                            <div className="font-extrabold text-sm text-slate-900">
                              {currency} {Number(p.effectivePrice || 0).toLocaleString()}
                            </div>
                            {hasDiscount && (
                              <div className="text-[11px] text-slate-400 line-through">
                                {currency} {Number(p.unitPrice).toLocaleString()}
                              </div>
                            )}
                          </div>

                          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                            <button
                              type="button"
                              onClick={() => adjustQty(p.id, -1)}
                              className="p-2 text-slate-600 hover:bg-slate-50 rounded-l-xl cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-bold text-slate-900">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustQty(p.id, 1)}
                              className="p-2 text-emerald-700 hover:bg-emerald-50 rounded-r-xl cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedEntries.length > 0 && (
                <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900 text-white text-xs">
                  <span className="font-semibold">
                    Selected: {selectedEntries.length} item(s) · {totalUnits} total unit(s)
                  </span>
                  <span className="font-extrabold text-sm text-emerald-400">
                    Est. {currency} {estimatedTotal.toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Preferred Follow-Up Channel */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              How should your rep reach out?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "phone" as const, label: "Phone Call", Icon: Phone },
                { id: "whatsapp" as const, label: "WhatsApp", Icon: MessageSquare },
                { id: "email" as const, label: "Email Quote", Icon: Mail }
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreferredContact(id)}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                    preferredContact === id
                      ? "bg-emerald-50 border-emerald-500 text-emerald-800 shadow-2xs"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <label htmlFor="offer-notes" className="block text-xs font-bold text-slate-700">
              Optional Note (quantity, site location, or timeline)
            </label>
            <textarea
              id="offer-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Leave blank if you just want your rep to call you with offer pricing..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none resize-none"
            />
          </div>

          {/* 1-Click Confirm CTA */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Confirming...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {hasShowcase
                    ? `Request Quote for Selected Items (${selectedEntries.length})`
                    : "Confirm Interest in 1 Click"}
                </span>
              </>
            )}
          </button>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat on WhatsApp</span>
              </a>
            ) : (
              <span />
            )}
            <Link
              to={`/quote?${quoteFallbackParams.toString()}`}
              className="text-slate-500 hover:text-slate-800 font-semibold inline-flex items-center gap-1"
            >
              <span>Full project quote form</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
