import { useState, useEffect, useMemo } from "react";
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
  Minus,
  Search,
  X,
  Clock,
  Layers,
  Tag,
  Trash2,
  Store,
  ChevronDown
} from "lucide-react";

interface PromotedProductDto {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  imageUrl?: string | null;
  unitPrice: number;
  promoPrice: number | null;
  effectivePrice: number;
  promoBadge: string | null;
}

interface PublicOfferData {
  valid: boolean;
  isPreview?: boolean;
  alreadyConfirmed: boolean;
  isExpired?: boolean;
  expiredReason?: string | null;
  expiredBehavior?: "catalog_fallback" | "redirect_url" | "closed_message";
  expiredRedirectUrl?: string | null;
  endsAt?: string | null;
  campaignId: string | null;
  campaignName: string;
  campaignCode: string;
  currency?: string;
  heroBannerUrl?: string | null;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
  interestTag: string;
  isExistingCustomer: boolean;
  whatsappBusinessNumber?: string;
  products?: PromotedProductDto[];
  catalogProducts?: PromotedProductDto[];
  categories?: string[];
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
  const { token, code } = useParams<{ token?: string; code?: string }>();
  const [searchParams] = useSearchParams();
  const urlInterest = searchParams.get("interest") || "";
  const isCampaignSlug = !token && Boolean(code);
  const isCatalogOnly = !token && !code;
  const requiresGuestIdentity = !token;

  const [offer, setOffer] = useState<PublicOfferData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [preferredContact, setPreferredContact] = useState<"phone" | "whatsapp" | "email">("phone");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState("");
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<string, number>>({});

  // Storefront navigation & Quote Bag state
  const [activeTab, setActiveTab] = useState<string>("featured");
  const [searchQuery, setSearchQuery] = useState("");
  const [bagOpen, setBagOpen] = useState(false);
  const [forceCatalogView, setForceCatalogView] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [catSearch, setCatSearch] = useState("");

  // Guest info fields when visiting /catalog without a token
  const [guestFullName, setGuestFullName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestCompany, setGuestCompany] = useState("");
  const [guestPhone, setGuestPhone] = useState("");

  useEffect(() => {
    let active = true;
    const loadPage = async () => {
      setLoading(true);
      setError("");
      try {
        const apiUrl = isCatalogOnly
          ? "/api/v1/public/catalog"
          : isCampaignSlug
          ? `/api/v1/public/campaign/${encodeURIComponent(code!)}`
          : `/api/v1/public/offer/${encodeURIComponent(token!)}`;

        const res = await fetch(apiUrl);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "This offer link is invalid or has expired.");
        }

        if (isCatalogOnly) {
          if (active) {
            const catalogProducts: PromotedProductDto[] = Array.isArray(data?.products)
              ? data.products
              : [];
            setOffer({
              valid: true,
              alreadyConfirmed: false,
              isExpired: false,
              campaignId: null,
              campaignName: `${data?.brandName || "FACE"} Product Catalog`,
              campaignCode: "",
              currency: data?.currency || "SAR",
              interestTag: "",
              isExistingCustomer: false,
              whatsappBusinessNumber: data?.whatsappBusinessNumber,
              products: [],
              catalogProducts,
              categories: Array.isArray(data?.categories) ? data.categories : [],
              customer: {
                firstName: "",
                lastName: "",
                fullName: "",
                company: "",
                email: "",
                phone: ""
              }
            });
            setActiveTab("all");
          }
          return;
        }

        if (
          data.isExpired &&
          data.expiredBehavior === "redirect_url" &&
          data.expiredRedirectUrl &&
          /^https?:\/\//i.test(String(data.expiredRedirectUrl))
        ) {
          window.location.replace(String(data.expiredRedirectUrl));
          return;
        }

        if (active) {
          setOffer(data);
          const featured: PromotedProductDto[] = Array.isArray(data.products) ? data.products : [];
          if (!data.isExpired && featured.length > 0) {
            setActiveTab("featured");
            if (featured.length <= 3) {
              const initial: Record<string, number> = {};
              for (const p of featured) {
                initial[p.id] = 1;
              }
              setSelectedQtyMap(initial);
            }
          } else if (data.isExpired || isCampaignSlug) {
            setActiveTab("all");
          }
          if (data.alreadyConfirmed) {
            setConfirmed(true);
            setConfirmMessage(
              "Your interest is already confirmed! Your account representative will reach out shortly."
            );
          }
        }
      } catch (err: any) {
        if (active) setError(err?.message || "Unable to load this offer.");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPage();
    return () => {
      active = false;
    };
  }, [token, code, isCatalogOnly, isCampaignSlug]);

  const featuredProducts = offer?.products || [];
  const catalogProducts = offer?.catalogProducts || [];
  const categories = offer?.categories || [];
  const isExpired = Boolean(offer?.isExpired);
  const currency = offer?.currency || "INR";

  // Unified map of every item the buyer can add to their Quote Bag
  const allProductsById = useMemo(() => {
    const map = new Map<string, PromotedProductDto>();
    for (const p of catalogProducts) map.set(p.id, p);
    if (!isExpired) {
      for (const p of featuredProducts) map.set(p.id, p);
    }
    return map;
  }, [catalogProducts, featuredProducts, isExpired]);

  const useStorefrontLayout =
    isCatalogOnly ||
    isCampaignSlug ||
    isExpired ||
    featuredProducts.length > 0 ||
    forceCatalogView;

  const visibleProducts = useMemo(() => {
    let base: PromotedProductDto[];
    if (!isExpired && featuredProducts.length > 0 && activeTab === "featured") {
      base = featuredProducts;
    } else if (activeTab !== "all" && activeTab !== "featured") {
      base = catalogProducts.filter((p) => p.category === activeTab);
    } else {
      base = catalogProducts.length > 0 ? catalogProducts : featuredProducts;
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [activeTab, catalogProducts, featuredProducts, isExpired, searchQuery]);

  const selectedEntries = useMemo(() => {
    const out: Array<{ product: PromotedProductDto; quantity: number }> = [];
    for (const [id, qty] of Object.entries(selectedQtyMap)) {
      if (qty > 0) {
        const product = allProductsById.get(id);
        if (product) out.push({ product, quantity: qty });
      }
    }
    return out;
  }, [selectedQtyMap, allProductsById]);

  const totalUnits = selectedEntries.reduce((acc, s) => acc + s.quantity, 0);
  const estimatedTotal = selectedEntries.reduce(
    (acc, s) => acc + s.quantity * (Number(s.product.effectivePrice) || 0),
    0
  );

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

  const setQtyDirect = (id: string, qty: number) => {
    setSelectedQtyMap((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(10000, qty);
      return next;
    });
  };

  const handleConfirm = async () => {
    if (useStorefrontLayout && selectedEntries.length === 0 && (featuredProducts.length > 0 || isCatalogOnly || isExpired || forceCatalogView)) {
      setError("Please add at least one product to your Quote Bag before submitting.");
      setBagOpen(true);
      return;
    }

    if (requiresGuestIdentity) {
      if (!guestEmail.trim() || !guestEmail.includes("@")) {
        setError("Please enter a valid work email address so our sales team can send your quote.");
        setBagOpen(true);
        return;
      }
    }

    setSubmitting(true);
    setError("");
    try {
      const endpoint = isCatalogOnly
        ? "/api/v1/public/catalog/quote"
        : isCampaignSlug
        ? `/api/v1/public/campaign/${encodeURIComponent(code!)}/quote`
        : `/api/v1/public/offer/${encodeURIComponent(token!)}/confirm`;

      const payloadBody = requiresGuestIdentity
        ? {
            fullName: guestFullName.trim(),
            email: guestEmail.trim(),
            company: guestCompany.trim(),
            phone: guestPhone.trim(),
            notes,
            preferredContact,
            selectedItems: selectedEntries.map((s) => ({
              productId: s.product.id,
              quantity: s.quantity
            }))
          }
        : {
            notes,
            preferredContact,
            whatsappConsent: preferredContact === "whatsapp",
            selectedItems: selectedEntries.map((s) => ({
              productId: s.product.id,
              quantity: s.quantity
            }))
          };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to submit quote request.");
      }
      setBagOpen(false);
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
        <p className="text-sm font-medium text-slate-600">
          {isCatalogOnly ? "Loading FACE Product Catalog..." : "Loading your personalized offer..."}
        </p>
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
          <div className="flex flex-col gap-2.5">
            <Link
              to="/catalog"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700"
            >
              <Store className="w-4 h-4" />
              <span>Browse Live Product Catalog</span>
            </Link>
            <Link
              to="/quote"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              <span>Open Standard Quote Form</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const displayTopic =
    offer?.interestTag || urlInterest || offer?.campaignName || "Special Offer";
  const customer = offer?.customer;
  const greetingName =
    customer?.firstName || customer?.fullName || guestFullName.trim() || "there";

  const quoteFallbackParams = new URLSearchParams();
  if (customer?.firstName) quoteFallbackParams.set("firstName", customer.firstName);
  if (customer?.lastName) quoteFallbackParams.set("lastName", customer.lastName);
  if (customer?.email || guestEmail) quoteFallbackParams.set("email", customer?.email || guestEmail);
  if (customer?.phone || guestPhone) quoteFallbackParams.set("phone", customer?.phone || guestPhone);
  if (customer?.company || guestCompany) {
    quoteFallbackParams.set("company", customer?.company || guestCompany);
  }
  if (offer?.campaignCode || offer?.campaignName) {
    quoteFallbackParams.set("utm_campaign", offer.campaignCode || offer.campaignName);
  }
  quoteFallbackParams.set("utm_source", isCatalogOnly ? "catalog" : "email");
  if (displayTopic) quoteFallbackParams.set("interest", displayTopic);

  const selectedSummaryText =
    selectedEntries.length > 0
      ? selectedEntries.map((s) => `${s.quantity}x ${s.product.name}`).join(", ")
      : "";

  const waUrl = offer?.whatsappBusinessNumber
    ? `https://wa.me/${offer.whatsappBusinessNumber}?text=${encodeURIComponent(
        `Hi FACE team, I'm ${customer?.fullName || guestFullName || "a customer"}${
          customer?.company || guestCompany
            ? ` from ${customer?.company || guestCompany}`
            : ""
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
          <p className="text-sm text-slate-600 leading-relaxed mb-6">{confirmMessage}</p>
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
              to="/catalog"
              onClick={() => {
                setConfirmed(false);
                setSelectedQtyMap({});
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-sm"
            >
              <Store className="w-4 h-4" />
              <span>Browse Full Catalog</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── LEGACY 1-CLICK CARD MODE (active email with zero attached products) ──
  if (!useStorefrontLayout) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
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
            <h1 className="text-2xl font-extrabold text-white">Welcome back, {greetingName}!</h1>
            <p className="text-slate-300 text-sm mt-1.5">
              No forms to re-type — confirm in 1 click and your FACE representative will handle the rest.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {error}
              </div>
            )}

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
                  <span>Confirm Interest in 1 Click</span>
                </>
              )}
            </button>

            {catalogProducts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setForceCatalogView(true);
                  setActiveTab("all");
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-emerald-600" />
                <span>Browse Full Product Catalog ({catalogProducts.length} items)</span>
              </button>
            )}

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

  // ── FULL BRANDED STOREFRONT MODE (Campaign Showcase / Expired Fallback / Public Catalog) ──
  const endedDateLabel = offer?.endsAt
    ? new Date(offer.endsAt).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric"
      })
    : null;

  if (isExpired && offer?.expiredBehavior === "closed_message") {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center border border-slate-200 space-y-4">
          <Clock className="w-12 h-12 text-amber-500 mx-auto" />
          <h1 className="text-xl font-extrabold text-slate-900">This Offer Has Ended</h1>
          <p className="text-sm text-slate-600">
            {offer?.expiredReason || "This promotional campaign is no longer active."}
          </p>
          <div className="flex flex-col gap-2.5 pt-2">
            <Link
              to="/catalog"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700"
            >
              <Store className="w-4 h-4" />
              <span>Browse Live Product Catalog</span>
            </Link>
            <Link
              to={`/quote?${quoteFallbackParams.toString()}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              <span>Request Custom Quote</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Sticky Branded Storefront Top Navbar */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <img
              src="/face-logo-dark.png"
              alt="FACE"
              className="h-7 object-contain cursor-pointer"
              onClick={() => {
                setActiveTab(!isExpired && featuredProducts.length > 0 ? "featured" : "all");
                setSearchQuery("");
              }}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <span className="hidden sm:inline-block h-5 w-px bg-slate-700" />
            <span className="hidden sm:inline-block text-xs font-bold tracking-wide text-emerald-400 uppercase">
              {isCatalogOnly
                ? "Solutions Catalog"
                : isExpired
                ? "Standard Catalog"
                : "Exclusive Campaign Store"}
            </span>
          </div>

          {/* Search Bar (Desktop) */}
          <div className="hidden md:flex flex-1 max-w-md relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, SKUs, or categories..."
              className="w-full pl-10 pr-8 py-2 rounded-full bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Customer Pill + Quote Bag CTA */}
          <div className="flex items-center gap-3">
            {!isCatalogOnly && customer?.email && (
              <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-[11px] font-medium text-slate-300">
                <Mail className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="max-w-[220px] truncate">{customer.email}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="relative inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm cursor-pointer transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Quote Bag</span>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-950/70 text-[11px] font-black">
                {selectedEntries.length}
              </span>
            </button>
          </div>
        </div>

        {/* Clean Storefront Category Bar (No 45-tab horizontal overflow) */}
        <div className="bg-slate-900/95 border-t border-slate-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs font-bold flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {!isExpired && featuredProducts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("featured");
                    setCatMenuOpen(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-full whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-all ${
                    activeTab === "featured"
                      ? "bg-emerald-500 text-slate-950 shadow-xs"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Featured Deals ({featuredProducts.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("all");
                  setCatMenuOpen(false);
                }}
                className={`px-3.5 py-1.5 rounded-full whitespace-nowrap cursor-pointer transition-all ${
                  activeTab === "all"
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                All Catalog ({catalogProducts.length || featuredProducts.length})
              </button>
              {(() => {
                const featuredCats = Array.from(
                  new Set(featuredProducts.map((p) => p.category).filter(Boolean))
                );
                const topDirect =
                  !isExpired && featuredCats.length > 0
                    ? featuredCats.slice(0, 3)
                    : categories.slice(0, 3);
                if (
                  activeTab !== "featured" &&
                  activeTab !== "all" &&
                  !topDirect.includes(activeTab)
                ) {
                  topDirect.push(activeTab);
                }
                return topDirect.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setActiveTab(cat);
                      setCatMenuOpen(false);
                    }}
                    className={`hidden sm:inline-flex px-3.5 py-1.5 rounded-full whitespace-nowrap cursor-pointer transition-all ${
                      activeTab === cat
                        ? "bg-white text-slate-950 shadow-xs"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {cat}
                  </button>
                ));
              })()}
            </div>

            {categories.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCatMenuOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border cursor-pointer transition-colors ${
                    catMenuOpen
                      ? "bg-slate-800 border-emerald-500 text-white"
                      : "bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Browse Categories ({categories.length})</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${catMenuOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {catMenuOpen && (
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
                    <div className="p-2.5 border-b border-slate-100 bg-slate-50">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={catSearch}
                          onChange={(e) => setCatSearch(e.target.value)}
                          placeholder="Filter categories..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                    <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                      {categories
                        .filter((cat) =>
                          cat.toLowerCase().includes(catSearch.trim().toLowerCase())
                        )
                        .map((cat) => {
                          const count = catalogProducts.filter((p) => p.category === cat).length;
                          const isActiveCat = activeTab === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setActiveTab(cat);
                                setCatMenuOpen(false);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-semibold cursor-pointer ${
                                isActiveCat
                                  ? "bg-emerald-50 text-emerald-800 font-bold"
                                  : "text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              <span className="truncate pr-2">{cat}</span>
                              <span className="text-[11px] text-slate-400 font-bold shrink-0">
                                {count}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 pb-28">
        {/* Mobile Search Bar */}
        <div className="md:hidden relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products, SKUs, or categories..."
            className="w-full pl-10 pr-8 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Expired Campaign Soft-Landing Banner */}
        {isExpired && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-extrabold text-amber-950">
                  This promotional campaign has ended
                </div>
                <p className="text-xs text-amber-800 mt-0.5">
                  {offer?.expiredReason || "Promotional pricing is no longer active."} We’ve opened our
                  live catalog at standard pricing below so you can still pick items or request a custom quote.
                </p>
              </div>
            </div>
            <Link
              to={`/quote?${quoteFallbackParams.toString()}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-900 hover:bg-amber-950 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              <span>Request Custom Quote</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Storefront Hero Banner */}
        {!isExpired && (
          <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white shadow-xl border border-slate-800">
            <div className={`grid ${offer?.heroBannerUrl ? "grid-cols-1 md:grid-cols-12" : "grid-cols-1"} items-center`}>
              <div className={`${offer?.heroBannerUrl ? "md:col-span-7" : ""} p-6 sm:p-9 space-y-3`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isCatalogOnly ? "FACE Storefront" : displayTopic}</span>
                  </span>
                  {endedDateLabel && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 text-[11px] font-semibold">
                      <Clock className="w-3 h-3 text-amber-400" />
                      Offer valid until {endedDateLabel}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {isCatalogOnly
                    ? "Commercial & Industrial Solutions Catalog"
                    : offer?.heroTitle || `Welcome back, ${greetingName}!`}
                </h1>
                <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
                  {isCatalogOnly
                    ? "Explore our full product and service catalog, add items to your Quote Bag, and get an official proposal tailored to your site."
                    : offer?.heroSubtitle ||
                      "Explore the featured campaign deals below or browse any category from our catalog — select quantities and submit your quote request in seconds."}
                </p>

                <div className="flex items-center gap-3 pt-1 flex-wrap">
                  {featuredProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("featured")}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      View Featured Deals ({featuredProducts.length})
                    </button>
                  )}
                  {categories.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("all")}
                      className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                    >
                      Explore Full Catalog ({catalogProducts.length})
                    </button>
                  )}
                </div>
              </div>

              {offer?.heroBannerUrl && (
                <div className="md:col-span-5 h-52 md:h-full bg-slate-950 flex items-center justify-center p-4">
                  <img
                    src={offer.heroBannerUrl}
                    alt={displayTopic}
                    className="max-h-60 w-full object-cover rounded-2xl border border-slate-800 shadow-lg"
                  />
                </div>
              )}
            </div>
          </section>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="p-1 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Section Header */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {activeTab === "featured"
                ? "Featured Campaign Products"
                : activeTab === "all"
                ? "All Catalog Solutions"
                : activeTab}
            </h2>
            <p className="text-xs text-slate-500">
              Showing {visibleProducts.length} item{visibleProducts.length === 1 ? "" : "s"}
              {searchQuery ? ` matching "${searchQuery}"` : ""}
            </p>
          </div>
          {activeTab !== "all" && (
            <button
              type="button"
              onClick={() => setActiveTab("all")}
              className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              View All Categories →
            </button>
          )}
        </div>

        {/* Storefront Product Grid */}
        {visibleProducts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
            <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-800">No matching products found</div>
            <p className="text-xs text-slate-500">
              Try clearing your search or switching to All Catalog.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveTab("all");
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Show All Catalog Items
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleProducts.map((p) => {
              const qty = selectedQtyMap[p.id] || 0;
              const isSelected = qty > 0;
              const hasDiscount =
                !isExpired && p.promoPrice !== null && p.promoPrice < p.unitPrice;
              const discountPct =
                hasDiscount && p.unitPrice > 0
                  ? Math.round(((p.unitPrice - Number(p.promoPrice)) / p.unitPrice) * 100)
                  : 0;

              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border overflow-hidden flex flex-col justify-between transition-all hover:shadow-lg ${
                    isSelected
                      ? "border-emerald-500 ring-2 ring-emerald-500/20"
                      : "border-slate-200"
                  }`}
                >
                  {/* Visual Product Card Header */}
                  <div>
                    {p.imageUrl ? (
                      <div className="relative h-44 bg-slate-100 overflow-hidden">
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 top-0 p-3 flex items-center justify-between gap-2 bg-gradient-to-b from-slate-950/60 to-transparent">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-bold backdrop-blur-xs">
                            <Layers className="w-3 h-3 text-emerald-400" />
                            {p.category || "Solutions"}
                          </span>
                          {!isExpired && (p.promoBadge || discountPct > 0) && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase shadow-xs">
                              <Tag className="w-3 h-3" />
                              {p.promoBadge || `${discountPct}% OFF`}
                            </span>
                          )}
                        </div>
                        {isSelected && (
                          <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black shadow-sm">
                            IN BAG ×{qty}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="relative h-28 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-5 py-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-[10px] font-bold">
                            <Layers className="w-3 h-3 text-emerald-400" />
                            {p.category || "Solutions"}
                          </span>
                          {!isExpired && (p.promoBadge || discountPct > 0) && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                              <Tag className="w-3 h-3" />
                              {p.promoBadge || `${discountPct}% OFF`}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-slate-400 text-[11px] font-mono">
                          <span>{p.sku || "CATALOG"}</span>
                          {isSelected && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black">
                              IN BAG ×{qty}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Product Body */}
                    <div className="p-5 space-y-2">
                      <h3 className="font-extrabold text-base text-slate-900 leading-snug">
                        {p.name}
                      </h3>
                      {p.description ? (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {p.description}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-400 italic">
                          Configured to project specifications.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Price + Add / Quantity Control Footer */}
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-black text-slate-900">
                        {currency} {Number(p.effectivePrice || 0).toLocaleString()}
                      </div>
                      {hasDiscount && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="text-slate-400 line-through">
                            {currency} {Number(p.unitPrice).toLocaleString()}
                          </span>
                          {discountPct > 0 && (
                            <span className="font-bold text-emerald-700">Save {discountPct}%</span>
                          )}
                        </div>
                      )}
                    </div>

                    {isSelected ? (
                      <div className="inline-flex items-center rounded-xl border border-emerald-500 bg-emerald-50">
                        <button
                          type="button"
                          onClick={() => adjustQty(p.id, -1)}
                          className="p-2 text-emerald-800 hover:bg-emerald-100 rounded-l-xl cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-extrabold text-slate-900">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustQty(p.id, 1)}
                          className="p-2 text-emerald-800 hover:bg-emerald-100 rounded-r-xl cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => adjustQty(p.id, 1)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add to Quote</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Branded Storefront Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
          <div className="space-y-2">
            <img
              src="/face-logo-dark.png"
              alt="FACE"
              className="h-6 object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <p className="text-slate-400 leading-relaxed">
              Industrial, modular, and site utility solutions delivered with tailored commercial quotes.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-bold text-white uppercase tracking-wider text-[11px]">
              Quick Actions
            </div>
            <div>
              <Link to="/catalog" className="hover:text-emerald-400">
                Browse Full Product Catalog
              </Link>
            </div>
            <div>
              <Link to={`/quote?${quoteFallbackParams.toString()}`} className="hover:text-emerald-400">
                Request Custom Project Quote
              </Link>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="font-bold text-white uppercase tracking-wider text-[11px]">
              Need Help?
            </div>
            {waUrl && (
              <div>
                <a href={waUrl} target="_blank" rel="noreferrer" className="text-emerald-400 hover:underline font-bold">
                  Chat with Sales on WhatsApp →
                </a>
              </div>
            )}
            <div className="text-slate-400">
              Select items above to receive an official proposal from our sales engineering team.
            </div>
          </div>
        </div>
      </footer>

      {/* Floating Bottom Quote Bag Summary Bar */}
      {selectedEntries.length > 0 && !bagOpen && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-2xl">
          <div className="bg-slate-950 text-white rounded-2xl shadow-2xl border border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-emerald-400">
                {selectedEntries.length} item(s) · {totalUnits} total unit(s)
              </div>
              <div className="text-sm font-black truncate">
                Est. {currency} {estimatedTotal.toLocaleString()}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setBagOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5 shadow-md"
              >
                <span>Review Quote Bag</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Out Quote Bag Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
            {/* Drawer Header */}
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-400" />
                <span className="font-extrabold text-sm">
                  Your Quote Bag ({selectedEntries.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
                aria-label="Close Quote Bag"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {error}
                </div>
              )}

              {selectedEntries.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <ShoppingBag className="w-9 h-9 text-slate-300 mx-auto" />
                  <div className="text-sm font-bold text-slate-800">Your Quote Bag is empty</div>
                  <p className="text-xs text-slate-500">
                    Add products from the catalog grid to build your quote request.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedEntries.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-slate-900 truncate">
                          {product.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {currency} {Number(product.effectivePrice).toLocaleString()} × {quantity} ={" "}
                          <span className="font-bold text-slate-800">
                            {currency}{" "}
                            {(Number(product.effectivePrice) * quantity).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                          <button
                            type="button"
                            onClick={() => adjustQty(product.id, -1)}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-l-lg cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => adjustQty(product.id, 1)}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-r-lg cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setQtyDirect(product.id, 0)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Customer Identity (Saved vs Guest Catalog Input) */}
              {requiresGuestIdentity ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Your Contact Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={guestFullName}
                      onChange={(e) => setGuestFullName(e.target.value)}
                      placeholder="Full Name"
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="Work Email *"
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={guestCompany}
                      onChange={(e) => setGuestCompany(e.target.value)}
                      placeholder="Company Name"
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="Phone / WhatsApp"
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Your Saved Details
                  </div>
                  <div className="font-bold text-slate-900">{customer?.fullName}</div>
                  <div className="text-slate-600">{customer?.email}</div>
                  {customer?.company && customer.company !== customer.fullName && (
                    <div className="text-slate-500">{customer.company}</div>
                  )}
                </div>
              )}

              {/* Preferred Channel */}
              <div className="space-y-1.5">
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
                      className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        preferredContact === id
                          ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Note */}
              <div className="space-y-1.5">
                <label htmlFor="drawer-notes" className="block text-xs font-bold text-slate-700">
                  Optional Note (site location, delivery timeline)
                </label>
                <textarea
                  id="drawer-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any project specs or preferred delivery date..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between text-sm font-extrabold">
                <span className="text-slate-600">Estimated Total ({totalUnits} units)</span>
                <span className="text-slate-900">
                  {currency} {estimatedTotal.toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                disabled={submitting || selectedEntries.length === 0}
                onClick={handleConfirm}
                className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Quote Request...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Request Quote for Selected Items ({selectedEntries.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
