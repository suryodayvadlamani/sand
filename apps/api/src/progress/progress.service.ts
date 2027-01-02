import { Inject, Injectable } from '@nestjs/common';
import type { Journey, JourneyEvent, Progress, RoleProgress, TargetRole } from '@sanvad/contracts';
import {
  countedInterviews,
  INTERVIEW_DIMENSIONS,
  milestones,
  readiness,
  topicScores,
  weakTopics,
  type PassedRetest,
} from '@sanvad/domain';
import {
  CoachingRepository,
  passedRetests,
  toCoachingSummary,
  type CoachingRecord,
} from '../coaching/coaching.repository.js';
import { InterviewRepository } from '../interview/interview.repository.js';
import { PreparationRepository } from '../preparation/preparation.repository.js';
import { toFinished, type DatedInterview } from './finished-interview.js';
import { ProgressRepository } from './progress.repository.js';

const MAX_EVENTS = 200;

/** Worked out from what is already stored each time, so it can never disagree with the reports. */
@Injectable()
export class ProgressService {
  constructor(
    @Inject(ProgressRepository) private readonly repository: ProgressRepository,
    @Inject(InterviewRepository) private readonly interviews: InterviewRepository,
    @Inject(CoachingRepository) private readonly coaching: CoachingRepository,
    @Inject(PreparationRepository) private readonly preparation: PreparationRepository,
  ) {}

  async progress(userId: string): Promise<Progress> {
    const [roles, finished, practice] = await Promise.all([
      this.preparation.roles(userId),
      this.finished(userId),
      this.coaching.all(userId),
    ]);
    return {
      roles: roles.map((role) =>
        toRoleProgress(role, forRole(finished, role), passedRetests(practice, role.id)),
      ),
    };
  }

  async journey(userId: string): Promise<Journey> {
    const [joinedAt, roles, finished, practice, tasks, answers] = await Promise.all([
      this.repository.joinedAt(userId),
      this.preparation.roles(userId),
      this.finished(userId),
      this.coaching.all(userId),
      this.repository.doneTasks(userId),
      this.repository.scoredAnswers(userId, MAX_EVENTS + 1),
    ]);
    // Of two events at the same moment the first listed here is shown first.
    const events: JourneyEvent[] = [
      ...roles.flatMap((role) => milestoneEvents(role, forRole(finished, role))),
      ...finished.map(({ id, endedAt, overall, record: { role } }) => ({
        kind: 'interview_done' as const,
        at: endedAt.toISOString(),
        role: { id: role.id, title: role.title },
        interviewId: id,
        overall,
      })),
      ...practice.flatMap(coachingEvent),
      ...answers.map(({ at, ...answer }) => ({
        kind: 'answer_scored' as const,
        at: at.toISOString(),
        ...answer,
      })),
      ...tasks.map(({ at, ...task }) => ({
        kind: 'task_done' as const,
        at: at.toISOString(),
        ...task,
      })),
      ...roles.map(({ id, title, createdAt, matchPercent, plan }) => ({
        kind: 'role_added' as const,
        at: createdAt,
        role: { id, title },
        matchPercent,
        weeks: plan.length,
      })),
      ...(joinedAt ? [{ kind: 'joined' as const, at: joinedAt.toISOString() }] : []),
    ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return { events: events.slice(0, MAX_EVENTS), truncated: events.length > MAX_EVENTS };
  }

  private async finished(userId: string): Promise<DatedInterview[]> {
    return (await this.interviews.finished(userId)).map(toFinished);
  }
}

const forRole = (interviews: DatedInterview[], { id }: TargetRole): DatedInterview[] =>
  interviews.filter(({ record }) => record.role.id === id);

function toRoleProgress(
  { id, title }: TargetRole,
  finished: DatedInterview[],
  passed: PassedRetest[],
): RoleProgress {
  const counted = countedInterviews(finished);
  return {
    roleId: id,
    title,
    readiness: readiness(counted.map(({ overall }) => overall)),
    interviews: counted.map(({ id, overall, endedAt, delivery, dimensions, record }) => ({
      id,
      kind: record.interview.kind,
      endedAt: endedAt.toISOString(),
      overall,
      delivery,
      dimensions: INTERVIEW_DIMENSIONS.flatMap((dimension) => {
        const score = dimensions[dimension];
        return score === undefined ? [] : { dimension, score };
      }),
    })),
    notCounted: finished.length - counted.length,
    weakTopics: weakTopics(finished, passed),
    topics: topicScores(finished),
    simulated: finished.some(({ record }) => record.interview.simulated),
  };
}

/** Practice that ended before anything was answered is not worth a mention. */
function coachingEvent(record: CoachingRecord): JourneyEvent[] {
  const { id, role, topic, passed, latestScore, endedAt } = toCoachingSummary(record);
  if (endedAt === null || latestScore === null) return [];
  return [
    { kind: 'coaching_done', at: endedAt, role, sessionId: id, topic, passed, score: latestScore },
  ];
}

function milestoneEvents({ id, title }: TargetRole, finished: DatedInterview[]): JourneyEvent[] {
  const counted = countedInterviews(finished);
  return milestones(counted).flatMap(({ kind, ...milestone }) => {
    const interview = counted.find((one) => one.id === milestone.interviewId);
    if (!interview) return [];
    return {
      kind: 'milestone' as const,
      at: interview.endedAt.toISOString(),
      role: { id, title },
      milestone: kind,
      ...milestone,
    };
  });
}
