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

type TeamItem = {
  division: string;
  team: string;
  label: string;
};

export default function TeamsListScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const router = useRouter();

  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadTeams = async () => {
      setLoading(true);
      setTeams([]);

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

        const allTeams: TeamItem[] = [];

        const clean = (value?: string) =>
          value?.trim().replace(/^"|"$/g, '') || '';

        const isValidTeam = (team: string) => {
          if (!team || team.startsWith('#')) {
            return false;
          }

          if (
            name === 'Villa Park Little League' &&
            (
              team.startsWith('AH') ||
              team.startsWith('NS')
            )
          ) {
            return false;
          }

          return true;
        };

        rows.forEach((row) => {
          const columns = row.split(',');

          const division = clean(columns[2]);
          const home = clean(columns[3]);
          const away = clean(columns[4]);
          const gameType = clean(columns[9]);

          // Skip playoff games
          if (gameType.toLowerCase() === 'playoff') return;

          if (!division) return;

          // Add eligible away team
          if (isValidTeam(away)) {
            allTeams.push({
              division,
              team: away,
              label: `${division} ${away}`,
            });
          }

          // Add eligible home team
          if (isValidTeam(home)) {
            allTeams.push({
              division,
              team: home,
              label: `${division} ${home}`,
            });
          }
        });

        const uniqueTeams = Array.from(
          new Map(
            allTeams.map((team) => [
              `${team.division}-${team.team}`,
              team,
            ])
          ).values()
        ).sort((a, b) =>
          a.label.localeCompare(b.label, undefined, {
            numeric: true,
          })
        );

        setTeams(uniqueTeams);
      } catch (error) {
        console.log('Teams load error:', error);
      } finally {
        setLoading(false);
      }
    };

    loadTeams();
  }, [name]);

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

      <Text style={styles.title}>Teams</Text>

      {loading ? (
        <View style={styles.card}>
          <Text>Loading teams...</Text>
        </View>
      ) : teams.length > 0 ? (
        teams.map((team) => (
          <TouchableOpacity
            key={team.label}
            style={styles.card}
            onPress={() =>
              router.push({
                pathname: '/teamSchedule',
                params: {
                  name,
                  team: team.team,
                  division: team.division,
                },
              })
            }
          >
            <Text style={styles.teamName}>
              {team.label}
            </Text>

            <Text style={styles.openText}>
              Tap to view schedule
            </Text>
          </TouchableOpacity>
        ))
      ) : (
        <View style={styles.card}>
          <Text>Teams coming soon</Text>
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
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#f2f2f2',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  teamName: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  openText: {
    marginTop: 8,
    color: '#0a2a66',
    fontWeight: 'bold',
  },
});
