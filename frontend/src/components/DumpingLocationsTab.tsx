import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  Search,
  Check,
  X,
  ExternalLink,
  Navigation,
  Droplets,
  AlertTriangle,
  Power,
} from "lucide-react";
import { siteInspectionApi } from "../api/siteInspection";
import { SiteFacility } from "../lib/siteInspection";
import {
  KNOWN_AREA_DEFAULTS,
  parseMapLinkOrCoords,
} from "../utils/facilityProximity";
import type { ProjectLocationItem } from "../pages/master-data/ProjectSiteLocations";

interface DumpingLocationsTabProps {
  projectLocations: ProjectLocationItem[];
}

const STREAM_META: Record<
  "GENERAL" | "SEWAGE" | "HAZARDOUS",
  { label: string; shortLabel: string; badgeClass: string }
> = {
  GENERAL: {
    label: "General Waste (Landfill / Transfer Stn)",
    shortLabel: "General Landfill",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  },
  SEWAGE: {
    label: "Sewage Waste (STP Treatment)",
    shortLabel: "Sewage STP",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
  },
  HAZARDOUS: {
    label: "Hazardous Waste (MWAN Complex)",
    shortLabel: "Hazardous MWAN",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

export function DumpingLocationsTab({ projectLocations }: DumpingLocationsTabProps) {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [areaFilter, setAreaFilter] = useState("all");
  const [streamFilter, setStreamFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SiteFacility | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState<{
    name: string;
    area: string;
    region: string;
    nearestSiteLocationId: string;
    serviceType: "GENERAL" | "SEWAGE" | "HAZARDOUS";
    selectedStreams: Array<"GENERAL" | "SEWAGE" | "HAZARDOUS">;
    mapLinkOrCoordinates: string;
    lat: string;
    lng: string;
    notes: string;
    isActive: boolean;
  }>({
    name: "",
    area: "Riyadh",
    region: "Central Province",
    nearestSiteLocationId: "",
    serviceType: "GENERAL",
    selectedStreams: ["GENERAL"],
    mapLinkOrCoordinates: "",
    lat: "",
    lng: "",
    notes: "",
    isActive: true,
  });

  const { data: facilities = [], isLoading } = useQuery<SiteFacility[]>({
    queryKey: ["site-facilities-admin"],
    queryFn: () => siteInspectionApi.listFacilities({ includeInactive: true }),
  });

  const invalidateAllFacilityCaches = () => {
    queryClient.invalidateQueries({ queryKey: ["site-facilities-admin"] });
    queryClient.invalidateQueries({ queryKey: ["site-inspections-master"] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingItem) {
        return siteInspectionApi.updateFacility(editingItem.id, {
          name: formData.name.trim(),
          area: formData.area.trim() || null,
          region: formData.region.trim() || null,
          nearestSiteLocationId: formData.nearestSiteLocationId || null,
          serviceType: formData.serviceType,
          mapLinkOrCoordinates: formData.mapLinkOrCoordinates.trim() || null,
          lat: formData.lat.trim() ? parseFloat(formData.lat) : undefined,
          lng: formData.lng.trim() ? parseFloat(formData.lng) : undefined,
          notes: formData.notes.trim() || null,
          isActive: formData.isActive,
        });
      }

      const streams = formData.selectedStreams.length > 0 ? formData.selectedStreams : [formData.serviceType];
      const results: SiteFacility[] = [];
      for (const stream of streams) {
        const created = await siteInspectionApi.createFacility({
          name: formData.name.trim(),
          area: formData.area.trim() || null,
          region: formData.region.trim() || null,
          nearestSiteLocationId: formData.nearestSiteLocationId || null,
          serviceType: stream,
          mapLinkOrCoordinates: formData.mapLinkOrCoordinates.trim() || null,
          lat: formData.lat.trim() ? parseFloat(formData.lat) : undefined,
          lng: formData.lng.trim() ? parseFloat(formData.lng) : undefined,
          notes: formData.notes.trim() || null,
          isActive: formData.isActive,
        });
        results.push(created);
      }
      return results;
    },
    onSuccess: () => {
      invalidateAllFacilityCaches();
      closeModal();
    },
    onError: (err: any) => {
      setFormError(err?.message || "Failed to save dumping location");
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (fac: SiteFacility) =>
      siteInspectionApi.updateFacility(fac.id, { isActive: !fac.isActive }),
    onSuccess: invalidateAllFacilityCaches,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => siteInspectionApi.deleteFacility(id),
    onSuccess: (res) => {
      invalidateAllFacilityCaches();
      if (res?.softDeactivated) {
        alert(res.message);
      }
    },
    onError: (err: any) => {
      alert(err?.message || "Failed to delete dumping location");
    },
  });

  const openCreateModal = (presetArea?: string) => {
    const areaDefault = KNOWN_AREA_DEFAULTS.find(
      (a) => a.area.toLowerCase() === (presetArea || "Riyadh").toLowerCase()
    );
    setEditingItem(null);
    setFormError(null);
    setFormData({
      name: "",
      area: areaDefault?.area || presetArea || "Riyadh",
      region: areaDefault?.region || "Central Province",
      nearestSiteLocationId: "",
      serviceType: "GENERAL",
      selectedStreams: ["GENERAL"],
      mapLinkOrCoordinates: "",
      lat: "",
      lng: "",
      notes: "",
      isActive: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (fac: SiteFacility) => {
    setEditingItem(fac);
    setFormError(null);
    setFormData({
      name: fac.name,
      area: fac.area || "",
      region: fac.region || "",
      nearestSiteLocationId: fac.nearestSiteLocationId || "",
      serviceType: fac.serviceType,
      selectedStreams: [fac.serviceType],
      mapLinkOrCoordinates: fac.mapLinkOrCoordinates || `${fac.lat}, ${fac.lng}`,
      lat: fac.lat != null ? String(fac.lat) : "",
      lng: fac.lng != null ? String(fac.lng) : "",
      notes: fac.notes || "",
      isActive: fac.isActive,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
    setFormError(null);
  };

  const handleMapInputChange = (val: string) => {
    const parsed = parseMapLinkOrCoords(val);
    setFormData((prev) => ({
      ...prev,
      mapLinkOrCoordinates: val,
      lat: parsed.lat != null ? String(parsed.lat) : prev.lat,
      lng: parsed.lng != null ? String(parsed.lng) : prev.lng,
    }));
  };

  const handleSelectAreaPreset = (areaName: string) => {
    const match = KNOWN_AREA_DEFAULTS.find((a) => a.area.toLowerCase() === areaName.toLowerCase());
    setFormData((prev) => ({
      ...prev,
      area: areaName,
      region: match?.region || prev.region,
    }));
  };

  const handleSelectNearestSite = (siteId: string) => {
    const site = projectLocations.find((p) => p.id === siteId);
    if (!site) {
      setFormData((prev) => ({ ...prev, nearestSiteLocationId: "" }));
      return;
    }
    const parsed = parseMapLinkOrCoords(site.mapLinkOrCoordinates || "");
    setFormData((prev) => ({
      ...prev,
      nearestSiteLocationId: siteId,
      region: site.region || prev.region,
      lat: prev.lat || (parsed.lat != null ? String(parsed.lat) : ""),
      lng: prev.lng || (parsed.lng != null ? String(parsed.lng) : ""),
    }));
  };

  const toggleStream = (stream: "GENERAL" | "SEWAGE" | "HAZARDOUS") => {
    setFormData((prev) => {
      const exists = prev.selectedStreams.includes(stream);
      if (exists && prev.selectedStreams.length === 1) return prev;
      return {
        ...prev,
        selectedStreams: exists
          ? prev.selectedStreams.filter((s) => s !== stream)
          : [...prev.selectedStreams, stream],
      };
    });
  };

  const availableAreas = useMemo(() => {
    const set = new Set<string>(["Neom", "Jafurah", "Riyadh", "Jubail", "Jizan"]);
    facilities.forEach((f) => {
      if (f.area) set.add(f.area);
    });
    return Array.from(set);
  }, [facilities]);

  const filteredFacilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facilities.filter((f) => {
      if (!showInactive && !f.isActive) return false;
      if (streamFilter !== "all" && f.serviceType !== streamFilter) return false;
      if (areaFilter !== "all") {
        const areaText = `${f.area || ""} ${f.name || ""}`.toLowerCase();
        if (!areaText.includes(areaFilter.toLowerCase())) return false;
      }
      if (q) {
        const haystack = `${f.name} ${f.area || ""} ${f.region || ""} ${f.notes || ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [facilities, showInactive, streamFilter, areaFilter, search]);

  const siteNameById = useMemo(() => {
    const map: Record<string, string> = {};
    projectLocations.forEach((p) => {
      map[p.id] = p.name;
    });
    return map;
  }, [projectLocations]);

  return (
    <>
      <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {/* Header */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Navigation className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-slate-900 flex items-center gap-2">
                Dumping &amp; Disposal Locations
                <span className="text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full font-mono">
                  {facilities.filter((f) => f.isActive).length} Active Spots
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Configure approved landfills, STP stations &amp; MWAN hazmat dumping locations near project areas. Reflected automatically in Site Inspections &amp; Quotes.
              </p>
            </div>
          </div>

          <button
            onClick={() => openCreateModal(areaFilter !== "all" ? areaFilter : undefined)}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Dumping Location</span>
          </button>
        </header>

        {/* Area Quick Filter Pills & Search */}
        <div className="bg-slate-50/70 border-b border-slate-200 px-6 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 mr-1">Area:</span>
            <button
              onClick={() => setAreaFilter("all")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                areaFilter === "all"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              All Areas
            </button>
            {availableAreas.map((area) => {
              const count = facilities.filter(
                (f) =>
                  f.isActive &&
                  `${f.area || ""} ${f.name || ""}`.toLowerCase().includes(area.toLowerCase())
              ).length;
              return (
                <button
                  key={area}
                  onClick={() => setAreaFilter(area)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                    areaFilter === area
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span>{area}</span>
                  <span
                    className={`text-[10px] px-1.5 rounded-full font-mono ${
                      areaFilter === area ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search dumping spot name, area, permit notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={streamFilter}
                onChange={(e) => setStreamFilter(e.target.value)}
                className="bg-white border border-slate-200 text-slate-700 rounded-lg px-2.5 py-1.5 font-medium"
              >
                <option value="all">All Waste Streams</option>
                <option value="GENERAL">General Waste (Landfill)</option>
                <option value="SEWAGE">Sewage Waste (STP)</option>
                <option value="HAZARDOUS">Hazardous (MWAN)</option>
              </select>

              <button
                onClick={() => setShowInactive((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  showInactive
                    ? "bg-white border-slate-200 text-slate-600"
                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                }`}
              >
                {showInactive ? "Showing All" : "Active Only"}
              </button>
            </div>
          </div>
        </div>

        {/* Table / Cards List */}
        <div className="p-6">
          {isLoading ? (
            <div className="text-center py-12 text-xs text-slate-400">
              Loading dumping &amp; disposal facilities...
            </div>
          ) : filteredFacilities.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl space-y-2">
              <MapPin className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                No dumping locations found{areaFilter !== "all" ? ` for ${areaFilter}` : ""}
              </p>
              <p className="text-xs text-slate-500">
                Add landfills, STP treatment plants, or MWAN hazardous complexes so field inspectors &amp; estimators can select them.
              </p>
              <button
                onClick={() => openCreateModal(areaFilter !== "all" ? areaFilter : undefined)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 cursor-pointer mt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add {areaFilter !== "all" ? `${areaFilter} ` : ""}Dumping Location</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredFacilities.map((fac) => {
                const stream = STREAM_META[fac.serviceType] || STREAM_META.GENERAL;
                const mapsHref =
                  fac.mapLinkOrCoordinates && fac.mapLinkOrCoordinates.startsWith("http")
                    ? fac.mapLinkOrCoordinates
                    : `https://www.google.com/maps/search/?api=1&query=${fac.lat},${fac.lng}`;
                const linkedSiteName = fac.nearestSiteLocationId
                  ? siteNameById[fac.nearestSiteLocationId]
                  : null;

                return (
                  <div
                    key={fac.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition ${
                      fac.isActive
                        ? "border-slate-200 bg-white hover:border-slate-300"
                        : "border-slate-200 bg-slate-50/80 opacity-65"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${stream.badgeClass}`}
                        >
                          {fac.serviceType === "SEWAGE" && <Droplets className="w-3 h-3" />}
                          {fac.serviceType === "GENERAL" && <Trash2 className="w-3 h-3" />}
                          {fac.serviceType === "HAZARDOUS" && <AlertTriangle className="w-3 h-3" />}
                          <span>{stream.shortLabel}</span>
                        </span>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            fac.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {fac.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">{fac.name}</h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-600">
                          {fac.area && (
                            <span className="font-semibold bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded">
                              {fac.area}
                            </span>
                          )}
                          {fac.region && <span>{fac.region}</span>}
                        </div>
                        {linkedSiteName && (
                          <p className="text-[11px] text-slate-500 mt-1">
                            Near site: <span className="font-semibold text-slate-700">{linkedSiteName}</span>
                          </p>
                        )}
                      </div>

                      {fac.notes && (
                        <p className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                          {fac.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-emerald-700 hover:underline"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>
                          {Number(fac.lat).toFixed(4)}, {Number(fac.lng).toFixed(4)}
                        </span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => toggleActiveMutation.mutate(fac)}
                          title={fac.isActive ? "Deactivate" : "Reactivate"}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEditModal(fac)}
                          title="Edit Dumping Location"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Remove dumping location "${fac.name}"?`)) {
                              deleteMutation.mutate(fac.id);
                            }
                          }}
                          title="Delete Dumping Location"
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  {editingItem ? "Edit Dumping / Disposal Location" : "Add Dumping / Disposal Location"}
                </h3>
              </div>
              <button onClick={closeModal} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError(null);
                if (!formData.name.trim()) {
                  setFormError("Please enter a facility / dumping spot name.");
                  return;
                }
                saveMutation.mutate();
              }}
              className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs"
            >
              {formError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-medium">
                  {formError}
                </div>
              )}

              {/* Quick Area Selection */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">Area / City</label>
                <div className="flex flex-wrap gap-1.5">
                  {KNOWN_AREA_DEFAULTS.map((item) => (
                    <button
                      type="button"
                      key={item.area}
                      onClick={() => handleSelectAreaPreset(item.area)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                        formData.area.toLowerCase() === item.area.toLowerCase()
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {item.area}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <input
                    type="text"
                    value={formData.area}
                    onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                    placeholder="Area name (e.g. Riyadh, Neom, Jafurah)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-medium"
                  />
                  <input
                    type="text"
                    value={formData.region}
                    onChange={(e) => setFormData({ ...formData, region: e.target.value })}
                    placeholder="Province / Region (e.g. Central Province)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Dumping Location / Facility Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Al-Sulay Municipal Landfill (Riyadh)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-medium"
                />
              </div>

              {/* Waste Stream Selection */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">
                  Waste Stream{editingItem ? "" : "s Accepted"} *
                </label>
                {editingItem ? (
                  <select
                    value={formData.serviceType}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        serviceType: e.target.value as "GENERAL" | "SEWAGE" | "HAZARDOUS",
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-medium"
                  >
                    <option value="GENERAL">{STREAM_META.GENERAL.label}</option>
                    <option value="SEWAGE">{STREAM_META.SEWAGE.label}</option>
                    <option value="HAZARDOUS">{STREAM_META.HAZARDOUS.label}</option>
                  </select>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(["GENERAL", "SEWAGE", "HAZARDOUS"] as const).map((stream) => {
                      const checked = formData.selectedStreams.includes(stream);
                      return (
                        <button
                          type="button"
                          key={stream}
                          onClick={() => toggleStream(stream)}
                          className={`p-2 rounded-lg border text-left font-semibold flex items-center gap-2 cursor-pointer transition ${
                            checked
                              ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                              : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border ${
                              checked ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white border-slate-300"
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <span className="text-[11px]">{STREAM_META[stream].shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Optional Link to Master Project Site */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Near Project Site (Optional)</label>
                <select
                  value={formData.nearestSiteLocationId}
                  onChange={(e) => handleSelectNearestSite(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-medium"
                >
                  <option value="">— Area-wide (not tied to a single project site) —</option>
                  {projectLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.region})
                    </option>
                  ))}
                </select>
              </div>

              {/* Google Maps Link / GPS */}
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Google Maps Link or Coordinates</label>
                  <input
                    type="text"
                    value={formData.mapLinkOrCoordinates}
                    onChange={(e) => handleMapInputChange(e.target.value)}
                    placeholder="Paste Google Maps link or coordinates e.g. 24.6512, 46.8821"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-medium"
                  />
                  <p className="text-[10px] text-slate-400">
                    Leave blank to use the selected area&apos;s default coordinates until exact GPS pins are available.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 text-[11px]">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      value={formData.lat}
                      onChange={(e) => setFormData({ ...formData, lat: e.target.value })}
                      placeholder="Auto from link / area"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 text-[11px]">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      value={formData.lng}
                      onChange={(e) => setFormData({ ...formData, lng: e.target.value })}
                      placeholder="Auto from link / area"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Permit / Gate / Weighbridge Notes</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="e.g. MWAN manifest mandatory, open 06:00-18:00, weighbridge ticket required"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800 font-medium resize-none"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="w-4 h-4 text-emerald-600 rounded-sm"
                />
                <span className="font-bold text-slate-700">Active (visible in Site Inspections &amp; Quotes)</span>
              </label>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  {saveMutation.isPending
                    ? "Saving..."
                    : editingItem
                    ? "Update Dumping Location"
                    : "Save Dumping Location"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
