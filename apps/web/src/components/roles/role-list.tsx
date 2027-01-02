'use client';

import { errorMessage, planProgress, useRoles } from '@sanvad/api-client';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MatchBar } from './match-bar';

export function RoleList() {
  const { data: roles, error } = useRoles();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Your roles</h1>
        <Button asChild>
          <Link href="/roles/new">Add a role</Link>
        </Button>
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {!roles && !error && (
        <p aria-busy="true" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {roles?.length === 0 && (
        <p className="text-muted-foreground">
          Add a job you are aiming for. You get a skills check against your profile and a weekly
          prep plan.
        </p>
      )}
      {roles?.map((role) => {
        const { done, total } = planProgress(role);
        return (
          <Card key={role.id} className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{role.title}</h2>
              {role.company && <p className="text-sm text-muted-foreground">{role.company}</p>}
            </div>
            <MatchBar percent={role.matchPercent} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {done} of {total} plan tasks done
              </span>
              <Button asChild size="sm" variant="outline">
                <Link href={`/roles/${role.id}`} aria-label={`Plan and details for ${role.title}`}>
                  Plan and details
                </Link>
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
