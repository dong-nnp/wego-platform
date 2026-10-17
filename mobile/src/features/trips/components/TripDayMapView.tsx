import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';

import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import type { TripPlaceItem } from '@/lib/types/api.types';

interface TripDayMapViewProps {
  places: TripPlaceItem[];
  dayNumber: number;
  dayTitle?: string;
  onSwitchToTimeline: () => void;
  onOpenPlaceDetail: (place: TripPlaceItem) => void;
}

interface PlaceWithCoords {
  place: TripPlaceItem;
  order: number;
  lat: number;
  lng: number;
  name: string;
  address?: string;
  photoUrl?: string;
  timeStr: string;
}

export function openGoogleMapsDirections(lat: number, lng: number, label?: string) {
  const webUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const nativeScheme = Platform.select({
    ios: `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`,
    android: `google.navigation:q=${lat},${lng}`,
  });

  if (nativeScheme) {
    Linking.canOpenURL(nativeScheme)
      .then((supported) => {
        if (supported) {
          Linking.openURL(nativeScheme);
        } else {
          Linking.openURL(webUrl);
        }
      })
      .catch(() => {
        Linking.openURL(webUrl);
      });
  } else {
    Linking.openURL(webUrl);
  }
}

export function TripDayMapView({
  places,
  dayNumber,
  dayTitle,
  onSwitchToTimeline,
  onOpenPlaceDetail,
}: TripDayMapViewProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  // Filter places that have valid coordinates (handles both number and string types from Prisma Decimal)
  const validPlaces: PlaceWithCoords[] = useMemo(() => {
    const list: PlaceWithCoords[] = [];
    places.forEach((p, idx) => {
      // 1. Khoảng thời gian tự do (UNSPECIFIED) không tạo ghim giả hay tuyến đường
      if (p.itemType === 'ACTIVITY' && p.locationMode === 'UNSPECIFIED') {
        return;
      }

      const rawLat = (p.placeCache as any)?.latitude ?? (p as any)?.latitude ?? (p as any)?.lat;
      const rawLng = (p.placeCache as any)?.longitude ?? (p as any)?.longitude ?? (p as any)?.lng;

      if (rawLat == null || rawLng == null) {
        return;
      }

      const lat = typeof rawLat === 'number' ? rawLat : parseFloat(String(rawLat));
      const lng = typeof rawLng === 'number' ? rawLng : parseFloat(String(rawLng));

      if (isNaN(lat) || isNaN(lng) || (lat === 0 && lng === 0)) {
        return;
      }

      let name = p.placeCache?.name || p.aiPlaceName || `Địa điểm ${idx + 1}`;
      if (p.itemType === 'ACTIVITY') {
        if (p.activityTitle && p.placeCache?.name) {
          name = `${p.activityTitle} (${p.placeCache.name})`;
        } else if (p.activityTitle) {
          name = p.activityTitle;
        }
      }

      const address = p.placeCache?.formattedAddress || p.note || undefined;
      const photoUrl = p.placeCache?.photos?.[0]?.photoUrl;

      let timeStr = 'Thời gian linh hoạt';
      if (p.arrivalTime && p.departureTime) {
        timeStr = `${p.arrivalTime} - ${p.departureTime}`;
      } else if (p.arrivalTime) {
        timeStr = `Đến lúc ${p.arrivalTime}`;
      }

      list.push({
        place: p,
        order: idx + 1,
        lat,
        lng,
        name,
        address,
        photoUrl,
        timeStr,
      });
    });
    return list;
  }, [places]);

  // Chỉ tính các địa điểm (PLACE) bị thiếu toạ độ, không tính các hoạt động tự do (ACTIVITY)
  const placeItemsCount = places.filter((p) => p.itemType !== 'ACTIVITY').length;
  const missingCoordsCount = Math.max(0, placeItemsCount - validPlaces.length);

  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(
    validPlaces.length > 0 ? validPlaces[0].place.id : null,
  );

  useEffect(() => {
    if (validPlaces.length > 0) {
      const exists = validPlaces.some((vp) => vp.place.id === selectedPlaceId);
      if (!exists) {
        setSelectedPlaceId(validPlaces[0].place.id);
      }
    } else {
      setSelectedPlaceId(null);
    }
  }, [validPlaces, selectedPlaceId]);

  const selectedPlace = useMemo(() => {
    return validPlaces.find((p) => p.place.id === selectedPlaceId) || validPlaces[0] || null;
  }, [validPlaces, selectedPlaceId]);

  // Generate Leaflet HTML
  const leafletHtml = useMemo(() => {
    if (validPlaces.length === 0) return '';

    const markersJson = JSON.stringify(
      validPlaces.map((p) => ({
        id: p.place.id,
        order: p.order,
        lat: p.lat,
        lng: p.lng,
        name: p.name,
      })),
    );

    const initialSelectedId = selectedPlaceId ?? validPlaces[0]?.place.id;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          html, body, #map {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            background-color: #F8FAFC;
          }
          .custom-pin {
            background: linear-gradient(135deg, #0058A8, #007DF0);
            color: #FFFFFF;
            width: 32px;
            height: 32px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            font-weight: 800;
            font-size: 14px;
            border: 3px solid #FFFFFF;
            box-shadow: 0 4px 10px rgba(0, 88, 168, 0.45);
            transition: all 0.2s ease-in-out;
            cursor: pointer;
          }
          .custom-pin.selected {
            background: linear-gradient(135deg, #EA580C, #F97316);
            transform: scale(1.28);
            box-shadow: 0 6px 16px rgba(234, 88, 12, 0.55);
            z-index: 9999 !important;
          }
          /* Hide default Leaflet attribution for cleaner mobile UI */
          .leaflet-control-attribution {
            font-size: 9px !important;
            background: rgba(255, 255, 255, 0.7) !important;
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          const places = ${markersJson};
          let selectedId = ${initialSelectedId};

          const map = L.map('map', {
            zoomControl: false,
            attributionControl: true
          });

          L.control.zoom({ position: 'topright' }).addTo(map);

          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap'
          }).addTo(map);

          const markers = {};
          const latLngs = [];

          places.forEach((p) => {
            const isSelected = p.id === selectedId;
            const icon = L.divIcon({
              className: 'custom-div-icon',
              html: '<div class="custom-pin ' + (isSelected ? 'selected' : '') + '" id="pin-' + p.id + '">' + p.order + '</div>',
              iconSize: [32, 32],
              iconAnchor: [16, 16]
            });

            const marker = L.marker([p.lat, p.lng], { icon: icon }).addTo(map);
            marker.on('click', () => {
              selectMarker(p.id);
              if (window.ReactNativeWebView) {
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'SELECT_PIN', placeId: p.id }));
              }
            });

            markers[p.id] = marker;
            const lastCoord = latLngs[latLngs.length - 1];
            if (!lastCoord || Math.abs(lastCoord[0] - p.lat) > 0.00001 || Math.abs(lastCoord[1] - p.lng) > 0.00001) {
              latLngs.push([p.lat, p.lng]);
            }
          });

          // Draw dashed polyline connecting points
          if (latLngs.length > 1) {
            L.polyline(latLngs, {
              color: '#0058A8',
              weight: 3,
              dashArray: '6, 8',
              opacity: 0.75
            }).addTo(map);
          }

          // Auto fit bounds
          if (latLngs.length > 0) {
            map.fitBounds(latLngs, {
              padding: [50, 50],
              maxZoom: 16
            });
          }

          function selectMarker(id) {
            selectedId = id;
            places.forEach((p) => {
              const el = document.getElementById('pin-' + p.id);
              if (el) {
                if (p.id === id) {
                  el.classList.add('selected');
                } else {
                  el.classList.remove('selected');
                }
              }
            });
          }

          // Listen for messages from React Native if needed
          window.addEventListener('message', (event) => {
            try {
              const data = JSON.parse(event.data);
              if (data.type === 'FOCUS_PIN') {
                selectMarker(data.placeId);
                const marker = markers[data.placeId];
                if (marker) {
                  map.panTo(marker.getLatLng(), { animate: true });
                }
              }
            } catch (e) {}
          });
        </script>
      </body>
      </html>
    `;
  }, [validPlaces, selectedPlaceId]);

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'SELECT_PIN' && typeof data.placeId === 'number') {
        setSelectedPlaceId(data.placeId);
      }
    } catch {
      // silent
    }
  };

  // If no places have coordinates in this day
  if (validPlaces.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <Ionicons name="map-outline" size={42} color={themeColor('#94A3B8')} />
        </View>
        <Text style={styles.emptyTitle}>Chưa thể hiển thị bản đồ</Text>
        <Text style={styles.emptySubtitle}>
          {places.length === 0
            ? 'Ngày này chưa có địa điểm nào trong lịch trình.'
            : 'Các địa điểm trong ngày này chưa có dữ liệu toạ độ GPS. Bạn vẫn có thể xem chi tiết trong tab Lịch trình.'}
        </Text>
        <Pressable style={styles.emptyActionBtn} onPress={onSwitchToTimeline}>
          <Ionicons name="list" size={16} color={themeColor('#FFFFFF')} />
          <Text style={styles.emptyActionText}>Xem danh sách Lịch trình</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Missing coordinates banner notice */}
      {missingCoordsCount > 0 && (
        <View style={styles.noticeBanner}>
          <Ionicons name="information-circle-outline" size={16} color={themeColor('#B45309')} />
          <Text style={styles.noticeText}>
            Có {missingCoordsCount} địa điểm chưa có toạ độ (vẫn xem được trong Lịch trình)
          </Text>
        </View>
      )}

      {/* Map View Area */}
      <View style={styles.mapWrap}>
        <WebView
          key={`map-day-${dayNumber}-${validPlaces.length}`}
          originWhitelist={['*']}
          source={{ html: leafletHtml }}
          onMessage={handleMessage}
          style={styles.webview}
          scrollEnabled={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          renderLoading={() => (
            <View style={styles.mapLoading}>
              <ActivityIndicator size="large" color={themeColor(Colors.blue600)} />
              <Text style={styles.mapLoadingText}>Đang tải bản đồ...</Text>
            </View>
          )}
        />
      </View>

      {/* Floating Bottom Card: Selected Place Info & Directions */}
      {selectedPlace && (
        <View style={styles.bottomCard}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.orderBadge}>
              <Text style={styles.orderBadgeText}>Điểm {selectedPlace.order}</Text>
            </View>
            <View style={styles.timeBadge}>
              <Ionicons name="time-outline" size={13} color={themeColor('#64748B')} />
              <Text style={styles.timeBadgeText}>{selectedPlace.timeStr}</Text>
            </View>
          </View>

          <View style={styles.placeInfoRow}>
            {selectedPlace.photoUrl ? (
              <Image source={{ uri: selectedPlace.photoUrl }} style={styles.placeThumb} />
            ) : (
              <View style={[styles.placeThumb, styles.placeThumbFallback]}>
                <Ionicons name="location" size={24} color={themeColor('#0058A8')} />
              </View>
            )}

            <View style={styles.placeTextWrap}>
              <Text style={styles.placeName} numberOfLines={1}>
                {selectedPlace.name}
              </Text>
              {selectedPlace.address ? (
                <Text style={styles.placeAddress} numberOfLines={2}>
                  {selectedPlace.address}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <Pressable
              style={styles.directionBtn}
              onPress={() =>
                openGoogleMapsDirections(selectedPlace.lat, selectedPlace.lng, selectedPlace.name)
              }
            >
              <Ionicons name="navigate-circle" size={20} color={themeColor('#FFFFFF')} />
              <Text style={styles.directionBtnText}>Chỉ đường Google Maps</Text>
            </Pressable>

            <Pressable
              style={styles.detailBtn}
              onPress={() => onOpenPlaceDetail(selectedPlace.place)}
            >
              <Ionicons name="eye-outline" size={17} color={themeColor('#0058A8')} />
              <Text style={styles.detailBtnText}>Chi tiết</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    height: 520,
    width: '100%',
    position: 'relative',
    backgroundColor: '#F8FAFC',
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
    ...Shadow.card,
  },
  mapWrap: {
    flex: 1,
    width: '100%',
  },
  webview: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  mapLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    zIndex: 10,
  },
  mapLoadingText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  noticeBanner: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    zIndex: 20,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    ...Shadow.card,
  },
  noticeText: {
    fontSize: 11,
    color: '#92400E',
    fontWeight: '600',
    flex: 1,
  },
  bottomCard: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    zIndex: 25,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: Spacing.sm,
    ...Shadow.card,
    elevation: 8,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderBadge: {
    backgroundColor: '#0058A8',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  orderBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
  },
  timeBadgeText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  placeInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  placeThumb: {
    width: 52,
    height: 52,
    borderRadius: BorderRadius.md,
    backgroundColor: '#E2E8F0',
  },
  placeThumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
  },
  placeTextWrap: {
    flex: 1,
    gap: 2,
  },
  placeName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  placeAddress: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  directionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0058A8',
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  directionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  detailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  detailBtnText: {
    color: '#0058A8',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyContainer: {
    padding: Spacing.xl,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: '#334155',
  },
  emptySubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: Spacing.lg,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0058A8',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
  },
  emptyActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
