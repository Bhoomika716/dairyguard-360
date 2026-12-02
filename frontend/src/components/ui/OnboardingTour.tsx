import React, { useState, useEffect, useCallback } from 'react';
import {
  IconClose,
  IconChevronRight,
  IconChevronLeft,
  IconGrid,
  IconActivity,
  IconShield,
  IconAlert,
  IconRecycle,
  IconBolt,
  IconCpu,
} from './Icons';

interface OnboardingStep {
  id: number;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  navigateTo?: string;
  tip?: string;
}

const STEPS: OnboardingStep[] = [
  {
    id: 1,
    title: 'Welcome to DairyGuard 360',
    description:
      'This command center monitors dairy plant energy, equipment health, hygiene compliance, and circular packaging in one interface using simulated plant telemetry.',
    icon: IconGrid,
    tip: 'You can skip this walkthrough at any time and restart it from Settings.',
  },
  {
    id: 2,
    title: 'Executive Dashboard',
    description:
      'Review the Plant Health Score, operational KPIs, production line status, and priority actions at the start of every shift.',
    icon: IconGrid,
    navigateTo: 'dashboard',
  },
  {
    id: 3,
    title: 'Equipment Intelligence',
    description:
      'Inspect the six monitored machines: Chiller Unit A, Chiller Unit B, Pasteurizer 1, Pasteurizer 2, Packaging Line 1, and Packaging Line 2.',
    icon: IconActivity,
    navigateTo: 'equipment',
    tip: 'Green indicates normal operation, amber indicates elevated load, and red indicates immediate inspection.',
  },
  {
    id: 4,
    title: 'Hygiene & Compliance',
    description:
      'Track sanitation scores across five zones: Receiving Dock, Pasteurization Hall, Packaging Floor, Cold Storage, and Dispatch Bay.',
    icon: IconShield,
    navigateTo: 'hygiene',
    tip: 'Create and update corrective actions directly from the compliance workspace.',
  },
  {
    id: 5,
    title: 'Alerts & Root Cause',
    description:
      'Review active incidents, acknowledge alerts when seen, assign owners, and resolve items once addressed.',
    icon: IconAlert,
    navigateTo: 'alerts',
  },
  {
    id: 6,
    title: 'Packaging & Consumer Returns',
    description:
      'Monitor collection center recovery rates, log factory waste streams, and test consumer packaging returns in the Consumer Portal.',
    icon: IconRecycle,
    navigateTo: 'waste',
  },
  {
    id: 7,
    title: 'Simulation & SwarmTwin AI',
    description:
      'Use the Demo Control Bar to trigger simulated plant scenarios, test changes in the What-If Simulator, or run multi-agent constraint checks in SwarmTwin AI.',
    icon: IconBolt,
    navigateTo: 'swarmtwin',
    tip: 'All telemetry and decision outputs are simulated decision-support estimates with no physical machinery actuation.',
  },
  {
    id: 8,
    title: 'Digital Twin & Reports',
    description:
      'Inspect the nine-stage plant pipeline in the Digital Twin and export period reports as CSV in Analytics & Reports.',
    icon: IconCpu,
    navigateTo: 'digital-twin',
  },
];

const TOUR_KEY = 'dairyguard_tour_dismissed';

interface OnboardingTourProps {
  onNavigate: (tab: string) => void;
  activeTab: string;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({ onNavigate, activeTab }) => {
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);

  const dismiss = useCallback(() => {
    localStorage.setItem(TOUR_KEY, 'true');
    setVisible(false);
  }, []);

  useEffect(() => {
    if (activeTab !== 'dashboard') return;
    const dismissed = localStorage.getItem(TOUR_KEY);
    if (!dismissed) {
      const t = setTimeout(() => setVisible(true), 700);
      return () => clearTimeout(t);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, dismiss]);

  const current = STEPS[step];
  const Icon = current.icon;

  const handleNext = () => {
    if (current.navigateTo) onNavigate(current.navigateTo);
    if (step < STEPS.length - 1) {
      setStep((s) => s + 1);
    } else {
      dismiss();
    }
  };

  const handleBack = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  if (!visible) {
    return (
      <button
        id="restart-tour-btn"
        type="button"
        onClick={() => {
          setStep(0);
          setVisible(true);
        }}
        className="hidden"
        aria-label="Restart guided walkthrough"
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="absolute inset-0 bg-[#17231F]/35 backdrop-blur-[2px]" onClick={dismiss} />

      <div className="relative w-full max-w-md bg-[#FAFAF7] border border-[#DCE1DA] rounded-xl shadow-xl overflow-hidden">
        <div className="h-1 bg-[#ECEEE9]">
          <div
            className="h-full bg-[#176B50] transition-all duration-300"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] text-[#176B50]">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[11px] font-mono text-[#626C65] uppercase tracking-wider">
                  Step {step + 1} of {STEPS.length}
                </span>
                <h3 id="onboarding-title" className="text-base font-bold text-[#17231F] leading-tight">
                  {current.title}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close walkthrough"
              className="text-[#626C65] hover:text-[#17231F] p-1 rounded-md hover:bg-[#ECEEE9] transition"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          <p className="text-sm text-[#17231F] leading-relaxed">{current.description}</p>

          {current.tip && (
            <div className="p-3 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] text-xs text-[#626C65] leading-relaxed">
              <span className="font-semibold text-[#17231F]">Note: </span>
              {current.tip}
            </div>
          )}

          <div className="flex items-center justify-center gap-1.5 pt-1">
            {STEPS.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setStep(i)}
                className={`rounded-full transition-all h-1.5 ${
                  i === step ? 'bg-[#176B50] w-5' : 'bg-[#DCE1DA] w-1.5'
                }`}
                aria-label={`Go to step ${i + 1}`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DCE1DA]">
            <button
              type="button"
              onClick={dismiss}
              className="text-xs font-medium text-[#626C65] hover:text-[#17231F] underline underline-offset-2"
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#17231F] bg-[#ECEEE9] hover:bg-[#DCE1DA] border border-[#DCE1DA] px-3 py-1.5 rounded-lg transition"
                >
                  <IconChevronLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-[#176B50] hover:bg-[#11543E] px-4 py-1.5 rounded-lg transition"
              >
                <span>{step === STEPS.length - 1 ? 'Finish' : 'Next'}</span>
                {step < STEPS.length - 1 && <IconChevronRight className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
