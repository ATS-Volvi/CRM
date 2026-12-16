import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import { campaignsApi } from "../api/marketing";
import { apiClient } from "../lib/apiClient";
import {
  ShoppingBag,
  Copy,
  CheckCircle2,
  ExternalLink,
  Upload,
  Search,
  Loader2,
  Clock,
  Sparkles,
  Image as ImageIcon,
  Film,
  Globe,
  Save,
  QrCode,
  Download,
  AlertTriangle,
  X
} from "lucide-react";
import { buildQrSvg, encodeQrMatrix } from "../utils/qrCodeSvg";
import {
  buildCampaignOfferPayload,
  serializeCampaignOfferSnapshot
} from "../utils/campaignOfferSnapshot";
import { CatalogPriceEntry, evaluatePromoPriceGuardrail } from "../utils/promoPricing";
import { FeaturedProductPriceRow } from "./FeaturedProductPriceRow";

const isVideoUrl = (url?: string | null) =>
  Boolean(url && /\.(mp4|m4v|webm|mov)(?:$|\?|#)/i.test(String(url).trim()));

interface CampaignOffersTabProps {
  campaignId: string;
}

interface FeaturedItem {
  productId: string;
  promoPrice?: number | null;
  promoBadge?: string | null;
}

export function CampaignOffersTab({ campaignId }: CampaignOffersTabProps) {
  const { user, token } = useAuth();
  const canManage = ["admin", "director", "manager", "sales_manager"].includes(
    (user?.role || "").toLowerCase()
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showUnsavedOpenModal, setShowUnsavedOpenModal] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");

  const [campaignMeta, setCampaignMeta] = useState<{
    campaignName: string;
    campaignCode: string;
    currency: string;
    status: string;
    endDate: string | null;
    storefrontPath: string;
    lanAppOrigin?: string | null;
  } | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [overrideHeroBanner, setOverrideHeroBanner] = useState(false);
  const [heroBannerUrl, setHeroBannerUrl] = useState("");
  const [heroTitle, setHeroTitle] = useState("");
  const [heroSubtitle, setHeroSubtitle] = useState("");
  const [defaultHeroUrl, setDefaultHeroUrl] = useState<string | null>(null);
  const [defaultHeroPoster, setDefaultHeroPoster] = useState<string>("/storefront-hero.jpg");
  const [showDefaultHeroEditor, setShowDefaultHeroEditor] = useState(false);
  const [defaultHeroDraft, setDefaultHeroDraft] = useState("");
  const [uploadingDefaultHero, setUploadingDefaultHero] = useState(false);
  const [savingDefaultHero, setSavingDefaultHero] = useState(false);
  const [heroNotice, setHeroNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [heroPreviewError, setHeroPreviewError] = useState(false);
  const [expiredBehavior, setExpiredBehavior] = useState<"catalog_fallback" | "redirect_url" | "closed_message">("catalog_fallback");
  const [expiredRedirectUrl, setExpiredRedirectUrl] = useState("https://face-website-fawn.vercel.app/quote.html");
  const [featuredProducts, setFeaturedProducts] = useState<FeaturedItem[]>([]);

  const [catalogItems, setCatalogItems] = useState<CatalogPriceEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const [offerRes, pbRes, defaultHeroRes] = await Promise.all([
          apiClient(`/api/v1/campaigns/${campaignId}/offers`),
          apiClient("/api/v1/price-book"),
          apiClient("/api/v1/storefront/default-hero")
        ]);
        if (defaultHeroRes.ok && active) {
          const dh = await defaultHeroRes.json();
          setDefaultHeroUrl(dh?.mediaUrl || null);
          setDefaultHeroDraft(dh?.mediaUrl || "");
          if (dh?.posterUrl) setDefaultHeroPoster(dh.posterUrl);
        }
        if (offerRes.ok && active) {
          const data = await offerRes.json();
          setCampaignMeta({
            campaignName: data.campaignName || "Campaign",
            campaignCode: data.campaignCode || campaignId,
            currency: data.currency || "SAR",
            status: data.status || "DRAFT",
            endDate: data.endDate || null,
            storefrontPath: data.storefrontPath || `/c/${campaignId}`,
            lanAppOrigin: data.lanAppOrigin || null
          });
          const cfg = data.config || {};
          const nextEnabled = cfg.enabled !== false;
          const nextOverride = Boolean(cfg.overrideHeroBanner);
          const nextHeroBanner = nextOverride ? (cfg.heroBannerUrl || "") : "";
          const nextHeroTitle = cfg.heroTitle || "";
          const nextHeroSubtitle = cfg.heroSubtitle || "";
          const nextExpiredBehavior = cfg.expiredBehavior || "catalog_fallback";
          const nextExpiredRedirectUrl =
            cfg.expiredRedirectUrl || "https://face-website-fawn.vercel.app/quote.html";
          const nextFeatured = Array.isArray(cfg.featuredProducts) ? cfg.featuredProducts : [];

          setEnabled(nextEnabled);
          setOverrideHeroBanner(nextOverride);
          setHeroBannerUrl(nextHeroBanner);
          setHeroTitle(nextHeroTitle);
          setHeroSubtitle(nextHeroSubtitle);
          setExpiredBehavior(nextExpiredBehavior);
          setExpiredRedirectUrl(nextExpiredRedirectUrl);
          setFeaturedProducts(nextFeatured);
          setSavedSnapshot(
            serializeCampaignOfferSnapshot({
              enabled: nextEnabled,
              overrideHeroBanner: nextOverride,
              heroBannerUrl: nextHeroBanner,
              heroTitle: nextHeroTitle,
              heroSubtitle: nextHeroSubtitle,
              expiredBehavior: nextExpiredBehavior,
              expiredRedirectUrl: nextExpiredRedirectUrl,
              featuredProducts: nextFeatured
            })
          );
        }
        if (pbRes.ok && active) {
          const pb = await pbRes.json();
          if (Array.isArray(pb)) {
            setCatalogItems(pb.filter((i: any) => i?.isActive !== false));
          }
        }
      } catch {}
      if (active) setLoading(false);
    };
    loadData();
    return () => {
      active = false;
    };
  }, [campaignId]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalogItems;
    return catalogItems.filter(
      (i) =>
        String(i.name || "").toLowerCase().includes(q) ||
        String(i.sku || "").toLowerCase().includes(q) ||
        String(i.category || "").toLowerCase().includes(q)
    );
  }, [catalogItems, searchQuery]);

  const browserOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const isBrowserLocalhost =
    typeof window !== "undefined" &&
    /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || "");
  const effectiveOrigin =
    isBrowserLocalhost && campaignMeta?.lanAppOrigin
      ? campaignMeta.lanAppOrigin
      : browserOrigin;
  const publicUrl = `${effectiveOrigin}${
    campaignMeta?.storefrontPath || `/c/${campaignId}`
  }`;

  const toggleProduct = (productId: string) => {
    setFeaturedProducts((prev) => {
      const exists = prev.some((p) => p.productId === productId);
      if (exists) return prev.filter((p) => p.productId !== productId);
      return [...prev, { productId, promoPrice: null, promoBadge: "Featured Offer" }];
    });
  };

  const updateProductMeta = (productId: string, patch: Partial<FeaturedItem>) => {
    setFeaturedProducts((prev) =>
      prev.map((p) => (p.productId === productId ? { ...p, ...patch } : p))
    );
  };

  const handleBannerUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingBanner(true);
    setHeroNotice(null);
    setSaveNotice(null);
    try {
      const res = await campaignsApi.uploadCampaignAsset(campaignId, file, token);
      const url = res?.relativeUrl || res?.url;
      if (!url) {
        throw new Error("Upload succeeded but server did not return a media URL.");
      }
      setHeroBannerUrl(url);
      setOverrideHeroBanner(true);
      setHeroPreviewError(false);

      const nextInput = {
        enabled,
        overrideHeroBanner: true,
        heroBannerUrl: url,
        heroTitle,
        heroSubtitle,
        expiredBehavior,
        expiredRedirectUrl,
        featuredProducts
      };
      const payload = buildCampaignOfferPayload(nextInput);
      const saveRes = await apiClient(`/api/v1/campaigns/${campaignId}/offers`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) {
        throw new Error(saveData?.error || "Uploaded file, but failed to save campaign override.");
      }
      setSavedSnapshot(serializeCampaignOfferSnapshot(nextInput));
      const msgText = isVideoUrl(url)
        ? "Custom campaign video uploaded & saved to your storefront!"
        : "Custom campaign poster uploaded & saved to your storefront!";
      setHeroNotice({ type: "ok", text: msgText });
      setSaveNotice({ type: "ok", text: msgText });
    } catch (err: any) {
      const errText = err?.message || "Media upload failed";
      setHeroNotice({ type: "err", text: errText });
      setSaveNotice({ type: "err", text: errText });
    }
    setUploadingBanner(false);
  };

  const handleSaveDefaultHero = async (nextMediaUrl: string | null) => {
    setSavingDefaultHero(true);
    setSaveNotice(null);
    setHeroNotice(null);
    try {
      const res = await apiClient("/api/v1/storefront/default-hero", {
        method: "PUT",
        body: JSON.stringify({
          mediaUrl: nextMediaUrl ? nextMediaUrl.trim() : null,
          posterUrl: defaultHeroPoster || "/storefront-hero.jpg"
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to update default storefront hero");
      setDefaultHeroUrl(data?.mediaUrl || null);
      setDefaultHeroDraft(data?.mediaUrl || "");
      setHeroPreviewError(false);
      const okMsg = data?.mediaUrl
        ? "Default storefront hero updated! All pages without an override now use this media."
        : "Reset to built-in FACE Services Hero Video across all default storefronts.";
      setHeroNotice({ type: "ok", text: okMsg });
      setSaveNotice({ type: "ok", text: okMsg });
    } catch (err: any) {
      const errMsg = err?.message || "Failed to save default hero";
      setHeroNotice({ type: "err", text: errMsg });
      setSaveNotice({ type: "err", text: errMsg });
    }
    setSavingDefaultHero(false);
  };

  const handleDefaultHeroUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingDefaultHero(true);
    setSaveNotice(null);
    setHeroNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const authToken =
        token ||
        sessionStorage.getItem("nexus_token") ||
        localStorage.getItem("token") ||
        localStorage.getItem("nexus_token");
      const headers: Record<string, string> = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      const uploadRes = await apiClient("/api/v1/storefront/upload-hero-media", {
        method: "POST",
        headers,
        body: formData
      });
      const uploadData = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok) throw new Error(uploadData?.error || "Default hero video upload failed");
      const uploadedUrl = uploadData?.relativeUrl || uploadData?.url;
      if (uploadedUrl) {
        await handleSaveDefaultHero(uploadedUrl);
      }
    } catch (err: any) {
      const errMsg = err?.message || "Default hero video upload failed";
      setHeroNotice({ type: "err", text: errMsg });
      setSaveNotice({ type: "err", text: errMsg });
    }
    setUploadingDefaultHero(false);
  };

  const currentSnapshot = useMemo(
    () =>
      serializeCampaignOfferSnapshot({
        enabled,
        overrideHeroBanner,
        heroBannerUrl,
        heroTitle,
        heroSubtitle,
        expiredBehavior,
        expiredRedirectUrl,
        featuredProducts
      }),
    [
      enabled,
      overrideHeroBanner,
      heroBannerUrl,
      heroTitle,
      heroSubtitle,
      expiredBehavior,
      expiredRedirectUrl,
      featuredProducts
    ]
  );

  const hasUnsavedChanges = Boolean(savedSnapshot && currentSnapshot !== savedSnapshot);

  const handleSave = async (): Promise<boolean> => {
    setSaving(true);
    setSaveNotice(null);
    try {
      const payload = buildCampaignOfferPayload({
        enabled,
        overrideHeroBanner,
        heroBannerUrl,
        heroTitle,
        heroSubtitle,
        expiredBehavior,
        expiredRedirectUrl,
        featuredProducts
      });
      const res = await apiClient(`/api/v1/campaigns/${campaignId}/offers`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to save campaign offer");
      setSavedSnapshot(currentSnapshot);
      setSaveNotice({
        type: "ok",
        text: "Saved! Email links, WhatsApp broadcasts, and your /c/ storefront now use these offer settings."
      });
      return true;
    } catch (err: any) {
      setSaveNotice({ type: "err", text: err?.message || "Failed to save changes" });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const storefrontNavUrl = campaignMeta?.storefrontPath || `/c/${campaignId}`;

  const openStorefrontTab = (url: string) => {
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleOpenStorefrontClick = () => {
    if (canManage && hasUnsavedChanges) {
      setShowUnsavedOpenModal(true);
      return;
    }
    openStorefrontTab(storefrontNavUrl);
  };

  const handleSaveAndOpenStorefront = async () => {
    // Open tab synchronously inside click gesture so Safari/Chrome don't block the popup after await
    const preOpenedTab = typeof window !== "undefined" ? window.open("", "_blank") : null;
    if (preOpenedTab) {
      preOpenedTab.opener = null;
    }
    const ok = await handleSave();
    setShowUnsavedOpenModal(false);
    if (!ok) {
      if (preOpenedTab && !preOpenedTab.closed) preOpenedTab.close();
      return;
    }
    if (preOpenedTab && !preOpenedTab.closed) {
      preOpenedTab.location.replace(storefrontNavUrl);
    } else {
      openStorefrontTab(storefrontNavUrl);
    }
  };

  if (loading) {
    return (
      <div className="p-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
        <span className="text-xs text-slate-500">Loading campaign offers...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Shareable Storefront Link + Live Switch */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-emerald-600" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Campaign Storefront &amp; Promoted Offers
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  enabled
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-500 border border-slate-200"
                }`}
              >
                {enabled ? "Offer Active" : "Paused / Closed"}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure promoted products, promo pricing, banner, and expiry behavior once for this campaign — reusable across Email, WhatsApp, and Social Ads.
            </p>
          </div>

          {canManage ? (
            <div className="flex items-center gap-3 flex-wrap shrink-0">
              {hasUnsavedChanges && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Unsaved changes</span>
                </span>
              )}
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                <span>Enable Campaign Offer</span>
              </label>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer shadow-xs transition-all ${
                  hasUnsavedChanges ? "ring-2 ring-amber-400 ring-offset-1" : ""
                }`}
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{saving ? "Saving..." : "Save Campaign Offer"}</span>
              </button>
            </div>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold shrink-0">
              View-Only (Manager/Admin required to edit)
            </span>
          )}
        </div>

        {/* Shareable /c/:code link bar */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Shareable Campaign Storefront URL (WhatsApp, Ads &amp; Email)
            </div>
            <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 truncate mt-0.5">
              {publicUrl}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(publicUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied" : "Copy Link"}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR Code</span>
            </button>
            <button
              type="button"
              onClick={handleOpenStorefrontClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Storefront</span>
            </button>
          </div>
        </div>

        {saveNotice && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              saveNotice.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-700 border border-rose-200"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveNotice.text}</span>
          </div>
        )}
      </div>

      {/* Main Grid: Products Picker (Left) + Hero Banner & Expiry Rule (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Featured Products from Price Book */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Featured Campaign Products ({featuredProducts.length})</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Pick items from Master Data → Price Lists and set optional campaign-only offer prices.
              </p>
            </div>
          </div>

          {featuredProducts.length > 0 && (
            <div className="space-y-2">
              {(() => {
                const currency = campaignMeta?.currency || "SAR";
                const guardrailAlerts = featuredProducts.filter((sel) => {
                  const entry = catalogItems.find((i) => i.id === sel.productId);
                  const res = evaluatePromoPriceGuardrail(entry, sel.promoPrice, currency);
                  return (
                    res.level === "below_floor" ||
                    res.level === "below_cost" ||
                    res.level === "zero_price"
                  );
                }).length;
                if (guardrailAlerts === 0) return null;
                return (
                  <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      {guardrailAlerts} featured item{guardrailAlerts > 1 ? "s are" : " is"} priced below floor/cost rate — review or click &ldquo;Use Floor&rdquo; below.
                    </span>
                  </div>
                );
              })()}
              {featuredProducts.map((sel) => {
                const entry = catalogItems.find((i) => i.id === sel.productId);
                return (
                  <FeaturedProductPriceRow
                    key={sel.productId}
                    item={sel}
                    entry={entry}
                    currency={campaignMeta?.currency || "SAR"}
                    showThumbnail
                    onChangeMeta={(patch) => updateProductMeta(sel.productId, patch)}
                    onRemove={() => toggleProduct(sel.productId)}
                  />
                );
              })}
            </div>
          )}

          {/* Price Book Search & Tick List */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Price Book by name, SKU, or category..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
            {filteredCatalog.slice(0, 60).map((item) => {
              const checked = featuredProducts.some((p) => p.productId === item.id);
              return (
                <label
                  key={item.id}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    checked ? "bg-emerald-50/50 dark:bg-emerald-950/20" : ""
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProduct(item.id)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-7 h-7 rounded object-cover border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {item.sku ? `${item.sku} · ` : ""}
                        {item.category || "General"}
                      </div>
                    </div>
                  </div>
                  <span className="font-bold text-slate-700 dark:text-slate-200 shrink-0">
                    {campaignMeta?.currency || "SAR"} {Number(item.unitPrice || 0).toLocaleString()}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Right: Hero Banner & Expiry Fallback Rules */}
        <div className="lg:col-span-5 space-y-5">
          {/* Hero Banner Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                {overrideHeroBanner && heroBannerUrl.trim() ? (
                  <ImageIcon className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Film className="w-4 h-4 text-emerald-600" />
                )}
                <span>Storefront Hero Video &amp; Override</span>
              </h4>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  overrideHeroBanner && heroBannerUrl.trim()
                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                    : "bg-slate-100 text-slate-600 border border-slate-200"
                }`}
              >
                {overrideHeroBanner && heroBannerUrl.trim() ? "Campaign Override" : "Default Video Hero"}
              </span>
            </div>

            {(() => {
              const activePreviewUrl =
                overrideHeroBanner && heroBannerUrl.trim()
                  ? heroBannerUrl.trim()
                  : defaultHeroUrl || "/storefront-hero.mp4";
              const isVideo = isVideoUrl(activePreviewUrl);
              return (
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                  {isVideo && !heroPreviewError ? (
                    <video
                      key={activePreviewUrl}
                      src={activePreviewUrl}
                      poster={defaultHeroPoster || "/storefront-hero.jpg"}
                      autoPlay
                      muted
                      loop
                      controls
                      playsInline
                      preload="metadata"
                      onError={() => setHeroPreviewError(true)}
                      className="w-full h-40 object-cover"
                    />
                  ) : (
                    <img
                      src={isVideo ? defaultHeroPoster || "/storefront-hero.jpg" : activePreviewUrl}
                      alt={
                        overrideHeroBanner && heroBannerUrl.trim()
                          ? "Custom Campaign Hero Poster"
                          : "Default Storefront Hero"
                      }
                      className="w-full h-40 object-cover"
                    />
                  )}
                  <div className="absolute top-2 left-2 bg-black/75 text-white text-[10px] font-semibold px-2.5 py-1 rounded-md pointer-events-none">
                    {heroPreviewError
                      ? "Video preview could not load in this browser (try H.264 MP4)"
                      : overrideHeroBanner && heroBannerUrl.trim()
                      ? isVideo
                        ? "Overriding with custom campaign video"
                        : "Overriding with custom campaign poster"
                      : defaultHeroUrl
                      ? "Using custom workspace default hero"
                      : "Using default FACE Services hero video"}
                  </div>
                </div>
              );
            })()}

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={overrideHeroBanner}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setOverrideHeroBanner(checked);
                  setHeroPreviewError(false);
                  if (!checked) {
                    setHeroBannerUrl("");
                  }
                }}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div className="text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-100 block">
                  Override default hero video for this campaign
                </span>
                <span className="text-[11px] text-slate-500">
                  Leave unchecked to play your default hero video. Check this to overwrite with a campaign poster image (or custom video).
                </span>
              </div>
            </label>

            {overrideHeroBanner && (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={heroBannerUrl}
                    onChange={(e) => {
                      setHeroBannerUrl(e.target.value);
                      setHeroPreviewError(false);
                    }}
                    placeholder="Paste campaign video/poster URL or upload..."
                    className="w-full px-3 py-2 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  {heroBannerUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setHeroBannerUrl("");
                        setHeroPreviewError(false);
                      }}
                      title="Clear custom video/poster URL"
                      aria-label="Clear custom hero URL"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shrink-0">
                  {uploadingBanner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{uploadingBanner ? "Uploading..." : "Upload Video / Poster"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.mov,.webm,.m4v"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      handleBannerUpload(f);
                    }}
                  />
                </label>
              </div>
            )}

            {heroNotice && (
              <div
                className={`p-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-2 ${
                  heroNotice.type === "ok"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}
              >
                {heroNotice.type === "ok" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{heroNotice.text}</span>
              </div>
            )}

            <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowDefaultHeroEditor((prev) => !prev)}
                className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                {showDefaultHeroEditor ? "Hide global default hero video settings" : "Change global default hero video (all pages)"}
              </button>

              {showDefaultHeroEditor && (
                <div className="mt-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={defaultHeroDraft}
                      onChange={(e) => setDefaultHeroDraft(e.target.value)}
                      placeholder="Custom default .mp4 URL (blank = FACE Services video)"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0">
                      {uploadingDefaultHero ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      <span>{uploadingDefaultHero ? "Uploading..." : "Upload Video"}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.mov,.webm,.m4v,image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          handleDefaultHeroUpload(f);
                        }}
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={savingDefaultHero}
                      onClick={() => handleSaveDefaultHero(null)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      Reset to built-in FACE video
                    </button>
                    <button
                      type="button"
                      disabled={savingDefaultHero}
                      onClick={() => handleSaveDefaultHero(defaultHeroDraft || null)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {savingDefaultHero ? "Saving..." : "Save Default Video"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <input
              type="text"
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              placeholder={`Headline (default: ${campaignMeta?.campaignName || "Campaign Offer"})`}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <textarea
              rows={2}
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
              placeholder="Storefront subheadline (shown right below your campaign title)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-none"
            />
          </div>

          {/* Campaign End / Expiry Rule Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>When This Campaign Ends</span>
            </h4>
            <p className="text-[11px] text-slate-500">
              Applies automatically when Campaign Status is set to <strong>Completed / Paused</strong> or past End Date
              {campaignMeta?.endDate ? ` (${new Date(campaignMeta.endDate).toLocaleDateString()})` : ""}.
            </p>

            <div className="space-y-2 text-xs">
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  name="expiredBehavior"
                  checked={expiredBehavior === "catalog_fallback"}
                  onChange={() => setExpiredBehavior("catalog_fallback")}
                  className="mt-0.5 text-emerald-600"
                />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Show Standard Catalog (Souled Store Fallback)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Removes promo prices &amp; opens your public Storefront catalog at standard rates.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  name="expiredBehavior"
                  checked={expiredBehavior === "redirect_url"}
                  onChange={() => setExpiredBehavior("redirect_url")}
                  className="mt-0.5 text-emerald-600"
                />
                <div className="flex-1 space-y-1.5">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-500" />
                    <span>Redirect to External Website URL</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Send late clickers straight to your main website or quote form.
                  </div>
                  {expiredBehavior === "redirect_url" && (
                    <input
                      type="url"
                      value={expiredRedirectUrl}
                      onChange={(e) => setExpiredRedirectUrl(e.target.value)}
                      placeholder="https://face-website-fawn.vercel.app/quote.html"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  )}
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  name="expiredBehavior"
                  checked={expiredBehavior === "closed_message"}
                  onChange={() => setExpiredBehavior("closed_message")}
                  className="mt-0.5 text-emerald-600"
                />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Show Offer Closed Notice Only
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Displays a polite closed notice with buttons to open /catalog or /quote.
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>
      </div>

      {showQrModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <QrCode className="w-4 h-4 text-emerald-600" />
                <span>Campaign Storefront QR</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close QR modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 flex items-center justify-center">
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(buildQrSvg(publicUrl))}`}
                alt={`QR code for ${publicUrl}`}
                className="w-52 h-52"
              />
            </div>

            <div className="text-[11px] font-mono text-slate-500 text-center break-all">
              {publicUrl}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const svg = buildQrSvg(publicUrl);
                  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${campaignMeta?.campaignCode || "campaign"}-storefront-qr.svg`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download SVG</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const matrix = encodeQrMatrix(publicUrl);
                  const size = matrix.length;
                  const margin = 4;
                  const scale = 12;
                  const canvas = document.createElement("canvas");
                  canvas.width = (size + margin * 2) * scale;
                  canvas.height = (size + margin * 2) * scale;
                  const ctx = canvas.getContext("2d");
                  if (!ctx) return;
                  ctx.fillStyle = "#ffffff";
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                  ctx.fillStyle = "#111827";
                  for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                      if (matrix[r][c]) {
                        ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
                      }
                    }
                  }
                  const a = document.createElement("a");
                  a.href = canvas.toDataURL("image/png");
                  a.download = `${campaignMeta?.campaignCode || "campaign"}-storefront-qr.png`;
                  a.click();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showUnsavedOpenModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Save Changes Before Opening Storefront?
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    You have unsaved changes ({featuredProducts.length} featured product
                    {featuredProducts.length === 1 ? "" : "s"} selected). Save now so your live storefront reflects these updates.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUnsavedOpenModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close unsaved warning"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowUnsavedOpenModal(false);
                  openStorefrontTab(storefrontNavUrl);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                Open Without Saving
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAndOpenStorefront}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer shadow-xs"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{saving ? "Saving & Opening..." : "Save & Open Storefront"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
