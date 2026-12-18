import React, { useState } from 'react';
import { CitizenHomeScreen } from '../screens/CitizenHomeScreen';
import { SosFormScreen } from '../screens/SosFormScreen';
import { VolunteerDashboardScreen } from '../screens/VolunteerDashboardScreen';
import type { MobileLanguage } from '../localization/i18n';

export const AppNavigator: React.FC = () => {
  const [route, setRoute] = useState<'home' | 'sos' | 'volunteer'>('home');
  const [language, setLanguage] = useState<MobileLanguage>('en');

  if (route === 'sos') return <SosFormScreen language={language} onBack={() => setRoute('home')} />;
  if (route === 'volunteer') return <VolunteerDashboardScreen onBack={() => setRoute('home')} />;
  return (
    <CitizenHomeScreen
      language={language}
      onChangeLanguage={setLanguage}
      onOpenSosForm={() => setRoute('sos')}
      onOpenVolunteer={() => setRoute('volunteer')}
    />
  );
};
