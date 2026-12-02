import React, { useState, useEffect } from 'react';
import { fetchDigitalTwinTelemetry } from '../services/api';
import type { DigitalTwinNode } from '../types';
import { PageHeader, StatusBadge, LoadingState, ErrorState } from '../components/ui/Primitives';
import { IconRefresh } from '../components/ui/Icons';

export const DigitalTwin: React.FC = () => {
  const [nodes, setNodes] = useState<DigitalTwinNode[]>([]);
  const [selectedNode, setSelectedNode] = useState<DigitalTwinNode | null>(null);
  const [incidentActive, setIncidentActive] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTwin = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchDigitalTwinTelemetry();
      setNodes(res.nodes || []);
      setIncidentActive(Boolean(res.incident_active));
      setLastUpdated(res.last_updated || '');
      if (res.nodes && res.nodes.length > 0) {
        setSelectedNode((prev) => res.nodes.find((n: DigitalTwinNode) => n.id === prev?.id) || res.nodes[0]);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not load Digital Twin pipeline telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchDigitalTwinTelemetry()
      .then((res) => {
        if (cancelled) return;
        setNodes(res.nodes || []);
        setIncidentActive(Boolean(res.incident_active));
        setLastUpdated(res.last_updated || '');
        setError(null);
        if (res.nodes && res.nodes.length > 0) {
          setSelectedNode((prev) => res.nodes.find((n: DigitalTwinNode) => n.id === prev?.id) || res.nodes[0]);
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Could not load Digital Twin pipeline telemetry.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && nodes.length === 0) return <LoadingState label="Synchronizing Digital Twin..." />;
  if (error && nodes.length === 0) {
    return <ErrorState title="Digital Twin Unavailable" message={error} onRetry={loadTwin} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Digital Twin Process Pipeline"
        subtitle="Nine-stage virtual representation of Alpha Dairy Plant from raw milk intake to circular polymer recovery."
        badge="SIMULATED DIGITAL TWIN"
        actions={
          <div className="flex items-center gap-2">
            {lastUpdated && (
              <span className="font-mono text-xs text-[#626C65]">{lastUpdated}</span>
            )}
            <button
              type="button"
              onClick={loadTwin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F]"
            >
              <IconRefresh className="h-3.5 w-3.5 text-[#176B50]" />
              <span>Sync Telemetry</span>
            </button>
          </div>
        }
      />

      {incidentActive && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#B63A3A]/10 border border-[#B63A3A]/35 flex flex-wrap items-center justify-between gap-2 text-sm"
        >
          <div>
            <strong className="text-[#B63A3A]">Simulated Plant Incident Active: </strong>
            <span className="text-[#17231F]">
              Refrigeration thermal load and CIP cleaning sanitation stages show abnormal operating conditions.
            </span>
          </div>
          <StatusBadge label="CRITICAL" />
        </div>
      )}

      {/* Interactive 9-Stage Pipeline Diagram */}
      <section className="dg-dark-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2C473C]">
          <span className="font-mono text-xs uppercase tracking-wider text-[#95C7B3]">
            Manufacturing &amp; Circular Flow Topology (9 Stages)
          </span>
          <span className="text-xs text-[#C6D1CC]">Select any stage node to inspect telemetry</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {nodes.map((node, idx) => {
            const isSelected = selectedNode?.id === node.id;
            const isAlert = node.status === 'VIOLATION' || node.status === 'HIGH LOAD';
            const isWarn = node.status === 'ATTENTION' || node.status === 'BELOW TARGET';

            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNode(node)}
                className={`p-4 rounded-xl border text-left transition ${isSelected
                  ? 'bg-[#176B50] border-[#95C7B3] text-white'
                  : isAlert
                    ? 'bg-[#B63A3A]/20 border-[#B63A3A]/60 text-[#FAFAF7] hover:border-[#B63A3A]'
                    : isWarn
                      ? 'bg-[#A96B16]/15 border-[#A96B16]/50 text-[#FAFAF7] hover:border-[#A96B16]'
                      : 'bg-[#1C3028] border-[#2C473C] text-[#FAFAF7] hover:border-[#4F7867]'
                  }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#DCE1DA]">STAGE 0{idx + 1}</span>
                  <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-[#0F1B16] text-white">
                    {node.status}
                  </span>
                </div>
                <div className="text-sm font-bold mt-1.5">{node.title}</div>
                <div className="mt-3 pt-2 border-t border-white/20 space-y-1 text-[11px] font-mono text-[#FAFAF7]">
                  {Object.entries(node.telemetry)
                    .slice(0, 2)
                    .map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        <span className="text-[#E4EFEA] truncate">{k}</span>
                        <span className="font-medium shrink-0 text-white">{v}</span>
                      </div>
                    ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Stage Inspector */}
      {selectedNode && (
        <section className="dg-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DCE1DA]">
            <div>
              <div className="font-mono text-xs uppercase text-[#626C65]">
                Stage Identifier: {selectedNode.id.toUpperCase()}
              </div>
              <h2 className="text-lg font-bold text-[#17231F]">{selectedNode.title}</h2>
            </div>
            <StatusBadge label={selectedNode.status} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {Object.entries(selectedNode.telemetry).map(([key, val]) => (
              <div key={key} className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1">
                <div className="font-mono text-[11px] uppercase text-[#626C65]">{key}</div>
                <div className="font-mono text-base font-bold text-[#17231F]">{val}</div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] text-sm text-[#17231F]">
            <span className="font-semibold text-[#176B50]">Operational Guidance: </span>
            {selectedNode.status === 'NORMAL'
              ? `${selectedNode.title} is operating within baseline limits.`
              : `${selectedNode.title} is reporting ${selectedNode.status}. Inspect equipment load, sanitation logs, or collection transport schedules.`}
          </div>
        </section>
      )}
    </div>
  );
};
