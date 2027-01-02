import { INTERVIEW_KIND_LABELS } from '@sanvad/api-client/labels';
import type { TargetRole } from '@sanvad/contracts';
import { INTERVIEW_KINDS, type InterviewKind } from '@sanvad/domain';
import { Label, Select } from '@/components/ui/field';

const KIND_HELP: Record<InterviewKind, string> = {
  mixed: 'Stories from your work and questions on the job itself, in turn.',
  behavioural: 'Stories from your work: ownership, results and working with others.',
  technical: 'The knowledge and judgement this job needs.',
};

export function RoleSelect({
  roles,
  value,
  onChange,
}: {
  roles: TargetRole[];
  value: string;
  onChange: (roleId: string) => void;
}) {
  return (
    <div>
      <Label htmlFor="role">Role</Label>
      <Select id="role" value={value} onChange={(event) => onChange(event.target.value)}>
        {roles.map(({ id, title, company }) => (
          <option key={id} value={id}>
            {company ? `${title}, ${company}` : title}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function KindPicker({
  value,
  onChange,
}: {
  value: InterviewKind;
  onChange: (kind: InterviewKind) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">Questions</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {INTERVIEW_KINDS.map((option) => (
          <label
            key={option}
            className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-checked:border-primary"
          >
            <input
              type="radio"
              name="kind"
              value={option}
              className="mt-1 size-4 shrink-0 accent-primary"
              checked={value === option}
              onChange={() => onChange(option)}
            />
            <span>
              <span className="font-semibold">{INTERVIEW_KIND_LABELS[option]}</span>
              <span className="block text-sm text-muted-foreground">{KIND_HELP[option]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
