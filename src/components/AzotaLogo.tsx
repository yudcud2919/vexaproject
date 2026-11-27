import React from 'react';

interface AzotaLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  light?: boolean;
}

export const AzotaLogo: React.FC<AzotaLogoProps> = ({
  className = '',
  size = 'md',
  light = false,
}) => {
  const sizes = {
    sm: { box: 'h-8 w-8', text: 'text-lg' },
    md: { box: 'h-10 w-10', text: 'text-xl' },
    lg: { box: 'h-12 w-12', text: 'text-2xl' },
  };

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        className={`${sizes[size].box} flex shrink-0 items-center justify-center overflow-hidden transition ${
          light ? 'logo-on-dark' : 'logo-adaptive'
        }`}
      >
        <img
          src="/vexa-logo.png"
          alt="Vexa Logo"
          className="h-full w-full object-contain"
        />
      </div>
      <span
        className={`${sizes[size].text} font-extrabold tracking-tight ${
          light ? 'text-white' : 'text-azota-700 dark:text-white'
        }`}
      >
        Vexa
      </span>
    </div>
  );
};
