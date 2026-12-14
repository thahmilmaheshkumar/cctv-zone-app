import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
// react-native-webview has no web support, so it is only loaded on Android / iOS.
const WebView = Platform.OS === 'web' ? null : require('react-native-webview').WebView;
import Svg, { Polygon, Rect } from 'react-native-svg';
import { streamUrl } from '../api';
import { theme } from '../config';

/**
 * Live view. The backend pushes an MJPEG stream over ONE connection (no request per frame);
 * a WebView shows it, and the zone / detection boxes are drawn on top.
 *
 * Props: camera (status object from /cameras), width (px), zone (points to draw, defaults to
 * camera.zone), frameWidth (stream width in px), fps, showBoxes, children (overlay on top).
 */
export default function CameraFeed({ camera, width, zone, frameWidth = 480, fps = 10, showBoxes = true, children }) {
  const aspect = camera.aspect || 16 / 9;
  const height = width / aspect;

  const html = useMemo(() => {
    if (!camera.online) return null;
    const url = streamUrl(camera.id, { width: frameWidth, fps });
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}img{width:100%;height:100%;object-fit:fill;display:block}</style>
</head><body><img src="${url}"></body></html>`;
  }, [camera.id, camera.online, frameWidth, fps]);

  const points = zone || camera.zone || [];
  const alarm = camera.person_in_zone;
  const color = alarm ? theme.danger : theme.ok;
  const px = (p) => `${p[0] * width},${p[1] * height}`;

  return (
    <View style={{ width, height, backgroundColor: '#000' }}>
      {html && Platform.OS === 'web' ? (
        <View style={{ width, height }} pointerEvents="none">
          {React.createElement('img', {
            src: streamUrl(camera.id, { width: frameWidth, fps }),
            style: { width, height, objectFit: 'fill', display: 'block' },
          })}
        </View>
      ) : html ? (
        <View style={{ width, height }} pointerEvents="none">
          <WebView
            key={`${camera.id}-${frameWidth}-${fps}`}
            originWhitelist={['*']}
            source={{ html }}
            style={{ width, height, backgroundColor: '#000' }}
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            javaScriptEnabled={false}
            domStorageEnabled={false}
            mixedContentMode="always"
            androidLayerType="hardware"
            setSupportMultipleWindows={false}
          />
        </View>
      ) : (
        <View style={styles.center}>
          <Text style={styles.offline}>Camera offline</Text>
        </View>
      )}

      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        {points.length >= 3 && (
          <Polygon points={points.map(px).join(' ')} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={2} />
        )}
        {showBoxes &&
          (camera.boxes || []).map((b, i) => (
            <Rect
              key={i}
              x={b.box[0] * width}
              y={b.box[1] * height}
              width={(b.box[2] - b.box[0]) * width}
              height={(b.box[3] - b.box[1]) * height}
              stroke={b.inside ? theme.danger : '#facc15'}
              strokeWidth={1.5}
              fill="none"
            />
          ))}
      </Svg>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  offline: { color: theme.muted, fontSize: 12 },
});
