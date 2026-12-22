import React, { useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { TODAY_INDEX } from '../data/health';
import { LiquidNavbar, LiquidNavItem } from './ui/liquid-glass-navbar';

/**
 * Chunky solid-filled Heroicons-style SVGs matching liquid-navigation.framer.website
 */
const SolidHealthIcon = () => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
  </svg>
);

const SolidNutritionIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M16.5 3.75a3.75 3.75 0 00-3.54 2.51.75.75 0 01-1.42 0A3.75 3.75 0 008 3.75c-2.62 0-4.75 2.24-4.75 5.25 0 5.18 3.44 10.5 6.83 11.73a2.25 2.25 0 001.67-.04l.25-.11.25.11c.54.23 1.13.25 1.67.04 3.39-1.23 6.83-6.55 6.83-11.73 0-3.01-2.13-5.25-4.25-5.25z" />
    <path d="M12.75 2.25a.75.75 0 01.75-.75c1.38 0 2.5 1.12 2.5 2.5a.75.75 0 01-.75.75 2.5 2.5 0 01-2.5-2.5z" />
  </svg>
);

const SolidActivityIcon = () => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M14.615 1.595a.75.75 0 01.359.852L12.982 9.75h7.268a.75.75 0 01.548 1.262l-10.5 11.25a.75.75 0 01-1.272-.71l1.992-7.302H3.75a.75.75 0 01-.548-1.262l10.5-11.25a.75.75 0 01.913-.143z" clipRule="evenodd" />
  </svg>
);

const SolidCycleIcon = () => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M9 4.5a.75.75 0 01.721.544l.813 2.846a3.75 3.75 0 002.576 2.576l2.846.813a.75.75 0 010 1.442l-2.846.813a3.75 3.75 0 00-2.576 2.576l-.813 2.846a.75.75 0 01-1.442 0l-.813-2.846a3.75 3.75 0 00-2.576-2.576l-2.846-.813a.75.75 0 010-1.442l2.846-.813A3.75 3.75 0 007.466 7.89l.813-2.846A.75.75 0 019 4.5zM18 1.5a.75.75 0 01.728.568l.258 1.036c.236.94.97 1.674 1.91 1.91l1.036.258a.75.75 0 010 1.456l-1.036.258c-.94.236-1.674.97-1.91 1.91l-.258 1.036a.75.75 0 01-1.456 0l-.258-1.036a2.625 2.625 0 00-1.91-1.91l-1.036-.258a.75.75 0 010-1.456l1.036-.258a2.625 2.625 0 001.91-1.91l.258-1.036A.75.75 0 0118 1.5z" clipRule="evenodd" />
  </svg>
);

const SolidSettingsIcon = () => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M11.078 2.25c-.917 0-1.699.663-1.85 1.567L9.05 4.889c-.02.12-.115.26-.297.348a7.493 7.493 0 00-.986.57c-.166.115-.334.126-.45.083L6.3 5.508a1.875 1.875 0 00-2.282.819l-.922 1.597a1.875 1.875 0 00.432 2.385l.84.692c.095.078.17.229.154.43a7.598 7.598 0 000 1.139c.015.2-.059.352-.153.43l-.841.692a1.875 1.875 0 00-.432 2.385l.922 1.597a1.875 1.875 0 002.282.818l1.019-.382c.115-.043.283-.031.45.082.312.214.641.405.985.57.182.088.277.228.297.35l.178 1.071c.151.904.933 1.567 1.85 1.567h1.844c.916 0 1.699-.663 1.85-1.567l.178-1.072c.02-.12.114-.26.297-.349.344-.165.673-.356.985-.57.167-.114.335-.125.45-.082l1.02.382a1.875 1.875 0 002.28-.819l.923-1.597a1.875 1.875 0 00-.432-2.385l-.84-.692c-.095-.078-.17-.229-.154-.43a7.614 7.614 0 000-1.139c-.016-.2.059-.352.153-.43l.84-.692c.708-.582.891-1.59.433-2.385l-.922-1.597a1.875 1.875 0 00-2.282-.818l-1.02.382c-.114.043-.282.031-.449-.083a7.49 7.49 0 00-.985-.57c-.183-.087-.277-.227-.297-.348l-.179-1.072a1.875 1.875 0 00-1.85-1.567h-1.843zM12 15.75a3.75 3.75 0 100-7.5 3.75 3.75 0 000 7.5z" clipRule="evenodd" />
  </svg>
);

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
        icon: <SolidHealthIcon />,
        accentColor: 'rgb(217, 35, 63)',
        fx: 'glow',
      },
      {
        id: 'nutrition',
        label: t('tab.nutrition') || 'Nutrition',
        icon: <SolidNutritionIcon />,
        accentColor: 'rgb(10, 196, 35)',
        fx: 'drop',
      },
      {
        id: 'fit',
        label: t('tab.fit') || 'Activité',
        icon: <SolidActivityIcon />,
        accentColor: 'rgb(3, 106, 239)',
        fx: 'pop',
      },
    ];

    if (isFemale) {
      base.push({
        id: 'cycle',
        label: t('tab.cycle') || 'Cycle',
        icon: <SolidCycleIcon />,
        accentColor: 'rgb(219, 39, 119)',
        fx: 'wave',
      });
    } else {
      base.push({
        id: 'settings',
        label: t('settings.title') || 'Réglages',
        icon: <SolidSettingsIcon />,
        accentColor: 'rgb(26, 25, 25)',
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
        />
      </div>
    </div>
  );
};
