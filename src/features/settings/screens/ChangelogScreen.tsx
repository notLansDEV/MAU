import { router } from "expo-router";
import { ChevronDown, ChevronLeft, GitBranch } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  LayoutAnimation,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";

const GITHUB_REPO = "https://github.com/notLansDEV/MAU";
const GITHUB_RELEASES = `${GITHUB_REPO}/releases`;

type GithubRelease = {
  tag: string;
  name: string;
  date: string;
  body: string;
};

const FALLBACK_RELEASES: GithubRelease[] = [
  {
    tag: "v1.0.0",
    name: "Local-first kusina",
    date: "2026-12-01T00:00:00.000Z",
    body:
      "• Offline-first dish library, pantry, palengke and budget tracking\n" +
      "• Weekly meal plan with 7-day grid\n" +
      "• Custom dish creator with cover photos\n" +
      "• Local SQLite storage — no login required",
  },
];

const isNewArchitecture = Boolean(
  (globalThis as { nativeFabricUIManager?: unknown }).nativeFabricUIManager,
);

if (
  Platform.OS === "android" &&
  !isNewArchitecture &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function formatDateMMDDYYYY(iso: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function ReleaseItem({
  release,
  expanded,
  onToggle,
}: {
  release: GithubRelease;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.releaseCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={({ pressed }) => [styles.releaseHeader, pressed && styles.releaseHeaderPressed]}
      >
        <View style={styles.releaseHeaderLeft}>
          <View style={styles.versionBadge}>
            <GitBranch color={colors.primary} size={14} />
            <Text style={styles.versionText}>{release.tag}</Text>
          </View>
          <Text style={styles.dateText}>{formatDateMMDDYYYY(release.date)}</Text>
        </View>
        <View style={[styles.chevronWrap, expanded && styles.chevronWrapExpanded]}>
          <ChevronDown color={colors.textMuted} size={18} />
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.releaseBodyWrap}>
          {release.name ? <Text style={styles.releaseName}>{release.name}</Text> : null}
          <Text style={styles.releaseBody}>
            {release.body.trim() || "No release notes."}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export default function ChangelogScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();

  const [releases, setReleases] = useState<GithubRelease[]>(FALLBACK_RELEASES);
  const [loading, setLoading] = useState(true);
  const [expandedIndex, setExpandedIndex] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const response = await fetch(
          "https://api.github.com/repos/notLansDEV/MAU/releases?per_page=20",
          { headers: { Accept: "application/vnd.github+json" } },
        );
        if (!response.ok) return;
        const data = (await response.json()) as Record<string, unknown>[];
        if (cancelled || !Array.isArray(data) || data.length === 0) return;
        const mapped: GithubRelease[] = data.map((item) => ({
          tag: String(item.tag_name ?? "release"),
          name: String(item.name ?? ""),
          date: String(item.published_at ?? ""),
          body: String(item.body ?? ""),
        }));
        setReleases(mapped);
        setExpandedIndex(0);
      } catch {
        // Offline — keep fallback.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = (index: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedIndex((prev) => (prev === index ? -1 : index));
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.backButton}
          hitSlop={8}
        >
          <ChevronLeft color={colors.text} size={24} />
        </Pressable>
        <Text style={styles.headerTitle}>Changelog</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 24) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.introCard}>
          <Text style={styles.introTitle}>What&apos;s new in MAU</Text>
          <Text style={styles.introBody}>
            Versions and release notes pulled from GitHub.
          </Text>
          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.loadingText}>Syncing releases…</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.sectionLabel}>Versions</Text>

        <View style={styles.list}>
          {releases.map((release, index) => (
            <ReleaseItem
              key={`${release.tag}-${index}`}
              release={release}
              expanded={expandedIndex === index}
              onToggle={() => toggle(index)}
            />
          ))}
        </View>

        <Pressable
          accessibilityRole="link"
          style={({ pressed }) => [styles.githubButton, pressed && styles.githubButtonPressed]}
          onPress={() => void Linking.openURL(GITHUB_RELEASES)}
        >
          <Text style={styles.githubButtonText}>View all releases on GitHub</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    backButton: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
      marginLeft: -8,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.text,
      letterSpacing: -0.2,
    },
    headerRight: {
      width: 40,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 20,
      gap: 16,
    },
    introCard: {
      backgroundColor: colors.white,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    introTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.text,
    },
    introBody: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.textMuted,
    },
    loadingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 6,
    },
    loadingText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.8,
      marginTop: 4,
      marginLeft: 2,
    },
    list: {
      gap: 10,
    },
    releaseCard: {
      backgroundColor: colors.white,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
    },
    releaseHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 14,
      gap: 12,
    },
    releaseHeaderPressed: {
      opacity: 0.85,
    },
    releaseHeaderLeft: {
      flex: 1,
      gap: 6,
    },
    versionBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    versionText: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.text,
      letterSpacing: -0.2,
    },
    dateText: {
      fontSize: 13,
      color: colors.textMuted,
      fontVariant: ["tabular-nums"],
    },
    chevronWrap: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
    },
    chevronWrapExpanded: {
      transform: [{ rotate: "180deg" }],
    },
    releaseBodyWrap: {
      paddingHorizontal: 16,
      paddingBottom: 16,
      paddingTop: 2,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: 8,
    },
    releaseName: {
      marginTop: 12,
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
    },
    releaseBody: {
      fontSize: 13,
      lineHeight: 20,
      color: colors.textMuted,
    },
    githubButton: {
      marginTop: 4,
      alignSelf: "center",
      paddingVertical: 12,
      paddingHorizontal: 16,
    },
    githubButtonPressed: {
      opacity: 0.7,
    },
    githubButtonText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.primary,
      textDecorationLine: "underline",
    },
  });
}
