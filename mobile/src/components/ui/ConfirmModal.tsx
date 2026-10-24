import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TouchableWithoutFeedback,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/lib/theme';
import { useResponsiveLayout } from '@/lib/responsive-layout';

export type ConfirmVariant = 'danger' | 'primary' | 'warning' | 'info';

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const VARIANT_CONFIG: Record<
  ConfirmVariant,
  {
    iconBg: string;
    iconColor: string;
    confirmBg: string;
    defaultIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  danger: {
    iconBg: '#FEE2E2',
    iconColor: '#DC2626',
    confirmBg: '#DC2626',
    defaultIcon: 'trash-outline',
  },
  primary: {
    iconBg: '#EFF6FF',
    iconColor: Colors.blue500 || '#0058A8',
    confirmBg: Colors.blue500 || '#0058A8',
    defaultIcon: 'information-circle-outline',
  },
  warning: {
    iconBg: '#FEF3C7',
    iconColor: '#D97706',
    confirmBg: '#D97706',
    defaultIcon: 'alert-circle-outline',
  },
  info: {
    iconBg: '#E0F2FE',
    iconColor: '#0284C7',
    confirmBg: '#0284C7',
    defaultIcon: 'help-circle-outline',
  },
};

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  visible,
  title,
  message,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  variant = 'danger',
  icon,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();
  const layout = useResponsiveLayout();

  const config = VARIANT_CONFIG[variant] || VARIANT_CONFIG.danger;
  const activeIcon = icon || config.defaultIcon;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={loading ? undefined : onCancel}
    >
      <TouchableWithoutFeedback onPress={loading ? undefined : onCancel}>
        <View
          style={[
            styles.overlay,
            {
              paddingLeft: layout.insets.left + layout.gutter,
              paddingRight: layout.insets.right + layout.gutter,
              paddingTop: layout.insets.top + 12,
              paddingBottom: layout.insets.bottom + 12,
            },
          ]}
        >
          <TouchableWithoutFeedback>
            <View
              testID="confirm-dialog"
              accessibilityViewIsModal
              style={[
                styles.modalCard,
                { width: layout.modalWidth, maxHeight: layout.modalMaxHeight },
              ]}
            >
              <ScrollView
                testID="confirm-dialog-scroll"
                style={styles.modalScroll}
                contentContainerStyle={[
                  styles.modalContent,
                  { paddingHorizontal: layout.modalPadding },
                ]}
                showsVerticalScrollIndicator
                keyboardShouldPersistTaps="handled"
              >
                {/* Icon badge */}
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: themeColor(config.iconBg, 'background') },
                  ]}
                >
                  <Ionicons name={activeIcon} size={28} color={themeColor(config.iconColor)} />
                </View>

                {/* Title & Message */}
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.message}>{message}</Text>

                {/* Action Buttons */}
                <View style={styles.buttonRow} testID="confirm-dialog-actions">
                  <TouchableOpacity
                    testID="confirm-dialog-cancel"
                    accessibilityRole="button"
                    accessibilityLabel={cancelText}
                    accessibilityState={{ disabled: loading }}
                    style={[
                      styles.button,
                      styles.cancelButton,
                      { minWidth: layout.actionMinWidth },
                    ]}
                    onPress={onCancel}
                    disabled={loading}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelButtonText}>{cancelText}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    testID="confirm-dialog-confirm"
                    accessibilityRole="button"
                    accessibilityLabel={confirmText}
                    accessibilityState={{ disabled: loading, busy: loading }}
                    style={[
                      styles.button,
                      styles.confirmButton,
                      { minWidth: layout.actionMinWidth },
                      { backgroundColor: themeColor(config.confirmBg, 'background') },
                    ]}
                    onPress={onConfirm}
                    disabled={loading}
                    activeOpacity={0.8}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                    ) : (
                      <Text style={styles.confirmButtonText}>{confirmText}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const baseStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    flexShrink: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  modalScroll: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 1,
  },
  modalContent: {
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 22,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 24,
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    gap: 12,
  },
  button: {
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: 'auto',
    maxWidth: '100%',
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#F1F5F9',
  },
  cancelButtonText: {
    textAlign: 'center',
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#475569',
  },
  confirmButton: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  confirmButtonText: {
    textAlign: 'center',
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
