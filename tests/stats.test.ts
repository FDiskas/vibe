import { describe, expect, test } from "bun:test";
import {
  bytesPerIdea,
  largestFiles,
  maskAccountId,
  otherBytes,
  sumUniqueBytes,
  toQuotaUsage,
} from "@/features/stats/storage-stats";
import { jobStatsByKind, thoughtStatsOf } from "@/features/stats/job-stats";
import { toNumber } from "@/db/values";
import { asId, buildIdea, buildJob } from "./builders";

const file = (ideaId: string, sha256: string, byteSize: number) => ({
  ideaId: asId<never>(ideaId),
  sha256,
  byteSize: toNumber(byteSize),
  ownerKind: "description" as const,
});
const files = [
  file("idea-1", "x", 100),
  file("idea-1", "x", 100),
  file("idea-2", "x", 100),
  file("idea-2", "y", 50),
];

test("equal files count once in the total", () => {
  expect(sumUniqueBytes(files)).toBe(150);
});
test("bytes per idea are sorted and name deleted ideas", () => {
  expect(bytesPerIdea(files, [buildIdea()])).toEqual([
    { ideaId: "idea-2", title: "Ištrinta idėja", bytes: 150 },
    { ideaId: "idea-1", title: "Bėgimo treneris", bytes: 100 },
  ]);
});
test("the largest files exclude thumbnails", () => {
  const thumbnail = {
    ...file("idea-1", "t", 999),
    ownerKind: "thumbnail" as const,
  };
  expect(largestFiles([thumbnail, ...files], 1).map(({ byteSize }) => byteSize)).toEqual([
    toNumber(100),
  ]);
});
test.each([
  [{ usage: 80, quota: 100 }, false],
  [{ usage: 81, quota: 100 }, true],
  [{}, false],
])("the quota warning starts above 80 percent: %j", (estimate, isNearLimit) => {
  expect(toQuotaUsage(estimate).isNearLimit).toBe(isNearLimit);
});
test("job statistics count failures, duration and context", () => {
  const jobs = [
    buildJob({
      status: "done",
      durationMs: toNumber(1000),
      contextChars: toNumber(10),
    }),
    buildJob({
      status: "failed",
      durationMs: toNumber(3000),
      contextChars: toNumber(5),
    }),
    buildJob({ status: "running" }),
  ];
  expect(jobStatsByKind(jobs)).toEqual([
    {
      kind: "consistency",
      runs: 3,
      failures: 1,
      averageDurationMs: 2000,
      contextChars: 15,
      thoughts: { share: null, average: null, averageBudget: null, isOverBudget: false },
    },
  ]);
});

describe("thoughts of a job kind", () => {
  const usage = { input: 2000, cached: 0, output: 8000, reasoning: 6000 };
  const thinking = { budget: 1536, control: "thinkingLevel: low", outputCap: 3072 };
  test("an uncapped call shows its share, but has no budget to compare with", () => {
    expect(thoughtStatsOf([{ usage }])).toEqual({
      share: 0.6,
      average: null,
      averageBudget: null,
      isOverBudget: false,
    });
  });
  test.each([
    [1536, false],
    [1537, true],
  ])("%d thoughts against a budget of 1536", (reasoning, isOverBudget) => {
    const stats = thoughtStatsOf([{ usage: { ...usage, reasoning }, thinking }]);
    expect(stats).toMatchObject({ average: reasoning, averageBudget: 1536, isOverBudget });
  });
  test("a call without usage does not lower the average", () => {
    const calls = [{ thinking }, { usage: { ...usage, reasoning: 500 }, thinking }];
    expect(thoughtStatsOf(calls).average).toBe(500);
  });
});

test("the rest of the storage is never negative", () => {
  expect(otherBytes(100, 30)).toBe(70);
  expect(otherBytes(30, 100)).toBe(0);
});
test("a masked account id shows only its start", () => {
  expect(maskAccountId("abcdefghijkl")).toBe("abcd••••••••");
});
