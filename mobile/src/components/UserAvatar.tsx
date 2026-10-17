import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, { useEffect, useState } from 'react';
import { Image, ImageStyle, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useAuth } from '@/lib/auth-store';
import { Colors } from '@/lib/theme';

const DEFAULT_AVATAR = require('@/assets/profile/avatar.jpg');

export interface UserAvatarProps {
  userId?: number | null;
  /**
   * Avatar URL to display.
   * If omitted or undefined, automatically retrieves `user.avatarUrl` from AuthContext.
   */
  url?: string | null;
  /**
   * Name of the user used for initials fallback.
   * If omitted or undefined, falls back to `user.fullName` or `user.email`.
   */
  name?: string | null;
  /**
   * Diameter of the circular avatar in pixels. Default is 36.
   */
  size?: number;
  /**
   * Additional style applied to the avatar image or fallback container.
   */
  style?: StyleProp<ImageStyle | ViewStyle>;
  /**
   * Fallback mode when image is missing or fails to load.
   * 'default-image' renders @/assets/profile/avatar.jpg.
   * 'initials' renders a colored circle with user's capitalized first letter (default).
   */
  fallbackMode?: 'default-image' | 'initials';
}

export function UserAvatar({
  userId,
  url,
  name,
  size = 36,
  style,
  fallbackMode = 'initials',
}: UserAvatarProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const { user } = useAuth();
  const [loadFailed, setLoadFailed] = useState(false);

  // Identified current-user avatars follow the updated BE profile immediately.
  // Explicit URLs (including null) belong to the draft/author supplied by the caller.
  const isCurrentUser = userId !== undefined && userId === user?.id;
  const targetUrl = isCurrentUser
    ? user?.avatarUrl
    : url !== undefined
      ? url
      : userId !== undefined
        ? null
        : user?.avatarUrl;
  const targetName = isCurrentUser
    ? user?.fullName
    : name !== undefined
      ? name
      : user?.fullName || user?.email || 'U';

  useEffect(() => {
    setLoadFailed(false);
  }, [targetUrl]);

  const avatarSizeStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  const initial = (targetName || 'U').trim().charAt(0).toUpperCase() || 'U';

  const renderFallback = () => {
    if (fallbackMode === 'initials') {
      return (
        <View
          style={[
            styles.fallbackContainer,
            avatarSizeStyle,
            { backgroundColor: themeColor(Colors.blue500, 'background') },
            style as ViewStyle,
          ]}
        >
          <Text style={[styles.initialText, { fontSize: Math.max(12, Math.floor(size * 0.42)) }]}>
            {initial}
          </Text>
        </View>
      );
    }

    return (
      <Image
        source={DEFAULT_AVATAR}
        style={[avatarSizeStyle, styles.avatarBase, style as ImageStyle]}
        resizeMode="cover"
      />
    );
  };

  if (!targetUrl || loadFailed) {
    return renderFallback();
  }

  return (
    <Image
      source={{ uri: targetUrl }}
      style={[avatarSizeStyle, styles.avatarBase, style as ImageStyle]}
      resizeMode="cover"
      onError={() => {
        setLoadFailed(true);
      }}
    />
  );
}

const baseStyles = StyleSheet.create({
  avatarBase: {
    backgroundColor: '#E2E8F0',
  },
  fallbackContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});

export default UserAvatar;
