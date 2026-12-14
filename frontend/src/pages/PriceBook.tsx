import { useAuth } from "../context/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Upload, Download, Edit, MoreVertical, Plus, ChevronLeft, ChevronRight, Gavel, History, Cloud, ShieldCheck, Cpu, Settings, Eye, EyeOff, Store, Image as ImageIcon } from "lucide-react";
import { formatCurrency } from "../utils/currency";
import { CategorySelectField } from "../components/CategorySelectField";
import { MasterDataNav } from "../components/MasterDataNav";

export default function PriceBook() {
  const { token } = useAuth();

  const [activeTab, setActiveTab] = useState("All Categories");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const { data: priceBook, isLoading } = useQuery<any[]>({
    queryKey: ["priceBook", activeTab],
    queryFn: async () => {
      const url = activeTab === "All Categories" ? "/api/v1/price-book" : `/api/v1/price-book?category=${encodeURIComponent(activeTab)}`;
      const res = await fetch(url, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch price book");
      return res.json();
    }
  });

  // Extract dynamic categories from price book data
  const { data: allEntries } = useQuery<any[]>({
    queryKey: ["priceBookAllCategories"],
    queryFn: async () => {
      const res = await fetch("/api/v1/price-book", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) return [];
      return res.json();
    }
  });

  const categories = ["All Categories", ...Array.from(new Set(allEntries?.map((p: any) => p.category).filter(Boolean) || []))];
  const existingVariantGroups = Array.from(
    new Set((allEntries || []).map((p: any) => (typeof p?.variantGroup === "string" ? p.variantGroup.trim() : "")).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const filteredItems = (priceBook || []).filter((item: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (item.name && item.name.toLowerCase().includes(q)) ||
      (item.sku && item.sku.toLowerCase().includes(q)) ||
      (item.category && item.category.toLowerCase().includes(q)) ||
      (item.description && item.description.toLowerCase().includes(q))
    );
  });

  const totalPages = Math.ceil(filteredItems.length / pageSize) || 1;
  const paginatedPriceBook = filteredItems.slice((page - 1) * pageSize, page * pageSize);

  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState<any>({ name: "", sku: "", category: "Standard Tier", msrp: "", floor_price: "", uplift: "0", status: "Active", imageUrl: "", showOnStorefront: true, variantGroup: "", variantLabel: "" });
  
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkPreview, setBulkPreview] = useState<any>(null);
  const [showVisibilityModal, setShowVisibilityModal] = useState(false);
  const [visibleCatDraft, setVisibleCatDraft] = useState<string[]>([]);
  const [categoryImagesDraft, setCategoryImagesDraft] = useState<Record<string, string>>({});
  const [uploadingCategory, setUploadingCategory] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const { data: categoryImages = {} } = useQuery<Record<string, string>>({
    queryKey: ["priceBookCategoryImages"],
    queryFn: async () => {
      const res = await fetch("/api/v1/price-book/category-images", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return {};
      const data = await res.json();
      return data?.categoryImages || {};
    }
  });

  const toggleItemStorefrontMutation = useMutation({
    mutationFn: async ({ productId, showOnStorefront }: { productId: string; showOnStorefront: boolean }) => {
      const res = await fetch("/api/v1/price-book/storefront-visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: "item", productId, showOnStorefront }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["priceBook"] });
      queryClient.invalidateQueries({ queryKey: ["priceBookAllCategories"] });
    },
  });

  const saveBulkVisibilityMutation = useMutation({
    mutationFn: async ({
      visibleCategories,
      categoryImagesMap
    }: {
      visibleCategories: string[];
      categoryImagesMap: Record<string, string>;
    }) => {
      const [visRes, imgRes] = await Promise.all([
        fetch("/api/v1/price-book/storefront-visibility", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ mode: "bulk_categories", visibleCategories }),
        }),
        fetch("/api/v1/price-book/category-images", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ categoryImages: categoryImagesMap }),
        })
      ]);
      if (!visRes.ok) throw new Error(await visRes.text());
      if (!imgRes.ok) throw new Error(await imgRes.text());
      return visRes.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["priceBook"] });
      queryClient.invalidateQueries({ queryKey: ["priceBookAllCategories"] });
      queryClient.invalidateQueries({ queryKey: ["priceBookCategoryImages"] });
      setShowVisibilityModal(false);
    },
  });

  const handleCategoryPhotoUpload = async (categoryName: string, file: File | undefined) => {
    if (!file) return;
    setUploadingCategory(categoryName);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch("/api/v1/price-book/upload-image", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (res.ok) {
        const data = await res.json();
        const url = data?.relativeUrl || data?.url;
        if (url) {
          setCategoryImagesDraft((prev) => ({ ...prev, [categoryName]: url }));
        }
      }
    } catch {}
    setUploadingCategory(null);
  };

  const handleModalPhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch("/api/v1/price-book/upload-image", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (res.ok) {
        const data = await res.json();
        const url = data?.relativeUrl || data?.url;
        if (url) setFormData((prev: any) => ({ ...prev, imageUrl: url }));
      }
    } catch {}
    setUploadingPhoto(false);
  };

  const previewMutation = useMutation({
    mutationFn: async (items: any[]) => {
      const res = await fetch("/api/v1/price-book/import-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ items })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: (data: any) => {
      setBulkPreview(data);
    }
  } as any);

  const importMutation = useMutation({
    mutationFn: async (items: any[]) => {
      const res = await fetch("/api/v1/price-book/import", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ items })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["priceBook"] });
      setShowBulkModal(false);
      setBulkText("");
      setBulkPreview(null);
      alert("Successfully imported price book entries!");
    }
  } as any);

  const saveMutation = useMutation({
    mutationFn: async (data: any) => {
      const isEdit = !!data.id;
      const res = await fetch(isEdit ? `/api/v1/price-book/${data.id}` : "/api/v1/price-book", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({
          ...data,
          listPrice: data.msrp, 
          itemCode: data.sku
        })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["priceBook"] });
      setShowModal(false);
      setFormData({ name: "", sku: "", category: "Standard Tier", msrp: "", floor_price: "", uplift: "0", status: "Active", imageUrl: "", showOnStorefront: true, variantGroup: "", variantLabel: "" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/price-book/${id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error(await res.text());
      return true;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["priceBook"] })
  });

  const parseBulkData = (text: string) => {
    const trimmed = text.trim();
    if (trimmed.startsWith("[")) {
      try {
        return JSON.parse(trimmed);
      } catch (e) {
        return [];
      }
    }
    const lines = trimmed.split("\n");
    if (lines.length <= 1) return [];
    const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
    return lines.slice(1).map(line => {
      const values = line.split(",").map(v => v.trim());
      const item: any = {};
      headers.forEach((header, idx) => {
        let val: any = values[idx] || "";
        if (header === "unitprice" || header === "minprice" || header === "maxprice") {
          val = isNaN(Number(val)) ? null : Number(val);
        }
        if (header === "unitprice") header = "unitPrice";
        if (header === "minprice") header = "minPrice";
        if (header === "maxprice") header = "maxPrice";
        item[header] = val;
      });
      return item;
    });
  };

  return (
    <div className="flex-1 overflow-y-auto bg-surface h-[calc(100vh-64px)] relative">
      <div className="max-w-[1440px] mx-auto p-8 space-y-6">
        <MasterDataNav />
        
        {/* Page Header & Action Bar */}
        <div className="flex justify-between items-end">
          <div className="space-y-1">
            <h2 className="text-4xl font-bold text-on-surface">Price Book</h2>
            <p className="text-base text-on-surface-variant">Manage global product pricing, discounts, and regional adjustments.</p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <button
              onClick={() => {
                const currentlyVisible = Array.from(
                  new Set(
                    (allEntries || [])
                      .filter((e: any) => e.showOnStorefront !== false && e.category)
                      .map((e: any) => String(e.category))
                  )
                );
                setVisibleCatDraft(currentlyVisible);
                setCategoryImagesDraft({ ...categoryImages });
                setShowVisibilityModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2 border border-emerald-600/40 bg-emerald-50 text-emerald-800 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
            >
              <Store className="w-4 h-4" />
              <span className="font-bold text-sm">Storefront Categories</span>
            </button>
            <button onClick={() => setShowBulkModal(true)} className="flex items-center gap-2 px-4 py-2 border border-secondary text-secondary rounded-lg hover:bg-secondary-container transition-colors">
              <Upload className="w-5 h-5" />
              <span className="font-bold">Bulk Update</span>
            </button>
            <button 
              onClick={async () => {
                try {
                  const res = await fetch("/api/v1/exports/leads", {
                    headers: { "Authorization": `Bearer ${token}` }
                  });
                  if (!res.ok) throw new Error("Failed to export products");
                  const blob = await res.blob();
                  const url = window.URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "products_leads_export.csv";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                } catch (err: any) {
                  alert(err.message);
                }
              }}
              className="flex items-center gap-2 px-4 py-2 border border-outline-variant text-on-surface-variant rounded-lg hover:bg-surface-container-high transition-colors"
            >
              <Download className="w-5 h-5" />
              <span className="font-bold">Export CSV</span>
            </button>
          </div>
        </div>

        {/* Bento Grid Stats & Promotions */}
        <div className="grid grid-cols-12 gap-6">
          {/* Promo Schedule Card */}
          <div className="col-span-8 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 relative overflow-hidden shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-4">
              <div>
                <span className="text-[12px] font-bold text-primary uppercase tracking-widest">Active Promotion</span>
                <h3 className="text-lg font-semibold mt-1">Q4 Middle East Expansion Sale</h3>
              </div>
              <div className="bg-primary/10 text-primary px-3 py-1 rounded-full text-[12px] font-bold">LIVE</div>
            </div>
            <div className="flex items-center gap-8">
              <div className="flex-1">
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-on-surface-variant">Progress</span>
                  <span className="font-bold">64% Complete</span>
                </div>
                <div className="w-full h-3 bg-surface-container rounded-full overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: "64%" }}></div>
                </div>
              </div>
              <div className="flex flex-col">
                <span className="text-[12px] text-on-surface-variant uppercase">End Date</span>
                <span className="text-base font-bold">DEC 31, 2024</span>
              </div>
            </div>
            {/* Background Visual Element */}
            <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none"></div>
          </div>

          {/* Stats Summary */}
          <div className="col-span-4 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 shadow-sm">
            <span className="text-[12px] text-on-surface-variant font-bold uppercase tracking-wider">Inventory Health</span>
            <div className="mt-4 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm">In Price Book</span>
                <span className="text-base font-bold">1,284 SKUs</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm">Below Margin Floor</span>
                <span className="text-base font-bold text-error">12 Products</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm">Awaiting Approval</span>
                <span className="text-base font-bold text-secondary">48 Updates</span>
              </div>
            </div>
          </div>
        </div>

        {/* Search Bar & Category Filter */}
        <div className="flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center">
          {/* Category Tabs / Pills */}
          <div className="flex border-b border-outline-variant gap-2 overflow-x-auto pb-1 max-w-full scrollbar-thin">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => { setActiveTab(cat); setPage(1); }}
                className={`px-3 py-2 rounded-lg font-bold text-xs whitespace-nowrap transition-all ${
                  activeTab === cat
                    ? "bg-primary text-white shadow-2xs"
                    : "bg-surface text-on-surface-variant hover:bg-surface-container-high border border-outline-variant/60"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative min-w-[240px]">
            <input
              type="text"
              placeholder="Search 215 master items..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="w-full bg-surface border border-outline-variant rounded-xl px-3.5 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {/* Data Table Section */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low sticky top-0 border-b border-outline-variant">
                <tr>
                  <th className="px-6 py-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider">SKU / Line Item</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider">Category (Service Type)</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider">Estimated Rate</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider">Floor Rate</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider">Storefront</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider">UoM / Details</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm text-on-surface divide-y divide-outline-variant">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-on-surface-variant animate-pulse">Loading price book...</td>
                  </tr>
                ) : paginatedPriceBook.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-on-surface-variant italic">No items found matching filter.</td>
                  </tr>
                ) : (
                  paginatedPriceBook.map((item: any, i: number) => (
                    <tr key={item.id || i} className="hover:bg-surface-container-high transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {item.resolvedImageUrl || item.imageUrl || (item.category && categoryImages[item.category]) ? (
                            <img
                              src={item.resolvedImageUrl || item.imageUrl || categoryImages[item.category]}
                              alt={item.name}
                              title={item.imageUrl ? "Product photo" : "Using service-matched default photo"}
                              className={`w-9 h-9 rounded-lg object-cover border shrink-0 ${
                                item.imageUrl ? "border-outline-variant" : "border-emerald-300 opacity-95"
                              }`}
                            />
                          ) : (
                            <div className="w-9 h-9 bg-primary/10 text-primary flex items-center justify-center rounded-lg font-bold text-xs shrink-0">
                              {item.sku ? item.sku.split("-")[0] : "ITM"}
                            </div>
                          )}
                          <div>
                            <span className="font-bold block text-xs">{item.name}</span>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-on-surface-variant font-mono">{item.sku}</span>
                              {item.variantGroup && (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold"
                                  title={item.variantLabel ? `Variant: ${item.variantLabel}` : undefined}
                                >
                                  Variant: {item.variantGroup}
                                  {item.variantLabel ? ` · ${item.variantLabel}` : ""}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-xs font-semibold text-on-surface-variant">{item.category}</td>
                      <td className="px-6 py-4 text-xs font-bold text-emerald-700">{formatCurrency(item.unitPrice || item.msrp || 0)}</td>
                      <td className="px-6 py-4 text-xs font-medium text-on-surface-variant">{formatCurrency(item.minPrice || item.floor_price || (item.unitPrice ? item.unitPrice * 0.85 : 0))}</td>
                      <td className="px-6 py-4">
                        <button
                          onClick={() =>
                            toggleItemStorefrontMutation.mutate({
                              productId: item.id,
                              showOnStorefront: item.showOnStorefront === false,
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                            item.showOnStorefront !== false
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200"
                          }`}
                          title="Click to toggle visibility on public /catalog and campaign storefronts"
                        >
                          {item.showOnStorefront !== false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          <span>{item.showOnStorefront !== false ? "Public" : "Internal"}</span>
                        </button>
                      </td>
                      <td className="px-6 py-4 text-xs text-on-surface-variant">{item.description || "Standard UoM"}</td>
                      <td className="px-6 py-4 text-right flex justify-end gap-1.5">
                        <button 
                          onClick={() => {
                            setFormData({
                              ...item,
                              msrp: item.unitPrice ?? item.msrp ?? "",
                              floor_price: item.minPrice ?? item.floor_price ?? "",
                              imageUrl: item.imageUrl || "",
                              showOnStorefront: item.showOnStorefront !== false,
                              variantGroup: item.variantGroup || "",
                              variantLabel: item.variantLabel || "",
                            });
                            setShowModal(true);
                          }}
                          className="p-1.5 hover:bg-surface-container-lowest rounded-lg transition-colors text-outline"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => {
                            if(confirm("Are you sure you want to delete this item?")) {
                              deleteMutation.mutate(item.id);
                            }
                          }}
                          className="p-1.5 hover:bg-error-container rounded-lg transition-colors text-error"
                          title="Delete"
                        >
                          <span className="font-bold text-xs">X</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex justify-between items-center px-6 py-4 border-t border-outline-variant bg-surface-container-low">
            <span className="text-sm text-on-surface-variant">
              Showing {Math.min((page - 1) * pageSize + 1, filteredItems.length)}-{Math.min(page * pageSize, filteredItems.length)} of {filteredItems.length} results
            </span>
            <div className="flex gap-2">
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1 border border-outline-variant rounded hover:bg-surface-container-high transition-colors text-on-surface-variant disabled:opacity-50"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 10).map(p => (
                <button 
                  key={p}
                  onClick={() => setPage(p)}
                  className={`px-3 py-1 rounded font-bold ${page === p ? 'bg-primary text-on-primary' : 'border border-outline-variant hover:bg-surface-container-high transition-colors text-on-surface-variant'}`}
                >
                  {p}
                </button>
              ))}
              <button 
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-3 py-1 border border-outline-variant rounded hover:bg-surface-container-high transition-colors text-on-surface-variant disabled:opacity-50"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer Utilities Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Price Rules Card */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Gavel className="w-6 h-6 text-secondary" />
              <h4 className="text-lg font-semibold">Global Pricing Rules</h4>
            </div>
            <ul className="space-y-3">
              <li className="flex justify-between items-center p-3 bg-surface-container rounded-lg">
                <span className="text-sm">Minimum Margin Threshold</span>
                <span className="text-sm font-bold">22.5%</span>
              </li>
              <li className="flex justify-between items-center p-3 bg-surface-container rounded-lg">
                <span className="text-sm">Bulk Discount Cap</span>
                <span className="text-sm font-bold">15% Max</span>
              </li>
            </ul>
          </div>
          
          {/* Last Import Card */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <History className="w-6 h-6 text-primary" />
              <h4 className="text-lg font-semibold">Last Master Sync</h4>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <p className="text-sm text-on-surface-variant">System-wide update completed today at 04:30 AM (GST)</p>
                <p className="text-xs text-on-surface-variant opacity-60 mt-1">Managed by: Global-Sys-Admin</p>
              </div>
              <button 
                onClick={() => queryClient.invalidateQueries({ queryKey: ["priceBook"] })}
                className="text-secondary font-bold text-[12px] uppercase tracking-wider hover:underline"
              >
                RETRY SYNC
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Action Button */}
      <button 
        onClick={() => {
          const defaultCat = categories.find((c: string) => c !== "All Categories") || "";
          setFormData({ name: "", sku: "", category: defaultCat, msrp: "", floor_price: "", uplift: "0", status: "Active", imageUrl: "", showOnStorefront: true, variantGroup: "", variantLabel: "" });
          setShowModal(true);
        }}
        className="fixed bottom-8 right-8 w-14 h-14 bg-primary text-on-primary rounded-full shadow-lg flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-50"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface p-6 rounded-xl w-[460px] max-w-full max-h-[90vh] overflow-y-auto shadow-2xl relative">
            <button onClick={() => setShowModal(false)} className="absolute top-4 right-4 text-on-surface-variant hover:text-on-surface transition-colors">
              <span className="font-bold">X</span>
            </button>
            <h3 className="text-xl font-bold mb-4">{formData.id ? "Edit Item" : "Add New Item"}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1">Product Name</label>
                <input type="text" className="w-full bg-surface-container border border-outline-variant rounded p-2 text-sm" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">SKU</label>
                <input type="text" className="w-full bg-surface-container border border-outline-variant rounded p-2 text-sm" value={formData.sku} onChange={e => setFormData({...formData, sku: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">Category</label>
                <CategorySelectField
                  value={formData.category}
                  onChange={(nextCat) => setFormData({ ...formData, category: nextCat })}
                  customImageUrl={formData.imageUrl}
                  selectClassName="w-full bg-surface-container border border-outline-variant rounded p-2 text-sm"
                  inputClassName="w-full bg-surface-container border border-outline-variant rounded p-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">Price</label>
                  <input type="number" className="w-full bg-surface-container border border-outline-variant rounded p-2 text-sm" value={formData.msrp} onChange={e => setFormData({...formData, msrp: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">Floor Price</label>
                  <input type="number" className="w-full bg-surface-container border border-outline-variant rounded p-2 text-sm" value={formData.floor_price} onChange={e => setFormData({...formData, floor_price: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">Product Photo (for Storefront Cards)</label>
                {formData.imageUrl && (
                  <img src={formData.imageUrl} alt={formData.name || "Product"} className="w-full h-28 object-cover rounded-lg mb-2 border border-outline-variant" />
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Paste image URL or upload..."
                    className="flex-1 bg-surface-container border border-outline-variant rounded p-2 text-xs"
                    value={formData.imageUrl || ""}
                    onChange={e => setFormData({ ...formData, imageUrl: e.target.value })}
                  />
                  <label className="px-3 py-2 border border-outline-variant rounded bg-surface-container text-xs font-bold cursor-pointer inline-flex items-center gap-1 shrink-0">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{uploadingPhoto ? "..." : "Upload"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={e => handleModalPhotoUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container/60 p-3 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Product Variants (Storefront Grouping)
                </p>
                <div>
                  <label className="block text-xs font-semibold mb-1">Variant Family / Group</label>
                  <input
                    type="text"
                    list="pricebook-variant-groups"
                    placeholder="e.g. Camp Accommodation Plans (blank = standalone)"
                    className="w-full bg-surface border border-outline-variant rounded p-2 text-xs"
                    value={formData.variantGroup || ""}
                    onChange={e => setFormData({ ...formData, variantGroup: e.target.value })}
                  />
                  <datalist id="pricebook-variant-groups">
                    {existingVariantGroups.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Variant Option Label</label>
                  <input
                    type="text"
                    placeholder="e.g. 2x1 Junior · 2 Meals (Sat–Thu)"
                    className="w-full bg-surface border border-outline-variant rounded p-2 text-xs"
                    value={formData.variantLabel || ""}
                    onChange={e => setFormData({ ...formData, variantLabel: e.target.value })}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.showOnStorefront !== false}
                  onChange={e => setFormData({ ...formData, showOnStorefront: e.target.checked })}
                  className="rounded"
                />
                <span>Show on Public Storefront (/catalog &amp; Campaign Browse)</span>
              </label>
              <div className="pt-4 flex justify-end gap-3">
                <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-bold">Cancel</button>
                <button onClick={() => saveMutation.mutate(formData)} disabled={saveMutation.isPending} className="px-4 py-2 bg-primary text-white rounded text-sm font-bold">
                  {saveMutation.isPending ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showVisibilityModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-3xl w-full p-6 border border-outline-variant shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-on-surface">Storefront Categories &amp; Default Photos</h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Tick which categories customers see on <code>/catalog</code> and campaign storefronts, and set 1 default photo per category (applies to every product without its own photo).
                </p>
              </div>
              <button onClick={() => setShowVisibilityModal(false)} className="text-on-surface-variant font-bold px-2 cursor-pointer">X</button>
            </div>
            <div className="flex items-center justify-between text-xs border-b border-outline-variant pb-2">
              <span className="font-bold text-on-surface-variant">{visibleCatDraft.length} of {categories.filter(c => c !== "All Categories").length} categories public</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setVisibleCatDraft(categories.filter(c => c !== "All Categories"))}
                  className="px-2.5 py-1 rounded border border-outline-variant font-bold hover:bg-surface-container cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCatDraft([])}
                  className="px-2.5 py-1 rounded border border-outline-variant font-bold hover:bg-surface-container cursor-pointer"
                >
                  Hide All
                </button>
              </div>
            </div>
            <div className="max-h-96 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3 pr-1">
              {categories.filter(c => c !== "All Categories").map((cat) => {
                const checked = visibleCatDraft.includes(cat);
                const count = (allEntries || []).filter((e: any) => e.category === cat).length;
                const catImg = categoryImagesDraft[cat] || "";
                const isUploadingCat = uploadingCategory === cat;
                return (
                  <div
                    key={cat}
                    className={`p-3 rounded-xl border text-xs space-y-2 ${
                      checked ? "bg-emerald-50/70 border-emerald-400 text-emerald-950" : "bg-surface border-outline-variant text-on-surface-variant"
                    }`}
                  >
                    <label className="flex items-center justify-between gap-2 cursor-pointer font-bold">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setVisibleCatDraft((prev) =>
                              prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                            )
                          }
                        />
                        <span className="truncate">{cat}</span>
                      </div>
                      <span className="text-[11px] opacity-70 shrink-0">{count} items</span>
                    </label>

                    <div className="flex items-center gap-2">
                      {catImg ? (
                        <img
                          src={catImg}
                          alt={cat}
                          className="w-10 h-10 rounded-lg object-cover border border-outline-variant bg-white shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg border border-dashed border-outline-variant bg-white/70 flex items-center justify-center text-on-surface-variant shrink-0">
                          <ImageIcon className="w-4 h-4 opacity-50" />
                        </div>
                      )}
                      <input
                        type="text"
                        value={catImg}
                        onChange={(e) =>
                          setCategoryImagesDraft((prev) => ({ ...prev, [cat]: e.target.value }))
                        }
                        placeholder="Category default image URL..."
                        className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-outline-variant bg-white text-[11px] text-on-surface"
                      />
                      <label className="px-2.5 py-1.5 rounded-lg bg-white border border-outline-variant hover:bg-surface-container text-[11px] font-bold text-on-surface cursor-pointer shrink-0">
                        {isUploadingCat ? "..." : "Upload"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            handleCategoryPhotoUpload(cat, f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {catImg && (
                        <button
                          type="button"
                          onClick={() =>
                            setCategoryImagesDraft((prev) => {
                              const next = { ...prev };
                              delete next[cat];
                              return next;
                            })
                          }
                          title="Clear category photo"
                          className="px-2 py-1.5 rounded-lg border border-outline-variant bg-white hover:bg-rose-50 text-rose-600 text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t border-outline-variant">
              <button onClick={() => setShowVisibilityModal(false)} className="px-4 py-2 text-xs font-bold cursor-pointer">Cancel</button>
              <button
                onClick={() =>
                  saveBulkVisibilityMutation.mutate({
                    visibleCategories: visibleCatDraft,
                    categoryImagesMap: categoryImagesDraft
                  })
                }
                disabled={saveBulkVisibilityMutation.isPending}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                {saveBulkVisibilityMutation.isPending ? "Saving..." : "Apply Categories & Photos"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showBulkModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-2xl w-full p-6 border border-outline-variant shadow-xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={() => { setShowBulkModal(false); setBulkPreview(null); }} className="absolute top-4 right-4 text-on-surface-variant hover:text-on-surface transition-colors font-bold">
              X
            </button>
            <h3 className="text-xl font-bold mb-2">Bulk Import Price Book</h3>
            <p className="text-sm text-outline mb-4">
              {"Paste JSON array format: `[{\"sku\": \"SKU-01\", \"name\": \"Prefabs\", \"category\": \"Standard Tier\", \"unitPrice\": 12000}]` or simple CSV (with headers: sku, name, category, unitPrice, minPrice)."}
            </p>
            
            <textarea
              className="w-full h-40 bg-surface-container border border-outline-variant rounded p-3 text-sm font-mono outline-none mb-4"
              placeholder="sku,name,category,unitPrice,minPrice&#10;SKU-99,Standard Site Cabin,Standard Tier,15000,12000"
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
            />

            {bulkPreview && (
              <div className="mb-4 border border-outline-variant rounded-lg overflow-hidden">
                <div className="bg-surface-container-low p-2 font-bold text-xs border-b border-outline-variant">
                  Import Preview ({bulkPreview.items?.length || 0} items)
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-outline-variant">
                  {bulkPreview.items?.map((item: any, idx: number) => (
                    <div key={idx} className="p-3 text-xs flex flex-col gap-1 hover:bg-surface-container-low">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-on-surface">{item.name || "Unnamed"} ({item.sku || "No SKU"})</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${item.action === "Update" ? "bg-secondary-fixed text-on-secondary-fixed" : "bg-primary/10 text-primary"}`}>
                          {item.action}
                        </span>
                      </div>
                      <div className="flex gap-4 text-outline mt-1">
                        <span>Price: ${Number(item.unitPrice || 0).toFixed(2)}</span>
                        {item.minPrice !== undefined && item.minPrice !== null && <span>Floor: ${Number(item.minPrice).toFixed(2)}</span>}
                      </div>
                      {item.errors?.length > 0 && (
                        <div className="text-error font-semibold mt-1">
                          ⚠️ {item.errors.join(", ")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button onClick={() => { setShowBulkModal(false); setBulkPreview(null); }} className="px-4 py-2 text-sm font-bold">
                Cancel
              </button>
              
              {!bulkPreview ? (
                <button
                  onClick={() => {
                    const parsed = parseBulkData(bulkText);
                    if (parsed.length === 0) {
                      alert("Failed to parse input data. Please check formatting.");
                      return;
                    }
                    previewMutation.mutate(parsed);
                  }}
                  disabled={previewMutation.isPending}
                  className="px-4 py-2 bg-secondary text-white rounded text-sm font-bold hover:opacity-90"
                >
                  {previewMutation.isPending ? "Generating Preview..." : "Preview Import"}
                </button>
              ) : (
                <button
                  onClick={() => {
                    if (!bulkPreview.isValid && !confirm("There are warnings/errors in the preview. Proceed anyway?")) {
                      return;
                    }
                    importMutation.mutate(bulkPreview.items);
                  }}
                  disabled={importMutation.isPending}
                  className="px-4 py-2 bg-primary text-white rounded text-sm font-bold hover:opacity-90"
                >
                  {importMutation.isPending ? "Importing..." : "Confirm & Import"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
