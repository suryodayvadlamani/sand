import type { CreateResume, CreateTargetRole, TargetRole } from '@sanvad/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from './provider.js';
import { queryKeys } from './queries.js';

export function useResumes() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.resumes, queryFn: client.resumes });
}

export function useAddResume() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateResume) => client.addResume(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.resumes }),
  });
}

export function useDeleteResume() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.deleteResume(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.resumes }),
  });
}

/** Reads profile details from a saved resume. Nothing is saved to the profile. */
export function useDraftProfile() {
  const { client } = useApi();
  return useMutation({ mutationFn: (resumeId: string) => client.draftProfile(resumeId) });
}

/** Resumes written for a role, newest first. */
export function useTailoredResumes() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.tailoredResumes, queryFn: client.tailoredResumes });
}

export function useTailorResume(roleId: string) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (resumeId: string) => client.tailorResume(roleId, resumeId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tailoredResumes }),
  });
}

export function useDeleteTailoredResume() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.deleteTailoredResume(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tailoredResumes }),
  });
}

export function useRoles() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.roles, queryFn: client.roles });
}

export function useRole(id: string) {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.role(id), queryFn: () => client.role(id) });
}

export function useAddRole() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTargetRole) => client.addRole(input),
    onSuccess: async (role) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles });
      queryClient.setQueryData(queryKeys.role(role.id), role);
    },
  });
}

export function useDeleteRole() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.deleteRole(id),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.role(id) });
      // Its tailored resumes, practice and interviews go with it, and those may have been holding credits.
      for (const queryKey of [
        queryKeys.tailoredResumes,
        queryKeys.interviews,
        queryKeys.coaching,
        queryKeys.me,
        queryKeys.credits,
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      return queryClient.invalidateQueries({ queryKey: queryKeys.roles, exact: true });
    },
  });
}

const withTask = (role: TargetRole, taskId: string, done: boolean): TargetRole => ({
  ...role,
  plan: role.plan.map((week) => ({
    ...week,
    tasks: week.tasks.map((task) => (task.id === taskId ? { ...task, done } : task)),
  })),
});

/** Ticks a plan task at once, then corrects it from the server if saving failed. */
export function useSetTaskDone(roleId: string) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, done }: { taskId: string; done: boolean }) =>
      client.setTaskDone(roleId, taskId, done),
    onMutate: async ({ taskId, done }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.roles });
      queryClient.setQueryData<TargetRole>(
        queryKeys.role(roleId),
        (role) => role && withTask(role, taskId, done),
      );
      queryClient.setQueryData<TargetRole[]>(queryKeys.roles, (roles) =>
        roles?.map((role) => (role.id === roleId ? withTask(role, taskId, done) : role)),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.roles }),
  });
}

/** Tasks done and planned across every week. */
export function planProgress({ plan }: Pick<TargetRole, 'plan'>): { done: number; total: number } {
  const tasks = plan.flatMap((week) => week.tasks);
  return { done: tasks.filter((task) => task.done).length, total: tasks.length };
}
