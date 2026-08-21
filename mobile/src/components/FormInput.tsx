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
        <Text style={styles.icon}>
          {type === 'email' ? '✉' : type === 'password' ? '🔒' : type === 'phone' ? '📱' : '👤'}
        </Text>

        <TextInput
          style={[styles.input, isOtp && styles.otpInput]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Colors.blue200}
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
            <Text style={styles.toggleIcon}>{secure ? '👁' : '🙈'}</Text>
          </Pressable>
        )}
      </View>

      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xs,
  },
  labelRow: {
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    height: 52,
    gap: Spacing.sm,
  },
  inputFocused: {
    borderColor: Colors.blue400,
    backgroundColor: Colors.white,
  },
  inputError: {
    borderColor: Colors.error,
  },
  icon: {
    fontSize: 16,
    opacity: 0.6,
  },
  input: {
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
  },
  toggleIcon: {
    fontSize: 16,
    opacity: 0.6,
  },
  errorText: {
    fontSize: FontSize.xs,
    color: Colors.error,
    marginTop: 2,
  },
});
