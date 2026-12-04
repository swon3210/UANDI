/** 첨부 읽기 진행 상황: 전체 `total`장(쪽) 중 `done`장을 마쳤다(실패한 장도 마친 것으로 센다) */
export type ParseProgressListener = (done: number, total: number) => void;

/**
 * 첨부별 호출이 하나씩 끝날 때마다 진행 상황을 알린다. 넘겨받은 약속은 그대로 돌려준다.
 * 실패한 호출도 "읽기를 마친 장"으로 센다 — 진행 표시는 기다림이 얼마나 남았는지를 알려 주는 것이고,
 * 몇 장을 읽지 못했는지는 결과(`failedCount`)가 따로 알려 준다.
 */
export function reportSettled<T>(
  jobs: Promise<T>[],
  onProgress?: ParseProgressListener
): Promise<T>[] {
  if (!onProgress) return jobs;
  let done = 0;
  const report = () => {
    done += 1;
    onProgress(done, jobs.length);
  };
  // 실패는 호출 측이 원래 약속에서 처리한다. 여기서는 끝났다는 사실만 본다.
  jobs.forEach((job) => void job.then(report, report));
  return jobs;
}
