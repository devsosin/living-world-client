import { AtlasIcon } from '@/ui/common/AtlasIcon';

/** Job icon (`jobs` atlas); jobs without a frame show nothing (the name is always printed beside it). */
export function JobIcon({ job }: { job: string }) {
  return <AtlasIcon group="jobs" name={job} fallback={null} />;
}
