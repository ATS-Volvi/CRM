import React from "react";

interface InspectorBottomNavProps {
  activeTab: "duties" | "profile";
  onSelectDuties: () => void;
  onSelectProfile: () => void;
}

/**
 * Sticky bottom navigation anchored strictly inside the mobile viewport / desktop phone frame.
 */
export const InspectorBottomNav: React.FC<InspectorBottomNavProps> = ({
  activeTab,
  onSelectDuties,
  onSelectProfile,
}) => {
  return (
    <nav className="sticky bottom-0 left-0 right-0 w-full shrink-0 z-30 bg-white border-t border-[#235347]/15 px-3 py-2 safe-bottom grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={onSelectDuties}
        className={`min-h-[44px] py-2 px-4 rounded-2xl text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
          activeTab === "duties"
            ? "bg-[#DAF1DE] text-[#0B2B26] font-extrabold"
            : "bg-transparent text-[#235347] hover:bg-[#F6FAF7]"
        }`}
      >
        Duties
      </button>

      <button
        type="button"
        onClick={onSelectProfile}
        className={`min-h-[44px] py-2 px-4 rounded-2xl text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
          activeTab === "profile"
            ? "bg-[#DAF1DE] text-[#0B2B26] font-extrabold"
            : "bg-transparent text-[#235347] hover:bg-[#F6FAF7]"
        }`}
      >
        Profile
      </button>
    </nav>
  );
};
