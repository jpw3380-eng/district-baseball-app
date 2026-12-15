import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const GOOGLE_SHEET_BASE =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTaPH-bLYPTAjNOpGgOdwmE8jqvJNr_6BXmu21Jb_Dua5-hyoq_y98wk9DMxW4skLuQMiqFWSMivg4G/pub';

const LEAGUE_SCHEDULE_URLS: Record<string, string> = {
  'Anaheim Hills Little League':
    `${GOOGLE_SHEET_BASE}?gid=0&single=true&output=csv`,

  'Memorial Park Little League':
    `${GOOGLE_SHEET_BASE}?gid=1400971475&single=true&output=csv`,

  'North East Santa Ana Little League':
    `${GOOGLE_SHEET_BASE}?gid=1664904684&single=true&output=csv`,

  'North Sunrise Little League':
    `${GOOGLE_SHEET_BASE}?gid=573023989&single=true&output=csv`,

  'Orange Little League':
    `${GOOGLE_SHEET_BASE}?gid=384023617&single=true&output=csv`,

  'Santiago Little League':
    `${GOOGLE_SHEET_BASE}?gid=1488190812&single=true&output=csv`,

  'South Sunrise Little League':
    `${GOOGLE_SHEET_BASE}?gid=1759850451&single=true&output=csv`,

  'Tustin Eastern Little League':
    `${GOOGLE_SHEET_BASE}?gid=805479841&single=true&output=csv`,

  'Tustin Western Little League':
    `${GOOGLE_SHEET_BASE}?gid=1468114629&single=true&output=csv`,

  'Villa Park Little League':
    `${GOOGLE_SHEET_BASE}?gid=813982111&single=true&output=csv`,
};

type Game = {
  date: string;
  time: string;
  division: string;
  away: string;
  home: string;
  field: string;
  awayScore?: string;
  homeScore?: string;
  status?: string;
};

export default function TeamScheduleScreen() {
  const { name, team, division } = useLocalSearchParams<{
    name: string;
    team: string;
    division: string;
  }>();

  const router = useRouter();

  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSchedule = async () => {
      setLoading(true);
      setGames([]);

      const scheduleUrl = name
        ? LEAGUE_SCHEDULE_URLS[name]
        : undefined;

      if (!scheduleUrl) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(scheduleUrl);

        if (!response.ok) {
          throw new Error(
            `Schedule request failed: ${response.status}`
          );
        }

        const csvText = await response.text();

        const rows = csvText.trim().split('\n').slice(1);

        const parsedGames = rows
          .map((row) => {
            const columns = row.split(',');

            return {
              date:
                columns[0]?.trim().replace(/^"|"$/g, '') || '',
              time:
                columns[1]?.trim().replace(/^"|"$/g, '') || '',
              division:
                columns[2]?.trim().replace(/^"|"$/g, '') || '',
              away:
                columns[4]?.trim().replace(/^"|"$/g, '') || '',
              home:
                columns[3]?.trim().replace(/^"|"$/g, '') || '',
              field:
                columns[5]?.trim().replace(/^"|"$/g, '') || '',
              awayScore:
                columns[6]?.trim().replace(/^"|"$/g, '') || '',
              homeScore:
                columns[7]?.trim().replace(/^"|"$/g, '') || '',
              status:
                columns[8]?.trim().replace(/^"|"$/g, '') || '',
            };
          })
          .filter(
            (game) =>
              game.date &&
              game.away &&
              game.home &&
              game.division === division &&
              (game.away === team || game.home === team)
          );

        setGames(parsedGames);
      } catch (error) {
        console.log('Team schedule load error:', error);
      } finally {
        setLoading(false);
      }
    };

    loadSchedule();
  }, [name, team, division]);

  return (
    <ScrollView style={styles.container}>
      <TouchableOpacity
        onPress={() =>
          router.push({
            pathname: '/resources',
            params: { name },
          })
        }
      >
        <Text style={styles.backButton}>← Back</Text>
      </TouchableOpacity>

      <Text style={styles.title}>
        {division} {team}
      </Text>

      <Text style={styles.subtitle}>Team Schedule</Text>

      {loading ? (
        <View style={styles.card}>
          <Text>Loading schedule...</Text>
        </View>
      ) : games.length > 0 ? (
        games.map((game, index) => (
          <View key={index} style={styles.card}>
            <Text style={styles.division}>
              {game.division}
            </Text>

            {game.status === 'Final' ? (
              <Text style={styles.score}>
                {game.away} {game.awayScore} -{' '}
                {game.homeScore} {game.home}
              </Text>
            ) : (
              <Text style={styles.matchup}>
                {game.away} @ {game.home}
              </Text>
            )}

            <Text style={styles.details}>
              {game.date} • {game.time}
            </Text>

            <Text style={styles.field}>
              {game.field}
            </Text>
          </View>
        ))
      ) : (
        <View style={styles.card}>
          <Text>No games found for this team.</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#ffffff',
  },
  backButton: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 14,
    color: '#0a2a66',
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 18,
  },
  card: {
    backgroundColor: '#f2f2f2',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  division: {
    fontWeight: 'bold',
    color: '#0a2a66',
    marginBottom: 4,
  },
  matchup: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  score: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  details: {
    marginTop: 6,
    color: '#555',
  },
  field: {
    marginTop: 4,
    color: '#777',
  },
});
