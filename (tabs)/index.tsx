
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import {
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  AppState,
} from 'react-native';

const ANNOUNCEMENTS_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTldb_YdOdt9VxKl96n2qS9N0xnFPF8VwBYPUrsGGnNituw1xtYQ4SbSsGPFkmmvFsUHuhkK5LdD5XT/pub?gid=1003184179&single=true&output=csv';

const UPCOMING_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTldb_YdOdt9VxKl96n2qS9N0xnFPF8VwBYPUrsGGnNituw1xtYQ4SbSsGPFkmmvFsUHuhkK5LdD5XT/pub?gid=154225636&single=true&output=csv';

const BANNERS_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTldb_YdOdt9VxKl96n2qS9N0xnFPF8VwBYPUrsGGnNituw1xtYQ4SbSsGPFkmmvFsUHuhkK5LdD5XT/pub?gid=1343224055&single=true&output=csv';

const PUSH_TOKEN_URL =
  'https://script.google.com/macros/s/AKfycbyh3Fym0_8NNEwxofPuMno_gFqvEBFQ_GySTqwWK8A5GJlppdBjpwPWwGNtW56iGWg1/exec';

type UpcomingItem = {
  title: string;
  subtitle: string;
  route: string;
  showOnHome: boolean;
};

type BannerItem = {
  title: string;
  imageUrl: string;
  linkUrl: string;
  expirationDate: string;
};

function parseCSV(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];

    if (char === '"') {
      if (quoted && csv[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      row.push(field.trim());
      field = '';
    } else if (char === '\n' && !quoted) {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }

  if (field.length || row.length) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
}

function isBannerCurrent(expirationDate: string) {
  if (!expirationDate) return true;

  let normalized = expirationDate.trim();

  const usDate = normalized.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
  );

  if (usDate) {
    normalized =
      `${usDate[3]}-${usDate[1].padStart(2, '0')}-${usDate[2].padStart(2, '0')}`;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return false;
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  const today = `${year}-${month}-${day}`;

  return today <= normalized;
}

async function savePushTokenToSheet(token: string) {
  try {
    await fetch(PUSH_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        token,
        device: Device.deviceName || Device.modelName || 'Unknown Device',
      }),
    });

    console.log('Push token saved to sheet.');
  } catch (error) {
    console.log('Push token save error:', error);
  }
}

async function registerForPushNotificationsAsync() {
  if (!Device.isDevice) {
    console.log('Push notifications require a physical device.');
    return;
  }

  const { status: existingStatus } =
    await Notifications.getPermissionsAsync();

  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } =
      await Notifications.requestPermissionsAsync();

    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Push notification permission was not granted.');
    return;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) {
    console.log('No EAS project ID found for push notifications.');
    return;
  }

  const token = (
    await Notifications.getExpoPushTokenAsync({
      projectId,
    })
  ).data;

  console.log('EXPO PUSH TOKEN:', token);

  await savePushTokenToSheet(token);

  return token;
}

export default function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();

  const [announcements, setAnnouncements] = useState<string[]>([]);
  const [upcomingItems, setUpcomingItems] = useState<UpcomingItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [activeBanner, setActiveBanner] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const bannerScrollRef = useRef<ScrollView>(null);
  const bannerWidth = Math.min(Math.max(width - 40, 1), 650);
  const bannerHeight = bannerWidth * 0.85;

  const loadAnnouncements = async () => {
    try {
      const response = await fetch(`${ANNOUNCEMENTS_URL}&t=${Date.now()}`);
      const csvText = await response.text();

      const rows = csvText.trim().split('\n').slice(1);

      const parsed = rows
        .map((row) => row.split(',')[0]?.trim())
        .filter(Boolean);

      setAnnouncements(parsed);
    } catch (error) {
      console.log('Announcements load error:', error);
    }
  };

  const loadUpcoming = async () => {
    try {
      const response = await fetch(`${UPCOMING_URL}&t=${Date.now()}`);
      const csvText = await response.text();

      const rows = csvText.trim().split('\n').slice(1);

      const parsed = rows
        .map((row) => {
          const columns = row.split(',');

          return {
            title: columns[0]?.trim() || '',
            subtitle: columns[1]?.trim() || '',
            route: columns[2]?.trim() || '/events',
            showOnHome: columns[3]?.trim()?.toLowerCase() === 'yes',
          };
        })
        .filter((item) => item.title && item.showOnHome);

      setUpcomingItems(parsed);
    } catch (error) {
      console.log('Upcoming load error:', error);
    }
  };

  const loadBanners = async () => {
    try {
      const response = await fetch(`${BANNERS_URL}&t=${Date.now()}`);

      if (!response.ok) {
        throw new Error('Unable to load banners');
      }

      const csvText = await response.text();
      const rows = parseCSV(csvText).slice(1);

      const parsed = rows
        .filter((row) => {
          const active = (row[0] || '').toLowerCase();
          return active === 'true' || active === 'yes';
        })
        .map((row) => ({
          title: row[1] || '',
          imageUrl: row[2] || '',
          linkUrl: row[3] || '',
          expirationDate: row[4] || '',
        }))
        .filter(
          (banner) =>
            banner.imageUrl.startsWith('https://') &&
            isBannerCurrent(banner.expirationDate)
        );

      setBanners((previous) =>
        JSON.stringify(previous) === JSON.stringify(parsed)
          ? previous
          : parsed
      );
    } catch (error) {
      console.log('Banners load error:', error);

      setBanners((previous) =>
        previous.filter((banner) =>
          isBannerCurrent(banner.expirationDate)
        )
      );
    }
  };

  const loadHomeData = async () => {
    await Promise.all([
      loadAnnouncements(),
      loadUpcoming(),
      loadBanners(),
    ]);
  };

  const onRefresh = async () => {
    setRefreshing(true);

    try {
      await loadHomeData();
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadHomeData();

    registerForPushNotificationsAsync().catch((error) =>
      console.log('Push notification registration error:', error)
    );

    const subscription = AppState.addEventListener(
      'change',
      (state) => {
        if (state === 'active') {
          loadBanners();
        }
      }
    );

    const refreshTimer = setInterval(() => {
      loadBanners();
    }, 60000);

    return () => {
      subscription.remove();
      clearInterval(refreshTimer);
    };
  }, []);

  useEffect(() => {
    setActiveBanner(0);
    setIsSwiping(false);

    bannerScrollRef.current?.scrollTo({
      x: 0,
      animated: false,
    });
  }, [banners, bannerWidth]);

  useEffect(() => {
    if (banners.length <= 1 || isSwiping) return;

    const timer = setTimeout(() => {
      const nextBanner = (activeBanner + 1) % banners.length;

      bannerScrollRef.current?.scrollTo({
        x: nextBanner * bannerWidth,
        animated: true,
      });

      setActiveBanner(nextBanner);
    }, 5000);

    return () => clearTimeout(timer);
  }, [activeBanner, banners.length, bannerWidth, isSwiping]);

  const openBannerLink = async (url: string) => {
    if (!url.startsWith('https://')) return;

    try {
      await Linking.openURL(url);
    } catch (error) {
      console.log('Banner link error:', error);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Image
        source={require('../assets/district_logo.jpg')}
        style={styles.logo}
        resizeMode="contain"
      />

      <Text style={styles.title}>District 30 Little League</Text>

      <Text style={styles.subtitle}>Welcome to the official district app</Text>

      <TouchableOpacity
        style={styles.websiteButton}
        onPress={() =>
          Linking.openURL(
            'https://tshq.bluesombrero.com/Default.aspx?tabid=1515770'
          )
        }
      >
        <Text style={styles.websiteButtonText}>🌐 Visit District 30 Website</Text>
      </TouchableOpacity>

      {banners.length > 0 && (
        <View
          style={[
            styles.bannerSection,
            { width: bannerWidth },
          ]}
        >
          <ScrollView
            ref={bannerScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEnabled={banners.length > 1}
            onScrollBeginDrag={() => setIsSwiping(true)}
            onScrollEndDrag={() => setIsSwiping(false)}
            onMomentumScrollBegin={() => setIsSwiping(true)}
            onMomentumScrollEnd={(event) => {
              const index = Math.round(
                event.nativeEvent.contentOffset.x / bannerWidth
              );

              setActiveBanner(
                Math.max(0, Math.min(index, banners.length - 1))
              );

              setIsSwiping(false);
            }}
            style={{ width: bannerWidth }}
          >
            {banners.map((banner, index) => (
              <TouchableOpacity
                key={`${banner.imageUrl}-${index}`}
                activeOpacity={0.9}
                accessibilityRole="button"
                accessibilityLabel={`${banner.title}. Tap to register`}
                onPress={() => openBannerLink(banner.linkUrl)}
                style={{ width: bannerWidth }}
              >
                <Image
                  source={{ uri: banner.imageUrl }}
                  style={[
                    styles.bannerImage,
                    {
                      width: bannerWidth,
                      height: bannerHeight,
                    },
                  ]}
                  resizeMode="contain"
                />

                <View style={styles.bannerLinkButton}>
                  <Text style={styles.bannerLinkText}>
                    TAP HERE TO REGISTER ›
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {banners.length > 1 && (
            <View style={styles.bannerDots}>
              {banners.map((banner, index) => (
                <TouchableOpacity
                  key={`dot-${index}`}
                  accessibilityLabel={`Show ${banner.title}`}
                  hitSlop={8}
                  onPress={() => {
                    setActiveBanner(index);

                    bannerScrollRef.current?.scrollTo({
                      x: index * bannerWidth,
                      animated: true,
                    });
                  }}
                  style={[
                    styles.bannerDot,
                    index === activeBanner &&
                      styles.bannerDotActive,
                  ]}
                />
              ))}
            </View>
          )}
        </View>
      )}

      <ScrollView style={styles.card}>
        <Text style={styles.cardTitle}>📣 Announcements</Text>

        {announcements.length > 0 ? (
          announcements.map((announcement, index) => (
            <Text key={index} style={styles.eventItem}>
              • {announcement}
            </Text>
          ))
        ) : (
          <Text style={styles.eventItem}>No announcements yet</Text>
        )}
      </ScrollView>

      <ScrollView style={styles.card}>
        <Text style={styles.cardTitle}>📅 Events</Text>

        {upcomingItems.length > 0 ? (
          upcomingItems.map((item, index) => (
            <TouchableOpacity
              key={`${item.title}-${index}`}
              style={styles.upcomingButton}
              onPress={() => router.push(item.route as any)}
            >
              <Text style={styles.upcomingTitle}>{item.title}</Text>
              <Text style={styles.upcomingSubtitle}>{item.subtitle}</Text>
            </TouchableOpacity>
          ))
        ) : (
          <Text style={styles.eventItem}>No events yet</Text>
        )}
      </ScrollView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#000000',
  },
  logo: {
    width: 180,
    height: 180,
    alignSelf: 'center',
    marginTop: 30,
    marginBottom: 10,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
    color: '#ffffff',
  },
  subtitle: {
    fontSize: 16,
    marginBottom: 14,
    textAlign: 'center',
    color: '#d1d5db',
  },
  websiteButton: {
    backgroundColor: '#0a2a66',
    padding: 12,
    borderRadius: 10,
    marginBottom: 20,
    alignItems: 'center',
  },
  websiteButtonText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  bannerSection: {
    alignSelf: 'center',
    backgroundColor: '#111827',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 20,
  },
  bannerImage: {
    backgroundColor: '#000000',
  },
  bannerLinkButton: {
    backgroundColor: '#0a2a66',
    paddingVertical: 12,
    alignItems: 'center',
  },
  bannerLinkText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15,
    letterSpacing: 0.5,
  },
  bannerDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
  },
  bannerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#6b7280',
    marginHorizontal: 5,
  },
  bannerDotActive: {
    width: 20,
    backgroundColor: '#ffffff',
  },
  card: {
    backgroundColor: '#111827',
    padding: 15,
    borderRadius: 12,
    marginBottom: 15,
  },
  cardTitle: {
    fontWeight: 'bold',
    color: '#ffffff',
    fontSize: 18,
    marginBottom: 8,
  },
  eventItem: {
    color: '#ffffff',
    marginTop: 6,
    fontSize: 15,
  },
  upcomingButton: {
    backgroundColor: '#1f2937',
    padding: 12,
    borderRadius: 10,
    marginTop: 10,
  },
  upcomingTitle: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  upcomingSubtitle: {
    color: '#d1d5db',
    marginTop: 4,
    fontSize: 14,
  },
});
