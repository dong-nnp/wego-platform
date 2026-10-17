import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';

interface FormInputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** 'email' | 'password' | 'text' | 'phone' | 'otp' */
  type?: 'email' | 'password' | 'text' | 'phone' | 'otp';
  error?: string;
  rightAction?: { label: string; onPress: () => void };
  autoFocus?: boolean;
}

export function FormInput({
  label,
  value,
  onChangeText,
  placeholder,
  type = 'text',
  error,
  rightAction,
  autoFocus,
}: FormInputProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const [secure, setSecure] = useState(type === 'password');
  const [focused, setFocused] = useState(false);

  const isPassword = type === 'password';
  const isOtp = type === 'otp';

  const keyboardType =
    type === 'email'
      ? 'email-address'
      : type === 'phone' || type === 'otp'
        ? 'number-pad'
        : 'default';

  const renderIcon = () => {
    switch (type) {
      case 'email':
        return <Ionicons name="mail-outline" size={18} color={themeColor('#64748B')} />;
      case 'password':
        return <Ionicons name="lock-closed-outline" size={18} color={themeColor('#64748B')} />;
      case 'phone':
        return <Ionicons name="call-outline" size={18} color={themeColor('#64748B')} />;
      default:
        return <Ionicons name="person-outline" size={18} color={themeColor('#64748B')} />;
    }
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {rightAction && (
          <Pressable onPress={rightAction.onPress}>
            <Text style={styles.rightAction}>{rightAction.label}</Text>
          </Pressable>
        )}
      </View>

      <View
        style={[
          styles.inputContainer,
          focused && styles.inputFocused,
          !!error && styles.inputError,
        ]}
      >
        {/* Left icon */}
        <View style={styles.iconContainer}>{renderIcon()}</View>

        <TextInput
          style={[styles.input, isOtp && styles.otpInput]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={themeColor(Colors.textMuted)}
          selectionColor={themeColor(Colors.blue500)}
          secureTextEntry={isPassword && secure}
          keyboardType={keyboardType}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />

        {/* Password toggle */}
        {isPassword && (
          <Pressable onPress={() => setSecure((v) => !v)} style={styles.toggleBtn}>
            <Ionicons
              name={secure ? 'eye-outline' : 'eye-off-outline'}
              size={18}
              color={themeColor('#64748B')}
            />
          </Pressable>
        )}
      </View>

      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xs,
  },
  labelRow: {
    gap: 8,
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  rightAction: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.blue500,
  },
  inputContainer: {
    paddingVertical: 8,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    height: undefined,
    gap: Spacing.sm,
  },
  inputFocused: {
    borderColor: Colors.blue400,
    backgroundColor: Colors.white,
  },
  inputError: {
    borderColor: Colors.error,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minWidth: 0,
    flex: 1,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  otpInput: {
    fontSize: FontSize.xl,
    letterSpacing: 8,
    textAlign: 'center',
    fontWeight: '700',
  },
  toggleBtn: {
    padding: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: FontSize.xs,
    color: Colors.error,
    marginTop: 2,
  },
});
