import React, { useMemo } from "react";
import { SiteFacility } from "../lib/siteInspection";
import {
  formatFacilityOptionLabel,
  sortAndGroupFacilities,
} from "../utils/facilityProximity";

interface FacilitySelectProps {
  facilities: SiteFacility[];
  serviceType: "SEWAGE" | "GENERAL" | "HAZARDOUS";
  value: string;
  fallbackName?: string | null;
  placeholder: string;
  disabled?: boolean;
  siteCoords?: {
    lat?: number | null;
    lng?: number | null;
    areaHint?: string | null;
  };
  onChange: (facilityId: string, facility?: SiteFacility, suggestedDistanceKm?: number | null) => void;
  className?: string;
}

export function FacilitySelect({
  facilities,
  serviceType,
  value,
  fallbackName,
  placeholder,
  disabled,
  siteCoords,
  onChange,
  className,
}: FacilitySelectProps) {
  const grouped = useMemo(
    () => sortAndGroupFacilities(facilities, serviceType, siteCoords),
    [facilities, serviceType, siteCoords?.lat, siteCoords?.lng, siteCoords?.areaHint]
  );

  const hasSavedMissingValue = Boolean(
    value && !grouped.allSorted.some((item) => item.facility.id === value)
  );

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedId = e.target.value;
    const matched = grouped.allSorted.find((item) => item.facility.id === selectedId);
    onChange(selectedId, matched?.facility, matched?.distanceKm ?? null);
  };

  return (
    <select
      disabled={disabled}
      value={value}
      onChange={handleSelectChange}
      className={className}
    >
      <option value="">{placeholder}</option>

      {hasSavedMissingValue && (
        <option value={value}>
          {fallbackName ? `${fallbackName} (Archived / Saved)` : "Previously Selected Facility"}
        </option>
      )}

      {grouped.nearby.length > 0 ? (
        <>
          <optgroup label="Nearby / Same Area">
            {grouped.nearby.map((item) => (
              <option key={item.facility.id} value={item.facility.id}>
                {formatFacilityOptionLabel(item)}
              </option>
            ))}
          </optgroup>
          {grouped.other.length > 0 && (
            <optgroup label="Other Areas">
              {grouped.other.map((item) => (
                <option key={item.facility.id} value={item.facility.id}>
                  {formatFacilityOptionLabel(item)}
                </option>
              ))}
            </optgroup>
          )}
        </>
      ) : (
        grouped.allSorted.map((item) => (
          <option key={item.facility.id} value={item.facility.id}>
            {formatFacilityOptionLabel(item)}
          </option>
        ))
      )}
    </select>
  );
}
