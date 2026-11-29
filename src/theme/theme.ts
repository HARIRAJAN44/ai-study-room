import { useColorScheme } from 'react-native';
import { useAppStore } from '../store/useAppStore';

export interface AppTheme {
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceElevated: string;
    border: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    primary: string;
    primarySoft: string;
    primaryText: string;
    success: string;
    successSoft: string;
    warning: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
    info: string;
    infoSoft: string;
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  radius: {
    sm: number;
    md: number;
    lg: number;
    full: number;
  };
}

export const lightTheme: AppTheme = {
  isDark: false,
  colors: {
    background: '#F5F7FA',
    surface: '#FFFFFF',
    surfaceElevated: '#F0F3F8',
    border: '#E2E8F0',
    text: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    primary: '#3B5BDB',
    primarySoft: '#EDF2FF',
    primaryText: '#FFFFFF',
    success: '#0CA678',
    successSoft: '#E6FCF5',
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    info: '#2563EB',
    infoSoft: '#DBEAFE',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 14, lg: 20, full: 999 },
};

export const darkTheme: AppTheme = {
  isDark: true,
  colors: {
    background: '#0B1120',
    surface: '#131C31',
    surfaceElevated: '#1A2540',
    border: '#253352',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    primary: '#5C7CFA',
    primarySoft: '#1E2A4A',
    primaryText: '#FFFFFF',
    success: '#20C997',
    successSoft: '#12332B',
    warning: '#F59E0B',
    warningSoft: '#3A2A10',
    danger: '#F87171',
    dangerSoft: '#3B181C',
    info: '#60A5FA',
    infoSoft: '#17284A',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 14, lg: 20, full: 999 },
};

export function useTheme(): AppTheme {
  const pref = useAppStore((s) => s.themePreference);
  const systemScheme = useColorScheme();
  const isDark = pref === 'dark' || (pref === 'system' && systemScheme === 'dark');
  return isDark ? darkTheme : lightTheme;
}

