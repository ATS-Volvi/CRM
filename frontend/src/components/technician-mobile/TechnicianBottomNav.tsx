import React from "react";
import { CalendarDays, Map, User } from "lucide-react";

export type TechnicianNavTab = "schedule" | "map" | "profile";

interface TechnicianBottomNavProps {
  activeTab: TechnicianNavTab;
  activeJobCount: number;
  onSelect: (tab: TechnicianNavTab) => void;
}

export const TechnicianBottomNav: React.FC<TechnicianBottomNavProps> = ({
  activeTab,
  activeJobCount,
  onSelect,
}) => {
  const items: Array<{ id: TechnicianNavTab; label: string; Icon: React.FC<{ className?: string }>; badge?: number }> = [
    { id: "schedule", label: "Schedule", Icon: CalendarDays, badge: activeJobCount },
    { id: "map", label: "Map", Icon: Map },
    { id: "profile", label: "Profile", Icon: User },
  ];

  return (
    <nav className="sticky bottom-0 left-0 right-0 w-full shrink-0 z-30 bg-white border-t border-[#235347]/15 px-3 py-2 safe-bottom grid grid-cols-3 gap-2">
      {items.map(({ id, label, Icon, badge }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            className={`min-h-[46px] py-2 px-3 rounded-2xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              isActive
                ? "bg-[#DAF1DE] text-[#0B2B26] font-extrabold"
                : "bg-transparent text-[#235347] font-bold hover:bg-[#F6FAF7]"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
            {badge !== undefined && badge > 0 && (
              <span
                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full leading-none ${
                  isActive ? "bg-[#0B2B26] text-white" : "bg-[#235347]/15 text-[#0B2B26]"
                }`}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
