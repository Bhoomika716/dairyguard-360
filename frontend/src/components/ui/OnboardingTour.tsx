import React, { useState, useEffect } from 'react';
import {
  X,
  ArrowRight,
  ArrowLeft,
  LayoutDashboard,
  Activity,
  ShieldCheck,
  AlertTriangle,
  Recycle,
  Zap,
  BrainCircuit,
  FileSpreadsheet,
} from 'lucide-react';

interface OnboardingStep {
  id: number;
  title: string;
  description: string;
  icon: React.ElementType;
  color: string;
  navigateTo?: string;
  tip?: string;
}

const STEPS: OnboardingStep[] = [
  {
    id: 1,
    title: 'Welcome to DairyGuard 360',
    description:
      'This is your dairy plant command centre. You can monitor energy, hygiene, equipment health, and sustainability all in one place. Use this tour to get oriented in under 2 minutes.',
    icon: LayoutDashboard,
    color: 'text-emerald-400',
    tip: 'You can skip this tour at any time and restart it from Settings.',
  },
  {
    id: 2,
    title: 'Executive Dashboard',
    description:
      'The dashboard shows you the overall Plant Health Score, key metrics, live equipment status, and the most important things happening in your plant right now. Start here every shift.',
    icon: LayoutDashboard,
    color: 'text-emerald-400',
    navigateTo: 'dashboard',
  },
  {
    id: 3,
    title: 'Equipment Health',
    description:
      'Check the health of 6 key machines — Chiller Unit A, Chiller Unit B, Pasteurizer 1, Pasteurizer 2, Packaging Line 1, and Packaging Line 2. Red means action is needed immediately.',
    icon: Activity,
    color: 'text-emerald-400',
    navigateTo: 'equipment',
    tip: 'Green = normal. Amber = slightly off. Red = inspect or escalate.',
  },
  {
    id: 4,
    title: 'Hygiene & Compliance',
    description:
      'Track sanitation checks across 5 plant areas: Receiving Dock, Pasteurization Hall, Packaging Floor, Cold Storage, and Dispatch Bay. Missed checks or failures appear highlighted.',
    icon: ShieldCheck,
    color: 'text-sky-400',
    navigateTo: 'hygiene',
    tip: 'Hygiene Compliance % = passed checks ÷ total checks this period.',
  },
  {
    id: 5,
    title: 'Alerts & Incident Center',
    description:
      'All problems appear here as alerts. Click "Acknowledge" to confirm you have seen an alert. Click "Resolve" once the issue has been fixed. Critical alerts are shown in red.',
    icon: AlertTriangle,
    color: 'text-rose-400',
    navigateTo: 'alerts',
  },
  {
    id: 6,
    title: 'Packaging & Circular Economy',
    description:
      'Track how much packaging your plant produces, how much consumers return for recycling, and how it all flows through your collection centres. Higher recovery = better sustainability.',
    icon: Recycle,
    color: 'text-purple-400',
    navigateTo: 'waste',
    tip: 'Circular Packaging means packaging that goes back to be recycled rather than sent to landfill.',
  },
  {
    id: 7,
    title: 'Demo Mode & Incident Simulation',
    description:
      'Use the Demo Control Bar at the top to trigger a simulated Energy Spike, Hygiene Breach, or Waste Surge. This helps your team practice the MONITOR → DETECT → ACT workflow safely.',
    icon: Zap,
    color: 'text-amber-400',
    tip: 'Demo mode clearly labels all data as simulated. No real plant systems are affected.',
  },
  {
    id: 8,
    title: 'AI Plant Advisor & Reports',
    description:
      'The AI Advisor answers questions about your plant. The What-If Simulator lets you test changes before making them. Analytics & Reports gives you downloadable summaries.',
    icon: BrainCircuit,
    color: 'text-emerald-400',
    navigateTo: 'insights',
    tip: 'The AI Advisor uses your plant data to answer questions. It is a decision-support tool, not a certified safety system.',
  },
];

const TOUR_KEY = 'dairyguard_tour_dismissed';

interface OnboardingTourProps {
  onNavigate: (tab: string) => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({ onNavigate }) => {
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const dismissed = localStorage.getItem(TOUR_KEY);
    if (!dismissed) {
      // Small delay so dashboard has time to render first
      const t = setTimeout(() => setVisible(true), 1200);
      return () => clearTimeout(t);
    }
  }, []);

  const dismiss = () => {
    localStorage.setItem(TOUR_KEY, 'true');
    setVisible(false);
  };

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
        onClick={() => { setStep(0); setVisible(true); }}
        className="hidden"
        aria-label="Restart tour"
      />
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4 pointer-events-none">
      {/* Backdrop – only bottom portion on mobile */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm pointer-events-auto" onClick={dismiss} />

      <div className="relative pointer-events-auto w-full max-w-md bg-[#0B1220] border border-emerald-500/40 rounded-3xl shadow-2xl overflow-hidden">
        {/* Progress bar */}
        <div className="h-1 bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="p-6 space-y-4">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                <Icon className={`h-5 w-5 ${current.color}`} />
              </div>
              <div>
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
                  Step {step + 1} of {STEPS.length}
                </span>
                <h3 className="text-sm font-bold text-slate-100 leading-tight">{current.title}</h3>
              </div>
            </div>
            <button
              onClick={dismiss}
              aria-label="Close tour"
              className="text-slate-500 hover:text-slate-200 transition p-1 rounded-lg hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Description */}
          <p className="text-sm text-slate-300 leading-relaxed">{current.description}</p>

          {/* Tip */}
          {current.tip && (
            <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/20 text-xs text-emerald-300 leading-relaxed flex items-start gap-2">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400 mt-0.5 shrink-0" />
              <span>{current.tip}</span>
            </div>
          )}

          {/* Dot indicators */}
          <div className="flex items-center justify-center gap-1.5 pt-1">
            {STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={`rounded-full transition-all ${
                  i === step ? 'bg-emerald-400 w-4 h-2' : 'bg-slate-700 w-2 h-2'
                }`}
                aria-label={`Go to step ${i + 1}`}
              />
            ))}
          </div>

          {/* Controls */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              onClick={dismiss}
              className="text-xs text-slate-500 hover:text-slate-300 transition underline underline-offset-2"
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-2">
              {step > 0 && (
                <button
                  onClick={handleBack}
                  className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
              )}
              <button
                onClick={handleNext}
                className="flex items-center gap-1.5 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-4 py-1.5 rounded-lg transition shadow-lg shadow-emerald-950/40"
              >
                {step === STEPS.length - 1 ? 'Finish Tour' : 'Next'}
                {step < STEPS.length - 1 && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
