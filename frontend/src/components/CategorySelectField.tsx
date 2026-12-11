import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";

interface CategorySelectFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  customImageUrl?: string;
  selectClassName?: string;
  inputClassName?: string;
  placeholder?: string;
  showInheritedPhotoHint?: boolean;
}

const CREATE_NEW_SENTINEL = "__CREATE_NEW_CATEGORY__";

/**
 * Shared category selector used across Master Data (Line Item Catalog & Price Lists).
 * Combines live Price Book categories with active Service Types (Requirements),
 * prevents accidental spelling/case duplicates, and allows creating a new category intentionally.
 */
export function CategorySelectField({
  value,
  onChange,
  customImageUrl,
  selectClassName = "w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all",
  inputClassName = "w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all",
  placeholder = "Enter new category name...",
  showInheritedPhotoHint = true,
}: CategorySelectFieldProps) {
  const { token } = useAuth();
  const [creatingCustom, setCreatingCustom] = useState(false);

  const { data: catalogCats = [] } = useQuery<string[]>({
    queryKey: ["catalogCategories"],
    queryFn: async () => {
      const res = await fetch("/api/v1/price-book/categories", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!token,
  });

  const { data: requirements = [] } = useQuery<any[]>({
    queryKey: ["requirementsDropdown"],
    queryFn: async () => {
      const res = await fetch("/api/v1/master-data/requirements", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!token,
  });

  const { data: categoryImages = {} } = useQuery<Record<string, string>>({
    queryKey: ["storefrontCategoryImages"],
    queryFn: async () => {
      const res = await fetch("/api/v1/price-book/category-images", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return {};
      const data = await res.json();
      return data?.categoryImages || {};
    },
    enabled: !!token && showInheritedPhotoHint,
  });

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    const add = (raw: string) => {
      const clean = String(raw || "").trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    for (const c of catalogCats) add(c);
    for (const r of requirements) {
      if (r?.isActive !== false && r?.name) add(r.name);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [catalogCats, requirements]);

  const cleanVal = String(value || "").trim();
  const isKnownValue = Boolean(
    cleanVal && categoryOptions.some((c) => c.toLowerCase() === cleanVal.toLowerCase())
  );
  const showCustomInput = creatingCustom || (Boolean(cleanVal) && !isKnownValue);
  const inheritedPhoto = cleanVal ? categoryImages[cleanVal] || "" : "";

  return (
    <div className="space-y-2">
      {showCustomInput ? (
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              className={inputClassName}
            />
            {categoryOptions.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCreatingCustom(false);
                  onChange(categoryOptions[0] || "");
                }}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 cursor-pointer"
              >
                Use Existing
              </button>
            )}
          </div>
          <p className="text-[10px] text-amber-700 font-medium">
            Creating a new category adds a new collection card when Show on Storefront is enabled.
          </p>
        </div>
      ) : (
        <select
          value={isKnownValue ? categoryOptions.find((c) => c.toLowerCase() === cleanVal.toLowerCase()) || "" : ""}
          onChange={(e) => {
            const picked = e.target.value;
            if (picked === CREATE_NEW_SENTINEL) {
              setCreatingCustom(true);
              onChange("");
            } else {
              setCreatingCustom(false);
              onChange(picked);
            }
          }}
          className={selectClassName}
        >
          <option value="" disabled>
            Select a category...
          </option>
          {categoryOptions.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
          <option value={CREATE_NEW_SENTINEL}>+ Create New Category...</option>
        </select>
      )}

      {showInheritedPhotoHint && !customImageUrl && inheritedPhoto && (
        <div className="flex items-center gap-2.5 p-2 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
          <img
            src={inheritedPhoto}
            alt={cleanVal}
            className="w-8 h-8 rounded object-cover border border-emerald-200 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-emerald-900 truncate">
              Inherits "{cleanVal}" cover photo automatically
            </p>
            <p className="text-[10px] text-emerald-700">
              Leave Product Photo blank to use this default, or upload a custom photo below.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
