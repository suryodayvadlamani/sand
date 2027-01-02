import type { JourneyEvent } from '@sanvad/contracts';
import { nextStep } from '@sanvad/domain';
import { useQuery } from '@tanstack/react-query';
import { useCoachingSessions } from './coaching.js';
import { useInterviews } from './interviews.js';
import { INTERVIEW_DIMENSION_LABELS, STUDY_TOPIC_LABELS } from './labels.js';
import { useRoles } from './preparation.js';
import { useApi } from './provider.js';
import { queryKeys } from './queries.js';

/** Almost anything someone does changes these two, so they are fetched again on every visit. */
const ALWAYS_REFETCH = { staleTime: 0 };

export function useProgress() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.progress, queryFn: client.progress, ...ALWAYS_REFETCH });
}

export function useJourney() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.journey, queryFn: client.journey, ...ALWAYS_REFETCH });
}

const OPEN_TASKS_SHOWN = 4;

/** Everything the dashboard shows, once all of it has loaded. */
export function useDashboard() {
  const roles = useRoles();
  const interviews = useInterviews();
  const coaching = useCoachingSessions();
  const progress = useProgress();
  const error = roles.error ?? interviews.error ?? coaching.error ?? progress.error;
  if (!roles.data || !interviews.data || !coaching.data || !progress.data)
    return { data: undefined, error };
  const byRole = progress.data.roles;
  const [latest] = roles.data;
  return {
    error,
    data: {
      roles: roles.data.map((role) => ({
        role,
        readiness: byRole.find(({ roleId }) => roleId === role.id)?.readiness ?? null,
      })),
      interviews: interviews.data,
      coaching: coaching.data,
      simulated: byRole.some((role) => role.simulated),
      nextStep: nextStep({ roles: byRole, interviews: interviews.data, coaching: coaching.data }),
      /** Weak topics and plan tasks are for the role added last. */
      focus: latest && {
        role: latest,
        weakTopics: byRole.find(({ roleId }) => roleId === latest.id)?.weakTopics ?? [],
        tasks: latest.plan
          .flatMap(({ week, tasks }) => tasks.map((task) => ({ ...task, week })))
          .filter(({ done }) => !done)
          .slice(0, OPEN_TASKS_SHOWN),
      },
    },
  };
}

/** One journey event in words. */
export function describeEvent(event: JourneyEvent): { title: string; detail: string } {
  switch (event.kind) {
    case 'joined':
      return { title: 'Joined Sanvad', detail: '' };
    case 'role_added':
      return {
        title: `Added a role: ${event.role.title}`,
        detail: `Estimated match ${event.matchPercent}%, with a ${event.weeks}-week plan.`,
      };
    case 'task_done':
      return { title: 'Finished a plan task', detail: event.text };
    case 'interview_done':
      return {
        title: 'Finished a mock interview',
        detail:
          event.overall === null
            ? event.role.title
            : `${event.role.title}, scored ${event.overall} out of 100`,
      };
    case 'coaching_done': {
      const score = `${event.role.title}, scored ${event.score} out of 100`;
      if (!event.topic) return { title: 'Finished coached practice', detail: score };
      const topic = STUDY_TOPIC_LABELS[event.topic];
      return {
        title: event.passed ? `Passed a retest: ${topic}` : `Took a retest: ${topic}`,
        detail: score,
      };
    }
    case 'answer_scored':
      return {
        title: 'Practised a question',
        detail: `${event.question} Scored ${event.overall} out of 100.`,
      };
    case 'milestone':
      return { title: milestoneTitle(event), detail: event.role.title };
  }
}

function milestoneTitle({
  milestone,
  value,
  from,
  dimension,
}: Extract<JourneyEvent, { kind: 'milestone' }>): string {
  switch (milestone) {
    case 'baseline_set':
      return `Baseline set at ${value}`;
    case 'first_solid':
      return `First solid score: ${value}`;
    case 'above_baseline':
      return `Up from a baseline of ${from ?? 0} to ${value}`;
    case 'fillers_halved':
      return `Filler words at least halved, from ${from ?? 0} to ${value} per 100`;
    case 'strong_dimension':
      return dimension
        ? `First skill at 4 or more: ${INTERVIEW_DIMENSION_LABELS[dimension]}`
        : 'First skill at 4 or more';
  }
}
