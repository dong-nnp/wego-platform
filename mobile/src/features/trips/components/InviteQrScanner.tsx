import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { PermissionResponse } from 'expo-camera';
import { createTripInviteScanHandler } from '@/lib/trip-invite';
import { pickTripInviteFromLibrary } from '@/lib/trip-invite-image';

type CameraModule = typeof import('expo-camera');

export function InviteQrScanner({ onInvite }: { onInvite: (token: string) => void }) {
  const [cameraModule, setCameraModule] = useState<CameraModule | null>(null);
  const [permission, setPermission] = useState<PermissionResponse | null>(null);
  const [error, setError] = useState('');
  const [invalidQr, setInvalidQr] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [readingImage, setReadingImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const imageReadRef = useRef(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    let mounted = true;
    // Older installed development builds can still use manual invite entry.
    // Load this native module only when the user opens the scanner.
    void (async () => {
      if (Platform.OS === 'web') return;
      try {
        const camera = await import('expo-camera');
        if (!mounted) return;
        setCameraModule(camera);
        let response = await camera.Camera.getCameraPermissionsAsync();
        if (!mounted) return;
        if (!response.granted && response.canAskAgain) {
          response = await camera.Camera.requestCameraPermissionsAsync();
        }
        if (mounted) setPermission(response);
      } catch {
        if (mounted) {
          setError('Không mở được camera. Hãy cài bản WeGo mới nhất hoặc nhập mã mời bên dưới.');
        }
      }
    })();
    return () => {
      mountedRef.current = false;
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const subscription = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state === 'active' && cameraModule) {
        void cameraModule.Camera.getCameraPermissionsAsync()
          .then((response) => {
            if (mounted) setPermission(response);
          })
          .catch(() => {
            if (mounted) setError('Không kiểm tra được quyền camera. Vui lòng nhập mã mời.');
          });
      }
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [cameraModule]);

  const onInviteRef = useRef(onInvite);
  onInviteRef.current = onInvite;
  const [handleScan] = useState(() =>
    createTripInviteScanHandler(
      (token) => {
        if (mountedRef.current) onInviteRef.current(token);
      },
      () => setInvalidQr(true),
    ),
  );
  const pickImage = async () => {
    if (imageReadRef.current) return;
    imageReadRef.current = true;
    setReadingImage(true);
    setImageError('');
    setInvalidQr(false);
    try {
      const token = await pickTripInviteFromLibrary();
      if (mountedRef.current && token) handleScan(token);
    } catch (err: unknown) {
      if (mountedRef.current) {
        setImageError(
          err instanceof Error ? err.message : 'Không đọc được QR từ ảnh. Vui lòng chọn ảnh khác.',
        );
      }
    } finally {
      imageReadRef.current = false;
      if (mountedRef.current) setReadingImage(false);
    }
  };
  const requestPermission = useCallback(async () => {
    try {
      if (!permission?.canAskAgain) {
        await Linking.openSettings();
      } else if (cameraModule) {
        setPermission(await cameraModule.Camera.requestCameraPermissionsAsync());
      }
    } catch {
      setError('Không cấp được quyền camera. Bạn có thể quay lại nhập mã mời.');
    }
  }, [cameraModule, permission]);

  if (Platform.OS === 'web') {
    return <Text style={styles.message}>Vui lòng dùng app WeGo trên điện thoại để quét QR.</Text>;
  }
  let scannerContent: ReactNode;
  if (error) {
    scannerContent = (
      <Text accessibilityRole="alert" style={styles.error}>
        {error}
      </Text>
    );
  } else if (!cameraModule || !permission) {
    scannerContent = <ActivityIndicator color="#0058A8" />;
  } else if (!permission.granted) {
    scannerContent = (
      <View style={styles.content}>
        <Text style={styles.message}>WeGo cần quyền camera để quét mã mời chuyến đi.</Text>
        <Pressable
          accessibilityRole="button"
          disabled={readingImage}
          onPress={requestPermission}
          style={styles.permissionBtn}
        >
          <Text style={styles.permissionText}>
            {permission.canAskAgain ? 'Cho phép camera' : 'Mở cài đặt camera'}
          </Text>
        </Pressable>
      </View>
    );
  } else {
    const CameraView = cameraModule.CameraView;
    scannerContent = (
      <View style={styles.content}>
        <Text style={styles.message}>
          Đưa mã QR vào khung. WeGo sẽ tự tham gia chuyến đi khi đọc được mã mời hợp lệ.
        </Text>
        <View style={styles.cameraFrame}>
          {active && !readingImage && (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (!imageReadRef.current && mountedRef.current) handleScan(data);
              }}
              onMountError={() => setError('Không khởi động được camera. Vui lòng nhập mã mời.')}
            />
          )}
          <View pointerEvents="none" style={styles.guide} />
        </View>
        {invalidQr && (
          <Text accessibilityRole="alert" style={styles.error}>
            QR này không chứa mã mời WeGo hợp lệ. Hãy quét mã khác.
          </Text>
        )}
      </View>
    );
  }
  return (
    <View style={styles.content}>
      {scannerContent}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Chọn ảnh QR từ thư viện"
        disabled={readingImage || !cameraModule || !permission}
        onPress={() => void pickImage()}
        style={styles.permissionBtn}
      >
        {readingImage ? (
          <ActivityIndicator color="#0058A8" />
        ) : (
          <View style={styles.imageButtonContent}>
            <Ionicons name="images-outline" size={20} color="#0058A8" />
            <Text style={styles.permissionText}>Chọn ảnh từ thư viện</Text>
          </View>
        )}
      </Pressable>
      {readingImage && <Text style={styles.message}>Đang đọc QR trong ảnh...</Text>}
      {!!imageError && (
        <Text accessibilityRole="alert" style={styles.error}>
          {imageError}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  imageButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  message: { fontSize: 13, lineHeight: 19, color: '#475569' },
  error: { fontSize: 13, lineHeight: 19, color: '#B91C1C' },
  permissionBtn: { minHeight: 44, padding: 12, backgroundColor: '#EFF6FF', borderRadius: 10 },
  permissionText: { color: '#0058A8', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  cameraFrame: { height: 200, overflow: 'hidden', borderRadius: 12, backgroundColor: '#0F172A' },
  guide: {
    position: 'absolute',
    width: 152,
    height: 152,
    top: 24,
    alignSelf: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    borderRadius: 12,
  },
});
