import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Polygon, Text as SvgText } from 'react-native-svg';
import CameraFeed from './CameraFeed';
import { clamp, orderPoints } from '../geometry';
import { theme } from '../config';

/**
 * Edit the zone by tapping 4 points on the picture.
 *  - first 4 taps place the corners
 *  - once 4 exist, touching the picture grabs the nearest corner; drag to move it
 */
export default function ZoneEditor({ camera, width, saving, onSave, onCancel }) {
  // Start from a clean slate: the user taps the 4 new corners. "Reset" goes back to the current zone.
  const [points, setPoints] = useState([]);
  const height = width / (camera.aspect || 16 / 9);
  const active = useRef(-1);

  const nearest = (x, y, pts) => {
    let best = -1;
    let bestD = Infinity;
    pts.forEach((p, i) => {
      const d = Math.hypot(p[0] * width - x, p[1] * height - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return { index: best, dist: bestD };
  };

  const norm = (e) => [clamp(e.nativeEvent.locationX / width), clamp(e.nativeEvent.locationY / height)];

  const onGrant = (e) => {
    const p = norm(e);
    setPoints((cur) => {
      if (cur.length < 4) {
        active.current = cur.length;
        return [...cur, p];
      }
      // all 4 placed: grab the nearest corner and move it to the touch point (drag to fine-tune)
      const { index } = nearest(p[0] * width, p[1] * height, cur);
      active.current = index;
      return cur.map((q, i) => (i === index ? p : q));
    });
  };

  const onMove = (e) => {
    const i = active.current;
    if (i < 0) return;
    const p = norm(e);
    setPoints((cur) => cur.map((q, idx) => (idx === i ? p : q)));
  };

  const onRelease = () => {
    active.current = -1;
  };

  const ready = points.length === 4;
  const preview = ready ? orderPoints(points) : points;
  const px = (p) => `${p[0] * width},${p[1] * height}`;

  return (
    <View>
      <CameraFeed camera={camera} width={width} zone={[]} showBoxes={false} frameWidth={720} fps={10}>
        <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          {preview.length >= 3 && (
            <Polygon
              points={preview.map(px).join(' ')}
              fill={theme.accent}
              fillOpacity={0.25}
              stroke={theme.accent}
              strokeWidth={2}
            />
          )}
          {preview.length === 2 && (
            <Polygon points={preview.map(px).join(' ')} fill="none" stroke={theme.accent} strokeWidth={2} />
          )}
          {points.map((p, i) => (
            <React.Fragment key={i}>
              <Circle cx={p[0] * width} cy={p[1] * height} r={11} fill={theme.accent} stroke="#fff" strokeWidth={2} />
              <SvgText x={p[0] * width} y={p[1] * height + 4} fontSize="11" fontWeight="bold" fill="#fff" textAnchor="middle">
                {i + 1}
              </SvgText>
            </React.Fragment>
          ))}
        </Svg>
        {/* Touch layer sits above the drawing so locationX/Y are relative to the picture */}
        <View
          style={StyleSheet.absoluteFill}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={onGrant}
          onResponderMove={onMove}
          onResponderRelease={onRelease}
          onResponderTerminate={onRelease}
        />
      </CameraFeed>

      <Text style={styles.hint}>
        {ready
          ? 'Drag a corner to adjust it, then tap Save.'
          : `Tap point ${points.length + 1} of 4 on the picture.`}
      </Text>

      <View style={styles.row}>
        <TouchableOpacity style={[styles.btn, styles.ghost]} onPress={onCancel} disabled={saving}>
          <Text style={styles.btnText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, styles.ghost]}
          onPress={() => setPoints([])}
          disabled={saving || points.length === 0}
        >
          <Text style={[styles.btnText, points.length === 0 && styles.dim]}>Clear</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, styles.primary, !ready && styles.disabled]}
          onPress={() => onSave(orderPoints(points))}
          disabled={!ready || saving}
        >
          <Text style={styles.btnText}>{saving ? 'Saving…' : 'Save zone'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { color: theme.muted, textAlign: 'center', marginTop: 12, fontSize: 13 },
  row: { flexDirection: 'row', gap: 10, marginTop: 14, paddingHorizontal: 16 },
  btn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center' },
  ghost: { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border },
  primary: { backgroundColor: theme.accent },
  disabled: { opacity: 0.4 },
  dim: { opacity: 0.4 },
  btnText: { color: theme.text, fontWeight: '600' },
});
