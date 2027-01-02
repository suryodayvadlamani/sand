import { STUDY_RESOURCES, type StudyTopic } from '@sanvad/domain';
import { cn } from '@/lib/utils';

/** Where to read about a topic. Shows nothing for a topic without a source we trust. */
export function StudyLink({ topic, className }: { topic: StudyTopic; className?: string }) {
  const resource = STUDY_RESOURCES[topic];
  if (!resource) return null;
  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      Read:{' '}
      <a
        href={resource.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline"
      >
        {resource.title}
      </a>
      , {resource.by}
    </p>
  );
}
