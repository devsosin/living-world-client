import { proposalFields, summarizeProposal, type ProposalEnvelope } from '@/domain/adminReview';

/** A proposal as labelled rows, with the one-line summary on top. Raw JSON is available under it. */
export function ProposalView({ proposal }: { proposal: ProposalEnvelope }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{summarizeProposal(proposal)}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {proposalFields(proposal).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-neutral-400">{label}</dt>
            <dd className="break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <details className="text-xs">
        <summary className="min-h-8 cursor-pointer text-neutral-400">원본 JSON</summary>
        <pre className="overflow-x-auto rounded bg-neutral-900 p-2">
          {JSON.stringify(proposal, null, 2)}
        </pre>
      </details>
    </div>
  );
}
