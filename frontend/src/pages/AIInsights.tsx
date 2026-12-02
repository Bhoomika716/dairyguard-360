import React, { useState, useEffect } from 'react';
import { fetchAIInsights } from '../services/api';
import type { AIInsightItem } from '../types';
import { PageHeader, StatusBadge, LoadingState, EmptyState, ErrorState } from '../components/ui/Primitives';

export const AIInsights: React.FC = () => {
  const [insights, setInsights] = useState<AIInsightItem[]>([]);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInsights = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAIInsights();
      setInsights(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load AI insights.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchAIInsights()
      .then((data) => {
        if (!cancelled) {
          setInsights(data);
          setError(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Failed to load AI insights.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && insights.length === 0) return <LoadingState label="Loading operational insights..." />;
  if (error && insights.length === 0) {
    return <ErrorState title="AI Insights Unavailable" message={error} onRetry={loadInsights} />;
  }

  const cleanText = (val: string) =>
    val.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').trim();

  const filtered =
    filterCategory === 'ALL'
      ? insights
      : insights.filter((i) => i.category.toUpperCase().includes(filterCategory));

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Insights & Operational Recommendations"
        subtitle="Cross-domain anomaly investigations and rule-based operational recommendations grounded in plant telemetry."
        badge="RULE-BASED DB ANALYSIS"
        actions={
          <div className="inline-flex rounded-lg border border-[#DCE1DA] bg-[#ECEEE9] p-1" role="group" aria-label="Category filter">
            {['ALL', 'ENERGY', 'HYGIENE', 'WASTE'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-3 py-1 rounded-md text-xs font-mono transition ${
                  filterCategory === cat
                    ? 'bg-[#176B50] text-white font-semibold'
                    : 'text-[#626C65] hover:text-[#17231F]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        }
      />

      {filtered.length === 0 ? (
        <EmptyState
          title="No insights match this filter"
          description="Select ALL or trigger a simulated plant scenario from the Demo Control Bar to generate new insights."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <article key={item.id} className="dg-card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#DCE1DA]">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#176B50] font-semibold">
                      {cleanText(item.category)}
                    </span>
                    <StatusBadge label={item.severity} />
                  </div>
                  <h2 className="text-base font-bold text-[#17231F]">{item.title}</h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#626C65]">
                  <span className="px-2 py-0.5 rounded border border-[#DCE1DA] bg-[#ECEEE9]">
                    {item.is_llm_generated ? 'EXTERNAL LLM' : item.reasoning_source || 'DETERMINISTIC_DB_RULES'}
                  </span>
                  <span>{item.timestamp}</span>
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1">
                  <div className="font-mono uppercase text-[11px] text-[#626C65]">1. Observed Evidence</div>
                  <p className="text-[#17231F] leading-relaxed">{item.evidence}</p>
                </div>

                <div className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1">
                  <div className="font-mono uppercase text-[11px] text-[#626C65]">2. Possible Cause</div>
                  <p className="text-[#17231F] leading-relaxed">{item.possible_cause}</p>
                </div>

                <div className="p-3.5 rounded-lg bg-[#176B50]/10 border border-[#176B50]/25 space-y-1">
                  <div className="font-mono uppercase text-[11px] text-[#176B50] font-semibold">
                    3. Recommended Action
                  </div>
                  <p className="text-[#17231F] font-medium leading-relaxed whitespace-pre-line">
                    {item.recommended_action}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
