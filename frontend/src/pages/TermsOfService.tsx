import React from 'react';
import { PageHeader } from '../components/ui/Primitives';

interface LegalPageProps {
  onBack: () => void;
}

export const TermsOfService: React.FC<LegalPageProps> = ({ onBack }) => (
  <div className="max-w-4xl mx-auto space-y-6 py-4">
    <PageHeader
      title="Terms of Service (Draft)"
      subtitle="Draft terms governing use of the DairyGuard 360 demonstration software. Requires owner and legal review before production adoption."
      badge="DRAFT FOR REVIEW"
      actions={
        <button
          type="button"
          onClick={onBack}
          className="px-3.5 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F]"
        >
          Back to Application
        </button>
      }
    />

    <div className="dg-card p-6 space-y-5 text-sm text-[#17231F] leading-relaxed">
      <section className="space-y-2">
        <h2 className="text-base font-bold">1. Decision Support Only (No Physical Actuation)</h2>
        <p className="text-[#626C65]">
          DairyGuard 360 is provided strictly as a simulation and decision-support interface. It does not connect to or actuate physical dairy machinery, chillers, pasteurizers, or CIP cleaning systems.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">2. Simulated Calculations &amp; Estimates</h2>
        <p className="text-[#626C65]">
          All thermal drift calculations, What-If projections, SwarmTwin AI proposals, sustainability scores, and carbon avoidance figures are modeled estimates based on configurable assumptions. They do not constitute certified food safety approvals, HACCP certifications, or verified carbon audits. Qualified plant engineers and food safety personnel remain responsible for operational decisions.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">3. Demonstration Inputs</h2>
        <p className="text-[#626C65]">
          Users testing forms such as corrective actions, waste logs, or consumer packaging returns should enter demonstration or non-confidential test values while the platform is in evaluation mode.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">4. Draft Status &amp; Missing Owner Information</h2>
        <p className="text-[#626C65]">
          This document is a non-final draft prepared for local evaluation. Before production release, the project owner and qualified legal counsel must supply and approve: (a) operating legal entity name and contact address, (b) governing law and dispute-resolution jurisdiction, (c) service-level availability expectations, (d) limitation of liability and indemnity clauses, and (e) consumer reward program terms and statutory disclaimers.
        </p>
      </section>
    </div>
  </div>
);
