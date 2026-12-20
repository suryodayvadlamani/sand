import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
} from 'react-native';

type Variant = 'primary' | 'outline' | 'ghost' | 'destructive';
const BUTTON: Record<Variant, { box: string; text: string }> = {
  primary: { box: 'bg-primary active:opacity-90', text: 'text-primary-foreground' },
  outline: { box: 'border border-input bg-card active:bg-muted', text: 'text-foreground' },
  ghost: { box: 'active:bg-muted', text: 'text-foreground' },
  destructive: { box: 'bg-destructive active:opacity-90', text: 'text-destructive-foreground' },
};

export function Button({
  title,
  variant = 'primary',
  disabled = false,
  className = '',
  ...props
}: Omit<PressableProps, 'children' | 'disabled'> & {
  title: string;
  variant?: Variant;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      className={`min-h-12 items-center justify-center rounded-md px-4 ${BUTTON[variant].box} ${disabled ? 'opacity-50' : ''} ${className}`}
      {...props}
    >
      <Text className={`text-base font-semibold ${BUTTON[variant].text}`}>{title}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  error,
  className = '',
  ...props
}: TextInputProps & { label: string; error?: string | undefined }) {
  return (
    <View>
      <Text className="mb-1.5 text-sm font-semibold text-foreground">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className={`min-h-12 rounded-md border bg-card px-3 py-3 text-base text-foreground placeholder:text-muted-foreground focus:border-ring ${error ? 'border-destructive' : 'border-input'} ${className}`}
        {...props}
      />
      {error && (
        <Text accessibilityLiveRegion="polite" className="mt-1 text-sm text-destructive">
          {error}
        </Text>
      )}
    </View>
  );
}

export const Title = ({ children }: { children: ReactNode }) => (
  <Text accessibilityRole="header" className="text-2xl font-bold text-foreground">
    {children}
  </Text>
);
export const Body = ({
  children,
  muted = false,
  className = '',
}: {
  children: ReactNode;
  muted?: boolean;
  className?: string;
}) => (
  <Text className={`text-base ${muted ? 'text-muted-foreground' : 'text-foreground'} ${className}`}>
    {children}
  </Text>
);
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <View className={`gap-4 rounded-xl border border-border bg-card p-4 ${className}`}>
    {children}
  </View>
);

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'destructive';
const BADGE: Record<Tone, { box: string; text: string }> = {
  neutral: { box: 'bg-secondary', text: 'text-secondary-foreground' },
  accent: { box: 'bg-accent', text: 'text-accent-foreground' },
  success: { box: 'bg-success', text: 'text-success-foreground' },
  warning: { box: 'bg-warning', text: 'text-warning-foreground' },
  destructive: { box: 'bg-destructive', text: 'text-destructive-foreground' },
};
export const Badge = ({ label, tone = 'neutral' }: { label: string; tone?: Tone }) => (
  <View className={`self-start rounded-sm px-2 py-0.5 ${BADGE[tone].box}`}>
    <Text className={`text-xs font-semibold ${BADGE[tone].text}`}>{label}</Text>
  </View>
);

export const Notice = ({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'error';
}) => (
  <View
    accessibilityLiveRegion="polite"
    className={`rounded-md border p-3 ${tone === 'error' ? 'border-destructive' : 'border-border'} bg-card`}
  >
    <Text className={`text-sm ${tone === 'error' ? 'text-destructive' : 'text-foreground'}`}>
      {children}
    </Text>
  </View>
);

export const Loading = () => (
  <View className="flex-1 items-center justify-center bg-background">
    <ActivityIndicator accessibilityLabel="Loading" />
  </View>
);
