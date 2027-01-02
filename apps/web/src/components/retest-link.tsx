import { STUDY_TOPIC_LABELS } from '@sanvad/api-client/labels';
import { canRetest, type StudyTopic } from '@sanvad/domain';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Starts a retest of a weak topic. Shows nothing for a topic that can't be asked about. */
export function RetestLink({ roleId, topic }: { roleId: string; topic: StudyTopic }) {
  if (!canRetest(topic)) return null;
  return (
    <Button asChild size="sm" variant="outline" className="mt-3">
      <Link
        href={`/coaching?role=${roleId}&topic=${topic}`}
        aria-label={`Retest ${STUDY_TOPIC_LABELS[topic]}`}
      >
        Retest
      </Link>
    </Button>
  );
}
