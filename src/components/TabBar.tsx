import React, { useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { HeartPulse, Utensils, Dumbbell, Flower2, Settings } from 'lucide-react';
import { TODAY_INDEX } from '../data/health';
import { LiquidNavbar, LiquidNavItem } from './ui/liquid-glass-navbar';

export const TabBar: React.FC = () => {
  const { tab, setTab, t, profile, modal, openModal, closeModal, setSelectedDay, metricDetail, closeMetricDetail, storyData, closeStory, isDateModalOpen, setIsDateModalOpen } = useApp();
  const isFemale = profile.sex === 'femme';
  const isSettingsOpen = modal === 'settings';

  useEffect(() => {
    if (!isFemale && tab === 'cycle') {
      setTab('health');
    }
  }, [isFemale, tab, setTab]);

  interface AppNavItem extends LiquidNavItem {
    id: 'health' | 'nutrition' | 'fit' | 'cycle' | 'settings';
  }

  const navItems = useMemo<AppNavItem[]>(() => {
    const base: AppNavItem[] = [
      {
        id: 'health',
        label: t('tab.health') || 'Santé',
        icon: <HeartPulse size={18} strokeWidth={2.1} />,
        fx: 'glow',
      },
      {
        id: 'nutrition',
        label: t('tab.nutrition') || 'Nutrition',
        icon: <Utensils size={18} strokeWidth={2.1} />,
        fx: 'drop',
      },
      {
        id: 'fit',
        label: t('tab.fit') || 'Activité',
        icon: <Dumbbell size={18} strokeWidth={2.1} />,
        fx: 'pop',
      },
    ];

    if (isFemale) {
      base.push({
        id: 'cycle',
        label: t('tab.cycle') || 'Cycle',
        icon: <Flower2 size={18} strokeWidth={2.1} />,
        fx: 'wave',
      });
    } else {
      base.push({
        id: 'settings',
        label: t('settings.title') || 'Réglages',
        icon: <Settings size={18} strokeWidth={2.1} />,
        fx: 'spin',
      });
    }

    return base;
  }, [isFemale, t]);

  const activeIndex = useMemo(() => {
    if (!isFemale && isSettingsOpen) return 3;
    if (tab === 'health' || tab === 'sleep') return 0;
    if (tab === 'nutrition') return 1;
    if (tab === 'fit') return 2;
    if (tab === 'cycle' && isFemale) return 3;
    return 0;
  }, [tab, isFemale, isSettingsOpen]);

  const handleTabChange = (index: number) => {
    try {
      if (typeof window !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(10);
      }
    } catch (_) {}

    const item = navItems[index];
    if (!item) return;

    if (item.id === 'settings') {
      if (isSettingsOpen) {
        closeModal();
      } else {
        openModal('settings');
      }
      return;
    }

    if (modal) {
      closeModal();
    }
    if (metricDetail) {
      closeMetricDetail();
    }
    if (storyData) {
      closeStory();
    }
    if (isDateModalOpen) {
      setIsDateModalOpen(false);
    }

    if (item.id === 'health') {
      setSelectedDay(TODAY_INDEX);
    }

    if (item.id === tab && !isSettingsOpen) {
      const el = document.querySelector('.app-scroll-container') as HTMLElement | null;
      if (el) {
        el.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else {
      const targetTab = item.id;
      React.startTransition(() => {
        setTab(targetTab);
      });
    }
  };

  return (
    <div
      className="liquid-navbar-bottom-wrapper"
      style={{
        position: 'absolute',
        bottom: 'max(14px, env(safe-area-inset-bottom, 14px))',
        left: 0,
        right: 0,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 90,
        pointerEvents: 'none',
      }}
    >
      <div style={{ pointerEvents: 'auto', maxWidth: 'calc(100% - 16px)' }}>
        <LiquidNavbar
          tone="light"
          active={activeIndex}
          onChange={handleTabChange}
          items={navItems}
          compact={false}
          sound={false}
          style={{
            boxShadow: '0 14px 36px rgba(11, 12, 14, 0.12), 0 2px 8px rgba(11, 12, 14, 0.05)',
          }}
        />
      </div>
    </div>
  );
};
