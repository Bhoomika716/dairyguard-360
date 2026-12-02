import React from 'react';
import { PageHeader } from '../components/ui/Primitives';

interface LegalPageProps {
  onBack: () => void;
}

export const PrivacyPolicy: React.FC<LegalPageProps> = ({ onBack }) => (
  <div className="max-w-4xl mx-auto space-y-6 py-4">
    <PageHeader
      title="Privacy Policy (Draft)"
      subtitle="Draft policy describing data handled by the DairyGuard 360 demonstration application. Requires owner and legal review before external production release."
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
        <h2 className="text-base font-bold">1. Demonstration Nature of the Platform</h2>
        <p className="text-[#626C65]">
          DairyGuard 360 operates as an industrial monitoring and decision-support demonstration platform for a simulated dairy facility (Alpha Dairy Plant, Sector 4). Operational sensor readings, machine loads, hygiene records, and sustainability metrics are simulated or sample-seeded datasets.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">2. Information Stored by the Application</h2>
        <ul className="list-disc pl-5 space-y-1 text-[#626C65]">
          <li>
            <strong>Browser Local Storage:</strong> Stores non-sensitive UI preferences locally in the user browser, including onboarding walkthrough dismissal (<code>dairyguard_tour_dismissed</code>) and telemetry polling cadence (<code>dairyguard_refresh_interval_ms</code>).
          </li>
          <li>
            <strong>Application Database Storage:</strong> Local demonstration runs store data in an isolated local SQLite file (<code>dairyguard.db</code>); connected environments target PostgreSQL/Supabase. Stored records include simulated plant telemetry, hygiene corrective actions, factory waste logs, saved What-If scenarios, SwarmTwin simulation logs, and consumer packaging return entries (<code>consumer_name</code>, <code>packaging_id</code>, <code>packaging_type</code>, <code>quantity</code>, <code>collection_center</code>, computed <code>weight_grams</code>, <code>reward_points_earned</code>, and <code>co2e_avoided_kg</code>).
          </li>
          <li>
            <strong>Optional External AI Processing:</strong> If a server administrator sets <code>NEMOTRON_API_KEY</code> or <code>OPENAI_API_KEY</code> in server-side environment variables, SwarmTwin scenario summaries and anonymized plant telemetry snapshots may be transmitted to that external provider. No API keys are stored in or accessible from the frontend browser.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">3. Authentication &amp; Role-Based Access Controls</h2>
        <p className="text-[#626C65]">
          DairyGuard 360 enforces JWT authentication and five-role access control (Plant Manager, Quality Manager, Maintenance Manager, Sustainability Manager, Consumer), multi-plant scoping, consumer return ownership isolation, and masked public leaderboards. Isolated local evaluations run with ephemeral or local development JWT fixtures under SQLite, whereas staging and production deployments use Supabase Auth and PostgreSQL Row-Level Security (RLS).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">4. Draft Status &amp; Missing Owner Information</h2>
        <p className="text-[#626C65]">
          This document is a non-final draft. Before external deployment, the project owner and qualified legal counsel must supply: (a) legal entity name / institution and registered address, (b) designated Privacy / Data Protection contact email, (c) governing privacy law (e.g., India DPDP Act / GDPR), (d) explicit data retention schedule and self-service or verified consumer account deletion workflow, and (e) third-party subprocessor disclosures (Supabase Auth &amp; PostgreSQL, Render, Vercel, and optional NVIDIA Nemotron / OpenAI-compatible LLM provider).
        </p>
      </section>
    </div>
  </div>
);
