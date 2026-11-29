import type {
  LeaderboardEntry,
  Participant,
  Question,
  QuestionEvaluation,
} from '../types';

export function computeLeaderboard(
  participants: Participant[],
  questions: Question[],
  evaluations: QuestionEvaluation[]
): { leaderboard: LeaderboardEntry[]; weakTopics: string[] } {
  const questionTopicMap = new Map<string, string>();
  for (const q of questions) {
    questionTopicMap.set(q.questionId, q.topic);
  }

  const weakTopicCounts = new Map<string, number>();

  const entries: LeaderboardEntry[] = participants.map((p) => {
    let totalMarks = 0;
    let maxPossibleMarks = 0;
    let questionsAttempted = 0;
    let correctAnswers = 0;
    let incorrectAnswers = 0;
    let bestScore = 0;
    const participantWeakTopics = new Set<string>();

    for (const ev of evaluations) {
      const res = ev.results.find((r) => r.participantId === p.participantId);
      if (!res) {
        continue;
      }
      questionsAttempted += 1;
      totalMarks += res.score;
      maxPossibleMarks += res.maxScore;
      if (res.score > bestScore) {
        bestScore = res.score;
      }
      const ratio = res.maxScore > 0 ? res.score / res.maxScore : 0;
      if (ratio >= 0.6) {
        correctAnswers += 1;
      } else {
        incorrectAnswers += 1;
        const topic = questionTopicMap.get(ev.questionId);
        if (topic) {
          participantWeakTopics.add(topic);
          weakTopicCounts.set(topic, (weakTopicCounts.get(topic) ?? 0) + 1);
        }
      }
    }

    const averageScore =
      questionsAttempted > 0
        ? Math.round((totalMarks / questionsAttempted) * 10) / 10
        : 0;

    return {
      participantId: p.participantId,
      displayName: p.displayName,
      avatar: p.avatar,
      totalMarks: Math.round(totalMarks * 10) / 10,
      maxPossibleMarks: Math.round(maxPossibleMarks * 10) / 10,
      averageScore,
      questionsAttempted,
      correctAnswers,
      incorrectAnswers,
      bestScore: Math.round(bestScore * 10) / 10,
      weakTopics: Array.from(participantWeakTopics),
      rank: 1,
    };
  });

  entries.sort((a, b) => {
    if (b.totalMarks !== a.totalMarks) {
      return b.totalMarks - a.totalMarks;
    }
    if (b.averageScore !== a.averageScore) {
      return b.averageScore - a.averageScore;
    }
    return a.displayName.localeCompare(b.displayName);
  });

  let currentRank = 1;
  for (let i = 0; i < entries.length; i++) {
    if (i > 0 && entries[i].totalMarks < entries[i - 1].totalMarks) {
      currentRank = i + 1;
    }
    entries[i].rank = currentRank;
  }

  const weakTopics = Array.from(weakTopicCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([topic]) => topic);

  return { leaderboard: entries, weakTopics };
}

