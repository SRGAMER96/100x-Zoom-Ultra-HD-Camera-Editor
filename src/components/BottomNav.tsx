import React from 'react';
import { Camera, Images, Settings, SlidersHorizontal } from 'lucide-react';
import type { AppTab } from '../types/camera';

interface BottomNavProps {
  activeTab: AppTab;
  mediaCount: number;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'camera', label: 'CAMERA', icon: Camera },
  { id: 'gallery', label: 'GALLERY', icon: Images },
  { id: 'editor', label: 'EDITOR', icon: SlidersHorizontal },
  { id: 'settings', label: 'SETTINGS', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  mediaCount,
  onSelectTab,
}) => {
  return (
    <nav
      aria-label="Primary application navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#07090D]/95 backdrop-blur-md pb-safe lg:static lg:flex lg:h-full lg:w-20 lg:flex-col lg:items-center lg:border-r lg:border-t-0 lg:py-6"
    >
      <div className="hidden lg:mb-8 lg:flex lg:flex-col lg:items-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/10 font-display text-xs font-bold tracking-tight text-cyan-300">
          100X
        </div>
      </div>

      <div className="grid h-14 grid-cols-4 items-center lg:flex lg:h-auto lg:w-full lg:flex-col lg:gap-3 lg:px-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl transition-colors whitespace-nowrap lg:h-16 lg:w-full focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                isActive
                  ? 'text-cyan-400 lg:bg-cyan-500/10'
                  : 'text-slate-400 hover:text-slate-200 lg:hover:bg-white/[0.04]'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {item.id === 'gallery' && mediaCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-2.5 -top-1.5 font-mono-num text-[10px] font-semibold text-amber-300"
                  >
                    {mediaCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold tracking-wider">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
