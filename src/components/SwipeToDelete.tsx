import { useMemo, type ReactNode } from "react";
import { Animated, PanResponder, StyleSheet, Text, View } from "react-native";

export function SwipeToDelete({
  children,
  onDelete,
  radius = 16,
}: {
  children: ReactNode;
  onDelete: () => void;
  radius?: number;
}) {
  const translateX = useMemo(() => new Animated.Value(0), []);
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: (_, g) => {
          translateX.setValue(g.dx);
        },
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 90) {
            const toValue = g.dx > 0 ? 500 : -500;
            Animated.timing(translateX, {
              toValue,
              duration: 180,
              useNativeDriver: true,
            }).start(() => onDelete());
            return;
          }
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
      }),
    [onDelete, translateX],
  );

  return (
    <View>
      <View style={[styles.deleteBg, { borderRadius: radius }]}>
        <Text style={styles.deleteText}>Delete</Text>
        <Text style={styles.deleteText}>Delete</Text>
      </View>
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  deleteBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#FEE2E2",
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  deleteText: { color: "#DC2626", fontWeight: "700", fontSize: 13 },
});
