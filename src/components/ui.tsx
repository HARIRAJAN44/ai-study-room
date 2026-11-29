import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/theme';

export const ScreenContainer: React.FC<{
  children: React.ReactNode;
  scroll?: boolean;
  style?: ViewStyle;
}> = ({ children, scroll = true, style }) => {
  const theme = useTheme();
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, style]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flexContent, style]}>{children}</View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.background }]} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
}> = ({ children, style, elevated = false }) => {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? theme.colors.surfaceElevated : theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

export const Button: React.FC<{
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}> = ({ title, onPress, variant = 'primary', disabled = false, loading = false, style }) => {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const bgMap: Record<ButtonVariant, string> = {
    primary: theme.colors.primary,
    secondary: theme.colors.surfaceElevated,
    outline: 'transparent',
    danger: theme.colors.danger,
    ghost: 'transparent',
  };

  const textMap: Record<ButtonVariant, string> = {
    primary: theme.colors.primaryText,
    secondary: theme.colors.text,
    outline: theme.colors.primary,
    danger: '#FFFFFF',
    ghost: theme.colors.textSecondary,
  };

  const borderMap: Record<ButtonVariant, string> = {
    primary: 'transparent',
    secondary: theme.colors.border,
    outline: theme.colors.primary,
    danger: 'transparent',
    ghost: 'transparent',
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bgMap[variant],
          borderColor: borderMap[variant],
          borderWidth: variant === 'outline' || variant === 'secondary' ? 1 : 0,
          borderRadius: theme.radius.md,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textMap[variant]} />
      ) : (
        <Text style={[styles.buttonText, { color: textMap[variant] }]}>{title}</Text>
      )}
    </Pressable>
  );
};

export const Input: React.FC<
  TextInputProps & {
    label?: string;
    error?: string;
    containerStyle?: ViewStyle;
  }
> = ({ label, error, containerStyle, style, ...rest }) => {
  const theme = useTheme();
  return (
    <View style={[styles.inputGroup, containerStyle]}>
      {label ? (
        <Text style={[styles.inputLabel, { color: theme.colors.textSecondary }]}>{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={theme.colors.textMuted}
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: error ? theme.colors.danger : theme.colors.border,
            color: theme.colors.text,
            borderRadius: theme.radius.sm,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text style={[styles.inputError, { color: theme.colors.danger }]}>{error}</Text>
      ) : null}
    </View>
  );
};

export const StatusBadge: React.FC<{
  label: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}> = ({ label, tone = 'neutral' }) => {
  const theme = useTheme();
  const map = {
    primary: { bg: theme.colors.primarySoft, fg: theme.colors.primary },
    success: { bg: theme.colors.successSoft, fg: theme.colors.success },
    warning: { bg: theme.colors.warningSoft, fg: theme.colors.warning },
    danger: { bg: theme.colors.dangerSoft, fg: theme.colors.danger },
    info: { bg: theme.colors.infoSoft, fg: theme.colors.info },
    neutral: { bg: theme.colors.surfaceElevated, fg: theme.colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: map.bg }]}>
      <Text style={[styles.badgeText, { color: map.fg }]}>{label}</Text>
    </View>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => {
  const theme = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, { color: theme.colors.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionTitle?: string;
  onAction?: () => void;
}> = ({ title, description, actionTitle, onAction }) => {
  const theme = useTheme();
  return (
    <Card style={styles.emptyCard}>
      <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>{title}</Text>
      <Text style={[styles.emptyDesc, { color: theme.colors.textMuted }]}>{description}</Text>
      {actionTitle && onAction ? (
        <Button title={actionTitle} onPress={onAction} variant="outline" style={styles.emptyBtn} />
      ) : null}
    </Card>
  );
};

export const ErrorBanner: React.FC<{
  message: string;
  onDismiss?: () => void;
}> = ({ message, onDismiss }) => {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.errorBanner,
        { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger },
      ]}
    >
      <Text style={[styles.errorBannerText, { color: theme.colors.danger }]}>{message}</Text>
      {onDismiss ? (
        <Pressable onPress={onDismiss}>
          <Text style={[styles.dismissText, { color: theme.colors.danger }]}>Dismiss</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 32 },
  flexContent: { flex: 1, padding: 16 },
  card: {
    padding: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  inputError: { fontSize: 12, fontWeight: '500' },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  sectionSubtitle: { fontSize: 13, marginTop: 2 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyBtn: { marginTop: 8 },
  errorBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  errorBannerText: { flex: 1, fontSize: 13, fontWeight: '500' },
  dismissText: { fontSize: 13, fontWeight: '700' },
});

