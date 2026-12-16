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
  ChevronDown,
  ArrowLeft,
  LayoutGrid,
  List as ListIcon
} from "lucide-react";
import {
  COUNTRY_DIAL_CODES,
  DEFAULT_COUNTRY_DIAL_CODE,
  formatPhoneWithCountryCode
} from "../utils/phoneCountryCodes";
import { StorefrontProductVariantsPage } from "../components/StorefrontProductVariantsPage";
import {
  getVariantCountByProductId,
  mergeVariantPool,
  StorefrontProductItem
} from "../utils/storefrontVariants";

interface PromotedProductDto extends StorefrontProductItem {}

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
  heroPosterUrl?: string | null;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
  interestTag: string;
  isExistingCustomer: boolean;
  whatsappBusinessNumber?: string;
  products?: PromotedProductDto[];
  catalogProducts?: PromotedProductDto[];
  categories?: string[];
  categoryImages?: Record<string, string>;
  customer: {
    firstName: string;
    lastName: string;
    fullName: string;
    company: string;
    email: string;
    phone: string;
  };
}

const isVideoMediaUrl = (url?: string | null) =>
  Boolean(url && /\.(mp4|m4v|webm|mov)(?:$|\?|#)/i.test(String(url).trim()));

const isRateSheetCategory = (category: string) =>
  /camp|water supply|sewage|vacuum|waste/i.test(String(category || ""));

export default function PublicOfferConfirm() {
  const { token, code } = useParams<{ token?: string; code?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlInterest = searchParams.get("interest") || "";
  const urlCategory = searchParams.get("category") || "";
  const urlProduct = searchParams.get("product") || "";
  const utmSource = searchParams.get("utm_source") || "";
  const utmMedium = searchParams.get("utm_medium") || "";
  const utmContent = searchParams.get("utm_content") || "";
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
  const [confirmQuoteNumber, setConfirmQuoteNumber] = useState<string | null>(null);
  const [confirmReceiptSent, setConfirmReceiptSent] = useState(false);
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<string, number>>({});

  // Storefront navigation & Quote Bag state
  const [activeTab, setActiveTab] = useState<string>("featured");
  const [searchQuery, setSearchQuery] = useState("");
  const [bagOpen, setBagOpen] = useState(false);
  const [forceCatalogView, setForceCatalogView] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [failedCatCoverIds, setFailedCatCoverIds] = useState<Record<string, boolean>>({});
  const [categoryViewOverride, setCategoryViewOverride] = useState<"auto" | "cards" | "list">("auto");

  // Guest info fields when visiting /catalog without a token
  const [guestFullName, setGuestFullName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestCompany, setGuestCompany] = useState("");
  const [guestCountryCode, setGuestCountryCode] = useState(DEFAULT_COUNTRY_DIAL_CODE);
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
              heroBannerUrl: data?.heroBannerUrl || null,
              heroPosterUrl: data?.heroPosterUrl || null,
              interestTag: "",
              isExistingCustomer: false,
              whatsappBusinessNumber: data?.whatsappBusinessNumber,
              products: [],
              catalogProducts,
              categories: Array.isArray(data?.categories) ? data.categories : [],
              categoryImages: data?.categoryImages || {},
              customer: {
                firstName: "",
                lastName: "",
                fullName: "",
                company: "",
                email: "",
                phone: ""
              }
            });
            const catsList: string[] = Array.isArray(data?.categories) ? data.categories : [];
            const matchedUrlCat = urlCategory
              ? catsList.find((c) => c.toLowerCase() === urlCategory.trim().toLowerCase())
              : undefined;
            setActiveTab(matchedUrlCat || "all");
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
          setHeroVideoFailed(false);
          setOffer(data);
          const featured: PromotedProductDto[] = Array.isArray(data.products) ? data.products : [];
          const catsList: string[] = Array.isArray(data.categories) ? data.categories : [];
          const matchedUrlCat = urlCategory
            ? catsList.find((c) => c.toLowerCase() === urlCategory.trim().toLowerCase())
            : undefined;
          if (matchedUrlCat) {
            setActiveTab(matchedUrlCat);
          } else if (!data.isExpired && featured.length > 0) {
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
  const categoryImagesMap = offer?.categoryImages || {};
  const isExpired = Boolean(offer?.isExpired);
  const currency = offer?.currency || "SAR";

  // Keep browser Back/Forward ?category= navigation synced seamlessly
  useEffect(() => {
    if (categories.length === 0) return;
    if (urlCategory) {
      const matched = categories.find(
        (c) => c.toLowerCase() === urlCategory.trim().toLowerCase()
      );
      if (matched && matched !== activeTab) {
        setActiveTab(matched);
      }
    } else if (activeTab !== "all" && activeTab !== "featured") {
      setActiveTab("all");
    }
  }, [urlCategory, categories]);

  const selectTabAndSyncUrl = (nextTab: string, options?: { scrollToGrid?: boolean }) => {
    setActiveTab(nextTab);
    setCatMenuOpen(false);
    setCategoryViewOverride("auto");
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab !== "all" && nextTab !== "featured") {
      nextParams.set("category", nextTab);
    } else {
      nextParams.delete("category");
    }
    nextParams.delete("product");
    setSearchParams(nextParams);
    if (options?.scrollToGrid && typeof document !== "undefined") {
      document.getElementById("storefront-catalog-main")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const categoryCards = useMemo(() => {
    return categories.map((cat) => {
      const items = catalogProducts.filter((p) => p.category === cat);
      const positivePrices = items
        .map((i) => Number(i.effectivePrice) || 0)
        .filter((v) => v > 0);
      const minPrice = positivePrices.length > 0 ? Math.min(...positivePrices) : 0;
      const coverImage =
        categoryImagesMap[cat] || items.find((i) => i.imageUrl)?.imageUrl || null;
      const hasPromo =
        !isExpired && items.some((i) => i.promoPrice !== null && i.promoPrice < i.unitPrice);
      return {
        name: cat,
        count: items.length,
        minPrice,
        coverImage,
        hasPromo
      };
    });
  }, [categories, catalogProducts, categoryImagesMap, isExpired]);

  // Unified map of every item the buyer can add to their Quote Bag
  const allProductsById = useMemo(() => {
    const map = new Map<string, PromotedProductDto>();
    for (const p of catalogProducts) map.set(p.id, p);
    if (!isExpired) {
      for (const p of featuredProducts) map.set(p.id, p);
    }
    return map;
  }, [catalogProducts, featuredProducts, isExpired]);

  const variantPool = useMemo(
    () => mergeVariantPool(isExpired ? [] : featuredProducts, catalogProducts),
    [featuredProducts, catalogProducts, isExpired]
  );

  const variantCountById = useMemo(
    () => getVariantCountByProductId(variantPool),
    [variantPool]
  );

  const activeProduct = useMemo(() => {
    if (!urlProduct) return null;
    const lower = urlProduct.toLowerCase();
    return (
      variantPool.find(
        (p) => p.id === urlProduct || String(p.sku || "").toLowerCase() === lower
      ) || null
    );
  }, [urlProduct, variantPool]);

  const openProductDetail = (p: PromotedProductDto) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("product", p.sku || p.id);
    setSearchParams(nextParams);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const closeProductDetail = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("product");
    setSearchParams(nextParams);
  };

  const handleSearchChange = (nextQuery: string) => {
    setSearchQuery(nextQuery);
    if (urlProduct) {
      closeProductDetail();
    }
  };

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
        (p.description || "").toLowerCase().includes(q)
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

      const formattedGuestPhone = formatPhoneWithCountryCode(guestCountryCode, guestPhone);
      const payloadBody = requiresGuestIdentity
        ? {
            fullName: guestFullName.trim(),
            email: guestEmail.trim(),
            company: guestCompany.trim(),
            phone: formattedGuestPhone,
            notes,
            preferredContact,
            ...(utmSource ? { utmSource } : {}),
            ...(utmMedium ? { utmMedium } : {}),
            ...(utmContent ? { utmContent } : {}),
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
      setConfirmQuoteNumber(data?.quoteNumber || null);
      setConfirmReceiptSent(Boolean(data?.receiptEmailSent));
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
          {confirmQuoteNumber && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-950 text-white text-xs font-bold tracking-wider uppercase mb-3">
              <span>Reference:</span>
              <span className="text-emerald-400">{confirmQuoteNumber}</span>
            </div>
          )}
          <p className="text-sm text-slate-600 leading-relaxed mb-4">{confirmMessage}</p>
          {confirmReceiptSent && (customer?.email || guestEmail) && (
            <p className="text-xs text-emerald-700 font-medium mb-6">
              A confirmation summary has been emailed to {customer?.email || guestEmail}.
            </p>
          )}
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
                setConfirmQuoteNumber(null);
                setConfirmReceiptSent(false);
                setError("");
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
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2.5 px-1.5 sm:px-3 rounded-xl border text-[11px] sm:text-xs font-bold cursor-pointer transition-all ${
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
    <div className="min-h-screen bg-white text-neutral-900 flex flex-col overflow-x-hidden">
      {/* 1. Minimalist Luxury White Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-neutral-200">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-8 h-[60px] sm:h-[68px] flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Tracked Uppercase Nav Links */}
          <nav className="flex items-center gap-3 sm:gap-7 flex-1 min-w-0">
            {!isExpired && featuredProducts.length > 0 && (
              <button
                type="button"
                onClick={() => selectTabAndSyncUrl("featured")}
                className={`relative py-4 sm:py-5 text-[10px] sm:text-[11px] font-bold tracking-[0.12em] sm:tracking-[0.16em] uppercase whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === "featured"
                    ? "text-neutral-950"
                    : "text-neutral-500 hover:text-neutral-900"
                }`}
              >
                <span>
                  Featured <span className="hidden sm:inline">({featuredProducts.length})</span>
                </span>
                {activeTab === "featured" && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-neutral-950" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => selectTabAndSyncUrl("all")}
              className={`relative py-4 sm:py-5 text-[10px] sm:text-[11px] font-bold tracking-[0.12em] sm:tracking-[0.16em] uppercase whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === "all"
                  ? "text-neutral-950"
                  : "text-neutral-500 hover:text-neutral-900"
              }`}
            >
              <span>
                Catalog{" "}
                <span className="hidden sm:inline">
                  ({catalogProducts.length || featuredProducts.length})
                </span>
              </span>
              {activeTab === "all" && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-neutral-950" />
              )}
            </button>
            {categories.length > 0 && (
              <button
                type="button"
                onClick={() => setCatMenuOpen((prev) => !prev)}
                className={`hidden sm:inline-flex items-center gap-1 py-5 text-[11px] font-bold tracking-[0.16em] uppercase whitespace-nowrap cursor-pointer transition-colors ${
                  catMenuOpen || (activeTab !== "featured" && activeTab !== "all")
                    ? "text-neutral-950"
                    : "text-neutral-500 hover:text-neutral-900"
                }`}
              >
                <span>Collections</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${catMenuOpen ? "rotate-180" : ""}`}
                />
              </button>
            )}
          </nav>

          {/* Center: Centered Brand Wordmark */}
          <div className="shrink-0 flex items-center justify-center">
            <img
              src="/face-logo.png"
              alt="FACE"
              className="h-6 sm:h-9 object-contain cursor-pointer"
              onClick={() => {
                selectTabAndSyncUrl(!isExpired && featuredProducts.length > 0 ? "featured" : "all");
                setSearchQuery("");
              }}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          </div>

          {/* Right: Minimal Search + Customer + Architectural Quote Bag */}
          <div className="flex items-center justify-end gap-2 sm:gap-4 flex-1 min-w-0">
            <div className="hidden lg:flex items-center relative w-48 focus-within:w-64 transition-all">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search solutions, SKU..."
                className="w-full pl-5 pr-5 py-1.5 border-b border-neutral-300 focus:border-neutral-900 bg-transparent text-xs text-neutral-900 placeholder-neutral-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-0 text-neutral-400 hover:text-neutral-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {!isCatalogOnly && customer?.email && (
              <span
                className="hidden xl:inline-block text-[11px] text-neutral-500 max-w-[180px] truncate"
                title={customer.email}
              >
                {customer.email}
              </span>
            )}

            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-[10px] font-bold tracking-[0.12em] sm:tracking-[0.16em] uppercase cursor-pointer transition-colors shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                <span className="hidden sm:inline">Quote </span>Bag ({selectedEntries.length})
              </span>
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Search + Collections Strip */}
        <div className="lg:hidden border-t border-neutral-100 bg-white px-3 sm:px-8 py-2 flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search products, SKU..."
              className="w-full pl-8 pr-7 py-1.5 border border-neutral-200 bg-neutral-50 text-base sm:text-xs text-neutral-900 placeholder-neutral-400 focus:outline-none focus:border-neutral-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-2 text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {categories.length > 0 && (
            <button
              type="button"
              onClick={() => setCatMenuOpen((prev) => !prev)}
              className={`sm:hidden inline-flex items-center gap-1 px-3 py-2 border text-[10px] font-bold tracking-[0.14em] uppercase shrink-0 cursor-pointer ${
                catMenuOpen || (activeTab !== "featured" && activeTab !== "all")
                  ? "border-neutral-950 bg-neutral-950 text-white"
                  : "border-neutral-300 bg-white text-neutral-800"
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Collections</span>
            </button>
          )}
        </div>

        {/* Full-Width Architectural Collections Megamenu */}
        {catMenuOpen && categories.length > 0 && (
          <div className="border-t border-neutral-200 bg-white shadow-xl">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 pb-3">
                <div className="text-[11px] font-bold tracking-[0.2em] uppercase text-neutral-900">
                  Browse Collections ({categories.length})
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={catSearch}
                    onChange={(e) => setCatSearch(e.target.value)}
                    placeholder="Filter collections..."
                    className="w-full pl-9 pr-3 py-1.5 border border-neutral-300 bg-neutral-50 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                  />
                </div>
              </div>
              <div className="max-h-64 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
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
                          selectTabAndSyncUrl(cat, { scrollToGrid: true });
                        }}
                        className={`flex items-center justify-between px-3 py-2 text-left text-xs border transition-colors cursor-pointer ${
                          isActiveCat
                            ? "border-neutral-950 bg-neutral-950 text-white font-semibold"
                            : "border-neutral-200 bg-white text-neutral-700 hover:border-neutral-900"
                        }`}
                      >
                        <span className="truncate pr-2">{cat}</span>
                        <span className="text-[10px] opacity-60 shrink-0">{count}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Expired Campaign Soft-Landing Banner */}
      {isExpired && (
        <div className="w-full bg-amber-50 border-b border-amber-200">
          <div className="max-w-[1320px] mx-auto px-6 sm:px-10 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold tracking-[0.12em] uppercase text-amber-950">
                  Promotional Campaign Ended
                </div>
                <p className="text-xs text-amber-900 mt-0.5">
                  {offer?.expiredReason || "Promotional pricing has expired."} Our live catalog is open below at standard commercial pricing.
                </p>
              </div>
            </div>
            <Link
              to={`/quote?${quoteFallbackParams.toString()}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 text-white text-[10px] font-bold tracking-[0.16em] uppercase shrink-0"
            >
              <span>Request Custom Quote</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {activeProduct ? (
        <StorefrontProductVariantsPage
          selectedProduct={activeProduct}
          pool={variantPool}
          currency={currency}
          isExpired={isExpired}
          selectedQtyMap={selectedQtyMap}
          backLabel={
            activeTab === "featured"
              ? "Back to Featured"
              : activeTab === "all"
              ? "Back to Divisions"
              : `Back to ${activeTab}`
          }
          onBack={closeProductDetail}
          onAdjustQty={adjustQty}
          onSelectCategory={(cat) => {
            selectTabAndSyncUrl(cat, { scrollToGrid: true });
          }}
          onOpenBag={() => setBagOpen(true)}
        />
      ) : (
        <>
          {/* 2. ONE UNIFIED FULL-BLEED EDGE-TO-EDGE HERO BANNER */}
      {!isExpired && (
        <section className="w-full border-b border-neutral-200">
          <div className="relative w-full min-h-[360px] sm:min-h-[430px] lg:min-h-[500px] bg-[#070d17] text-white overflow-hidden flex items-end">
            {(() => {
              const mediaUrl = offer?.heroBannerUrl || "/storefront-hero.mp4";
              const posterUrl = offer?.heroPosterUrl || "/storefront-hero.jpg";
              const prefersReducedMotion =
                typeof window !== "undefined" &&
                typeof window.matchMedia === "function" &&
                window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              if (isVideoMediaUrl(mediaUrl) && !heroVideoFailed) {
                return (
                  <video
                    key={mediaUrl}
                    src={mediaUrl}
                    poster={posterUrl}
                    autoPlay={!prefersReducedMotion}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    aria-hidden="true"
                    onError={() => setHeroVideoFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03]"
                  />
                );
              }
              return (
                <img
                  src={isVideoMediaUrl(mediaUrl) ? posterUrl : mediaUrl}
                  alt={displayTopic}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              );
            })()}
            <div className="absolute inset-0 bg-gradient-to-r from-[#070d17]/90 via-[#070d17]/50 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
            <div
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)",
                backgroundSize: "48px 48px"
              }}
            />

            <div className="relative z-10 max-w-[1320px] w-full mx-auto px-6 sm:px-10 pb-12 pt-20 lg:pb-16">
              <div className="max-w-lg">
                <div className="text-[10px] font-bold tracking-[0.28em] uppercase text-emerald-400">
                  {isCatalogOnly ? "FACE SOLUTIONS STOREFRONT" : displayTopic}
                  {endedDateLabel ? ` · VALID UNTIL ${endedDateLabel}` : ""}
                </div>

                <h1 className="font-serif text-3xl sm:text-5xl font-normal tracking-tight leading-[1.06] text-white mt-3">
                  {isCatalogOnly
                    ? "Commercial & Industrial Solutions"
                    : offer?.heroTitle || `Welcome back, ${greetingName}`}
                </h1>

                <p className="text-xs sm:text-sm text-neutral-200 font-light leading-relaxed mt-3 max-w-md">
                  {isCatalogOnly
                    ? "Explore curated engineering and site infrastructure systems with direct commercial quoting."
                    : offer?.heroSubtitle ||
                      "Curated campaign solutions with direct commercial pricing — select quantities and request your quote in seconds."}
                </p>

                <div className="flex items-center gap-3 pt-6 flex-wrap">
                  {featuredProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => selectTabAndSyncUrl("featured", { scrollToGrid: true })}
                      className="px-6 py-3 bg-white text-neutral-950 hover:bg-neutral-200 text-[10px] font-bold tracking-[0.18em] uppercase transition-colors cursor-pointer"
                    >
                      Explore Featured ({featuredProducts.length})
                    </button>
                  )}
                  {categories.length > 0 && (
                    <button
                      type="button"
                      onClick={() => selectTabAndSyncUrl("all", { scrollToGrid: true })}
                      className="px-5 py-3 border border-white/60 bg-neutral-950/35 backdrop-blur-xs text-white hover:bg-white hover:text-neutral-950 text-[10px] font-bold tracking-[0.18em] uppercase transition-colors cursor-pointer"
                    >
                      Browse Divisions ({categories.length})
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Signature Full-Bleed Architectural Statement Band (Souled Store Echo) */}
          <div className="w-full bg-[#0F4C3A] text-white py-3 px-4 text-center">
            <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.28em] uppercase">
              ENGINEERED COMMERCIAL &amp; INDUSTRIAL SOLUTIONS · DIRECT CAMPAIGN PRICING
            </span>
          </div>
          <div className="w-full bg-white border-b border-neutral-200 py-8 px-4 text-center">
            <p className="text-xl sm:text-2xl font-light tracking-tight text-neutral-900">
              Tailored Project Specifications &amp; Rapid Turnaround Quotes
            </p>
          </div>
        </section>
      )}

      {/* 4. Main Architectural Product & Division Grid */}
      <main id="storefront-catalog-main" className="flex-1 max-w-[1320px] w-full mx-auto px-6 sm:px-10 py-12 pb-28">
        {error && (
          <div className="mb-8 p-4 border border-rose-300 bg-rose-50 text-rose-800 text-xs font-medium flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="p-1 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {(() => {
          const hasSearch = searchQuery.trim().length > 0;
          const isBrowsingCategories = activeTab === "all" && !hasSearch && categoryCards.length > 0;
          const isSpecificCategory = activeTab !== "all" && activeTab !== "featured";
          const effectiveLayout = isSpecificCategory
            ? categoryViewOverride !== "auto"
              ? categoryViewOverride
              : isRateSheetCategory(activeTab)
              ? "list"
              : "cards"
            : "cards";
          const activeCategoryCard = isSpecificCategory
            ? categoryCards.find((c) => c.name === activeTab) || null
            : null;

          return (
            <>
              {/* Specific Category Breadcrumb + Quick Switcher Bar */}
              {isSpecificCategory && (
                <div className="mb-8 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => selectTabAndSyncUrl("all")}
                      className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] uppercase text-neutral-600 hover:text-neutral-950 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All Service Divisions ({categoryCards.length})</span>
                    </button>

                    {/* Cards | List toggle inside category view */}
                    <div className="inline-flex items-center border border-neutral-300 bg-white">
                      <button
                        type="button"
                        onClick={() => setCategoryViewOverride("cards")}
                        title="Card Grid View"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] uppercase cursor-pointer transition-colors ${
                          effectiveLayout === "cards"
                            ? "bg-neutral-950 text-white"
                            : "text-neutral-600 hover:text-neutral-950"
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Cards</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoryViewOverride("list")}
                        title="Compact Rate List View"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] uppercase cursor-pointer transition-colors ${
                          effectiveLayout === "list"
                            ? "bg-neutral-950 text-white"
                            : "text-neutral-600 hover:text-neutral-950"
                        }`}
                      >
                        <ListIcon className="w-3.5 h-3.5" />
                        <span>Rate List</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick scrollable category pills */}
                  {categoryCards.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {categoryCards.map((c) => {
                        const active = c.name === activeTab;
                        return (
                          <button
                            key={c.name}
                            type="button"
                            onClick={() => selectTabAndSyncUrl(c.name)}
                            className={`px-3 py-1.5 text-[10px] font-bold tracking-[0.12em] uppercase border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              active
                                ? "bg-neutral-950 border-neutral-950 text-white"
                                : "bg-white border-neutral-200 text-neutral-600 hover:border-neutral-900 hover:text-neutral-950"
                            }`}
                          >
                            {c.name} ({c.count})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Section Title Rule */}
              <div className="flex items-end justify-between border-b border-neutral-200 pb-4 mb-10 gap-4 flex-wrap">
                <div className="flex items-center gap-4">
                  {activeCategoryCard?.coverImage && !failedCatCoverIds[activeCategoryCard.name] && (
                    <img
                      src={activeCategoryCard.coverImage}
                      alt={activeCategoryCard.name}
                      className="hidden sm:block w-20 h-16 object-cover border border-neutral-200 shrink-0"
                    />
                  )}
                  <div>
                    <div className="text-[10px] font-bold tracking-[0.22em] uppercase text-neutral-400">
                      {activeTab === "featured"
                        ? "CURATED CAMPAIGN EDIT"
                        : isBrowsingCategories
                        ? "FACE SERVICE DIVISIONS"
                        : activeTab === "all"
                        ? "SEARCH RESULTS"
                        : "SERVICE DIVISION"}
                    </div>
                    <h2 className="font-serif text-2xl sm:text-3xl text-neutral-950 mt-1">
                      {activeTab === "featured"
                        ? "Featured Campaign Offerings"
                        : isBrowsingCategories
                        ? "Browse By Service Category"
                        : activeTab === "all"
                        ? `Catalog Search: "${searchQuery.trim()}"`
                        : activeTab}
                    </h2>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-bold tracking-[0.14em] uppercase">
                  <span className="text-neutral-400">
                    {isBrowsingCategories
                      ? `${categoryCards.length} DIVISIONS · ${catalogProducts.length} ITEMS`
                      : `${visibleProducts.length} ${visibleProducts.length === 1 ? "ITEM" : "ITEMS"}${
                          searchQuery ? ` · "${searchQuery}"` : ""
                        }`}
                  </span>
                  {activeTab !== "all" && (
                    <button
                      type="button"
                      onClick={() => selectTabAndSyncUrl("all")}
                      className="text-neutral-900 hover:underline underline-offset-4 cursor-pointer"
                    >
                      All Divisions →
                    </button>
                  )}
                </div>
              </div>

              {/* 1. Collections Showcase Cards (Top-level Catalog / Full Catalog) */}
              {isBrowsingCategories ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                  {categoryCards.map((cat) => (
                    <article
                      key={cat.name}
                      onClick={() => selectTabAndSyncUrl(cat.name, { scrollToGrid: true })}
                      className="group flex flex-col cursor-pointer"
                    >
                      <div className="relative aspect-[4/3] bg-[#F4F3EF] border border-neutral-200/80 overflow-hidden">
                        {cat.coverImage && !failedCatCoverIds[cat.name] ? (
                          <img
                            src={cat.coverImage}
                            alt={cat.name}
                            loading="lazy"
                            onError={() =>
                              setFailedCatCoverIds((prev) => ({ ...prev, [cat.name]: true }))
                            }
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-6">
                            <Layers className="w-8 h-8 text-neutral-300" />
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/55 via-black/15 to-transparent pointer-events-none" />
                        <span className="absolute top-3 left-3 px-2.5 py-1 bg-neutral-950 text-white text-[9px] font-bold tracking-[0.18em] uppercase">
                          {cat.count} {cat.count === 1 ? "SERVICE" : "OPTIONS"}
                        </span>
                        {cat.hasPromo && (
                          <span className="absolute top-3 right-3 px-2.5 py-1 bg-[#0F4C3A] text-white text-[9px] font-bold tracking-[0.18em] uppercase">
                            CAMPAIGN OFFER
                          </span>
                        )}
                      </div>

                      <div className="pt-4 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-[10px] font-semibold tracking-[0.18em] uppercase text-neutral-400">
                            FACE DIVISION
                          </div>
                          <h3 className="font-serif text-xl text-neutral-950 mt-1 group-hover:text-[#0F4C3A] transition-colors">
                            {cat.name}
                          </h3>
                        </div>

                        <div className="mt-4 pt-3.5 border-t border-neutral-200 flex items-center justify-between gap-3">
                          <span className="text-sm font-bold text-neutral-950">
                            {cat.minPrice > 0
                              ? `From ${currency} ${cat.minPrice.toLocaleString()}`
                              : "Price on Request"}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] uppercase text-neutral-900 group-hover:translate-x-1 transition-transform">
                            <span>View Options</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : visibleProducts.length === 0 ? (
                <div className="border border-neutral-200 bg-[#FAF9F6] p-16 text-center space-y-4">
                  <ShoppingBag className="w-8 h-8 text-neutral-300 mx-auto" />
                  <div className="font-serif text-xl text-neutral-900">No matching offerings found</div>
                  <p className="text-xs text-neutral-500">
                    Clear your search filter or return to all service divisions.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      selectTabAndSyncUrl("all");
                    }}
                    className="px-6 py-2.5 bg-neutral-950 text-white text-[10px] font-bold tracking-[0.18em] uppercase cursor-pointer"
                  >
                    Browse All Divisions
                  </button>
                </div>
              ) : effectiveLayout === "list" ? (
                /* 2a. Compact Horizontal Rate Rows (Camp / Water Supply / Sewage / Waste) */
                <div className="border border-neutral-200 bg-white divide-y divide-neutral-200">
                  {visibleProducts.map((p) => {
                    const qty = selectedQtyMap[p.id] || 0;
                    const isSelected = qty > 0;
                    const hasDiscount =
                      !isExpired && p.promoPrice !== null && p.promoPrice < p.unitPrice;
                    const discountPct =
                      hasDiscount && p.unitPrice > 0
                        ? Math.round(((p.unitPrice - Number(p.promoPrice)) / p.unitPrice) * 100)
                        : 0;

                    const variantCount = variantCountById[p.id] || 1;

                    return (
                      <div
                        key={p.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF9F6] transition-colors"
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => openProductDetail(p)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openProductDetail(p);
                            }
                          }}
                          className="flex items-start sm:items-center gap-4 min-w-0 flex-1 cursor-pointer text-left group/row"
                        >
                          {p.imageUrl && !failedImageIds[p.id] ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              loading="lazy"
                              onError={() =>
                                setFailedImageIds((prev) => ({ ...prev, [p.id]: true }))
                              }
                              className="w-16 h-14 object-cover border border-neutral-200 shrink-0 bg-[#F4F3EF]"
                            />
                          ) : (
                            <div className="w-16 h-14 bg-[#F4F3EF] border border-neutral-200 flex items-center justify-center text-[10px] font-mono text-neutral-500 shrink-0">
                              {p.sku}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap text-[10px] font-semibold tracking-[0.14em] uppercase text-neutral-400">
                              <span className="font-mono text-neutral-500">{p.sku}</span>
                              {variantCount > 1 && (
                                <span className="px-2 py-0.5 bg-neutral-100 border border-neutral-300 text-neutral-800 text-[9px] font-bold">
                                  {variantCount} Variants →
                                </span>
                              )}
                              {!isExpired && (p.promoBadge || discountPct > 0) && (
                                <span className="px-2 py-0.5 bg-neutral-950 text-white text-[9px] font-bold">
                                  {p.promoBadge || `${discountPct}% OFF`}
                                </span>
                              )}
                              {isSelected && (
                                <span className="px-2 py-0.5 bg-[#0F4C3A] text-white text-[9px] font-bold">
                                  IN BAG · {qty}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm sm:text-[15px] font-semibold text-neutral-950 mt-0.5 group-hover/row:underline underline-offset-4">
                              {p.name}
                            </h3>
                            {p.description && (
                              <p className="text-xs text-neutral-500 mt-0.5 line-clamp-1">
                                {p.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-5 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100 shrink-0">
                          <div className="text-left sm:text-right">
                            <div className="text-sm sm:text-base font-bold text-neutral-950">
                              {Number(p.effectivePrice || 0) > 0
                                ? `${currency} ${Number(p.effectivePrice).toLocaleString()}`
                                : "Price on Request"}
                            </div>
                            {hasDiscount && (
                              <div className="text-[11px] text-neutral-400 line-through">
                                {currency} {Number(p.unitPrice).toLocaleString()}
                              </div>
                            )}
                          </div>

                          {isSelected ? (
                            <div className="inline-flex items-center border border-neutral-950 bg-neutral-950 text-white">
                              <button
                                type="button"
                                onClick={() => adjustQty(p.id, -1)}
                                className="px-2.5 py-2 hover:bg-neutral-800 cursor-pointer"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-8 text-center text-xs font-bold">{qty}</span>
                              <button
                                type="button"
                                onClick={() => adjustQty(p.id, 1)}
                                className="px-2.5 py-2 hover:bg-neutral-800 cursor-pointer"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => adjustQty(p.id, 1)}
                              className="px-4 py-2 border border-neutral-900 text-neutral-900 hover:bg-neutral-950 hover:text-white text-[10px] font-bold tracking-[0.16em] uppercase transition-colors cursor-pointer"
                            >
                              Add to Quote
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* 2b. Standard 3-Column Editorial Cards Grid (Equipment / Cabins / Featured / Search) */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                  {visibleProducts.map((p) => {
                    const qty = selectedQtyMap[p.id] || 0;
                    const isSelected = qty > 0;
                    const hasDiscount =
                      !isExpired && p.promoPrice !== null && p.promoPrice < p.unitPrice;
                    const discountPct =
                      hasDiscount && p.unitPrice > 0
                        ? Math.round(((p.unitPrice - Number(p.promoPrice)) / p.unitPrice) * 100)
                        : 0;
                    const monogram =
                      (p.sku ? p.sku.split("-")[0] : p.name.slice(0, 3)).toUpperCase();
                    const variantCount = variantCountById[p.id] || 1;

                    return (
                      <article key={p.id} className="group flex flex-col">
                        {/* Editorial Studio Frame */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => openProductDetail(p)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openProductDetail(p);
                            }
                          }}
                          className="relative aspect-[4/3] bg-[#F4F3EF] border border-neutral-200/80 overflow-hidden cursor-pointer text-left"
                        >
                          {p.imageUrl && !failedImageIds[p.id] ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              loading="lazy"
                              onError={() =>
                                setFailedImageIds((prev) => ({ ...prev, [p.id]: true }))
                              }
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-6 relative select-none">
                              {/* Subtle architectural frame lines */}
                              <div className="absolute inset-3 border border-neutral-300/60 pointer-events-none" />
                              <span className="font-serif text-6xl font-normal tracking-tight text-neutral-900/[0.07]">
                                {monogram}
                              </span>
                              <span className="mt-1 text-[10px] font-semibold tracking-[0.24em] uppercase text-neutral-400">
                                {p.sku || "SPECIFICATION"}
                              </span>
                            </div>
                          )}

                          {/* Minimal Rectangular Corner Tags */}
                          {!isExpired && (p.promoBadge || discountPct > 0) && (
                            <span className="absolute top-3 left-3 px-2.5 py-1 bg-neutral-950 text-white text-[9px] font-bold tracking-[0.18em] uppercase">
                              {p.promoBadge || `${discountPct}% OFF`}
                            </span>
                          )}
                          {isSelected && (
                            <span className="absolute top-3 right-3 px-2.5 py-1 bg-[#0F4C3A] text-white text-[9px] font-bold tracking-[0.18em] uppercase">
                              IN BAG · {qty}
                            </span>
                          )}
                          {variantCount > 1 && (
                            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-white/95 backdrop-blur border border-neutral-200 text-neutral-950 text-[9px] font-bold tracking-[0.16em] uppercase shadow-sm">
                              <Layers className="w-3 h-3 text-[#0F4C3A]" />
                              <span>{variantCount} Variants</span>
                            </span>
                          )}
                        </div>

                        {/* Clean Editorial Product Typography */}
                        <div className="pt-4 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-[0.16em] uppercase text-neutral-400">
                              <span className="truncate">{p.category || "Solutions"}</span>
                              <span className="font-mono shrink-0">{p.sku}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openProductDetail(p)}
                              className="text-left cursor-pointer group-hover:underline underline-offset-4"
                            >
                              <h3 className="text-[15px] font-semibold text-neutral-950 mt-1.5 leading-snug">
                                {p.name}
                              </h3>
                            </button>
                            {p.description ? (
                              <p className="text-xs text-neutral-500 mt-1.5 line-clamp-2 leading-relaxed">
                                {p.description}
                              </p>
                            ) : (
                              <p className="text-xs text-neutral-400 mt-1.5">
                                Tailored to commercial site requirements.
                              </p>
                            )}
                            {variantCount > 1 && (
                              <button
                                type="button"
                                onClick={() => openProductDetail(p)}
                                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#0F4C3A] hover:underline underline-offset-4 cursor-pointer"
                              >
                                <Layers className="w-3 h-3" />
                                <span>View all {variantCount} variants →</span>
                              </button>
                            )}
                          </div>

                          <div className="mt-4 pt-3.5 border-t border-neutral-200 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-base font-bold text-neutral-950">
                                {Number(p.effectivePrice || 0) > 0
                                  ? `${currency} ${Number(p.effectivePrice).toLocaleString()}`
                                  : "Price on Request"}
                              </div>
                              {hasDiscount && (
                                <div className="flex items-center gap-2 text-[11px] mt-0.5">
                                  <span className="text-neutral-400 line-through">
                                    {currency} {Number(p.unitPrice).toLocaleString()}
                                  </span>
                                  {discountPct > 0 && (
                                    <span className="font-bold text-[#0F4C3A]">Save {discountPct}%</span>
                                  )}
                                </div>
                              )}
                            </div>

                            {isSelected ? (
                              <div className="inline-flex items-center border border-neutral-950 bg-neutral-950 text-white">
                                <button
                                  type="button"
                                  onClick={() => adjustQty(p.id, -1)}
                                  className="px-2.5 py-2 hover:bg-neutral-800 cursor-pointer"
                                  aria-label="Decrease quantity"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-8 text-center text-xs font-bold">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustQty(p.id, 1)}
                                  className="px-2.5 py-2 hover:bg-neutral-800 cursor-pointer"
                                  aria-label="Increase quantity"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => adjustQty(p.id, 1)}
                                className="px-4 py-2 border border-neutral-900 text-neutral-900 hover:bg-neutral-950 hover:text-white text-[10px] font-bold tracking-[0.16em] uppercase transition-colors cursor-pointer"
                              >
                                Add to Quote
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          );
        })()}
      </main>
        </>
      )}

      {/* 5. Four-Column Light Architectural Footer (Souled Store Echo) */}
      <footer className="bg-[#EDEDEA] border-t border-neutral-200 text-neutral-700 mt-auto">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-10 py-12 grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
          <div className="col-span-2 sm:col-span-1 space-y-3">
            <img
              src="/face-logo.png"
              alt="FACE"
              className="h-6 object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <p className="text-neutral-500 leading-relaxed">
              Modular cabins, site infrastructure, and commercial contracting systems delivered with engineered precision.
            </p>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] font-bold tracking-[0.16em] uppercase text-neutral-950">
              Catalog
            </div>
            <div>
              <Link to="/catalog" className="hover:text-neutral-950">
                Complete Product Archive
              </Link>
            </div>
            <div>
              <button
                type="button"
                onClick={() => selectTabAndSyncUrl("all", { scrollToGrid: true })}
                className="hover:text-neutral-950 cursor-pointer"
              >
                Explore All Divisions
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] font-bold tracking-[0.16em] uppercase text-neutral-950">
              Quotations
            </div>
            <div>
              <Link to={`/quote?${quoteFallbackParams.toString()}`} className="hover:text-neutral-950">
                Custom Project Quote Form
              </Link>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setBagOpen(true)}
                className="hover:text-neutral-950 cursor-pointer"
              >
                Open Quote Bag ({selectedEntries.length})
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] font-bold tracking-[0.16em] uppercase text-neutral-950">
              Need Help?
            </div>
            {waUrl && (
              <div>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#0F4C3A] hover:underline"
                >
                  WhatsApp Sales Desk →
                </a>
              </div>
            )}
            <div className="text-neutral-500">
              Direct engineering consultation &amp; site estimation support.
            </div>
          </div>
        </div>
      </footer>

      {/* Architectural Full-Width Bottom Quote Summary Bar */}
      {selectedEntries.length > 0 && !bagOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-neutral-950 text-white border-t border-neutral-800 pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-10 py-3 sm:py-3.5 flex items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:gap-4 min-w-0">
              <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.12em] sm:tracking-[0.16em] uppercase text-emerald-400">
                {selectedEntries.length} Item(s) · {totalUnits} Unit(s)
              </span>
              <span className="text-xs sm:text-sm font-bold truncate">
                Est. {currency} {estimatedTotal.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="px-4 sm:px-6 py-2.5 bg-white hover:bg-neutral-200 text-neutral-950 text-[10px] font-bold tracking-[0.14em] sm:tracking-[0.18em] uppercase cursor-pointer flex items-center gap-1.5 sm:gap-2 shrink-0"
            >
              <span>Review Bag</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Slide-Out Architectural Quote Bag Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-neutral-950/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-neutral-200">
            <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-4 h-4 text-neutral-950" />
                <span className="text-xs font-bold tracking-[0.18em] uppercase text-neutral-950">
                  Quote Bag ({selectedEntries.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="p-1.5 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                aria-label="Close Quote Bag"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {error && (
                <div className="p-3 border border-rose-300 bg-rose-50 text-rose-800 text-xs font-medium">
                  {error}
                </div>
              )}

              {selectedEntries.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <ShoppingBag className="w-8 h-8 text-neutral-300 mx-auto" />
                  <div className="font-serif text-lg text-neutral-900">Your Quote Bag is empty</div>
                  <p className="text-xs text-neutral-500">
                    Add solutions from the catalog to build your proposal request.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200 border-y border-neutral-200">
                  {selectedEntries.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-xs text-neutral-950 truncate">
                          {product.name}
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-0.5">
                          {Number(product.effectivePrice || 0) > 0 ? (
                            <>
                              {currency} {Number(product.effectivePrice).toLocaleString()} × {quantity} ={" "}
                              <span className="font-bold text-neutral-900">
                                {currency}{" "}
                                {(Number(product.effectivePrice) * quantity).toLocaleString()}
                              </span>
                            </>
                          ) : (
                            <span className="font-bold text-neutral-900">
                              Price on Request × {quantity}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center border border-neutral-300">
                          <button
                            type="button"
                            onClick={() => adjustQty(product.id, -1)}
                            className="p-1.5 text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => adjustQty(product.id, 1)}
                            className="p-1.5 text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setQtyDirect(product.id, 0)}
                          className="p-1.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Customer Identity */}
              {requiresGuestIdentity ? (
                <div className="p-4 bg-[#FAF9F6] border border-neutral-200 space-y-2.5">
                  <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-neutral-500">
                    Your Contact Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={guestFullName}
                      onChange={(e) => setGuestFullName(e.target.value)}
                      placeholder="Full Name"
                      className="px-3 py-2 border border-neutral-300 bg-white text-base sm:text-xs focus:outline-none focus:border-neutral-900"
                    />
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="Work Email *"
                      className="px-3 py-2 border border-neutral-300 bg-white text-base sm:text-xs focus:outline-none focus:border-neutral-900"
                    />
                    <input
                      type="text"
                      value={guestCompany}
                      onChange={(e) => setGuestCompany(e.target.value)}
                      placeholder="Company Name"
                      className="sm:col-span-2 px-3 py-2 border border-neutral-300 bg-white text-base sm:text-xs focus:outline-none focus:border-neutral-900"
                    />
                    <div className="sm:col-span-2 flex gap-2">
                      <select
                        aria-label="Country code"
                        value={guestCountryCode}
                        onChange={(e) => setGuestCountryCode(e.target.value)}
                        className="w-[126px] shrink-0 px-2 py-2 border border-neutral-300 bg-white text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 cursor-pointer"
                      >
                        {COUNTRY_DIAL_CODES.map((c) => (
                          <option key={c.iso} value={c.dialCode}>
                            {c.flag} {c.iso} ({c.dialCode})
                          </option>
                        ))}
                      </select>
                      <input
                        type="tel"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder={`Phone / WhatsApp (${
                          COUNTRY_DIAL_CODES.find((c) => c.dialCode === guestCountryCode)?.placeholder ||
                          "50 123 4567"
                        })`}
                        className="flex-1 min-w-0 px-3 py-2 border border-neutral-300 bg-white text-base sm:text-xs focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-[#FAF9F6] border border-neutral-200 space-y-1 text-xs">
                  <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-neutral-400">
                    Your Saved Details
                  </div>
                  <div className="font-bold text-neutral-950">{customer?.fullName}</div>
                  <div className="text-neutral-600">{customer?.email}</div>
                  {customer?.company && customer.company !== customer.fullName && (
                    <div className="text-neutral-500">{customer.company}</div>
                  )}
                </div>
              )}

              {/* Preferred Channel */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold tracking-[0.16em] uppercase text-neutral-600">
                  Preferred Follow-Up Channel
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "phone" as const, label: "Phone", Icon: Phone },
                    { id: "whatsapp" as const, label: "WhatsApp", Icon: MessageSquare },
                    { id: "email" as const, label: "Email", Icon: Mail }
                  ].map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreferredContact(id)}
                      className={`flex items-center justify-center gap-1.5 py-2.5 px-2 border text-[11px] font-bold cursor-pointer transition-colors ${
                        preferredContact === id
                          ? "bg-neutral-950 border-neutral-950 text-white"
                          : "bg-white border-neutral-300 text-neutral-700 hover:border-neutral-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Note */}
              <div className="space-y-1.5">
                <label
                  htmlFor="drawer-notes"
                  className="block text-[10px] font-bold tracking-[0.16em] uppercase text-neutral-600"
                >
                  Project Notes / Delivery Location
                </label>
                <textarea
                  id="drawer-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional specs or preferred delivery date..."
                  className="w-full px-3 py-2 border border-neutral-300 text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 resize-none"
                />
              </div>
            </div>

            <div className="p-6 border-t border-neutral-200 bg-[#FAF9F6] space-y-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="tracking-[0.12em] uppercase text-neutral-500">
                  Estimated Total ({totalUnits} units)
                </span>
                <span className="text-base text-neutral-950">
                  {estimatedTotal > 0
                    ? selectedEntries.some((s) => !(Number(s.product.effectivePrice) > 0))
                      ? `${currency} ${estimatedTotal.toLocaleString()} + Custom Quote`
                      : `${currency} ${estimatedTotal.toLocaleString()}`
                    : "Price on Request"}
                </span>
              </div>
              <button
                type="button"
                disabled={submitting || selectedEntries.length === 0}
                onClick={handleConfirm}
                className="w-full py-3.5 px-5 bg-[#0F4C3A] hover:bg-[#0B3A2C] disabled:opacity-50 text-white text-[11px] font-bold tracking-[0.18em] uppercase flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Request...</span>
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
