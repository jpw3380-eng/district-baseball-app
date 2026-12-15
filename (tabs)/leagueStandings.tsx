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
  division: string;
  away: string;
  home: string;
  awayScore: string;
  homeScore: string;
  status: string;
  gameType: string;
};

type Standing = {
  team: string;
  wins: number;
  losses: number;
  ties: number;
  runsFor: number;
  runsAgainst: number;
};

export default function LeagueStandingsScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const router = useRouter();

  const [standings, setStandings] = useState<
    Record<string, Standing[]>
  >({});

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadStandings = async () => {
      setLoading(true);
      setStandings({});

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
            `Standings request failed: ${response.status}`
          );
        }

        const csvText = await response.text();
        const rows = csvText.trim().split('\n').slice(1);

        const clean = (value?: string) =>
          value?.trim().replace(/^"|"$/g, '') || '';

        const games: Game[] = rows.map((row) => {
          const columns = row.split(',');

          return {
            division: clean(columns[2]),
            away: clean(columns[4]),
            home: clean(columns[3]),
            awayScore: clean(columns[6]),
            homeScore: clean(columns[7]),
            status: clean(columns[8]),
            gameType: clean(columns[9]),
          };
        });

        const finalGames = games.filter(
          (game) =>
            game.division &&
            game.status.toLowerCase() === 'final' &&
            game.gameType.toLowerCase() === 'regular season' &&
            game.away &&
            game.home &&
            game.away !== game.home &&
            game.awayScore !== '' &&
            game.homeScore !== '' &&
            Number.isInteger(Number(game.awayScore)) &&
            Number.isInteger(Number(game.homeScore)) &&
            Number(game.awayScore) >= 0 &&
            Number(game.homeScore) >= 0
        );

        const standingsByDivision: Record<
          string,
          Record<string, Standing>
        > = {};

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

        finalGames.forEach((game) => {
          const division = game.division;
          const awayScore = Number(game.awayScore);
          const homeScore = Number(game.homeScore);

          // Exclude known interleague opponents
          // and playoff placeholder teams.
          if (
            !isValidTeam(game.away) ||
            !isValidTeam(game.home)
          ) {
            return;
          }

          if (!standingsByDivision[division]) {
            standingsByDivision[division] = {};
          }

          const addTeamIfNeeded = (teamName: string) => {
            if (!standingsByDivision[division][teamName]) {
              standingsByDivision[division][teamName] = {
                team: teamName,
                wins: 0,
                losses: 0,
                ties: 0,
                runsFor: 0,
                runsAgainst: 0,
              };
            }
          };

          addTeamIfNeeded(game.away);
          addTeamIfNeeded(game.home);

          const awayTeam =
            standingsByDivision[division][game.away];

          const homeTeam =
            standingsByDivision[division][game.home];

          awayTeam.runsFor += awayScore;
          awayTeam.runsAgainst += homeScore;

          homeTeam.runsFor += homeScore;
          homeTeam.runsAgainst += awayScore;

          if (awayScore > homeScore) {
            awayTeam.wins += 1;
            homeTeam.losses += 1;
          } else if (homeScore > awayScore) {
            homeTeam.wins += 1;
            awayTeam.losses += 1;
          } else {
            awayTeam.ties += 1;
            homeTeam.ties += 1;
          }
        });

        const sortedStandings: Record<string, Standing[]> = {};

        Object.keys(standingsByDivision).forEach((division) => {
          sortedStandings[division] = Object.values(
            standingsByDivision[division]
          ).sort((a, b) => {
            const gamesA =
              a.wins + a.losses + a.ties;

            const gamesB =
              b.wins + b.losses + b.ties;

            const winPctA =
              gamesA === 0
                ? 0
                : (a.wins + a.ties * 0.5) / gamesA;

            const winPctB =
              gamesB === 0
                ? 0
                : (b.wins + b.ties * 0.5) / gamesB;

            if (winPctB !== winPctA) {
              return winPctB - winPctA;
            }

            const diffA = a.runsFor - a.runsAgainst;
            const diffB = b.runsFor - b.runsAgainst;

            if (diffB !== diffA) {
              return diffB - diffA;
            }

            return a.team.localeCompare(b.team, undefined, {
              numeric: true,
            });
          });
        });

        setStandings(sortedStandings);
      } catch (error) {
        console.log('Standings error:', error);
      } finally {
        setLoading(false);
      }
    };

    loadStandings();
  }, [name]);

  return (
    <ScrollView style={styles.container}>
      <TouchableOpacity
        onPress={() =>
          router.push({
            pathname: '/league',
            params: { name },
          })
        }
      >
        <Text style={styles.backButton}>← Back</Text>
      </TouchableOpacity>

      <Text style={styles.title}>
        {name} Standings
      </Text>

      {loading ? (
        <View style={styles.card}>
          <Text>Loading standings...</Text>
        </View>
      ) : Object.keys(standings).length > 0 ? (
        Object.keys(standings).map((division) => (
          <View key={division}>
            <Text style={styles.divisionTitle}>
              {division}
            </Text>

            {standings[division].map((team) => {
              const diff =
                team.runsFor - team.runsAgainst;

              return (
                <View key={team.team} style={styles.row}>
                  <View>
                    <Text style={styles.team}>
                      {team.team}
                    </Text>

                    <Text style={styles.sub}>
                      RF: {team.runsFor} | RA: {team.runsAgainst} | DIFF: {diff}
                    </Text>
                  </View>

                  <Text style={styles.record}>
                    {team.wins}-{team.losses}
                    {team.ties > 0 ? `-${team.ties}` : ''}
                  </Text>
                </View>
              );
            })}
          </View>
        ))
      ) : (
        <View style={styles.card}>
          <Text>No regular season final scores yet</Text>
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
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  divisionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 18,
    marginBottom: 8,
    color: '#0a2a66',
  },
  card: {
    backgroundColor: '#f2f2f2',
    padding: 16,
    borderRadius: 12,
  },
  row: {
    backgroundColor: '#f2f2f2',
    padding: 14,
    borderRadius: 10,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  team: {
    fontWeight: 'bold',
  },
  sub: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  record: {
    fontWeight: 'bold',
  },
});
