import React from 'react';
import { Check } from 'lucide-react';

const STEPS = [
  { number: 1, label: 'Data e Horário' },
  { number: 2, label: 'Seus Dados' },
  { number: 3, label: 'Confirmação' },
];

export default function StepIndicator({ currentStep }) {
  return (
    <div className="flex items-center justify-center gap-0 mb-6 md:mb-8">
      {STEPS.map((step, index) => {
        const isCompleted = currentStep > step.number;
        const isActive = currentStep === step.number;

        return (
          <React.Fragment key={step.number}>
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-200
                  ${isCompleted
                    ? 'bg-accent text-white'
                    : isActive
                      ? 'bg-accent text-white ring-4 ring-primary-100'
                      : 'bg-warm-100 text-warm-400'
                  }`}
              >
                {isCompleted ? <Check size={16} strokeWidth={3} /> : step.number}
              </div>
              <span
                className={`text-xs font-medium hidden sm:block
                  ${isActive ? 'text-accent' : isCompleted ? 'text-warm-600' : 'text-warm-400'}`}
              >
                {step.label}
              </span>
            </div>
            {index < STEPS.length - 1 && (
              <div
                className={`w-10 sm:w-16 h-0.5 mx-1 sm:mx-2 mb-5 sm:mb-0 transition-all duration-200
                  ${currentStep > step.number ? 'bg-accent' : 'bg-warm-200'}`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
