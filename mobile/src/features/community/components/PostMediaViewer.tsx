import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, { useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet, ScrollView, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';

interface MediaItem {
  id?: number;
  url: string;
  mediaType?: 'IMAGE' | 'VIDEO';
  thumbnailUrl?: string | null;
  orderIndex?: number;
}

interface PostMediaViewerProps {
  media?: MediaItem[];
  coverImage?: string | null;
  experienceRating?: number | null;
}

// Subcomponent hiển thị 1 video (muted mặc định)
const PostVideoItem: React.FC<{ uri: string }> = ({ uri }) => {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const [isMuted, setIsMuted] = useState(true);

  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
  });

  return (
    <View style={styles.videoWrapper}>
      <VideoView
        player={player}
        style={styles.videoPlayer}
        nativeControls={true}
        contentFit="cover"
      />
      <Pressable
        style={styles.muteBtn}
        onPress={() => {
          const next = !isMuted;
          setIsMuted(next);
          // expo-video exposes mutable native player properties for playback controls.
          // eslint-disable-next-line react-hooks/immutability
          player.muted = next;
        }}
        hitSlop={8}
      >
        <Ionicons
          name={isMuted ? 'volume-mute' : 'volume-high'}
          size={16}
          color={themeColor('#FFFFFF')}
        />
      </Pressable>
    </View>
  );
};

export const PostMediaViewer: React.FC<PostMediaViewerProps> = ({
  media,
  coverImage,
  experienceRating,
}) => {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const [containerWidth, setContainerWidth] = useState(0);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);

  const hasMedia = media && media.length > 0;

  return (
    <View
      style={styles.container}
      onLayout={(event) => setContainerWidth(event.nativeEvent.layout.width)}
    >
      {/* 1. Điểm trải nghiệm (Experience Rating) */}
      {experienceRating != null && experienceRating > 0 && (
        <View style={styles.ratingBadge}>
          <Ionicons name="star" size={14} color={themeColor('#F59E0B')} />
          <Text style={styles.ratingText}>{experienceRating}.0/5 Trải nghiệm</Text>
        </View>
      )}

      {/* 2. Media Album / Video */}
      {hasMedia ? (
        <ScrollView
          horizontal
          pagingEnabled={media.length === 1}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.mediaScrollContent}
        >
          {media.map((item, index) => {
            const isVideo = item.mediaType === 'VIDEO';
            return (
              <View
                key={item.id ?? index}
                style={[
                  styles.mediaItemContainer,
                  { width: media.length === 1 ? containerWidth : containerWidth * 0.85 },
                ]}
              >
                {isVideo ? (
                  <PostVideoItem uri={item.url} />
                ) : (
                  <Pressable onPress={() => setFullscreenImage(item.url)}>
                    <Image
                      source={{ uri: item.url }}
                      style={styles.mediaImage}
                      resizeMode="cover"
                    />
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>
      ) : coverImage ? (
        // Tương thích ngược: hiển thị ảnh coverImage bài cũ
        <Pressable onPress={() => setFullscreenImage(coverImage)}>
          <Image source={{ uri: coverImage }} style={styles.coverImageSingle} resizeMode="cover" />
        </Pressable>
      ) : null}

      {/* Modal xem ảnh phóng to */}
      {fullscreenImage && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setFullscreenImage(null)}
        >
          <View style={styles.fullscreenBackdrop}>
            <Pressable
              style={styles.closeFullscreenBtn}
              onPress={() => setFullscreenImage(null)}
              hitSlop={10}
            >
              <Ionicons name="close" size={28} color={themeColor('#FFFFFF')} />
            </Pressable>
            <Image
              source={{ uri: fullscreenImage }}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
          </View>
        </Modal>
      )}
    </View>
  );
};

const baseStyles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
    marginBottom: 8,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  mediaScrollContent: {
    flexDirection: 'row',
    gap: 10,
  },
  mediaItemContainer: {
    width: '100%',
    height: 220,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  coverImageSingle: {
    width: '100%',
    height: 200,
    borderRadius: 14,
  },
  videoWrapper: {
    width: '100%',
    height: '100%',
    position: 'relative',
    backgroundColor: '#0F172A',
  },
  videoPlayer: {
    width: '100%',
    height: '100%',
  },
  muteBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: 14,
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeFullscreenBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
  },
  fullscreenImage: {
    width: '100%',
    height: '80%',
  },
});
